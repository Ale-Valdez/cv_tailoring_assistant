import { applicationSchema, type Application } from "@cv-tailor/contracts";
import { describe, expect, it } from "vitest";

import { draftFrom, isEmptyPatch, patchFrom, rebaseDraft } from "./application-draft.ts";

const EXPORT_ID = "00000000-0000-4000-8000-0000000000e1";
const OTHER_EXPORT_ID = "00000000-0000-4000-8000-0000000000e2";

function application(overrides: Record<string, unknown> = {}): Application {
  return applicationSchema.parse({
    id: "00000000-0000-4000-8000-0000000000a1",
    jobPostingId: "00000000-0000-4000-8000-0000000000b1",
    status: "saved",
    statusHistory: [{ status: "saved", changedAt: "2026-11-01T12:00:00.000Z" }],
    sourceUrl: null,
    notes: null,
    appliedAt: null,
    sentWith: null,
    createdAt: "2026-11-01T12:00:00.000Z",
    updatedAt: "2026-11-01T12:00:00.000Z",
    ...overrides,
  });
}

describe("patchFrom", () => {
  it("no manda nada si no se tocó nada", () => {
    const current = application({
      sourceUrl: "https://empleos.example.com/42",
      notes: "Hablar con Ana",
      appliedAt: "2026-11-04T12:00:00.000Z",
      status: "applied",
      statusHistory: [
        { status: "saved", changedAt: "2026-11-01T12:00:00.000Z" },
        { status: "applied", changedAt: "2026-11-04T12:00:00.000Z" },
      ],
      sentWith: { exportId: EXPORT_ID, coverLetter: null },
    });

    expect(isEmptyPatch(patchFrom(current, draftFrom(current)))).toBe(true);
  });

  it("manda solo lo que cambió", () => {
    const current = application({ notes: "Hablar con Ana" });
    const patch = patchFrom(current, { ...draftFrom(current), sourceUrl: "  https://empleos.example.com/42  " });

    expect(patch).toEqual({ sourceUrl: "https://empleos.example.com/42" });
  });

  it("manda null al vaciar un campo", () => {
    const current = application({
      sourceUrl: "https://empleos.example.com/42",
      notes: "Hablar con Ana",
      appliedAt: "2026-11-04T12:00:00.000Z",
      sentWith: { exportId: EXPORT_ID, coverLetter: null },
    });

    const patch = patchFrom(current, { sourceUrl: "", notes: "   ", appliedAt: "", exportId: "" });

    expect(patch).toEqual({ sourceUrl: null, notes: null, appliedAt: null, sentWith: null });
  });

  it("manda la fecha como AAAA-MM-DD y la versión elegida", () => {
    const current = application();

    const patch = patchFrom(current, { ...draftFrom(current), appliedAt: "2026-11-20", exportId: OTHER_EXPORT_ID });

    expect(patch).toEqual({ appliedAt: "2026-11-20", sentWith: { exportId: OTHER_EXPORT_ID } });
  });
});

describe("rebaseDraft", () => {
  it("toma lo que completó el servidor y respeta lo que escribió el usuario", () => {
    const before = application();
    const after = application({
      status: "applied",
      statusHistory: [
        { status: "saved", changedAt: "2026-11-01T12:00:00.000Z" },
        { status: "applied", changedAt: "2026-11-04T12:00:00.000Z" },
      ],
      appliedAt: "2026-11-04T12:00:00.000Z",
      sentWith: { exportId: EXPORT_ID, coverLetter: null },
    });
    const typed = { ...draftFrom(before), notes: "Pendiente: portfolio" };

    const rebased = rebaseDraft(typed, before, after);

    expect(rebased.notes).toBe("Pendiente: portfolio");
    expect(rebased.exportId).toBe(EXPORT_ID);
    expect(rebased.appliedAt).toBe(draftFrom(after).appliedAt);
  });
});
