import { confirmProfile, parseProfile, translationSourceFields, type ConfirmedProfile } from "@cv-tailor/domain";
import { describe, expect, it } from "vitest";

import { runTranslateCvGraph, type CvTranslationStructurer } from "./graph.ts";

function profile(): ConfirmedProfile {
  return confirmProfile(
    parseProfile({
      id: "11111111-1111-4111-8111-111111111111",
      status: "needs_review",
      contact: { name: "Ada Lovelace", email: null, phone: null, location: null, links: [] },
      summary: "Desarrolla servicios con TypeScript.",
      language: "es",
      experiences: [
        {
          id: "22222222-2222-4222-8222-222222222222",
          organization: "Analytical Engines",
          role: "Desarrolladora",
          span: { start: "2020-01", end: null, ongoing: true },
          location: null,
          bullets: [{ id: "33333333-3333-4333-8333-333333333333", text: "Mantuve APIs en TypeScript." }],
        },
      ],
      education: [],
      skills: [],
      projects: [],
    }),
  );
}

function validDraft() {
  return {
    fields: translationSourceFields(profile()).map((field) => ({
      key: field.key,
      text: field.key === "summary" ? "Builds services with TypeScript." : field.text,
    })),
  };
}

describe("runTranslateCvGraph", () => {
  it("acepta una traducción que conserva las tecnologías", async () => {
    let calls = 0;
    const structurer: CvTranslationStructurer = {
      async structure() {
        calls += 1;
        return validDraft();
      },
    };

    const fields = await runTranslateCvGraph(profile(), structurer);

    expect(calls).toBe(1);
    expect(fields.find((field) => field.key === "summary")?.text).toBe("Builds services with TypeScript.");
  });

  it("reintenta cuando aparece una cifra y se detiene a la tercera", async () => {
    const responses = [
      {
        fields: translationSourceFields(profile()).map((field) => ({
          key: field.key,
          text: field.key === "summary" ? "Builds 12 services with TypeScript." : field.text,
        })),
      },
      validDraft(),
    ];
    let calls = 0;
    const structurer: CvTranslationStructurer = {
      async structure({ feedback }) {
        calls += 1;
        if (calls === 2) {
          expect(feedback).toContain("12");
        }
        return responses[calls - 1];
      },
    };

    await runTranslateCvGraph(profile(), structurer);
    expect(calls).toBe(2);

    const failing: CvTranslationStructurer = {
      async structure() {
        return { fields: [] };
      },
    };
    await expect(runTranslateCvGraph(profile(), failing)).rejects.toMatchObject({
      code: "translation_failed",
    });
  });
});
