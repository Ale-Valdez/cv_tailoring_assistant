import { z } from "zod";

import { DomainError } from "../errors.ts";
import { ALIAS_GROUPS } from "../job/keyword-aliases.ts";
import { containsTerm, dictionaryCanonical, foldTerm } from "../job/normalize-keywords.ts";
import { confirmProfile, parseProfile, type ConfirmedProfile } from "../profile/profile.ts";
import { cvLanguageName, cvLanguageSchema, translationRequired, type CvLanguage } from "../profile/cv-language.ts";
import { requiredText } from "../text.ts";

const TOKEN = /\.?[\p{L}\p{N}][\p{L}\p{N}+#./-]*/gu;

const SPOKEN_NAMES: Record<string, Record<CvLanguage, string>> = {
  es: { es: "Español", en: "Spanish" },
  espanol: { es: "Español", en: "Spanish" },
  spanish: { es: "Español", en: "Spanish" },
  castellano: { es: "Español", en: "Spanish" },
  en: { es: "Inglés", en: "English" },
  ingles: { es: "Inglés", en: "English" },
  english: { es: "Inglés", en: "English" },
  pt: { es: "Portugués", en: "Portuguese" },
  portugues: { es: "Portugués", en: "Portuguese" },
  portuguese: { es: "Portugués", en: "Portuguese" },
  fr: { es: "Francés", en: "French" },
  frances: { es: "Francés", en: "French" },
  french: { es: "Francés", en: "French" },
  de: { es: "Alemán", en: "German" },
  aleman: { es: "Alemán", en: "German" },
  german: { es: "Alemán", en: "German" },
  it: { es: "Italiano", en: "Italian" },
  italiano: { es: "Italiano", en: "Italian" },
  italian: { es: "Italiano", en: "Italian" },
};

export const cvTranslationStatusSchema = z.enum(["pending", "accepted"]);

export type CvTranslationStatus = z.infer<typeof cvTranslationStatusSchema>;

export const cvTranslationFieldSchema = z.strictObject({
  key: requiredText("El campo de la traducción necesita una clave."),
  source: requiredText("El campo de la traducción necesita el texto de origen."),
  text: requiredText("El campo de la traducción necesita un texto."),
});

export type CvTranslationField = z.infer<typeof cvTranslationFieldSchema>;

const cvTranslationObjectSchema = z.strictObject({
  language: cvLanguageSchema,
  status: cvTranslationStatusSchema,
  sourceHash: requiredText("La traducción necesita la huella del texto de origen."),
  fields: z.array(cvTranslationFieldSchema),
});

export const cvTranslationSchema = cvTranslationObjectSchema.superRefine((translation, ctx) => {
  const keys = translation.fields.map((field) => field.key);
  if (new Set(keys).size !== keys.length) {
    ctx.addIssue({ code: "custom", message: "Hay campos de traducción con la misma clave." });
  }
});

export type CvTranslation = z.infer<typeof cvTranslationSchema>;

export interface TranslationSourceField {
  key: string;
  text: string;
}

export type TranslationCheck = { outcome: "valid" } | { outcome: "invalid"; reasons: string[] };

export function translationSourceFields(profile: ConfirmedProfile): TranslationSourceField[] {
  const fields: TranslationSourceField[] = [];
  push(fields, "summary", profile.summary);
  for (const experience of profile.experiences) {
    push(fields, `role:${experience.id}`, experience.role);
    for (const bullet of experience.bullets) {
      push(fields, `bullet:${bullet.id}`, bullet.text);
    }
  }
  for (const project of profile.projects) {
    push(fields, `description:${project.id}`, project.description);
    for (const bullet of project.bullets) {
      push(fields, `bullet:${bullet.id}`, bullet.text);
    }
  }
  for (const skill of profile.skills) {
    if (dictionaryCanonical(skill.name) === null) {
      push(fields, `skill:${skill.id}`, skill.name);
    }
  }
  for (const item of profile.education) {
    push(fields, `title:${item.id}`, item.title);
  }
  return fields;
}

export function translationSourceHash(fields: readonly TranslationSourceField[]): string {
  const payload = [...fields]
    .sort((left, right) => (left.key < right.key ? -1 : left.key > right.key ? 1 : 0))
    .map((field) => `${field.key}\u0000${field.text}`)
    .join("\u0001");
  let hash = 0xcbf29ce484222325n;
  for (const char of payload) {
    hash ^= BigInt(char.codePointAt(0) ?? 0);
    hash = BigInt.asUintN(64, hash * 0x100000001b3n);
  }
  return hash.toString(16).padStart(16, "0");
}

export function checkTranslation(
  profile: ConfirmedProfile,
  fields: readonly Pick<CvTranslationField, "key" | "text">[],
): TranslationCheck {
  const source = translationSourceFields(profile);
  const reasons: string[] = [];
  const expected = new Map(source.map((field) => [field.key, field.text]));
  const seen = new Set<string>();
  for (const field of fields) {
    if (seen.has(field.key)) {
      reasons.push(`El campo «${field.key}» está repetido.`);
      continue;
    }
    seen.add(field.key);
    const original = expected.get(field.key);
    if (original === undefined) {
      reasons.push(`El campo «${field.key}» no está en el CV.`);
      continue;
    }
    const text = field.text.trim();
    if (text.length === 0) {
      reasons.push(`El campo «${field.key}» quedó vacío.`);
      continue;
    }
    reasons.push(...numberReasons(field.key, original, text));
    reasons.push(...termReasons(field.key, original, text));
  }
  for (const key of expected.keys()) {
    if (!seen.has(key)) {
      reasons.push(`Falta el campo «${key}».`);
    }
  }
  reasons.push(...skillReasons(profile, fields));
  const unique = [...new Set(reasons)];
  if (unique.length === 0) {
    return { outcome: "valid" };
  }
  return { outcome: "invalid", reasons: unique };
}

export function profileInLanguage(
  profile: ConfirmedProfile,
  language: CvLanguage,
  translations: readonly CvTranslation[],
): ConfirmedProfile {
  const spokenLanguages = profile.spokenLanguages.map((spoken) => ({
    ...spoken,
    language: spokenName(spoken.language, language),
  }));
  if (!translationRequired(profile.language, language)) {
    return confirmProfile(parseProfile({ ...profile, displayLanguage: language, spokenLanguages }));
  }

  const translation = translations.find((item) => item.language === language);
  if (translation === undefined) {
    throw new DomainError("invalid_input", `Falta la traducción al ${cvLanguageName(language)}.`);
  }
  if (translation.status !== "accepted") {
    throw new DomainError("invalid_input", `Aceptá la traducción al ${cvLanguageName(language)} para exportar.`);
  }
  const source = translationSourceFields(profile);
  if (translation.sourceHash !== translationSourceHash(source)) {
    throw new DomainError("invalid_input", "La traducción quedó desactualizada. Hay que generarla de nuevo.");
  }
  const check = checkTranslation(profile, translation.fields);
  if (check.outcome === "invalid") {
    throw new DomainError("invalid_input", check.reasons.join(" "));
  }

  let next: ConfirmedProfile = { ...profile, spokenLanguages };
  for (const field of translation.fields) {
    next = applyField(next, field.key, field.text);
  }
  return confirmProfile(parseProfile({ ...next, displayLanguage: language }));
}

function push(fields: TranslationSourceField[], key: string, value: string | null): void {
  if (value === null) {
    return;
  }
  const text = value.trim();
  if (text.length === 0) {
    return;
  }
  fields.push({ key, text });
}

function numberReasons(key: string, source: string, text: string): string[] {
  const allowed = numbersIn(source);
  const reasons: string[] = [];
  for (const value of numbersIn(text)) {
    if (!allowed.has(value)) {
      reasons.push(`El campo «${key}» introduce la cifra «${value}».`);
    }
  }
  return reasons;
}

function numbersIn(text: string): Set<string> {
  return new Set([...text.matchAll(/\d+/g)].map((match) => match[0]));
}

function termReasons(key: string, source: string, text: string): string[] {
  const original = dictionaryTermsIn(source);
  const translated = dictionaryTermsIn(text);
  const reasons: string[] = [];
  for (const term of original) {
    if (!translated.has(term)) {
      reasons.push(`El campo «${key}» pierde «${term}».`);
    }
  }
  for (const term of translated) {
    if (!original.has(term)) {
      reasons.push(`El campo «${key}» introduce «${term}».`);
    }
  }
  return reasons;
}

export function dictionaryTermsIn(text: string): Set<string> {
  const found = new Set<string>();
  for (const group of ALIAS_GROUPS) {
    for (const form of group.forms) {
      if (foldTerm(form).length >= 3 && containsTerm(text, form)) {
        found.add(group.canonical);
      }
    }
  }
  for (const match of text.matchAll(TOKEN)) {
    const token = cleanToken(match[0]);
    if (token.length === 0 || token === token.toLowerCase()) {
      continue;
    }
    const canonical = dictionaryCanonical(token);
    if (canonical !== null && foldTerm(token).length < 3) {
      found.add(canonical);
    }
  }
  return found;
}

function cleanToken(raw: string): string {
  if (raw.endsWith(".") && !raw.slice(0, -1).includes(".")) {
    return raw.slice(0, -1);
  }
  return raw;
}

function skillReasons(
  profile: ConfirmedProfile,
  fields: readonly Pick<CvTranslationField, "key" | "text">[],
): string[] {
  const translated = new Map<string, string>();
  for (const field of fields) {
    if (field.key.startsWith("skill:")) {
      translated.set(field.key.slice("skill:".length), field.text.trim());
    }
  }
  const reasons: string[] = [];
  const names = new Set<string>();
  for (const skill of profile.skills) {
    const name = translated.get(skill.id) ?? skill.name;
    const key = foldTerm(name);
    if (names.has(key)) {
      reasons.push(`La habilidad «${name}» queda repetida.`);
    }
    names.add(key);
  }
  return reasons;
}

function spokenName(name: string, language: CvLanguage): string {
  return SPOKEN_NAMES[foldTerm(name)]?.[language] ?? name;
}

function applyField(profile: ConfirmedProfile, key: string, text: string): ConfirmedProfile {
  const value = text.trim();
  if (key === "summary") {
    return { ...profile, summary: value };
  }
  const splitAt = key.indexOf(":");
  const kind = splitAt === -1 ? key : key.slice(0, splitAt);
  const id = splitAt === -1 ? "" : key.slice(splitAt + 1);
  if (kind === "role") {
    return replaceRole(profile, id, value);
  }
  if (kind === "bullet") {
    return replaceBullet(profile, id, value);
  }
  if (kind === "title") {
    return replaceTitle(profile, id, value);
  }
  if (kind === "skill") {
    return replaceSkill(profile, id, value);
  }
  if (kind === "description") {
    return replaceDescription(profile, id, value);
  }
  throw new DomainError("invalid_input", `El campo «${key}» no se puede imprimir.`);
}

function replaceRole(profile: ConfirmedProfile, id: string, role: string): ConfirmedProfile {
  let found = false;
  const experiences = profile.experiences.map((experience) => {
    if (experience.id !== id) {
      return experience;
    }
    found = true;
    return { ...experience, role };
  });
  if (!found) {
    throw new DomainError("invalid_input", "La traducción apunta a un empleo que no está en el perfil.");
  }
  return { ...profile, experiences };
}

function replaceBullet(profile: ConfirmedProfile, id: string, text: string): ConfirmedProfile {
  let found = false;
  const experiences = profile.experiences.map((experience) => ({
    ...experience,
    bullets: experience.bullets.map((bullet) => {
      if (bullet.id !== id) {
        return bullet;
      }
      found = true;
      return { ...bullet, text };
    }),
  }));
  const projects = profile.projects.map((project) => ({
    ...project,
    bullets: project.bullets.map((bullet) => {
      if (bullet.id !== id) {
        return bullet;
      }
      found = true;
      return { ...bullet, text };
    }),
  }));
  if (!found) {
    throw new DomainError("invalid_input", "La traducción apunta a un bullet que no está en el perfil.");
  }
  return { ...profile, experiences, projects };
}

function replaceTitle(profile: ConfirmedProfile, id: string, title: string): ConfirmedProfile {
  let found = false;
  const education = profile.education.map((item) => {
    if (item.id !== id) {
      return item;
    }
    found = true;
    return { ...item, title };
  });
  if (!found) {
    throw new DomainError("invalid_input", "La traducción apunta a una formación que no está en el perfil.");
  }
  return { ...profile, education };
}

function replaceSkill(profile: ConfirmedProfile, id: string, name: string): ConfirmedProfile {
  let found = false;
  const skills = profile.skills.map((skill) => {
    if (skill.id !== id) {
      return skill;
    }
    found = true;
    return { ...skill, name };
  });
  if (!found) {
    throw new DomainError("invalid_input", "La traducción apunta a una habilidad que no está en el perfil.");
  }
  return { ...profile, skills };
}

function replaceDescription(profile: ConfirmedProfile, id: string, description: string): ConfirmedProfile {
  let found = false;
  const projects = profile.projects.map((project) => {
    if (project.id !== id) {
      return project;
    }
    found = true;
    return { ...project, description };
  });
  if (!found) {
    throw new DomainError("invalid_input", "La traducción apunta a un proyecto que no está en el perfil.");
  }
  return { ...profile, projects };
}
