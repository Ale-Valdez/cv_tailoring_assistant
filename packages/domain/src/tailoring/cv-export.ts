import { z } from "zod";

import { exportIdSchema } from "../ids.ts";
import { parseSchema } from "../parse.ts";
import { cvLanguageSchema } from "../profile/cv-language.ts";
import { requiredText } from "../text.ts";

export const cvExportSchema = z.preprocess(normalizeCvExport, z.strictObject({
  id: exportIdSchema,
  createdAt: z.iso.datetime(),
  version: z.int().min(1, "La versión del PDF empieza en 1."),
  language: cvLanguageSchema,
  storageKey: requiredText("La exportación necesita una clave de almacenamiento."),
}));

function normalizeCvExport(value: unknown): unknown {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return value;
  }
  const record = { ...(value as Record<string, unknown>) };
  if (record.language !== "es" && record.language !== "en") {
    record.language = "es";
  }
  return record;
}

export type CvExport = z.infer<typeof cvExportSchema>;

export function parseCvExport(value: unknown): CvExport {
  return parseSchema(cvExportSchema, value);
}
