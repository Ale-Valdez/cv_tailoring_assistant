import { describe, expect, it } from "vitest";

import { DomainError } from "../errors.ts";
import { sampleConfirmedProfile, sampleIds } from "../profile/sample-profile.ts";
import { parseProfile } from "../profile/profile.ts";
import { confirmProfile } from "../profile/profile.ts";
import {
  checkTranslation,
  profileInLanguage,
  translationSourceFields,
  translationSourceHash,
  type CvTranslation,
} from "./cv-translation.ts";

function domainFailure(run: () => unknown): DomainError {
  try {
    run();
  } catch (error) {
    if (error instanceof DomainError) {
      return error;
    }
    throw error;
  }
  throw new Error("Se esperaba un DomainError.");
}

function englishFields() {
  const source = translationSourceFields(sampleConfirmedProfile());
  return source.map((field) => ({
    key: field.key,
    text:
      field.key === "summary"
        ? "Builds services with TypeScript."
        : field.key.startsWith("role:")
          ? "Developer"
          : field.key.startsWith("title:")
            ? "Engineering"
            : field.key === `bullet:${sampleIds.bullet}`
              ? "Maintained TypeScript APIs."
              : "Modeled the calculation.",
  }));
}

function accepted(fields: ReturnType<typeof englishFields>, hash = translationSourceHash(translationSourceFields(sampleConfirmedProfile()))): CvTranslation {
  return {
    language: "en",
    status: "accepted",
    sourceHash: hash,
    fields: fields.map((field) => ({
      ...field,
      source: translationSourceFields(sampleConfirmedProfile()).find((item) => item.key === field.key)?.text ?? field.text,
    })),
  };
}

describe("traducción del CV", () => {
  it("traduce el resumen, el rol, los bullets y el título, y copia TypeScript", () => {
    const keys = translationSourceFields(sampleConfirmedProfile()).map((field) => field.key);
    expect(keys).toEqual([
      "summary",
      `role:${sampleIds.experience}`,
      `bullet:${sampleIds.bullet}`,
      `bullet:${sampleIds.projectBullet}`,
      `title:${sampleIds.education}`,
    ]);
    expect(checkTranslation(sampleConfirmedProfile(), englishFields()).outcome).toBe("valid");
  });

  it("rechaza una cifra nueva, un término nuevo y un término que desaparece", () => {
    const fields = englishFields();
    const withNumber = fields.map((field) =>
      field.key === "summary" ? { ...field, text: "Builds 12 services with TypeScript." } : field,
    );
    const numberCheck = checkTranslation(sampleConfirmedProfile(), withNumber);
    expect(numberCheck.outcome).toBe("invalid");
    if (numberCheck.outcome === "invalid") {
      expect(numberCheck.reasons.join(" ")).toContain("12");
    }

    const withTerm = fields.map((field) =>
      field.key === `bullet:${sampleIds.bullet}` ? { ...field, text: "Maintained TypeScript and Kubernetes APIs." } : field,
    );
    const termCheck = checkTranslation(sampleConfirmedProfile(), withTerm);
    expect(termCheck.outcome).toBe("invalid");
    if (termCheck.outcome === "invalid") {
      expect(termCheck.reasons.join(" ")).toContain("Kubernetes");
    }

    const dropped = fields.map((field) =>
      field.key === `bullet:${sampleIds.bullet}` ? { ...field, text: "Maintained the APIs." } : field,
    );
    const droppedCheck = checkTranslation(sampleConfirmedProfile(), dropped);
    expect(droppedCheck.outcome).toBe("invalid");
    if (droppedCheck.outcome === "invalid") {
      expect(droppedCheck.reasons.join(" ")).toContain("TypeScript");
    }
  });

  it("imprime en inglés con la traducción aceptada y deja la empresa igual", () => {
    const printed = profileInLanguage(sampleConfirmedProfile(), "en", [accepted(englishFields())]);
    expect(printed.displayLanguage).toBe("en");
    expect(printed.summary).toBe("Builds services with TypeScript.");
    expect(printed.experiences[0]?.role).toBe("Developer");
    expect(printed.experiences[0]?.organization).toBe("Analytical Engines");
    expect(printed.skills[0]?.name).toBe("TypeScript");
    expect(printed.projects[0]?.name).toBe("Motor analítico");
    expect(printed.contact.name).toBe("Ada Lovelace");
  });

  it("en el idioma del texto cambia rótulos y el nombre del idioma hablado, sin traducir el cuerpo", () => {
    const profile = confirmProfile(
      parseProfile({
        ...sampleConfirmedProfile(),
        spokenLanguages: [{ language: "ingles", level: "B1" }],
      }),
    );
    const printed = profileInLanguage(profile, "es", []);
    expect(printed.displayLanguage).toBe("es");
    expect(printed.summary).toBe(profile.summary);
    expect(printed.spokenLanguages[0]?.language).toBe("Inglés");
  });

  it("exige una traducción aceptada y vigente para el otro idioma", () => {
    const missing = domainFailure(() => profileInLanguage(sampleConfirmedProfile(), "en", []));
    expect(missing.message).toContain("Falta la traducción");

    const pending = accepted(englishFields());
    pending.status = "pending";
    const waiting = domainFailure(() => profileInLanguage(sampleConfirmedProfile(), "en", [pending]));
    expect(waiting.message).toContain("Aceptá la traducción");

    const stale = accepted(englishFields(), "0000000000000000");
    const outdated = domainFailure(() => profileInLanguage(sampleConfirmedProfile(), "en", [stale]));
    expect(outdated.message).toContain("desactualizada");
  });
});
