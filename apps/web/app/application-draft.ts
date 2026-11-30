import type { Application, UpdateApplicationRequest } from "@cv-tailor/contracts";

import { dateInputValue } from "./application-view";

// Lo que el usuario edita en la oferta. Los campos vacíos son texto vacío.
export interface ApplicationDraft {
  sourceUrl: string;
  notes: string;
  /** `AAAA-MM-DD` o vacío. */
  appliedAt: string;
  /** Id de la versión de PDF enviada, o vacío. */
  exportId: string;
}

export function draftFrom(application: Application): ApplicationDraft {
  return {
    sourceUrl: application.sourceUrl ?? "",
    notes: application.notes ?? "",
    appliedAt: dateInputValue(application.appliedAt),
    exportId: application.sentWith?.exportId ?? "",
  };
}

// Solo manda lo que cambió: guardar sin tocar nada no reescribe la fecha ni el
// resto. Un campo vaciado se manda como `null`, que lo borra (ADR-033).
export function patchFrom(application: Application, draft: ApplicationDraft): UpdateApplicationRequest {
  const before = draftFrom(application);
  const patch: UpdateApplicationRequest = {};
  if (draft.sourceUrl.trim() !== before.sourceUrl) {
    patch.sourceUrl = draft.sourceUrl.trim() === "" ? null : draft.sourceUrl.trim();
  }
  if (draft.notes !== before.notes) {
    patch.notes = draft.notes.trim() === "" ? null : draft.notes;
  }
  if (draft.appliedAt !== before.appliedAt) {
    patch.appliedAt = draft.appliedAt === "" ? null : draft.appliedAt;
  }
  if (draft.exportId !== before.exportId) {
    patch.sentWith = draft.exportId === "" ? null : { exportId: draft.exportId };
  }
  return patch;
}

// Cuando el servidor cambia algo por su cuenta (por ejemplo, al pasar a «Postulada»
// completa la fecha y la versión enviada), se toma lo nuevo en los campos que el
// usuario no tocó y se respeta lo que ya escribió.
export function rebaseDraft(
  draft: ApplicationDraft,
  before: Application,
  after: Application,
): ApplicationDraft {
  const was = draftFrom(before);
  const now = draftFrom(after);
  return {
    sourceUrl: draft.sourceUrl === was.sourceUrl ? now.sourceUrl : draft.sourceUrl,
    notes: draft.notes === was.notes ? now.notes : draft.notes,
    appliedAt: draft.appliedAt === was.appliedAt ? now.appliedAt : draft.appliedAt,
    exportId: draft.exportId === was.exportId ? now.exportId : draft.exportId,
  };
}

export function isEmptyPatch(patch: UpdateApplicationRequest): boolean {
  return Object.keys(patch).length === 0;
}
