import { describe, expect, it } from "vitest";

import { applicationIdSchema, jobPostingIdSchema } from "../ids.ts";
import { parseJobPosting } from "../job/job-posting.ts";
import { sampleConfirmedProfile, sampleIds } from "../profile/sample-profile.ts";
import { parseTailoredCv, type TailoredCv } from "../tailoring/tailored-cv.ts";
import { applicationSummarySchema, summarizeApplication } from "./application-summary.ts";
import { changeApplicationStatus, createApplication } from "./application.ts";

const jobId = jobPostingIdSchema.parse("12121212-1212-4121-8121-121212121212");

const application = changeApplicationStatus(
  createApplication({
    id: applicationIdSchema.parse("21212121-2121-4121-8121-212121212121"),
    jobPostingId: jobId,
    now: "2026-11-30T10:00:00.000Z",
  }),
  "applied",
  "2026-12-02T09:30:00.000Z",
);

const posting = parseJobPosting({
  id: jobId,
  rawText: "Buscamos TypeScript.",
  title: "Backend",
  company: "Ejemplo SA",
  language: "es",
  contentHash: "hash",
  requirements: [],
  keywords: [],
});

function match(id: string, requirementId: string, status: "covered" | "partial" | "gap") {
  return {
    id,
    requirementId,
    status,
    evidenceBulletIds: status === "gap" ? [] : [sampleIds.bullet],
    note: null,
  };
}

function cv(overrides: Record<string, unknown> = {}): TailoredCv {
  return parseTailoredCv({
    id: "abababab-abab-4aba-8aba-abababababab",
    profileId: sampleIds.profile,
    jobPostingId: jobId,
    status: "final",
    snapshot: sampleConfirmedProfile(),
    suggestions: [],
    matchResults: [
      match("b1b1b1b1-b1b1-4b1b-8b1b-b1b1b1b1b1b1", "13131313-1313-4131-8131-131313131313", "covered"),
      match("b2b2b2b2-b2b2-4b2b-8b2b-b2b2b2b2b2b2", "14141414-1414-4141-8141-141414141414", "covered"),
      match("b3b3b3b3-b3b3-4b3b-8b3b-b3b3b3b3b3b3", "15151515-1515-4151-8151-151515151515", "partial"),
      match("b4b4b4b4-b4b4-4b4b-8b4b-b4b4b4b4b4b4", "16161616-1616-4161-8161-161616161616", "gap"),
    ],
    translations: [],
    exports: [
      {
        id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
        createdAt: "2026-12-02T09:00:00.000Z",
        version: 2,
        language: "en",
        storageKey: "exports/cv/2.pdf",
      },
      {
        id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
        createdAt: "2026-12-01T09:00:00.000Z",
        version: 1,
        language: "es",
        storageKey: "exports/cv/1.pdf",
      },
    ],
    ...overrides,
  });
}

describe("summarizeApplication", () => {
  it("junta la postulación, la oferta y la propuesta en una fila", () => {
    const summary = summarizeApplication(application, posting, cv());

    expect(summary).toEqual({
      id: application.id,
      jobPostingId: jobId,
      company: "Ejemplo SA",
      title: "Backend",
      status: "applied",
      sourceUrl: null,
      createdAt: "2026-11-30T10:00:00.000Z",
      appliedAt: "2026-12-02T09:30:00.000Z",
      updatedAt: "2026-12-02T09:30:00.000Z",
      cvStatus: "final",
      coverage: { covered: 2, partial: 1, gap: 1, total: 4 },
      exports: [
        { id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", version: 1, language: "es", createdAt: "2026-12-01T09:00:00.000Z" },
        { id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", version: 2, language: "en", createdAt: "2026-12-02T09:00:00.000Z" },
      ],
    });
    expect(applicationSummarySchema.safeParse(summary).success).toBe(true);
  });

  it("sin propuesta no hay cobertura ni PDF", () => {
    const summary = summarizeApplication(application, posting, null);

    expect(summary.cvStatus).toBe("none");
    expect(summary.coverage).toBeNull();
    expect(summary.exports).toEqual([]);
  });

  it("refleja el estado de la propuesta y no expone la clave de almacenamiento", () => {
    const summary = summarizeApplication(application, posting, cv({ status: "draft", exports: [], matchResults: [] }));

    expect(summary.cvStatus).toBe("draft");
    expect(summary.coverage).toEqual({ covered: 0, partial: 0, gap: 0, total: 0 });

    const withExports = summarizeApplication(application, posting, cv());
    expect(JSON.stringify(withExports)).not.toContain("storageKey");
    expect(JSON.stringify(withExports)).not.toContain("exports/cv");
  });

  it("deja empresa y título en null si la oferta no los tiene", () => {
    const anonymous = parseJobPosting({ ...posting, company: null, title: null });

    const summary = summarizeApplication(application, anonymous, null);

    expect(summary.company).toBeNull();
    expect(summary.title).toBeNull();
  });
});
