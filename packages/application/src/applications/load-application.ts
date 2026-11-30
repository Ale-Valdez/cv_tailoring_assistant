import type { Application } from "@cv-tailor/domain";

import { loadJobPosting } from "../analyze-job/match-job-posting.ts";
import type { ApplicationRepository } from "../ports/application-repository.ts";
import type { JobPostingRepository } from "../ports/job-posting-repository.ts";
import { ensureApplication } from "./ensure-application.ts";

export interface LoadApplicationDeps {
  applications: ApplicationRepository;
  jobPostings: JobPostingRepository;
  now?: () => string;
}

// La postulación de una oferta. Si la oferta no existe, `job_not_found`. Si la
// oferta es anterior a las postulaciones, se crea la suya en `saved` (ADR-033).
export async function loadApplication(deps: LoadApplicationDeps, jobPostingId: string): Promise<Application> {
  const posting = await loadJobPosting(deps.jobPostings, jobPostingId);
  return ensureApplication(deps, posting.id);
}
