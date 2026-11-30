import { loadJobPosting } from "../analyze-job/match-job-posting.ts";
import type { ApplicationRepository } from "../ports/application-repository.ts";
import type { FileStorage } from "../ports/file-storage.ts";
import type { JobPostingRepository } from "../ports/job-posting-repository.ts";
import type { TailoredCvRepository } from "../ports/tailored-cv-repository.ts";

export interface DeleteApplicationDeps {
  applications: ApplicationRepository;
  jobPostings: JobPostingRepository;
  tailoredCvs: TailoredCvRepository;
  files: FileStorage;
}

// Elimina la postulación y todo lo que cuelga de su oferta (ADR-033): los PDF,
// la propuesta, la postulación y, al final, la oferta. Si la oferta quedara,
// reaparecería como `saved`. Es irreversible. El orden deja la oferta para el
// final: si algo falla a mitad, se puede repetir y termina el trabajo.
export async function deleteApplication(deps: DeleteApplicationDeps, jobPostingId: string): Promise<void> {
  const posting = await loadJobPosting(deps.jobPostings, jobPostingId);

  const proposals = (await deps.tailoredCvs.list()).filter((cv) => cv.jobPostingId === posting.id);
  for (const proposal of proposals) {
    for (const exported of proposal.exports) {
      await deps.files.delete(exported.storageKey);
    }
  }
  for (const proposal of proposals) {
    await deps.tailoredCvs.delete(proposal.id);
  }

  const application = await deps.applications.findByJobPostingId(posting.id);
  if (application !== null) {
    await deps.applications.delete(application.id);
  }
  await deps.jobPostings.delete(posting.id);
}
