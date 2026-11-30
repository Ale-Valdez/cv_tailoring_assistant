import type { Server } from "node:http";

import { ApplicationError } from "@cv-tailor/application";
import type { Express } from "express";
import { describe, expect, it } from "vitest";

import type { AppServices } from "../compose.ts";
import { createServer } from "./create-server.ts";

const posting = {
  id: "12121212-1212-4121-8121-121212121212",
  rawText: "Buscamos TypeScript.",
  title: "Backend",
  company: null,
  language: "es",
  contentHash: "abc",
  requirements: [
    {
      id: "13131313-1313-4131-8131-131313131313",
      text: "Experiencia con TypeScript",
      kind: "technical" as const,
      priority: "required" as const,
    },
  ],
  keywords: [],
} as unknown as Awaited<ReturnType<AppServices["analyzeJobPosting"]>>;

const report = {
  profileId: "11111111-1111-4111-8111-111111111111",
  jobPostingId: posting.id,
  languageNotice: null,
  linksNotice: null,
  matchResults: [
    {
      id: "15151515-1515-4151-8151-151515151515",
      requirementId: "13131313-1313-4131-8131-131313131313",
      status: "covered" as const,
      evidenceBulletIds: ["33333333-3333-4333-8333-333333333333"],
      note: null,
    },
  ],
  keywords: [],
  citedBullets: [{ bulletId: "33333333-3333-4333-8333-333333333333", text: "Mantuve APIs en TypeScript." }],
} as unknown as Awaited<ReturnType<AppServices["matchJobPosting"]>>;

function services(overrides: Partial<AppServices> = {}): AppServices {
  return {
    langsmithTracing: false,
    importProfileFromPdf: () => {
      throw new ApplicationError("empty_pdf", "El PDF está vacío.");
    },
    storeConfirmedProfile: () => {
      throw new ApplicationError("profile_not_ready", "El perfil confirmado necesita un nombre.");
    },
    loadConfirmedProfile: async () => null,
    analyzeJobPosting: async () => posting,
    loadLatestJobPosting: async () => null,
    loadJobPosting: async () => posting,
    matchJobPosting: async () => report,
    generateTailoringProposal: async () => {
      throw new ApplicationError("proposal_failed", "No se pudieron proponer cambios.");
    },
    loadTailoringProposal: async () => null,
    previewTailoredCv: async () => "<html></html>",
    exportTailoredCv: async () => {
      throw new ApplicationError("export_not_ready", "Quedan sugerencias sin revisar.");
    },
    loadTailoredCvExport: async () => {
      throw new ApplicationError("export_not_found", "No hay un PDF con esa versión.");
    },
    reviewSuggestion: async () => {
      throw new ApplicationError("proposal_not_found", "No hay una propuesta con ese identificador.");
    },
    translateTailoredCv: async () => {
      throw new ApplicationError("translation_failed", "No se pudo traducir el CV.");
    },
    reviewTranslation: async () => {
      throw new ApplicationError("translation_not_found", "No hay una traducción en ese idioma.");
    },
    listApplications: async () => [],
    loadApplication: async () => {
      throw new ApplicationError("job_not_found", "No hay una oferta con ese identificador.");
    },
    updateApplication: async () => {
      throw new ApplicationError("job_not_found", "No hay una oferta con ese identificador.");
    },
    deleteApplication: async () => {
      throw new ApplicationError("job_not_found", "No hay una oferta con ese identificador.");
    },
    ...overrides,
  };
}

async function withServer(app: Express, run: (url: string) => Promise<void>): Promise<void> {
  const server = await new Promise<Server>((resolve) => {
    const listening = app.listen(0, "127.0.0.1", () => resolve(listening));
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

describe("ofertas", () => {
  it("analiza el texto y rechaza un cuerpo que no es texto", async () => {
    let received = "";
    await withServer(
      createServer(
        services({
          analyzeJobPosting: async (text) => {
            received = text;
            return posting;
          },
        }),
      ),
      async (url) => {
        const missing = await fetch(`${url}/jobs/analyze`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({}),
        });
        expect(missing.status).toBe(400);
        expect(await missing.json()).toMatchObject({ code: "invalid_job_text" });

        const response = await fetch(`${url}/jobs/analyze`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ text: "Buscamos TypeScript." }),
        });
        expect(response.status).toBe(200);
        expect(await response.json()).toMatchObject({ id: posting.id, title: "Backend" });
        expect(received).toBe("Buscamos TypeScript.");
      },
    );
  });

  it("informa que todavía no hay una oferta y devuelve la última", async () => {
    await withServer(createServer(services()), async (url) => {
      const missing = await fetch(`${url}/jobs/current`);
      expect(missing.status).toBe(404);
      expect(await missing.json()).toMatchObject({ code: "job_not_found" });
    });

    await withServer(
      createServer(services({ loadLatestJobPosting: async () => posting })),
      async (url) => {
        const response = await fetch(`${url}/jobs/current`);
        expect(response.status).toBe(200);
        expect(await response.json()).toMatchObject({ id: posting.id });
      },
    );
  });

  it("traduce una oferta demasiado larga y la falta de perfil al comparar", async () => {
    await withServer(
      createServer(
        services({
          analyzeJobPosting: async () => {
            throw new ApplicationError("job_text_too_long", "La oferta supera el máximo de 50.000 caracteres.");
          },
          matchJobPosting: async () => {
            throw new ApplicationError("profile_not_found", "Todavía no hay un perfil confirmado.");
          },
        }),
      ),
      async (url) => {
        const tooLong = await fetch(`${url}/jobs/analyze`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ text: "oferta" }),
        });
        expect(tooLong.status).toBe(413);

        const match = await fetch(`${url}/jobs/${posting.id}/match`);
        expect(match.status).toBe(404);
        expect(await match.json()).toMatchObject({ code: "profile_not_found" });
      },
    );
  });

  it("propone cambios, lee la propuesta y revisa una sugerencia", async () => {
    const proposal = {
      id: "abababab-abab-4aba-8aba-abababababab",
      status: "in_review",
      suggestions: [{ id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", status: "pending" }],
    };
    let reviewed: unknown = null;
    await withServer(
      createServer(
        services({
          generateTailoringProposal: async () => proposal as Awaited<ReturnType<AppServices["generateTailoringProposal"]>>,
          loadTailoringProposal: async () => proposal as Awaited<ReturnType<AppServices["loadTailoringProposal"]>>,
          reviewSuggestion: async (_cvId, suggestionId, decision) => {
            reviewed = { suggestionId, decision };
            return { ...proposal, status: "final" } as Awaited<ReturnType<AppServices["reviewSuggestion"]>>;
          },
        }),
      ),
      async (url) => {
        const created = await fetch(`${url}/jobs/${posting.id}/proposals`, { method: "POST" });
        expect(created.status).toBe(200);
        expect(await created.json()).toMatchObject({ id: proposal.id, status: "in_review" });

        const current = await fetch(`${url}/jobs/${posting.id}/proposal`);
        expect(current.status).toBe(200);

        const invalid = await fetch(`${url}/proposals/${proposal.id}/suggestions/${proposal.suggestions[0]?.id}/review`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ decision: "otra" }),
        });
        expect(invalid.status).toBe(400);
        expect(await invalid.json()).toMatchObject({ code: "invalid_review" });

        const accepted = await fetch(
          `${url}/proposals/${proposal.id}/suggestions/${proposal.suggestions[0]?.id}/review`,
          {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ decision: "accept" }),
          },
        );
        expect(accepted.status).toBe(200);
        expect(reviewed).toEqual({
          suggestionId: proposal.suggestions[0]?.id,
          decision: { type: "accept" },
        });
      },
    );
  });

  it("responde 502 si no se pudo proponer y 404 si todavía no hay propuesta", async () => {
    await withServer(createServer(services()), async (url) => {
      const response = await fetch(`${url}/jobs/${posting.id}/proposals`, { method: "POST" });
      expect(response.status).toBe(502);
      expect(await response.json()).toMatchObject({
        code: "proposal_failed",
        message: "No se pudieron proponer cambios.",
      });

      const missing = await fetch(`${url}/jobs/${posting.id}/proposal`);
      expect(missing.status).toBe(404);
      expect(await missing.json()).toMatchObject({ code: "proposal_not_found" });
    });
  });

  it("devuelve el HTML de la vista previa y 404 si no hay propuesta", async () => {
    await withServer(
      createServer(
        services({
          previewTailoredCv: async () => "<!DOCTYPE html><h1>Ada Lovelace</h1>",
        }),
      ),
      async (url) => {
        const preview = await fetch(`${url}/jobs/${posting.id}/proposal/preview`);
        expect(preview.status).toBe(200);
        expect(preview.headers.get("content-type")).toContain("text/html");
        expect(await preview.text()).toContain("Ada Lovelace");
      },
    );

    await withServer(
      createServer(
        services({
          previewTailoredCv: async () => {
            throw new ApplicationError("proposal_not_found", "Todavía no hay una propuesta para esta oferta.");
          },
        }),
      ),
      async (url) => {
        const missing = await fetch(`${url}/jobs/${posting.id}/proposal/preview`);
        expect(missing.status).toBe(404);
        expect(await missing.json()).toMatchObject({ code: "proposal_not_found" });
      },
    );
  });

  it("exporta el PDF y lo vuelve a descargar", async () => {
    const bytes = Buffer.from("%PDF-1.4");
    await withServer(
      createServer(
        services({
          exportTailoredCv: async () =>
            ({ id: "cv", exports: [{ id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", version: 1 }] }) as never,
          loadTailoredCvExport: async () => ({ bytes, filename: "Ada Lovelace-v1.pdf" }),
        }),
      ),
      async (url) => {
        const created = await fetch(`${url}/jobs/${posting.id}/proposal/export`, { method: "POST" });
        expect(created.status).toBe(200);
        expect(await created.json()).toMatchObject({ exports: [{ version: 1 }] });

        const file = await fetch(`${url}/jobs/${posting.id}/proposal/exports/cccccccc-cccc-4ccc-8ccc-cccccccccccc`);
        expect(file.status).toBe(200);
        expect(file.headers.get("content-type")).toContain("application/pdf");
        expect(file.headers.get("content-disposition")).toContain("filename*=UTF-8''Ada%20Lovelace-v1.pdf");
        expect(Buffer.from(await file.arrayBuffer())).toEqual(bytes);
      },
    );

    await withServer(createServer(services()), async (url) => {
      const blocked = await fetch(`${url}/jobs/${posting.id}/proposal/export`, { method: "POST" });
      expect(blocked.status).toBe(422);
      expect(await blocked.json()).toMatchObject({ code: "export_not_ready" });

      const missing = await fetch(`${url}/jobs/${posting.id}/proposal/exports/cccccccc-cccc-4ccc-8ccc-cccccccccccc`);
      expect(missing.status).toBe(404);
      expect(await missing.json()).toMatchObject({ code: "export_not_found" });
    });
  });

  it("devuelve el informe de cobertura", async () => {
    await withServer(createServer(services()), async (url) => {
      const response = await fetch(`${url}/jobs/${posting.id}/match`);
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        jobPostingId: posting.id,
        matchResults: [{ status: "covered" }],
      });
    });
  });
});
