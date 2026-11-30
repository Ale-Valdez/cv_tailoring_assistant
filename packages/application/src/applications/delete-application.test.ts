import { describe, expect, it } from "vitest";

import { deleteApplication } from "./delete-application.ts";
import {
  application,
  cv,
  exportOne,
  exportTwo,
  jobId,
  memoryApplications,
  memoryCvs,
  memoryFiles,
  memoryJobs,
  otherJobId,
  posting,
} from "./test-fakes.ts";

function world() {
  return {
    applications: memoryApplications([
      application(jobId, "2026-11-20T10:00:00.000Z"),
      application(otherJobId, "2026-11-21T10:00:00.000Z"),
    ]),
    jobPostings: memoryJobs([posting(jobId), posting(otherJobId)]),
    tailoredCvs: memoryCvs([
      cv(jobId, [
        { id: exportOne, version: 1 },
        { id: exportTwo, version: 2 },
      ]),
      cv(otherJobId, [{ id: exportOne, version: 1 }]),
    ]),
    files: memoryFiles([
      `exports/${jobId}/1.pdf`,
      `exports/${jobId}/2.pdf`,
      `exports/${otherJobId}/1.pdf`,
    ]),
  };
}

describe("deleteApplication", () => {
  it("borra la postulación, la propuesta, los PDF y la oferta, y deja lo demás", async () => {
    const deps = world();

    await deleteApplication(deps, jobId);

    expect(deps.jobPostings.rows.map((row) => row.id)).toEqual([otherJobId]);
    expect(deps.applications.rows.map((row) => row.jobPostingId)).toEqual([otherJobId]);
    expect(deps.tailoredCvs.rows.map((row) => row.jobPostingId)).toEqual([otherJobId]);
    expect([...deps.files.keys]).toEqual([`exports/${otherJobId}/1.pdf`]);
  });

  it("borra una oferta que no tiene propuesta ni postulación", async () => {
    const deps = { ...world(), applications: memoryApplications(), tailoredCvs: memoryCvs() };

    await deleteApplication(deps, jobId);

    expect(deps.jobPostings.rows.map((row) => row.id)).toEqual([otherJobId]);
  });

  it("deja la oferta para el final: si un borrado falla, se puede repetir", async () => {
    const deps = world();
    let failures = 1;
    const flaky = {
      ...deps,
      applications: {
        ...deps.applications,
        async delete(id: Parameters<typeof deps.applications.delete>[0]) {
          if (failures > 0) {
            failures -= 1;
            throw new Error("falla de la base");
          }
          await deps.applications.delete(id);
        },
      },
    };

    await expect(deleteApplication(flaky, jobId)).rejects.toThrow("falla de la base");
    expect(deps.jobPostings.rows.map((row) => row.id)).toContain(jobId);

    await deleteApplication(flaky, jobId);

    expect(deps.jobPostings.rows.map((row) => row.id)).toEqual([otherJobId]);
    expect(deps.applications.rows.map((row) => row.jobPostingId)).toEqual([otherJobId]);
  });

  it("responde job_not_found y no borra nada si la oferta no existe", async () => {
    const deps = world();

    await expect(deleteApplication(deps, "13131313-1313-4131-8131-131313131399")).rejects.toMatchObject({
      code: "job_not_found",
    });
    await expect(deleteApplication(deps, "no-es-un-id")).rejects.toMatchObject({ code: "job_not_found" });
    expect(deps.jobPostings.rows).toHaveLength(2);
    expect(deps.files.keys.size).toBe(3);
  });
});
