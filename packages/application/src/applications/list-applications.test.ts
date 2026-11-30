import { describe, expect, it } from "vitest";

import { listApplications } from "./list-applications.ts";
import { application, cv, exportOne, jobId, memoryApplications, memoryCvs, memoryJobs, otherJobId, posting } from "./test-fakes.ts";

describe("listApplications", () => {
  it("une cada oferta con su postulación y su propuesta, las más nuevas primero", async () => {
    const older = application(jobId, "2026-11-01T10:00:00.000Z");
    const newer = application(otherJobId, "2026-11-20T10:00:00.000Z");
    const deps = {
      applications: memoryApplications([older, newer]),
      jobPostings: memoryJobs([posting(jobId), posting(otherJobId, { company: "Otra SA", title: null })]),
      tailoredCvs: memoryCvs([cv(jobId, [{ id: exportOne, version: 1 }])]),
    };

    const rows = await listApplications(deps);

    expect(rows.map((row) => row.id)).toEqual([newer.id, older.id]);
    expect(rows[0]).toMatchObject({ company: "Otra SA", title: null, cvStatus: "none", coverage: null, exports: [] });
    expect(rows[1]).toMatchObject({
      company: "Ejemplo SA",
      title: "Backend",
      status: "saved",
      cvStatus: "final",
      coverage: { covered: 0, partial: 0, gap: 1, total: 1 },
      exports: [{ id: exportOne, version: 1, language: "es" }],
    });
  });

  it("le da su postulación guardada a una oferta que no tiene, y la deja guardada", async () => {
    const applications = memoryApplications();
    const rows = await listApplications({
      applications,
      jobPostings: memoryJobs([posting(jobId)]),
      tailoredCvs: memoryCvs(),
      now: () => "2026-11-30T10:00:00.000Z",
    });

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ jobPostingId: jobId, status: "saved", createdAt: "2026-11-30T10:00:00.000Z" });
    expect(applications.rows).toHaveLength(1);

    const again = await listApplications({
      applications,
      jobPostings: memoryJobs([posting(jobId)]),
      tailoredCvs: memoryCvs(),
      now: () => "2027-01-01T10:00:00.000Z",
    });
    expect(again[0]?.id).toBe(rows[0]?.id);
    expect(applications.rows).toHaveLength(1);
  });

  it("no lista una postulación cuya oferta ya no está", async () => {
    const rows = await listApplications({
      applications: memoryApplications([application(otherJobId, "2026-11-20T10:00:00.000Z")]),
      jobPostings: memoryJobs([posting(jobId)]),
      tailoredCvs: memoryCvs(),
    });

    expect(rows.map((row) => row.jobPostingId)).toEqual([jobId]);
  });

  it("devuelve una lista vacía si no hay ofertas", async () => {
    expect(
      await listApplications({ applications: memoryApplications(), jobPostings: memoryJobs(), tailoredCvs: memoryCvs() }),
    ).toEqual([]);
  });
});
