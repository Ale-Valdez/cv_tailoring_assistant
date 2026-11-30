import { z } from "zod";

export const modelTranslationSchema = z.object({
  fields: z
    .array(
      z.object({
        key: z.string().describe("La key exacta del campo recibido."),
        text: z
          .string()
          .describe("El mismo contenido en el idioma pedido. Copiá las tecnologías y las cifras del campo."),
      }),
    )
    .describe("Un elemento por cada campo recibido, con la misma key."),
});

export const translationDraftSchema = z.object({
  fields: z.array(
    z.object({
      key: z.string().trim().min(1),
      text: z.string().trim().min(1),
    }),
  ),
});

export function formatSchemaError(error: z.ZodError): string {
  return error.issues
    .map((issue) => {
      const path = issue.path.map((part) => String(part)).join(".");
      const where = path.length > 0 ? path : "valor";
      return `${where}: ${issue.message}`;
    })
    .join("; ");
}
