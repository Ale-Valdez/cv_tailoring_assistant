import { z } from "zod";

import { foldTerm } from "../job/normalize-keywords.ts";

export const cvLanguageSchema = z.enum(["es", "en"]);

export type CvLanguage = z.infer<typeof cvLanguageSchema>;

const WRITTEN: Record<string, CvLanguage> = {
  es: "es",
  espanol: "es",
  spanish: "es",
  castellano: "es",
  en: "en",
  ingles: "en",
  english: "en",
};

export function writtenCvLanguage(value: string): CvLanguage | null {
  return WRITTEN[foldTerm(value)] ?? null;
}

export function translationRequired(writtenLanguage: string, target: CvLanguage): boolean {
  return writtenCvLanguage(writtenLanguage) !== target;
}

export function cvLanguageName(language: CvLanguage): string {
  return language === "en" ? "inglés" : "español";
}
