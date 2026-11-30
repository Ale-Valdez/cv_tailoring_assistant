// Dobles en memoria para los tests de las postulaciones. No forma parte de la API del paquete.
import {
  applicationIdSchema,
  confirmProfile,
  createApplication,
  jobPostingIdSchema,
  parseJobPosting,
  parseProfile,
  parseTailoredCv,
  type Application,
  type JobPosting,
  type TailoredCv,
} from "@cv-tailor/domain";

import type { ApplicationRepository } from "../ports/application-repository.ts";
import type { FileStorage } from "../ports/file-storage.ts";
import type { JobPostingRepository } from "../ports/job-posting-repository.ts";
import type { TailoredCvRepository } from "../ports/tailored-cv-repository.ts";

export const profileId = "11111111-1111-4111-8111-111111111111";
export const jobId = jobPostingIdSchema.parse("12121212-1212-4121-8121-121212121212");
export const otherJobId = jobPostingIdSchema.parse("13131313-1313-4131-8131-131313131313");
export const exportOne = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
export const exportTwo = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

export function posting(id: string = jobId, overrides: Record<string, unknown> = {}): JobPosting {
  return parseJobPosting({
    id,
    rawText: `Buscamos TypeScript (${id}).`,
    title: "Backend",
    company: "Ejemplo SA",
    language: "es",
    contentHash: `hash-${id}`,
    requirements: [],
    keywords: [],
    ...overrides,
  });
}

export function application(jobPostingId: string, now: string, id?: string): Application {
  return createApplication({
    id: applicationIdSchema.parse(id ?? `2${jobPostingId.slice(1)}`),
    jobPostingId: jobPostingIdSchema.parse(jobPostingId),
    now,
  });
}

export function cv(jobPostingId: string, exports: Array<{ id: string; version: number }> = []): TailoredCv {
  const profile = confirmProfile(
    parseProfile({
      id: profileId,
      status: "needs_review",
      contact: { name: "Ada Lovelace", email: null, phone: null, location: null, links: [] },
      summary: null,
      language: "es",
      experiences: [],
      education: [],
      skills: [],
      projects: [],
    }),
  );
  return parseTailoredCv({
    id: `ab${jobPostingId.slice(2)}`,
    profileId,
    jobPostingId,
    status: "final",
    snapshot: profile,
    suggestions: [],
    matchResults: [
      {
        id: "b1b1b1b1-b1b1-4b1b-8b1b-b1b1b1b1b1b1",
        requirementId: "13131313-1313-4131-8131-131313131314",
        status: "gap",
        evidenceBulletIds: [],
        note: null,
      },
    ],
    translations: [],
    exports: exports.map((item) => ({
      id: item.id,
      createdAt: "2026-12-01T09:00:00.000Z",
      version: item.version,
      language: "es",
      storageKey: `exports/${jobPostingId}/${item.version}.pdf`,
    })),
  });
}

export function memoryApplications(initial: Application[] = []): ApplicationRepository & { rows: Application[] } {
  const rows = [...initial];
  return {
    rows,
    async save(value) {
      const index = rows.findIndex((row) => row.id === value.id);
      if (index === -1) {
        rows.push(value);
        return;
      }
      rows[index] = value;
    },
    async findById(id) {
      return rows.find((row) => row.id === id) ?? null;
    },
    async findByJobPostingId(jobPostingId) {
      return rows.find((row) => row.jobPostingId === jobPostingId) ?? null;
    },
    async list() {
      return [...rows];
    },
    async delete(id) {
      const index = rows.findIndex((row) => row.id === id);
      if (index !== -1) {
        rows.splice(index, 1);
      }
    },
  };
}

export function memoryJobs(initial: JobPosting[] = []): JobPostingRepository & { rows: JobPosting[] } {
  const rows = [...initial];
  return {
    rows,
    async save(value) {
      const index = rows.findIndex((row) => row.id === value.id);
      if (index === -1) {
        rows.push(value);
        return;
      }
      rows[index] = value;
    },
    async findById(id) {
      return rows.find((row) => row.id === id) ?? null;
    },
    async findByContentHash(contentHash) {
      return rows.find((row) => row.contentHash === contentHash) ?? null;
    },
    async findLatest() {
      return rows.at(-1) ?? null;
    },
    async list() {
      return [...rows].reverse();
    },
    async delete(id) {
      const index = rows.findIndex((row) => row.id === id);
      if (index !== -1) {
        rows.splice(index, 1);
      }
    },
  };
}

export function memoryCvs(initial: TailoredCv[] = []): TailoredCvRepository & { rows: TailoredCv[] } {
  const rows = [...initial];
  return {
    rows,
    async save(value) {
      const index = rows.findIndex((row) => row.id === value.id);
      if (index === -1) {
        rows.push(value);
        return;
      }
      rows[index] = value;
    },
    async findById(id) {
      return rows.find((row) => row.id === id) ?? null;
    },
    async findByProfileAndJob(profile, jobPostingId) {
      return rows.find((row) => row.profileId === profile && row.jobPostingId === jobPostingId) ?? null;
    },
    async list() {
      return [...rows].reverse();
    },
    async delete(id) {
      const index = rows.findIndex((row) => row.id === id);
      if (index !== -1) {
        rows.splice(index, 1);
      }
    },
  };
}

export function memoryFiles(initial: string[] = []): FileStorage & { keys: Set<string> } {
  const keys = new Set(initial);
  return {
    keys,
    async put(key) {
      keys.add(key);
    },
    async get(key) {
      return keys.has(key) ? Uint8Array.from([1]) : null;
    },
    async delete(key) {
      keys.delete(key);
    },
  };
}
