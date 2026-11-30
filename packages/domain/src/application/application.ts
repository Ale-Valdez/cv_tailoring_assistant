import { z } from "zod";

import { applicationIdSchema, exportIdSchema, jobPostingIdSchema, type ApplicationId, type JobPostingId } from "../ids.ts";
import { parseSchema } from "../parse.ts";
import { blankToNull } from "../text.ts";
import { applicationStatusSchema, type ApplicationStatus } from "./application-status.ts";
import { sourceUrlSchema } from "./source-url.ts";

export const MAX_APPLICATION_NOTES_CHARS = 10_000;
export const MAX_SENT_COVER_LETTER_CHARS = 20_000;

const isoDate = z.iso.datetime();

const statusChangeSchema = z.strictObject({
  status: applicationStatusSchema,
  changedAt: isoDate,
});

export type StatusChange = z.infer<typeof statusChangeSchema>;

// Qué se envió (ADR-033): la versión de PDF y una copia del texto de la carta
// en ese momento, porque la carta de la oferta se reemplaza al generar de nuevo.
const sentWithSchema = z.strictObject({
  exportId: exportIdSchema,
  coverLetter: blankToNull.pipe(
    z
      .string()
      .max(MAX_SENT_COVER_LETTER_CHARS, `La carta enviada supera los ${MAX_SENT_COVER_LETTER_CHARS} caracteres.`)
      .nullable(),
  ),
});

export type SentWith = z.infer<typeof sentWithSchema>;

const notesSchema = blankToNull.pipe(
  z
    .string()
    .max(MAX_APPLICATION_NOTES_CHARS, `Las notas superan los ${MAX_APPLICATION_NOTES_CHARS} caracteres.`)
    .nullable(),
);

// `Application` es 1:1 con `JobPosting` y guarda lo que carga el usuario. La
// oferta no cambia con el seguimiento (ADR-033).
export const applicationSchema = z
  .strictObject({
    id: applicationIdSchema,
    jobPostingId: jobPostingIdSchema,
    status: applicationStatusSchema,
    statusHistory: z.array(statusChangeSchema).min(1, "La postulación necesita un historial de estados."),
    sourceUrl: sourceUrlSchema,
    notes: notesSchema,
    appliedAt: isoDate.nullable(),
    sentWith: sentWithSchema.nullable(),
    createdAt: isoDate,
    updatedAt: isoDate,
  })
  .superRefine((application, ctx) => {
    const last = application.statusHistory.at(-1);
    if (last === undefined || last.status !== application.status) {
      ctx.addIssue({
        code: "custom",
        message: "El último cambio del historial tiene que ser el estado actual.",
        path: ["statusHistory"],
      });
    }
  });

export type Application = z.infer<typeof applicationSchema>;

export function parseApplication(value: unknown): Application {
  return parseSchema(applicationSchema, value);
}

export interface NewApplicationInput {
  id: ApplicationId;
  jobPostingId: JobPostingId;
  /** Fecha ISO de creación. */
  now: string;
}

// Toda postulación nace `saved` (ADR-033).
export function createApplication(input: NewApplicationInput): Application {
  return parseApplication({
    id: input.id,
    jobPostingId: input.jobPostingId,
    status: "saved",
    statusHistory: [{ status: "saved", changedAt: input.now }],
    sourceUrl: null,
    notes: null,
    appliedAt: null,
    sentWith: null,
    createdAt: input.now,
    updatedAt: input.now,
  });
}

// Cualquier estado puede pasar a cualquier otro. Cada cambio suma una entrada
// al historial. Pasar al mismo estado no es un cambio: no suma nada. La primera
// vez que pasa a `applied`, `appliedAt` toma esa fecha; si ya había una (la
// corrigió el usuario), se respeta.
export function changeApplicationStatus(
  application: Application,
  status: ApplicationStatus,
  now: string,
): Application {
  if (application.status === status) {
    return application;
  }
  const firstTimeApplied =
    status === "applied" &&
    application.appliedAt === null &&
    !application.statusHistory.some((change) => change.status === "applied");
  return parseApplication({
    ...application,
    status,
    statusHistory: [...application.statusHistory, { status, changedAt: now }],
    appliedAt: firstTimeApplied ? now : application.appliedAt,
    updatedAt: now,
  });
}

export interface ApplicationDetails {
  sourceUrl?: string | null;
  notes?: string | null;
  appliedAt?: string | null;
  sentWith?: SentWith | null;
}

// Edita lo que no es el estado. Un campo ausente no cambia; `null` o vacío lo borra.
export function editApplicationDetails(
  application: Application,
  details: ApplicationDetails,
  now: string,
): Application {
  return parseApplication({
    ...application,
    ...(details.sourceUrl !== undefined ? { sourceUrl: details.sourceUrl } : {}),
    ...(details.notes !== undefined ? { notes: details.notes } : {}),
    ...(details.appliedAt !== undefined ? { appliedAt: details.appliedAt } : {}),
    ...(details.sentWith !== undefined ? { sentWith: details.sentWith } : {}),
    updatedAt: now,
  });
}
