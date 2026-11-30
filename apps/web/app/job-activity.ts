export type JobActivity =
  | { kind: "analyze" }
  | { kind: "match" }
  | { kind: "propose" }
  | { kind: "review"; suggestionId: string; decision: "accept" | "edit" | "reject" }
  | { kind: "export" }
  | { kind: "download"; exportId: string }
  | { kind: "translate" }
  | { kind: "translation"; decision: "accept" | "edit" };

export function analyzeLabel(activity: JobActivity | null): string {
  return activity?.kind === "analyze" ? "Analizando…" : "Analizar";
}

export function matchLabel(activity: JobActivity | null): string {
  return activity?.kind === "match" ? "Actualizando cobertura…" : "Actualizar cobertura";
}

export function proposeLabel(activity: JobActivity | null, hasProposal: boolean): string {
  if (activity?.kind === "propose") {
    return hasProposal ? "Actualizando propuesta…" : "Proponiendo…";
  }
  return hasProposal ? "Actualizar propuesta" : "Proponer cambios";
}

export function reviewLabel(
  activity: JobActivity | null,
  suggestionId: string,
  decision: "accept" | "edit" | "reject",
): string {
  const idle = { accept: "Aceptar", edit: "Guardar edición", reject: "Rechazar" } as const;
  const active = { accept: "Aceptando…", edit: "Guardando…", reject: "Rechazando…" } as const;
  if (activity?.kind === "review" && activity.suggestionId === suggestionId && activity.decision === decision) {
    return active[decision];
  }
  return idle[decision];
}

export function exportLabel(activity: JobActivity | null): string {
  return activity?.kind === "export" ? "Exportando…" : "Exportar PDF";
}

export function downloadLabel(
  activity: JobActivity | null,
  exportId: string,
  version: number,
  language: "es" | "en",
): string {
  if (activity?.kind === "download" && activity.exportId === exportId) {
    return "Descargando…";
  }
  const name = language === "en" ? "English" : "Español";
  return `Descargar versión ${version} · ${name}`;
}

export function translateLabel(activity: JobActivity | null, language: "es" | "en", again: boolean): string {
  if (activity?.kind === "translate") {
    return "Traduciendo…";
  }
  const name = language === "en" ? "inglés" : "español";
  return again ? "Traducir de nuevo" : `Traducir al ${name}`;
}

export function translationReviewLabel(activity: JobActivity | null, decision: "accept" | "edit"): string {
  const idle = { accept: "Aceptar traducción", edit: "Guardar edición" } as const;
  const active = { accept: "Aceptando…", edit: "Guardando…" } as const;
  if (activity?.kind === "translation" && activity.decision === decision) {
    return active[decision];
  }
  return idle[decision];
}
