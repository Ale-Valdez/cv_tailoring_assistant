import { z } from "zod";

import { applicationIdSchema, exportIdSchema, jobPostingIdSchema } from "../ids.ts";
import { cvLanguageSchema } from "../profile/cv-language.ts";
import type { JobPosting } from "../job/job-posting.ts";
import type { TailoredCv } from "../tailoring/tailored-cv.ts";
import { applicationStatusSchema } from "./application-status.ts";
import type { Application } from "./application.ts";

const isoDate = z.iso.datetime();

// Estado de la propuesta de CV de la oferta (ADR-033): `none` es que todavía
// no hay propuesta; el resto es el estado del `TailoredCv`.
export const applicationCvStatusSchema = z.enum(["none", "draft", "in_review", "final"]);

export type ApplicationCvStatus = z.infer<typeof applicationCvStatusSchema>;

// Cobertura calculada con los `MatchResult` guardados en la propuesta, sin recalcular.
export const applicationCoverageSchema = z.strictObject({
  covered: z.int().min(0),
  partial: z.int().min(0),
  gap: z.int().min(0),
  total: z.int().min(0),
});

export type ApplicationCoverage = z.infer<typeof applicationCoverageSchema>;

// Un PDF exportado: sin la clave de almacenamiento, que no sale de la API.
export const applicationExportSchema = z.strictObject({
  id: exportIdSchema,
  version: z.int().min(1),
  language: cvLanguageSchema,
  createdAt: isoDate,
});

export type ApplicationExport = z.infer<typeof applicationExportSchema>;

// Una fila del listado de postulaciones (ADR-033).
export const applicationSummarySchema = z.strictObject({
  id: applicationIdSchema,
  jobPostingId: jobPostingIdSchema,
  company: z.string().nullable(),
  title: z.string().nullable(),
  status: applicationStatusSchema,
  sourceUrl: z.string().nullable(),
  createdAt: isoDate,
  appliedAt: isoDate.nullable(),
  updatedAt: isoDate,
  cvStatus: applicationCvStatusSchema,
  coverage: applicationCoverageSchema.nullable(),
  exports: z.array(applicationExportSchema),
});

export type ApplicationSummary = z.infer<typeof applicationSummarySchema>;

export function summarizeApplication(
  application: Application,
  posting: JobPosting,
  tailoredCv: TailoredCv | null,
): ApplicationSummary {
  return {
    id: application.id,
    jobPostingId: application.jobPostingId,
    company: posting.company,
    title: posting.title,
    status: application.status,
    sourceUrl: application.sourceUrl,
    createdAt: application.createdAt,
    appliedAt: application.appliedAt,
    updatedAt: application.updatedAt,
    cvStatus: tailoredCv === null ? "none" : tailoredCv.status,
    coverage: tailoredCv === null ? null : coverageOf(tailoredCv),
    exports:
      tailoredCv === null
        ? []
        : [...tailoredCv.exports]
            .sort((a, b) => a.version - b.version)
            .map((item) => ({
              id: item.id,
              version: item.version,
              language: item.language,
              createdAt: item.createdAt,
            })),
  };
}

function coverageOf(tailoredCv: TailoredCv): ApplicationCoverage {
  let covered = 0;
  let partial = 0;
  let gap = 0;
  for (const match of tailoredCv.matchResults) {
    if (match.status === "covered") {
      covered += 1;
    } else if (match.status === "partial") {
      partial += 1;
    } else {
      gap += 1;
    }
  }
  return { covered, partial, gap, total: tailoredCv.matchResults.length };
}
