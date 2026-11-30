import type { ApplicationCoverage, ApplicationStatus, ApplicationSummary } from "@cv-tailor/contracts";

export type SortKey = "created_desc" | "created_asc" | "applied_desc";

export const SORT_LABEL: Record<SortKey, string> = {
  created_desc: "Creación: más nuevas primero",
  created_asc: "Creación: más viejas primero",
  applied_desc: "Postulación: más recientes primero",
};

export interface ListFilter {
  status: ApplicationStatus | "all";
  query: string;
  sort: SortKey;
}

export const DEFAULT_FILTER: ListFilter = { status: "all", query: "", sort: "created_desc" };

// Filtro por estado, búsqueda por empresa o título y orden por fecha (ADR-033).
// La API entrega la lista ya ordenada por creación; el resto es de la pantalla.
export function visibleApplications(items: readonly ApplicationSummary[], filter: ListFilter): ApplicationSummary[] {
  const query = normalize(filter.query);
  const matching = items.filter((item) => {
    if (filter.status !== "all" && item.status !== filter.status) {
      return false;
    }
    if (query.length === 0) {
      return true;
    }
    return normalize(item.company ?? "").includes(query) || normalize(item.title ?? "").includes(query);
  });
  return matching.sort((left, right) => compare(left, right, filter.sort));
}

function compare(left: ApplicationSummary, right: ApplicationSummary, sort: SortKey): number {
  if (sort === "created_asc") {
    return time(left.createdAt) - time(right.createdAt);
  }
  if (sort === "applied_desc") {
    // Sin fecha de postulación al final; entre ellas, la más nueva primero.
    if (left.appliedAt === null && right.appliedAt !== null) {
      return 1;
    }
    if (left.appliedAt !== null && right.appliedAt === null) {
      return -1;
    }
    const byApplied = time(right.appliedAt) - time(left.appliedAt);
    return byApplied !== 0 ? byApplied : time(right.createdAt) - time(left.createdAt);
  }
  return time(right.createdAt) - time(left.createdAt);
}

function time(value: string | null): number {
  return value === null ? 0 : new Date(value).getTime();
}

function normalize(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

const DATE_FORMAT = new Intl.DateTimeFormat("es-AR", { day: "2-digit", month: "2-digit", year: "numeric" });

export function formatDate(value: string | null): string {
  return value === null ? "—" : DATE_FORMAT.format(new Date(value));
}

// `AAAA-MM-DD` en el huso del navegador, para un campo de fecha. Es el mismo día
// que muestra `formatDate`.
export function dateInputValue(value: string | null): string {
  if (value === null) {
    return "";
  }
  const date = new Date(value);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function coverageLabel(coverage: ApplicationCoverage | null): string {
  if (coverage === null) {
    return "—";
  }
  return `${coverage.covered} de ${coverage.total}`;
}
