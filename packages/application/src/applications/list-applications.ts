import { summarizeApplication, type ApplicationSummary, type TailoredCv } from "@cv-tailor/domain";

import type { ApplicationRepository } from "../ports/application-repository.ts";
import type { JobPostingRepository } from "../ports/job-posting-repository.ts";
import type { TailoredCvRepository } from "../ports/tailored-cv-repository.ts";
import { ensureApplication } from "./ensure-application.ts";

export interface ListApplicationsDeps {
  applications: ApplicationRepository;
  jobPostings: JobPostingRepository;
  tailoredCvs: TailoredCvRepository;
  now?: () => string;
}

// Arma el listado (ADR-033) leyendo todo y uniendo en memoria: un solo usuario
// y pocas filas. Una oferta sin postulación (anterior a esta función) recibe la
// suya, en `saved`. Una postulación sin oferta no se lista. Las más nuevas primero.
export async function listApplications(deps: ListApplicationsDeps): Promise<ApplicationSummary[]> {
  const [postings, stored, tailoredCvs] = await Promise.all([
    deps.jobPostings.list(),
    deps.applications.list(),
    deps.tailoredCvs.list(),
  ]);

  const applicationByJob = new Map(stored.map((application) => [application.jobPostingId, application]));
  // `list()` devuelve la más reciente primero: de cada oferta, la primera propuesta.
  const cvByJob = new Map<string, TailoredCv>();
  for (const cv of tailoredCvs) {
    if (!cvByJob.has(cv.jobPostingId)) {
      cvByJob.set(cv.jobPostingId, cv);
    }
  }

  const summaries: ApplicationSummary[] = [];
  for (const posting of postings) {
    const application = applicationByJob.get(posting.id) ?? (await ensureApplication(deps, posting.id));
    summaries.push(summarizeApplication(application, posting, cvByJob.get(posting.id) ?? null));
  }
  return summaries.sort(
    (a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id),
  );
}
