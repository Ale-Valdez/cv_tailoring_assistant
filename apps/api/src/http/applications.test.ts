import type { Server } from "node:http";

import { ApplicationError, type UpdateApplicationInput } from "@cv-tailor/application";
import type { Express } from "express";
import { describe, expect, it } from "vitest";

import type { AppServices } from "../compose.ts";
import { createServer } from "./create-server.ts";

const jobId = "12121212-1212-4121-8121-121212121212";

const stored = {
  id: "21212121-2121-4121-8121-212121212121",
  jobPostingId: jobId,
  status: "saved",
  statusHistory: [{ status: "saved", changedAt: "2026-11-30T10:00:00.000Z" }],
  sourceUrl: null,
  notes: null,
  appliedAt: null,
  sentWith: null,
  createdAt: "2026-11-30T10:00:00.000Z",
  updatedAt: "2026-11-30T10:00:00.000Z",
};

function app(overrides: Partial<AppServices> = {}): Express {
  const services = {
    langsmithTracing: false,
    listApplications: async () => [],
    loadApplication: async () => stored,
    updateApplication: async () => stored,
    deleteApplication: async () => undefined,
    ...overrides,
  } as unknown as AppServices;
  return createServer(services);
}

async function withServer(express: Express, run: (url: string) => Promise<void>): Promise<void> {
  const server = await new Promise<Server>((resolve) => {
    const listening = express.listen(0, "127.0.0.1", () => resolve(listening));
  });
  const address = server.address();
  if (address === null || typeof address === "string") {
    throw new Error("Sin puerto.");
  }
  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
}

function patch(url: string, body: unknown) {
  return fetch(`${url}/jobs/${jobId}/application`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("postulaciones", () => {
  it("lista las postulaciones", async () => {
    const rows = [{ id: stored.id, jobPostingId: jobId, status: "saved" }];
    await withServer(
      app({ listApplications: async () => rows as unknown as Awaited<ReturnType<AppServices["listApplications"]>> }),
      async (url) => {
        const response = await fetch(`${url}/applications`);

        expect(response.status).toBe(200);
        expect(await response.json()).toEqual(rows);
      },
    );
  });

  it("devuelve la postulación de una oferta y 404 si la oferta no existe", async () => {
    let asked = "";
    await withServer(
      app({
        loadApplication: async (id) => {
          asked = id;
          return stored as unknown as Awaited<ReturnType<AppServices["loadApplication"]>>;
        },
      }),
      async (url) => {
        const response = await fetch(`${url}/jobs/${jobId}/application`);

        expect(response.status).toBe(200);
        expect(await response.json()).toMatchObject({ id: stored.id, status: "saved" });
        expect(asked).toBe(jobId);
      },
    );

    await withServer(
      app({
        loadApplication: async () => {
          throw new ApplicationError("job_not_found", "No hay una oferta con ese identificador.");
        },
      }),
      async (url) => {
        const missing = await fetch(`${url}/jobs/${jobId}/application`);

        expect(missing.status).toBe(404);
        expect(await missing.json()).toMatchObject({ code: "job_not_found" });
      },
    );
  });

  it("actualiza estado, link, notas, fecha y qué se envió", async () => {
    let received: { id: string; input: UpdateApplicationInput } | null = null;
    await withServer(
      app({
        updateApplication: async (id, input) => {
          received = { id, input };
          return { ...stored, status: "applied" } as unknown as Awaited<ReturnType<AppServices["updateApplication"]>>;
        },
      }),
      async (url) => {
        const body = {
          status: "applied",
          sourceUrl: "https://empleos.example.com/42",
          notes: null,
          appliedAt: "2026-12-02",
          sentWith: { exportId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc" },
        };

        const response = await patch(url, body);

        expect(response.status).toBe(200);
        expect(await response.json()).toMatchObject({ status: "applied" });
        expect(received).toEqual({ id: jobId, input: body });
      },
    );
  });

  it("rechaza con 400 un estado que no existe, un campo desconocido y un tipo equivocado", async () => {
    let calls = 0;
    await withServer(
      app({
        updateApplication: async () => {
          calls += 1;
          return stored as unknown as Awaited<ReturnType<AppServices["updateApplication"]>>;
        },
      }),
      async (url) => {
        for (const body of [{ status: "hired" }, { surprise: 1 }, { notes: 5 }, { sentWith: {} }, []]) {
          const response = await patch(url, body);

          expect(response.status).toBe(400);
          expect(await response.json()).toMatchObject({ code: "invalid_application" });
        }
        expect(calls).toBe(0);
      },
    );
  });

  it("traduce un dato inválido de la postulación en 422 con el mensaje del caso de uso", async () => {
    await withServer(
      app({
        updateApplication: async () => {
          throw new ApplicationError("invalid_application", "El link de la oferta tiene que ser una URL http o https.");
        },
      }),
      async (url) => {
        const response = await patch(url, { sourceUrl: "ftp://x" });

        expect(response.status).toBe(422);
        expect(await response.json()).toEqual({
          code: "invalid_application",
          message: "El link de la oferta tiene que ser una URL http o https.",
        });
      },
    );
  });

  it("elimina la oferta con 204 y sin cuerpo, y responde 404 si no existe", async () => {
    let deleted = "";
    await withServer(
      app({
        deleteApplication: async (id) => {
          deleted = id;
        },
      }),
      async (url) => {
        const response = await fetch(`${url}/jobs/${jobId}`, { method: "DELETE" });

        expect(response.status).toBe(204);
        expect(await response.text()).toBe("");
        expect(deleted).toBe(jobId);
      },
    );

    await withServer(
      app({
        deleteApplication: async () => {
          throw new ApplicationError("job_not_found", "No hay una oferta con ese identificador.");
        },
      }),
      async (url) => {
        const response = await fetch(`${url}/jobs/${jobId}`, { method: "DELETE" });

        expect(response.status).toBe(404);
        expect(await response.json()).toMatchObject({ code: "job_not_found" });
      },
    );
  });

  it("GET /jobs/current sigue resolviéndose antes que /jobs/:id", async () => {
    let currentCalls = 0;
    await withServer(
      app({
        loadLatestJobPosting: async () => {
          currentCalls += 1;
          return null;
        },
      } as Partial<AppServices>),
      async (url) => {
        const response = await fetch(`${url}/jobs/current`);

        expect(response.status).toBe(404);
        expect(await response.json()).toMatchObject({ code: "job_not_found" });
        expect(currentCalls).toBe(1);
      },
    );
  });
});
