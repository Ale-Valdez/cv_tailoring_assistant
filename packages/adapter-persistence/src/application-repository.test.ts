import { ApplicationError } from "@cv-tailor/application";
import {
  applicationIdSchema,
  changeApplicationStatus,
  createApplication,
  editApplicationDetails,
  jobPostingIdSchema,
} from "@cv-tailor/domain";
import { describe, expect, it } from "vitest";

import { createApplicationRepository, type ApplicationRecordStore } from "./application-repository.ts";

type Row = {
  id: string;
  jobPostingId: string;
  status: string;
  appliedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  document: unknown;
};

const first = createApplication({
  id: applicationIdSchema.parse("21212121-2121-4121-8121-212121212121"),
  jobPostingId: jobPostingIdSchema.parse("12121212-1212-4121-8121-121212121212"),
  now: "2026-11-30T10:00:00.000Z",
});

const second = createApplication({
  id: applicationIdSchema.parse("22222222-2222-4222-8222-222222222222"),
  jobPostingId: jobPostingIdSchema.parse("13131313-1313-4131-8131-131313131313"),
  now: "2026-12-01T10:00:00.000Z",
});

function memoryStore(): ApplicationRecordStore & { rows: Row[] } {
  const rows: Row[] = [];
  return {
    rows,
    async save(record) {
      const index = rows.findIndex((row) => row.id === record.id);
      if (index === -1) {
        rows.push(record);
        return;
      }
      rows[index] = record;
    },
    async findById(id) {
      const row = rows.find((item) => item.id === id);
      return row === undefined ? null : { document: row.document };
    },
    async findByJobPostingId(jobPostingId) {
      const row = rows.find((item) => item.jobPostingId === jobPostingId);
      return row === undefined ? null : { document: row.document };
    },
    async list() {
      return rows.map((row) => ({ document: row.document }));
    },
    async delete(id) {
      const index = rows.findIndex((row) => row.id === id);
      if (index !== -1) {
        rows.splice(index, 1);
      }
    },
  };
}

describe("createApplicationRepository", () => {
  it("guarda la postulación y la recupera por id y por oferta", async () => {
    const store = memoryStore();
    const applications = createApplicationRepository(store);
    await applications.save(first);
    await applications.save(second);

    expect(await applications.findById(first.id)).toEqual(first);
    expect(await applications.findByJobPostingId(second.jobPostingId)).toEqual(second);
    expect(await applications.findById(applicationIdSchema.parse("23232323-2323-4232-8232-232323232323"))).toBeNull();
    expect(await applications.list()).toEqual([first, second]);
  });

  it("guarda las columnas consultables a partir del agregado", async () => {
    const store = memoryStore();
    const applications = createApplicationRepository(store);
    const applied = changeApplicationStatus(first, "applied", "2026-12-02T09:30:00.000Z");

    await applications.save(first);
    await applications.save(applied);

    expect(store.rows).toHaveLength(1);
    expect(store.rows[0]).toMatchObject({
      id: first.id,
      jobPostingId: first.jobPostingId,
      status: "applied",
      appliedAt: new Date("2026-12-02T09:30:00.000Z"),
      createdAt: new Date("2026-11-30T10:00:00.000Z"),
      updatedAt: new Date("2026-12-02T09:30:00.000Z"),
    });
    expect(await applications.findById(first.id)).toEqual(applied);
  });

  it("deja appliedAt en null si todavía no se postuló", async () => {
    const store = memoryStore();
    await createApplicationRepository(store).save(first);

    expect(store.rows[0]?.appliedAt).toBeNull();
  });

  it("conserva link, notas y qué se envió", async () => {
    const applications = createApplicationRepository(memoryStore());
    const edited = editApplicationDetails(
      first,
      {
        sourceUrl: "https://empleos.example.com/42",
        notes: "Llamar el lunes.",
        sentWith: { exportId: "31313131-3131-4131-8131-313131313131" as never, coverLetter: "Hola." },
      },
      "2026-12-03T10:00:00.000Z",
    );

    await applications.save(edited);

    expect(await applications.findById(first.id)).toEqual(edited);
  });

  it("no guarda un agregado que el dominio no acepta", async () => {
    const store = memoryStore();
    const applications = createApplicationRepository(store);

    await expect(applications.save({ ...first, status: "applied" })).rejects.toMatchObject({
      name: "DomainError",
    });
    expect(store.rows).toHaveLength(0);
  });

  it("borra una postulación sin tocar las demás, también si ya no está", async () => {
    const applications = createApplicationRepository(memoryStore());
    await applications.save(first);
    await applications.save(second);

    await applications.delete(first.id);
    await applications.delete(first.id);

    expect(await applications.findById(first.id)).toBeNull();
    expect(await applications.list()).toEqual([second]);
  });

  it("rechaza un documento que el dominio no puede leer", async () => {
    const store = memoryStore();
    store.rows.push({
      id: first.id,
      jobPostingId: first.jobPostingId,
      status: "saved",
      appliedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      document: { id: first.id },
    });
    const applications = createApplicationRepository(store);

    await expect(applications.findById(first.id)).rejects.toMatchObject({
      name: "ApplicationError",
      code: "invalid_application",
      message: "La postulación guardada no se puede leer.",
    } satisfies Partial<ApplicationError>);
    await expect(applications.list()).rejects.toBeInstanceOf(ApplicationError);
  });
});
