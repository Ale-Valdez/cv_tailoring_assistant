import type { Application, ApplicationId, JobPosting, JobPostingId } from "@cv-tailor/domain";
import { describe, expect, it } from "vitest";

import { ApplicationError } from "../errors.ts";
import type { ApplicationRepository } from "../ports/application-repository.ts";
import type { ExtractedJobContent, JobAnalyzer } from "../ports/job-analyzer.ts";
import type { JobPostingRepository } from "../ports/job-posting-repository.ts";
import { analyzeJobPosting, MAX_JOB_TEXT_CHARS } from "./analyze-job-posting.ts";

function analyzerReturning(content: ExtractedJobContent): JobAnalyzer & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    async analyze(rawText) {
      calls.push(rawText);
      return content;
    },
  };
}

function memoryJobs(): JobPostingRepository & { rows: JobPosting[] } {
  const rows: JobPosting[] = [];
  return {
    rows,
    async save(posting) {
      const index = rows.findIndex((row) => row.id === posting.id);
      if (index === -1) {
        rows.push(posting);
        return;
      }
      rows[index] = posting;
    },
    async findById(id: JobPostingId) {
      return rows.find((row) => row.id === id) ?? null;
    },
    async findByContentHash(contentHash: string) {
      return rows.find((row) => row.contentHash === contentHash) ?? null;
    },
    async findLatest() {
      return rows.at(-1) ?? null;
    },
    async list() {
      return [...rows].reverse();
    },
    async delete(id: JobPostingId) {
      const index = rows.findIndex((row) => row.id === id);
      if (index !== -1) {
        rows.splice(index, 1);
      }
    },
  };
}

function memoryApplications(): ApplicationRepository & { rows: Application[] } {
  const rows: Application[] = [];
  return {
    rows,
    async save(application) {
      const index = rows.findIndex((row) => row.id === application.id);
      if (index === -1) {
        rows.push(application);
        return;
      }
      rows[index] = application;
    },
    async findById(id: ApplicationId) {
      return rows.find((row) => row.id === id) ?? null;
    },
    async findByJobPostingId(jobPostingId: JobPostingId) {
      return rows.find((row) => row.jobPostingId === jobPostingId) ?? null;
    },
    async list() {
      return [...rows];
    },
    async delete(id: ApplicationId) {
      const index = rows.findIndex((row) => row.id === id);
      if (index !== -1) {
        rows.splice(index, 1);
      }
    },
  };
}

function extractedJob(): ExtractedJobContent {
  return {
    title: " Backend ",
    company: "",
    language: "es",
    requirements: [
      { text: "  Mantener APIs en Postgres  ", kind: "technical", priority: "required" },
      { text: "Mantener APIs en Postgres", kind: "functional", priority: "preferred" },
      { text: "   ", kind: "technical", priority: "required" },
    ],
    keywords: [
      { canonical: "Postgres", aliases: ["Java"], frequency: 2, origin: "requisitos" },
      { canonical: "postgres", aliases: [], frequency: 1, origin: "título" },
    ],
  };
}

function applicationFailure(run: () => Promise<unknown>): Promise<ApplicationError> {
  return run().then(
    () => {
      throw new Error("Se esperaba un ApplicationError.");
    },
    (error: unknown) => {
      if (error instanceof ApplicationError) {
        return error;
      }
      throw error;
    },
  );
}

describe("analyzeJobPosting", () => {
  it("guarda la oferta normalizada y no vuelve a llamar al modelo si el texto se repite", async () => {
    const jobAnalyzer = analyzerReturning(extractedJob());
    const jobPostings = memoryJobs();

    const first = await analyzeJobPosting({ jobAnalyzer, jobPostings, applications: memoryApplications() }, "  Buscamos a alguien con Postgres.  ");
    const second = await analyzeJobPosting({ jobAnalyzer, jobPostings, applications: memoryApplications() }, "Buscamos a alguien con Postgres.");

    expect(jobAnalyzer.calls).toEqual(["Buscamos a alguien con Postgres."]);
    expect(second).toBe(first);
    expect(first.rawText).toBe("Buscamos a alguien con Postgres.");
    expect(first.title).toBe("Backend");
    expect(first.company).toBeNull();
    expect(first.requirements).toHaveLength(1);
    expect(first.requirements[0]?.text).toBe("Mantener APIs en Postgres");
    expect(first.keywords.map((keyword) => keyword.canonical)).toEqual(["PostgreSQL"]);
    expect(first.keywords[0]?.aliases).toEqual(["Postgres", "Postgre SQL"]);
    expect(first.keywords[0]?.frequency).toBe(3);
    expect(first.contentHash).toHaveLength(64);
  });

  // Fase 6.1 (ADR-033): toda oferta analizada tiene su postulación, en `saved`.
  it("crea la postulación guardada al analizar, una sola, y no la reemplaza si el texto se repite", async () => {
    const jobAnalyzer = analyzerReturning(extractedJob());
    const jobPostings = memoryJobs();
    const applications = memoryApplications();
    const now = () => "2026-11-30T10:00:00.000Z";
    const deps = { jobAnalyzer, jobPostings, applications, now };

    const posting = await analyzeJobPosting(deps, "Buscamos a alguien con Postgres.");
    const stored = applications.rows[0];
    await analyzeJobPosting({ ...deps, now: () => "2026-12-05T10:00:00.000Z" }, "Buscamos a alguien con Postgres.");

    expect(applications.rows).toHaveLength(1);
    expect(applications.rows[0]).toBe(stored);
    expect(stored).toMatchObject({
      jobPostingId: posting.id,
      status: "saved",
      statusHistory: [{ status: "saved", changedAt: "2026-11-30T10:00:00.000Z" }],
      sourceUrl: null,
      notes: null,
      appliedAt: null,
      sentWith: null,
    });
  });

  it("le da su postulación a una oferta que ya existía sin una", async () => {
    const jobAnalyzer = analyzerReturning(extractedJob());
    const jobPostings = memoryJobs();
    const first = await analyzeJobPosting(
      { jobAnalyzer, jobPostings, applications: memoryApplications() },
      "Buscamos a alguien con Postgres.",
    );
    const applications = memoryApplications();

    await analyzeJobPosting({ jobAnalyzer, jobPostings, applications }, "Buscamos a alguien con Postgres.");

    expect(jobAnalyzer.calls).toHaveLength(1);
    expect(applications.rows).toHaveLength(1);
    expect(applications.rows[0]).toMatchObject({ jobPostingId: first.id, status: "saved" });
  });

  it("no crea una postulación si el borrador de la oferta es inválido", async () => {
    const jobAnalyzer = analyzerReturning({
      ...extractedJob(),
      keywords: [{ canonical: "TypeScript", aliases: [], frequency: -1, origin: "requisitos" }],
    });
    const applications = memoryApplications();

    await applicationFailure(() => analyzeJobPosting({ jobAnalyzer, jobPostings: memoryJobs(), applications }, "Oferta"));

    expect(applications.rows).toHaveLength(0);
  });

  it("rechaza una oferta vacía o demasiado larga sin llamar al modelo", async () => {
    const jobAnalyzer = analyzerReturning(extractedJob());
    const jobPostings = memoryJobs();
    const empty = await applicationFailure(() => analyzeJobPosting({ jobAnalyzer, jobPostings, applications: memoryApplications() }, "   "));
    const tooLong = await applicationFailure(() =>
      analyzeJobPosting({ jobAnalyzer, jobPostings, applications: memoryApplications() }, "a".repeat(MAX_JOB_TEXT_CHARS + 1)),
    );

    expect(empty).toMatchObject({ code: "empty_job_text" });
    expect(tooLong.code).toBe("job_text_too_long");
    expect(tooLong.message).toBe(
      `La oferta supera el máximo de ${new Intl.NumberFormat("es-AR").format(MAX_JOB_TEXT_CHARS)} caracteres.`,
    );
    expect(jobAnalyzer.calls).toHaveLength(0);
  });

  // Fase 3 del plan de auditoría (ADR-027): el requisito cita la keyword por
  // su término, y se resuelve al id final aunque el término sea un alias de
  // diccionario distinto del canonical ya deduplicado («Postgres» -> «PostgreSQL»).
  it("resuelve keywordTerms a keywordIds, incluso por alias, y descarta un término que no está en keywords", async () => {
    const jobAnalyzer = analyzerReturning({
      title: "Backend",
      company: "Ejemplo",
      language: "es",
      requirements: [
        {
          text: "Mantener APIs en Postgres",
          kind: "technical",
          priority: "required",
          keywordTerms: ["Postgres", "SQS"],
        },
      ],
      keywords: [{ canonical: "PostgreSQL", aliases: ["Postgres"], frequency: 1, origin: "requisitos" }],
    });
    const jobPostings = memoryJobs();

    const posting = await analyzeJobPosting({ jobAnalyzer, jobPostings, applications: memoryApplications() }, "Buscamos a alguien con Postgres.");

    expect(posting.requirements[0]?.keywordIds).toEqual([posting.keywords[0]?.id]);
  });

  it("traduce un borrador inválido del analizador", async () => {
    const jobAnalyzer = analyzerReturning({
      ...extractedJob(),
      keywords: [{ canonical: "TypeScript", aliases: [], frequency: -1, origin: "requisitos" }],
    });
    const error = await applicationFailure(() => analyzeJobPosting({ jobAnalyzer, jobPostings: memoryJobs(), applications: memoryApplications() }, "Oferta"));

    expect(error.code).toBe("invalid_job");
    expect(error.message).toContain("frecuencia");
  });
});
