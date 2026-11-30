import {
  profileForRender,
  translationRequired,
  translationSourceFields,
  translationSourceHash,
  type CvLanguage,
  type CvTranslation,
  type TailoredCv,
} from "@cv-tailor/contracts";

export function translationView(
  proposal: TailoredCv,
  language: CvLanguage,
):
  | { kind: "ready" }
  | { kind: "missing" }
  | { kind: "stale" }
  | { kind: "pending"; translation: CvTranslation }
  | { kind: "accepted"; translation: CvTranslation } {
  const rendered = profileForRender(proposal);
  if (!translationRequired(rendered.language, language)) {
    return { kind: "ready" };
  }
  const current = proposal.translations.find((item) => item.language === language);
  if (current === undefined) {
    return { kind: "missing" };
  }
  if (current.sourceHash !== translationSourceHash(translationSourceFields(rendered))) {
    return { kind: "stale" };
  }
  if (current.status === "accepted") {
    return { kind: "accepted", translation: current };
  }
  return { kind: "pending", translation: current };
}

export function canPreviewLanguage(proposal: TailoredCv, language: CvLanguage): boolean {
  const view = translationView(proposal, language);
  return view.kind === "ready" || view.kind === "accepted";
}

export function languageName(language: CvLanguage): string {
  return language === "en" ? "inglés" : "español";
}
