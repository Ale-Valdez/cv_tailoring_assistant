import { describe, expect, it } from "vitest";

import { DomainError } from "../errors.ts";
import { applicationStatusSchema } from "./application-status.ts";
import {
  changeApplicationStatus,
  createApplication,
  editApplicationDetails,
  parseApplication,
  type Application,
} from "./application.ts";
import { applicationIdSchema, jobPostingIdSchema } from "../ids.ts";
import { parseSourceUrl } from "./source-url.ts";

const applicationId = applicationIdSchema.parse("21212121-2121-4121-8121-212121212121");
const jobId = jobPostingIdSchema.parse("12121212-1212-4121-8121-121212121212");
const exportId = "31313131-3131-4131-8131-313131313131";

const created = "2026-11-30T10:00:00.000Z";
const later = "2026-12-02T09:30:00.000Z";
const muchLater = "2026-12-10T15:00:00.000Z";

function fresh(): Application {
  return createApplication({ id: applicationId, jobPostingId: jobId, now: created });
}

function domainFailure(run: () => unknown): DomainError {
  try {
    run();
  } catch (error) {
    if (error instanceof DomainError) {
      return error;
    }
    throw error;
  }
  throw new Error("Se esperaba un DomainError.");
}

describe("createApplication", () => {
  it("nace guardada, con su primer cambio en el historial y sin datos cargados", () => {
    expect(fresh()).toEqual({
      id: applicationId,
      jobPostingId: jobId,
      status: "saved",
      statusHistory: [{ status: "saved", changedAt: created }],
      sourceUrl: null,
      notes: null,
      appliedAt: null,
      sentWith: null,
      createdAt: created,
      updatedAt: created,
    });
  });
});

describe("applicationStatusSchema", () => {
  it("tiene los diez estados de la decisión", () => {
    expect(applicationStatusSchema.options).toEqual([
      "saved",
      "applied",
      "in_process",
      "interview",
      "technical_test",
      "offer_received",
      "accepted",
      "rejected",
      "no_response",
      "withdrawn",
    ]);
  });
});

describe("changeApplicationStatus", () => {
  it("suma una entrada al historial y deja la fecha de postulación la primera vez que pasa a applied", () => {
    const applied = changeApplicationStatus(fresh(), "applied", later);

    expect(applied.status).toBe("applied");
    expect(applied.appliedAt).toBe(later);
    expect(applied.updatedAt).toBe(later);
    expect(applied.createdAt).toBe(created);
    expect(applied.statusHistory).toEqual([
      { status: "saved", changedAt: created },
      { status: "applied", changedAt: later },
    ]);
  });

  it("permite pasar de cualquier estado a cualquier otro, también hacia atrás", () => {
    const rejected = changeApplicationStatus(fresh(), "rejected", later);
    const back = changeApplicationStatus(rejected, "interview", muchLater);

    expect(back.status).toBe("interview");
    expect(back.statusHistory.map((change) => change.status)).toEqual(["saved", "rejected", "interview"]);
  });

  it("no suma nada si el estado es el mismo", () => {
    const application = fresh();

    expect(changeApplicationStatus(application, "saved", later)).toBe(application);
  });

  it("no cambia la fecha de postulación si ya había una, ni al volver a applied", () => {
    const applied = changeApplicationStatus(fresh(), "applied", later);
    const away = changeApplicationStatus(applied, "no_response", muchLater);
    const again = changeApplicationStatus(away, "applied", "2026-12-20T10:00:00.000Z");

    expect(again.appliedAt).toBe(later);
  });

  it("respeta una fecha de postulación que el usuario ya corrigió", () => {
    const corrected = editApplicationDetails(fresh(), { appliedAt: "2026-11-25T12:00:00.000Z" }, later);
    const applied = changeApplicationStatus(corrected, "applied", muchLater);

    expect(applied.appliedAt).toBe("2026-11-25T12:00:00.000Z");
  });

  it("no pone fecha de postulación al pasar a otro estado distinto de applied", () => {
    expect(changeApplicationStatus(fresh(), "interview", later).appliedAt).toBeNull();
  });

  it("no modifica la postulación original", () => {
    const application = fresh();
    changeApplicationStatus(application, "applied", later);

    expect(application.status).toBe("saved");
    expect(application.statusHistory).toHaveLength(1);
  });
});

describe("editApplicationDetails", () => {
  it("guarda link, notas, fecha y qué se envió, y deja los demás campos como estaban", () => {
    const edited = editApplicationDetails(
      fresh(),
      {
        sourceUrl: "  https://empleos.example.com/oferta/42  ",
        notes: "  Hablé con RRHH.  ",
        appliedAt: later,
        sentWith: { exportId: exportId as never, coverLetter: "Hola, me interesa el puesto." },
      },
      muchLater,
    );

    expect(edited.sourceUrl).toBe("https://empleos.example.com/oferta/42");
    expect(edited.notes).toBe("Hablé con RRHH.");
    expect(edited.appliedAt).toBe(later);
    expect(edited.sentWith).toEqual({ exportId, coverLetter: "Hola, me interesa el puesto." });
    expect(edited.status).toBe("saved");
    expect(edited.statusHistory).toEqual(fresh().statusHistory);
    expect(edited.updatedAt).toBe(muchLater);
  });

  it("un campo ausente no cambia y null o vacío lo borra", () => {
    const filled = editApplicationDetails(
      fresh(),
      { sourceUrl: "https://example.com/a", notes: "Algo" },
      later,
    );

    const untouched = editApplicationDetails(filled, { notes: null }, muchLater);
    expect(untouched.sourceUrl).toBe("https://example.com/a");
    expect(untouched.notes).toBeNull();

    const blank = editApplicationDetails(filled, { sourceUrl: "   " }, muchLater);
    expect(blank.sourceUrl).toBeNull();
    expect(blank.notes).toBe("Algo");
  });

  it("rechaza un link que no es http ni https", () => {
    for (const bad of ["javascript:alert(1)", "data:text/html,hola", "ftp://example.com/a", "example.com/oferta", "https://", "https://a b.com"]) {
      expect(domainFailure(() => editApplicationDetails(fresh(), { sourceUrl: bad }, later)).code).toBe("invalid_input");
    }
  });

  it("rechaza notas o un link demasiado largos", () => {
    expect(() => editApplicationDetails(fresh(), { notes: "a".repeat(10_001) }, later)).toThrow(DomainError);
    expect(() =>
      editApplicationDetails(fresh(), { sourceUrl: `https://example.com/${"a".repeat(2050)}` }, later),
    ).toThrow(DomainError);
  });

  it("rechaza una fecha de postulación que no es ISO", () => {
    expect(() => editApplicationDetails(fresh(), { appliedAt: "ayer" }, later)).toThrow(DomainError);
  });
});

describe("parseSourceUrl", () => {
  it("acepta http y https, recorta y trata el vacío como null", () => {
    expect(parseSourceUrl("http://example.com/a?b=1#c")).toBe("http://example.com/a?b=1#c");
    expect(parseSourceUrl(" https://example.com ")).toBe("https://example.com");
    expect(parseSourceUrl("")).toBeNull();
    expect(parseSourceUrl(null)).toBeNull();
  });
});

describe("parseApplication", () => {
  it("lee lo que se guardó y vuelve a validar", () => {
    const stored = JSON.parse(JSON.stringify(changeApplicationStatus(fresh(), "applied", later))) as unknown;

    expect(parseApplication(stored)).toEqual(changeApplicationStatus(fresh(), "applied", later));
  });

  it("rechaza un historial que no termina en el estado actual", () => {
    const bad = { ...fresh(), status: "applied" };

    expect(domainFailure(() => parseApplication(bad)).message).toContain("estado actual");
  });

  it("rechaza un historial vacío y un campo desconocido", () => {
    expect(() => parseApplication({ ...fresh(), statusHistory: [] })).toThrow(DomainError);
    expect(() => parseApplication({ ...fresh(), extra: 1 })).toThrow(DomainError);
  });

  it("rechaza un estado que no existe", () => {
    expect(() => parseApplication({ ...fresh(), status: "hired" })).toThrow(DomainError);
  });
});
