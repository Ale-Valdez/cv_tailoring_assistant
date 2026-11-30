import { ApplicationError, type ApplicationRepository } from "@cv-tailor/application";
import {
  DomainError,
  parseApplication,
  type Application,
  type ApplicationId,
  type JobPostingId,
} from "@cv-tailor/domain";

export interface ApplicationRecordStore {
  save(record: {
    id: string;
    jobPostingId: string;
    status: string;
    appliedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
    document: unknown;
  }): Promise<void>;
  findById(id: string): Promise<{ document: unknown } | null>;
  findByJobPostingId(jobPostingId: string): Promise<{ document: unknown } | null>;
  list(): Promise<Array<{ document: unknown }>>;
  delete(id: string): Promise<void>;
}

export function createApplicationRepository(store: ApplicationRecordStore): ApplicationRepository {
  return {
    async save(application: Application) {
      // Se valida al escribir (ADR-033): el documento y las columnas salen del mismo agregado.
      const valid = parseApplication(application);
      await store.save({
        id: valid.id,
        jobPostingId: valid.jobPostingId,
        status: valid.status,
        appliedAt: valid.appliedAt === null ? null : new Date(valid.appliedAt),
        createdAt: new Date(valid.createdAt),
        updatedAt: new Date(valid.updatedAt),
        document: JSON.parse(JSON.stringify(valid)) as unknown,
      });
    },
    async findById(id: ApplicationId) {
      const row = await store.findById(id);
      return row === null ? null : readApplication(row.document);
    },
    async findByJobPostingId(jobPostingId: JobPostingId) {
      const row = await store.findByJobPostingId(jobPostingId);
      return row === null ? null : readApplication(row.document);
    },
    async list() {
      const rows = await store.list();
      return rows.map((row) => readApplication(row.document));
    },
    async delete(id: ApplicationId) {
      await store.delete(id);
    },
  };
}

function readApplication(document: unknown): Application {
  try {
    return parseApplication(document);
  } catch (error) {
    if (error instanceof DomainError) {
      throw new ApplicationError("invalid_application", "La postulación guardada no se puede leer.", error);
    }
    throw error;
  }
}
