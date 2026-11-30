import {
  changeApplicationStatus,
  DomainError,
  editApplicationDetails,
  exportIdSchema,
  type Application,
  type ApplicationDetails,
  type ApplicationStatus,
  type TailoredCv,
} from "@cv-tailor/domain";

import { loadJobPosting } from "../analyze-job/match-job-posting.ts";
import { ApplicationError } from "../errors.ts";
import type { ApplicationRepository } from "../ports/application-repository.ts";
import type { JobPostingRepository } from "../ports/job-posting-repository.ts";
import type { TailoredCvRepository } from "../ports/tailored-cv-repository.ts";
import { ensureApplication } from "./ensure-application.ts";

export interface UpdateApplicationDeps {
  applications: ApplicationRepository;
  jobPostings: JobPostingRepository;
  tailoredCvs: TailoredCvRepository;
  now?: () => string;
}

// Un campo ausente no cambia. `null` o vacío borra el link, las notas, la fecha
// de postulación o qué se envió.
export interface UpdateApplicationInput {
  status?: ApplicationStatus | undefined;
  sourceUrl?: string | null | undefined;
  notes?: string | null | undefined;
  /** Fecha ISO o `AAAA-MM-DD`; esta última se guarda a mediodía UTC. */
  appliedAt?: string | null | undefined;
  /** La versión de PDF que se envió. La carta se suma con la Fase 7 (ADR-034). */
  sentWith?: { exportId: string } | null | undefined;
}

const EXPORT_NOT_FOUND = "No hay un PDF con esa versión para esta oferta.";

export async function updateApplication(
  deps: UpdateApplicationDeps,
  jobPostingId: string,
  input: UpdateApplicationInput,
): Promise<Application> {
  const posting = await loadJobPosting(deps.jobPostings, jobPostingId);
  const current = await ensureApplication(deps, posting.id);
  const now = (deps.now ?? (() => new Date().toISOString()))();

  try {
    let next = current;
    if (input.status !== undefined) {
      next = changeApplicationStatus(next, input.status, now);
    }

    const details: ApplicationDetails = {};
    if (input.sourceUrl !== undefined) {
      details.sourceUrl = input.sourceUrl;
    }
    if (input.notes !== undefined) {
      details.notes = input.notes;
    }
    if (input.appliedAt !== undefined) {
      details.appliedAt = toInstant(input.appliedAt);
    }

    const becameApplied = current.status !== "applied" && next.status === "applied";
    if (input.sentWith !== undefined || (becameApplied && next.sentWith === null)) {
      const cv = await latestTailoredCv(deps.tailoredCvs, posting.id);
      if (input.sentWith === null) {
        details.sentWith = null;
      } else if (input.sentWith !== undefined) {
        details.sentWith = { exportId: requireExport(cv, input.sentWith.exportId), coverLetter: null };
      } else {
        // Al marcar «postulada», por defecto se registra la última versión de PDF, si hay.
        const last = cv === null ? undefined : [...cv.exports].sort((a, b) => b.version - a.version)[0];
        if (last !== undefined) {
          details.sentWith = { exportId: last.id, coverLetter: null };
        }
      }
    }

    if (Object.keys(details).length > 0) {
      next = editApplicationDetails(next, details, now);
    }
    if (next !== current) {
      await deps.applications.save(next);
    }
    return next;
  } catch (error) {
    if (error instanceof DomainError) {
      throw new ApplicationError("invalid_application", readableMessage(error.message), error);
    }
    throw error;
  }
}

async function latestTailoredCv(tailoredCvs: TailoredCvRepository, jobPostingId: string): Promise<TailoredCv | null> {
  const all = await tailoredCvs.list();
  return all.find((cv) => cv.jobPostingId === jobPostingId) ?? null;
}

function requireExport(cv: TailoredCv | null, exportId: string) {
  const parsed = exportIdSchema.safeParse(exportId);
  const found = parsed.success ? cv?.exports.find((item) => item.id === parsed.data) : undefined;
  if (found === undefined) {
    throw new ApplicationError("invalid_application", EXPORT_NOT_FOUND);
  }
  return found.id;
}

// `AAAA-MM-DD` es lo que da un campo de fecha. Se guarda a mediodía UTC para que
// el día no cambie en ningún huso razonable. Lo demás lo valida el dominio.
function toInstant(value: string | null): string | null {
  if (value === null) {
    return null;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const instant = `${trimmed}T12:00:00.000Z`;
    const parsed = new Date(instant);
    if (Number.isNaN(parsed.getTime()) || parsed.toISOString() !== instant) {
      throw new ApplicationError("invalid_application", "La fecha de postulación no es válida.");
    }
    return instant;
  }
  return trimmed;
}

// El dominio nombra el campo («sourceUrl: …»). Para la pantalla alcanza el texto.
function readableMessage(message: string): string {
  return message
    .split("; ")
    .map((part) => part.replace(/^[A-Za-z][\w.]*: /, ""))
    .join(" ");
}
