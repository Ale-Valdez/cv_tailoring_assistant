import { describe, expect, it } from "vitest";

import { loadApplication } from "./load-application.ts";
import { application, jobId, memoryApplications, memoryJobs, otherJobId, posting } from "./test-fakes.ts";

describe("loadApplication", () => {
  it("devuelve la postulación de la oferta", async () => {
    const stored = application(jobId, "2026-11-20T10:00:00.000Z");

    const loaded = await loadApplication(
      { applications: memoryApplications([stored]), jobPostings: memoryJobs([posting(jobId)]) },
      jobId,
    );

    expect(loaded).toBe(stored);
  });

  it("crea la postulación guardada de una oferta anterior a las postulaciones", async () => {
    const applications = memoryApplications();

    const loaded = await loadApplication(
      { applications, jobPostings: memoryJobs([posting(jobId)]), now: () => "2026-11-30T10:00:00.000Z" },
      jobId,
    );

    expect(loaded).toMatchObject({ jobPostingId: jobId, status: "saved" });
    expect(applications.rows).toEqual([loaded]);
  });

  it("responde job_not_found si la oferta no existe o el id no es válido", async () => {
    const deps = { applications: memoryApplications(), jobPostings: memoryJobs([posting(jobId)]) };

    await expect(loadApplication(deps, otherJobId)).rejects.toMatchObject({ code: "job_not_found" });
    await expect(loadApplication(deps, "no-es-un-id")).rejects.toMatchObject({ code: "job_not_found" });
    expect(deps.applications.rows).toHaveLength(0);
  });
});
