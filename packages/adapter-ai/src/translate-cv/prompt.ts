import { cvLanguageName, dictionaryTermsIn, type CvLanguage } from "@cv-tailor/domain";

const SYSTEM_PROMPT = [
  "Traducí cada campo al idioma pedido.",
  "Devolvé la misma lista de keys, sin agregar ni quitar campos.",
  "Traducí la prosa. Copiá tal cual cada tecnología listada en copy y cada cifra del texto.",
  "No agregues herramientas, empresas, cifras ni fechas que el campo no tiene.",
  "No cambies el alcance: una ayuda no pasa a ser un liderazgo, y un número no se redondea ni se escribe con otras cifras.",
  "No incluyas datos de contacto.",
].join(" ");

export function buildTranslateCvPrompt(input: {
  language: CvLanguage;
  fields: ReadonlyArray<{ key: string; text: string }>;
  feedback: string | null;
}): { system: string; user: string } {
  const payload = {
    language: cvLanguageName(input.language),
    fields: input.fields.map((field) => ({
      key: field.key,
      text: field.text,
      copy: [...dictionaryTermsIn(field.text)],
    })),
    feedback: input.feedback,
  };
  return {
    system: SYSTEM_PROMPT,
    user: JSON.stringify(payload),
  };
}
