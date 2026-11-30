import type { ConfirmedProfile, CvLanguage } from "@cv-tailor/domain";

export interface CvTranslationDraft {
  fields: Array<{ key: string; text: string }>;
}

export interface CvTranslator {
  translate(input: { language: CvLanguage; profile: ConfirmedProfile }): Promise<CvTranslationDraft>;
}
