import type { Application, ApplicationId, JobPostingId } from "@cv-tailor/domain";

export interface ApplicationRepository {
  save(application: Application): Promise<void>;
  findById(id: ApplicationId): Promise<Application | null>;
  findByJobPostingId(jobPostingId: JobPostingId): Promise<Application | null>;
  list(): Promise<Application[]>;
  /** Borra la postulación. Si no existe, no hace nada. */
  delete(id: ApplicationId): Promise<void>;
}
