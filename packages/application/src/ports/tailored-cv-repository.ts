import type { JobPostingId, ProfileId, TailoredCv, TailoredCvId } from "@cv-tailor/domain";

export interface TailoredCvRepository {
  save(cv: TailoredCv): Promise<void>;
  findById(id: TailoredCvId): Promise<TailoredCv | null>;
  findByProfileAndJob(profileId: ProfileId, jobPostingId: JobPostingId): Promise<TailoredCv | null>;
  /** Todas las propuestas, de la más reciente a la más vieja. */
  list(): Promise<TailoredCv[]>;
  /** Borra la propuesta. Si no existe, no hace nada. */
  delete(id: TailoredCvId): Promise<void>;
}
