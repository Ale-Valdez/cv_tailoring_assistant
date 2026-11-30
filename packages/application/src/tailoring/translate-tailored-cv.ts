import {
  checkTranslation,
  DomainError,
  parseTailoredCv,
  profileForRender,
  translationRequired,
  translationSourceFields,
  translationSourceHash,
  type CvLanguage,
  type CvTranslation,
  type TailoredCv,
} from "@cv-tailor/domain";

import { ApplicationError } from "../errors.ts";
import type { CvTranslator } from "../ports/cv-translator.ts";
import { loadTailoringProposal, type GenerateTailoringProposalDeps } from "./generate-tailoring-proposal.ts";

const PROPOSAL_NOT_FOUND = "Todavía no hay una propuesta para esta oferta.";
const NOT_READY = "Quedan sugerencias sin revisar.";
const NOT_FINAL = "La propuesta todavía no está lista para exportar.";
const NOT_FOUND = "No hay una traducción en ese idioma.";
const NOT_NEEDED = "El CV ya está en ese idioma.";
const FAILED = "No se pudo traducir el CV.";
const STALE = "La traducción quedó desactualizada. Hay que generarla de nuevo.";
const UNKNOWN_FIELD = "Ese campo no está en la traducción.";

export interface TranslateTailoredCvDeps extends Pick<GenerateTailoringProposalDeps, "profiles" | "tailoredCvs"> {
  translator: CvTranslator;
}

export type TranslationReview =
  | { type: "accept"; language: CvLanguage }
  | { type: "edit"; language: CvLanguage; key: string; text: string };

export async function translateTailoredCv(
  deps: TranslateTailoredCvDeps,
  jobPostingId: string,
  language: CvLanguage,
): Promise<TailoredCv> {
  const cv = await loadFinalProposal(deps, jobPostingId);
  const rendered = profileForRender(cv);
  if (!translationRequired(rendered.language, language)) {
    throw new ApplicationError("translation_not_needed", NOT_NEEDED);
  }
  const source = translationSourceFields(rendered);
  const draft =
    source.length === 0 ? [] : (await deps.translator.translate({ language, profile: rendered })).fields;
  const check = checkTranslation(rendered, draft);
  if (check.outcome === "invalid") {
    throw new ApplicationError("translation_failed", FAILED);
  }
  const translated = new Map(draft.map((field) => [field.key, field.text.trim()]));
  const next: CvTranslation = {
    language,
    status: source.length === 0 ? "accepted" : "pending",
    sourceHash: translationSourceHash(source),
    fields: source.map((field) => ({
      key: field.key,
      source: field.text,
      text: translated.get(field.key) ?? "",
    })),
  };
  return saveTranslation(deps, cv, next);
}

export async function reviewTranslation(
  deps: Pick<TranslateTailoredCvDeps, "profiles" | "tailoredCvs">,
  jobPostingId: string,
  review: TranslationReview,
): Promise<TailoredCv> {
  const cv = await loadTailoringProposal(deps, jobPostingId);
  if (cv === null) {
    throw new ApplicationError("proposal_not_found", PROPOSAL_NOT_FOUND);
  }
  const current = cv.translations.find((item) => item.language === review.language);
  if (current === undefined) {
    throw new ApplicationError("translation_not_found", NOT_FOUND);
  }
  const rendered = profileForRender(cv);
  if (current.sourceHash !== translationSourceHash(translationSourceFields(rendered))) {
    throw new ApplicationError("invalid_translation", STALE);
  }
  if (review.type === "accept") {
    const check = checkTranslation(rendered, current.fields);
    if (check.outcome === "invalid") {
      throw new ApplicationError("invalid_translation", check.reasons.join(" "));
    }
    return saveTranslation(deps, cv, { ...current, status: "accepted" });
  }
  if (!current.fields.some((field) => field.key === review.key)) {
    throw new ApplicationError("invalid_translation", UNKNOWN_FIELD);
  }
  const fields = current.fields.map((field) =>
    field.key === review.key ? { ...field, text: review.text.trim() } : field,
  );
  const check = checkTranslation(rendered, fields);
  if (check.outcome === "invalid") {
    throw new ApplicationError("invalid_translation", check.reasons.join(" "));
  }
  return saveTranslation(deps, cv, { ...current, status: "pending", fields });
}

async function loadFinalProposal(
  deps: Pick<TranslateTailoredCvDeps, "profiles" | "tailoredCvs">,
  jobPostingId: string,
): Promise<TailoredCv> {
  const cv = await loadTailoringProposal(deps, jobPostingId);
  if (cv === null) {
    throw new ApplicationError("proposal_not_found", PROPOSAL_NOT_FOUND);
  }
  if (cv.suggestions.some((suggestion) => suggestion.status === "pending")) {
    throw new ApplicationError("export_not_ready", NOT_READY);
  }
  if (cv.status !== "final") {
    throw new ApplicationError("export_not_ready", NOT_FINAL);
  }
  return cv;
}

async function saveTranslation(
  deps: Pick<TranslateTailoredCvDeps, "tailoredCvs">,
  cv: TailoredCv,
  translation: CvTranslation,
): Promise<TailoredCv> {
  const translations = [...cv.translations.filter((item) => item.language !== translation.language), translation];
  try {
    const updated = parseTailoredCv({ ...cv, translations });
    await deps.tailoredCvs.save(updated);
    return updated;
  } catch (error) {
    if (error instanceof DomainError) {
      throw new ApplicationError("invalid_tailored_cv", error.message, error);
    }
    throw error;
  }
}
