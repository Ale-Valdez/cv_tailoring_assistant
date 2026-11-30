import { createApplication, createApplicationId, jobPostingIdSchema, type Application } from "@cv-tailor/domain";
import { describe, expect, it } from "vitest";

import type { ApplicationRepository } from "../ports/application-repository.ts";
import { ensureApplication } from "./ensure-application.ts";

const jobId = jobPostingIdSchema.parse("12121212-1212-4121-8121-121212121212");

function memoryApplications(initial: Application[] = []): ApplicationRepository & { rows: Application[] } {
  const rows = [...initial];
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

describe("ensureApplication", () => {
  it("crea y guarda una postulación guardada si la oferta no tiene", async () => {
    const applications = memoryApplications();

    const application = await ensureApplication({ applications, now: () => "2026-11-30T10:00:00.000Z" }, jobId);

    expect(application).toMatchObject({
      jobPostingId: jobId,
      status: "saved",
      createdAt: "2026-11-30T10:00:00.000Z",
      updatedAt: "2026-11-30T10:00:00.000Z",
    });
    expect(applications.rows).toEqual([application]);
  });

  it("devuelve la existente sin tocarla", async () => {
    const existing = createApplication({
      id: createApplicationId(),
      jobPostingId: jobId,
      now: "2026-11-01T08:00:00.000Z",
    });
    const applications = memoryApplications([existing]);

    const application = await ensureApplication({ applications, now: () => "2026-11-30T10:00:00.000Z" }, jobId);

    expect(application).toBe(existing);
    expect(applications.rows).toEqual([existing]);
  });

  it("usa la hora actual si no se le pasa un reloj", async () => {
    const before = Date.now();
    const application = await ensureApplication({ applications: memoryApplications() }, jobId);

    expect(Date.parse(application.createdAt)).toBeGreaterThanOrEqual(before);
  });
});
