import type { JobPosting, JobPostingId } from "@cv-tailor/domain";

export interface JobPostingRepository {
  save(posting: JobPosting): Promise<void>;
  findById(id: JobPostingId): Promise<JobPosting | null>;
  findByContentHash(contentHash: string): Promise<JobPosting | null>;
  findLatest(): Promise<JobPosting | null>;
  /** Todas las ofertas, de la más reciente a la más vieja. */
  list(): Promise<JobPosting[]>;
  /** Borra la oferta. Si no existe, no hace nada. */
  delete(id: JobPostingId): Promise<void>;
}
