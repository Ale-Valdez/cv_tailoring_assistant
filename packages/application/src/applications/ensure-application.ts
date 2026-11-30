import { createApplication, createApplicationId, type Application, type JobPostingId } from "@cv-tailor/domain";

import type { ApplicationRepository } from "../ports/application-repository.ts";

export interface EnsureApplicationDeps {
  applications: ApplicationRepository;
  now?: () => string;
}

// Toda oferta tiene una postulación (ADR-033). Se crea sola al analizar, y una
// oferta que ya existía sin postulación la recibe acá, con estado `saved`, la
// primera vez que se pide. No hace falta migrar datos.
export async function ensureApplication(
  deps: EnsureApplicationDeps,
  jobPostingId: JobPostingId,
): Promise<Application> {
  const existing = await deps.applications.findByJobPostingId(jobPostingId);
  if (existing !== null) {
    return existing;
  }
  const now = (deps.now ?? (() => new Date().toISOString()))();
  const application = createApplication({ id: createApplicationId(), jobPostingId, now });
  await deps.applications.save(application);
  return application;
}
