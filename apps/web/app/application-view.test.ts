import { applicationSummarySchema, type ApplicationSummary } from "@cv-tailor/contracts";
import { describe, expect, it } from "vitest";

import { APPLICATION_STATUSES, STATUS_LABEL } from "./application-labels.ts";
import { coverageLabel, dateInputValue, DEFAULT_FILTER, formatDate, visibleApplications } from "./application-view.ts";

let counter = 0;

function uuid(): string {
  counter += 1;
  return `00000000-0000-4000-8000-${String(counter).padStart(12, "0")}`;
}

function summary(overrides: Partial<ApplicationSummary>): ApplicationSummary {
  return applicationSummarySchema.parse({
    id: uuid(),
    jobPostingId: uuid(),
    company: "Acme",
    title: "Backend",
    status: "saved",
    sourceUrl: null,
    createdAt: "2026-11-01T12:00:00.000Z",
    appliedAt: null,
    updatedAt: "2026-11-01T12:00:00.000Z",
    cvStatus: "none",
    coverage: null,
    exports: [],
    ...overrides,
  });
}

describe("rótulos de estado", () => {
  it("nombra los diez estados en el orden del selector", () => {
    expect(APPLICATION_STATUSES.map((status) => STATUS_LABEL[status])).toEqual([
      "Guardada",
      "Postulada",
      "En proceso",
      "Entrevista",
      "Prueba técnica",
      "Oferta recibida",
      "Aceptada",
      "Rechazada",
      "Sin respuesta",
      "Descartada por mí",
    ]);
  });
});

describe("visibleApplications", () => {
  const acme = summary({ company: "Acme", title: "Backend", createdAt: "2026-11-01T12:00:00.000Z" });
  const globex = summary({
    company: "Globex",
    title: "Ingeniería de datos",
    status: "applied",
    createdAt: "2026-11-03T12:00:00.000Z",
    appliedAt: "2026-11-04T12:00:00.000Z",
  });
  const initech = summary({
    company: "Initech",
    title: "QA",
    status: "applied",
    createdAt: "2026-11-02T12:00:00.000Z",
    appliedAt: "2026-11-10T12:00:00.000Z",
  });
  const sinNombre = summary({ company: null, title: "Analista", createdAt: "2026-11-05T12:00:00.000Z" });
  const all = [acme, globex, initech, sinNombre];

  it("ordena por creación, la más nueva primero, por defecto", () => {
    expect(visibleApplications(all, DEFAULT_FILTER)).toEqual([sinNombre, globex, initech, acme]);
  });

  it("ordena por creación, la más vieja primero", () => {
    expect(visibleApplications(all, { ...DEFAULT_FILTER, sort: "created_asc" })).toEqual([
      acme,
      initech,
      globex,
      sinNombre,
    ]);
  });

  it("ordena por postulación y deja al final las que no tienen fecha", () => {
    expect(visibleApplications(all, { ...DEFAULT_FILTER, sort: "applied_desc" })).toEqual([
      initech,
      globex,
      sinNombre,
      acme,
    ]);
  });

  it("filtra por estado", () => {
    expect(visibleApplications(all, { ...DEFAULT_FILTER, status: "applied" })).toEqual([globex, initech]);
    expect(visibleApplications(all, { ...DEFAULT_FILTER, status: "rejected" })).toEqual([]);
  });

  it("busca por empresa o título sin distinguir mayúsculas ni tildes", () => {
    expect(visibleApplications(all, { ...DEFAULT_FILTER, query: "GLOBEX" })).toEqual([globex]);
    expect(visibleApplications(all, { ...DEFAULT_FILTER, query: "ingenieria" })).toEqual([globex]);
    expect(visibleApplications(all, { ...DEFAULT_FILTER, query: "analista" })).toEqual([sinNombre]);
    expect(visibleApplications(all, { ...DEFAULT_FILTER, query: "  " })).toHaveLength(4);
  });

  it("combina estado y búsqueda sin tocar la lista original", () => {
    const copy = [...all];
    expect(visibleApplications(all, { ...DEFAULT_FILTER, status: "applied", query: "init" })).toEqual([initech]);
    expect(all).toEqual(copy);
  });
});

describe("fechas y cobertura", () => {
  it("muestra un guion sin fecha", () => {
    expect(formatDate(null)).toBe("—");
    expect(dateInputValue(null)).toBe("");
  });

  it("da el mismo día en el campo de fecha que en la tabla", () => {
    const instant = "2026-11-04T12:00:00.000Z";
    const [day, month, year] = formatDate(instant).split("/");
    expect(dateInputValue(instant)).toBe(`${year}-${month}-${day}`);
  });

  it("cuenta los cubiertos sobre el total", () => {
    expect(coverageLabel(null)).toBe("—");
    expect(coverageLabel({ covered: 5, partial: 2, gap: 1, total: 8 })).toBe("5 de 8");
  });
});
