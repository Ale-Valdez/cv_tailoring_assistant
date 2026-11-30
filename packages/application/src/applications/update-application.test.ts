import { describe, expect, it } from "vitest";

import { ApplicationError } from "../errors.ts";
import { updateApplication } from "./update-application.ts";
import {
  application,
  cv,
  exportOne,
  exportTwo,
  jobId,
  memoryApplications,
  memoryCvs,
  memoryJobs,
  otherJobId,
  posting,
} from "./test-fakes.ts";

const created = "2026-11-20T10:00:00.000Z";
const now = "2026-12-02T09:30:00.000Z";

function deps(options: { cvs?: ReturnType<typeof cv>[]; withApplication?: boolean } = {}) {
  const applications = memoryApplications(options.withApplication === false ? [] : [application(jobId, created)]);
  return {
    applications,
    jobPostings: memoryJobs([posting(jobId)]),
    tailoredCvs: memoryCvs(options.cvs ?? []),
    now: () => now,
  };
}

async function failure(run: () => Promise<unknown>): Promise<ApplicationError> {
  try {
    await run();
  } catch (error) {
    if (error instanceof ApplicationError) {
      return error;
    }
    throw error;
  }
  throw new Error("Se esperaba un ApplicationError.");
}

describe("updateApplication", () => {
  it("cambia el estado, suma al historial y guarda", async () => {
    const box = deps();

    const updated = await updateApplication(box, jobId, { status: "interview" });

    expect(updated.status).toBe("interview");
    expect(updated.statusHistory.map((change) => change.status)).toEqual(["saved", "interview"]);
    expect(updated.updatedAt).toBe(now);
    expect(box.applications.rows).toEqual([updated]);
  });

  it("al pasar a applied toma la fecha de postulación", async () => {
    const updated = await updateApplication(deps(), jobId, { status: "applied" });

    expect(updated.appliedAt).toBe(now);
  });

  it("guarda link, notas y una fecha AAAA-MM-DD a mediodía UTC, y la puede corregir", async () => {
    const box = deps();

    const first = await updateApplication(box, jobId, {
      sourceUrl: " https://empleos.example.com/42 ",
      notes: "Llamar el lunes",
      appliedAt: "2026-11-25",
    });
    expect(first).toMatchObject({
      sourceUrl: "https://empleos.example.com/42",
      notes: "Llamar el lunes",
      appliedAt: "2026-11-25T12:00:00.000Z",
      status: "saved",
    });

    const second = await updateApplication(box, jobId, { appliedAt: "2026-11-26T08:00:00.000Z" });
    expect(second.appliedAt).toBe("2026-11-26T08:00:00.000Z");
    expect(second.sourceUrl).toBe("https://empleos.example.com/42");
  });

  it("un campo ausente no cambia y null o vacío lo borra", async () => {
    const box = deps();
    await updateApplication(box, jobId, { sourceUrl: "https://example.com/a", notes: "Algo", appliedAt: "2026-11-25" });

    const cleared = await updateApplication(box, jobId, { notes: "  ", sourceUrl: null, appliedAt: "" });

    expect(cleared).toMatchObject({ notes: null, sourceUrl: null, appliedAt: null });
  });

  it("no guarda nada si no hay cambios", async () => {
    const box = deps();
    const before = box.applications.rows[0];

    const same = await updateApplication(box, jobId, {});
    const sameStatus = await updateApplication(box, jobId, { status: "saved" });

    expect(same).toBe(before);
    expect(sameStatus).toBe(before);
    expect(box.applications.rows[0]).toBe(before);
  });

  it("crea la postulación de una oferta anterior a las postulaciones antes de editarla", async () => {
    const box = deps({ withApplication: false });

    const updated = await updateApplication(box, jobId, { notes: "Nota" });

    expect(updated).toMatchObject({ status: "saved", notes: "Nota" });
    expect(box.applications.rows).toHaveLength(1);
  });

  describe("qué se envió", () => {
    const exports = [
      { id: exportOne, version: 1 },
      { id: exportTwo, version: 2 },
    ];

    it("al pasar a applied registra por defecto la última versión de PDF", async () => {
      const updated = await updateApplication(deps({ cvs: [cv(jobId, exports)] }), jobId, { status: "applied" });

      expect(updated.sentWith).toEqual({ exportId: exportTwo, coverLetter: null });
    });

    it("al pasar a applied sin PDF no registra nada", async () => {
      const updated = await updateApplication(deps({ cvs: [cv(jobId)] }), jobId, { status: "applied" });

      expect(updated.sentWith).toBeNull();
    });

    it("al pasar a applied con una versión elegida usa esa", async () => {
      const updated = await updateApplication(deps({ cvs: [cv(jobId, exports)] }), jobId, {
        status: "applied",
        sentWith: { exportId: exportOne },
      });

      expect(updated.sentWith).toEqual({ exportId: exportOne, coverLetter: null });
    });

    it("no pisa lo que ya se registró al volver a applied", async () => {
      const box = deps({ cvs: [cv(jobId, exports)] });
      await updateApplication(box, jobId, { status: "applied", sentWith: { exportId: exportOne } });
      await updateApplication(box, jobId, { status: "no_response" });

      const again = await updateApplication(box, jobId, { status: "applied" });

      expect(again.sentWith).toEqual({ exportId: exportOne, coverLetter: null });
    });

    it("se puede elegir o quitar la versión sin cambiar el estado", async () => {
      const box = deps({ cvs: [cv(jobId, exports)] });

      const chosen = await updateApplication(box, jobId, { sentWith: { exportId: exportTwo } });
      expect(chosen.sentWith).toEqual({ exportId: exportTwo, coverLetter: null });
      expect(chosen.status).toBe("saved");

      const removed = await updateApplication(box, jobId, { sentWith: null });
      expect(removed.sentWith).toBeNull();
    });

    it("rechaza una versión que no es de esa oferta", async () => {
      const box = deps({ cvs: [cv(jobId, exports), cv(otherJobId, [{ id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee", version: 1 }])] });

      const other = await failure(() =>
        updateApplication(box, jobId, { sentWith: { exportId: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee" } }),
      );
      const garbage = await failure(() => updateApplication(box, jobId, { sentWith: { exportId: "xx" } }));
      const noCv = await failure(() => updateApplication(deps(), jobId, { sentWith: { exportId: exportOne } }));

      for (const error of [other, garbage, noCv]) {
        expect(error).toMatchObject({ code: "invalid_application", message: "No hay un PDF con esa versión para esta oferta." });
      }
      expect(box.applications.rows[0]?.sentWith).toBeNull();
    });
  });

  describe("validación", () => {
    it("rechaza un link que no es http ni https con un mensaje legible, y no guarda", async () => {
      const box = deps();

      const error = await failure(() => updateApplication(box, jobId, { sourceUrl: "javascript:alert(1)" }));

      expect(error.code).toBe("invalid_application");
      expect(error.message).toBe("El link de la oferta tiene que ser una URL http o https.");
      expect(box.applications.rows[0]?.sourceUrl).toBeNull();
    });

    it("rechaza notas demasiado largas, una fecha inventada y una fecha que no es ISO", async () => {
      const box = deps();

      expect((await failure(() => updateApplication(box, jobId, { notes: "a".repeat(10_001) }))).code).toBe("invalid_application");
      const impossible = await failure(() => updateApplication(box, jobId, { appliedAt: "2026-02-31" }));
      expect(impossible.message).toBe("La fecha de postulación no es válida.");
      expect((await failure(() => updateApplication(box, jobId, { appliedAt: "ayer" }))).code).toBe("invalid_application");
    });

    it("un cambio inválido no deja guardado el estado que sí era válido", async () => {
      const box = deps();

      await failure(() => updateApplication(box, jobId, { status: "applied", sourceUrl: "ftp://x.com" }));

      expect(box.applications.rows[0]?.status).toBe("saved");
    });

    it("responde job_not_found si la oferta no existe", async () => {
      const error = await failure(() => updateApplication(deps(), otherJobId, { status: "applied" }));

      expect(error.code).toBe("job_not_found");
    });
  });
});
