import { z } from "zod";

import { DomainError } from "../errors.ts";
import { parseSchema } from "../parse.ts";
import { blankToNull } from "../text.ts";

export const MAX_SOURCE_URL_LENGTH = 2048;

const URL_MESSAGE = "El link de la oferta tiene que ser una URL http o https.";

// Link de la oferta (ADR-033). Solo `http` y `https`: un `javascript:` o un
// `data:` no se guarda, porque la pantalla lo muestra como enlace. Vacío es null.
export const sourceUrlSchema = blankToNull.pipe(
  z
    .string()
    .max(MAX_SOURCE_URL_LENGTH, `El link de la oferta supera los ${MAX_SOURCE_URL_LENGTH} caracteres.`)
    .refine(isHttpUrl, URL_MESSAGE)
    .nullable(),
);

export function parseSourceUrl(value: unknown): string | null {
  return parseSchema(sourceUrlSchema, value);
}

function isHttpUrl(value: string): boolean {
  if (/\s/.test(value)) {
    return false;
  }
  const UrlConstructor = (globalThis as { URL?: new (input: string) => { protocol: string; hostname: string } }).URL;
  if (UrlConstructor === undefined) {
    throw new DomainError("invalid_input", "Este entorno no puede validar una URL.");
  }
  try {
    const url = new UrlConstructor(value);
    return (url.protocol === "http:" || url.protocol === "https:") && url.hostname.length > 0;
  } catch {
    return false;
  }
}
