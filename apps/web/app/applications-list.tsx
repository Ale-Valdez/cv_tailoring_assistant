"use client";

import { applicationSummarySchema, type ApplicationStatus, type ApplicationSummary } from "@cv-tailor/contracts";
import Link from "next/link";
import { useEffect, useState } from "react";

import { patchApplication } from "./application-api";
import { APPLICATION_STATUSES, CV_STATUS_LABEL, STATUS_LABEL } from "./application-labels";
import {
  coverageLabel,
  DEFAULT_FILTER,
  formatDate,
  SORT_LABEL,
  visibleApplications,
  type ListFilter,
  type SortKey,
} from "./application-view";
import { messageFromUnknown, readApiError } from "./api-error";
import { DeleteApplication } from "./delete-application";
import { downloadPdf } from "./download-pdf";
import { downloadLabel, type JobActivity } from "./job-activity";
import { LabeledSelect } from "./labeled-select";

type Load =
  | { phase: "loading" }
  | { phase: "error"; message: string }
  | { phase: "ready"; items: ApplicationSummary[] };

// `/postulaciones` (ADR-033): todas las postulaciones, con filtro por estado, búsqueda
// por empresa o título y orden por fecha. El estado se cambia en la fila.
export function ApplicationsList() {
  const [attempt, setAttempt] = useState(0);
  const [load, setLoad] = useState<Load>({ phase: "loading" });
  const [filter, setFilter] = useState<ListFilter>(DEFAULT_FILTER);
  const [error, setError] = useState<string | null>(null);
  const [changing, setChanging] = useState<string | null>(null);
  const [activity, setActivity] = useState<JobActivity | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    void (async () => {
      try {
        const response = await fetch("/api/applications", { signal: controller.signal });
        if (!response.ok) {
          throw new Error(await readApiError(response));
        }
        const items = applicationSummarySchema.array().parse(await response.json());
        if (active) {
          setLoad({ phase: "ready", items });
        }
      } catch (failure: unknown) {
        if (failure instanceof DOMException && failure.name === "AbortError") {
          return;
        }
        if (active) {
          setLoad({ phase: "error", message: messageFromUnknown(failure, "La respuesta no es válida.") });
        }
      }
    })();
    return () => {
      active = false;
      controller.abort();
    };
  }, [attempt]);

  if (load.phase === "loading") {
    return <p className="text-neutral-500">Cargando las postulaciones…</p>;
  }

  if (load.phase === "error") {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-red-700" role="alert">
          No se pudieron cargar las postulaciones ({load.message}).
        </p>
        <button
          type="button"
          className="w-fit rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm"
          onClick={() => {
            setLoad({ phase: "loading" });
            setAttempt((value) => value + 1);
          }}
        >
          Reintentar
        </button>
      </div>
    );
  }

  const { items } = load;

  if (items.length === 0) {
    return (
      <section className="flex flex-col gap-4 rounded-lg border border-neutral-200 bg-white p-5">
        <p className="text-sm leading-6 text-neutral-700">Todavía no hay postulaciones. Analizá una oferta para empezar.</p>
        <Link
          href="/postulaciones/nueva"
          className="w-fit rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white"
        >
          Nueva oferta
        </Link>
      </section>
    );
  }

  const visible = visibleApplications(items, filter);

  async function changeStatus(item: ApplicationSummary, status: ApplicationStatus): Promise<void> {
    setChanging(item.id);
    setError(null);
    try {
      const next = await patchApplication(item.jobPostingId, { status });
      setLoad((current) =>
        current.phase === "ready"
          ? {
              phase: "ready",
              items: current.items.map((row) =>
                row.id === item.id
                  ? {
                      ...row,
                      status: next.status,
                      appliedAt: next.appliedAt,
                      sourceUrl: next.sourceUrl,
                      updatedAt: next.updatedAt,
                    }
                  : row,
              ),
            }
          : current,
      );
    } catch (failure: unknown) {
      setError(messageFromUnknown(failure, "No se pudo cambiar el estado."));
    } finally {
      setChanging(null);
    }
  }

  async function download(item: ApplicationSummary, exportId: string, version: number): Promise<void> {
    setActivity({ kind: "download", exportId });
    setError(null);
    try {
      await downloadPdf(item.jobPostingId, exportId, `cv-v${version}.pdf`);
    } catch (failure: unknown) {
      setError(messageFromUnknown(failure, "No se pudo descargar el PDF."));
    } finally {
      setActivity(null);
    }
  }

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-4">
        <LabeledSelect
          label="Estado"
          value={filter.status}
          onChange={(event) => setFilter({ ...filter, status: event.target.value as ListFilter["status"] })}
        >
          <option value="all">Todos</option>
          {APPLICATION_STATUSES.map((status) => (
            <option key={status} value={status}>
              {STATUS_LABEL[status]}
            </option>
          ))}
        </LabeledSelect>
        <label className="grid gap-1 text-sm">
          <span className="font-medium">Buscar por empresa</span>
          <input
            type="search"
            className="rounded-md border border-neutral-300 px-3 py-2"
            placeholder="Empresa o título"
            value={filter.query}
            onChange={(event) => setFilter({ ...filter, query: event.target.value })}
          />
        </label>
        <LabeledSelect
          label="Ordenar por"
          value={filter.sort}
          onChange={(event) => setFilter({ ...filter, sort: event.target.value as SortKey })}
        >
          {(Object.keys(SORT_LABEL) as SortKey[]).map((sort) => (
            <option key={sort} value={sort}>
              {SORT_LABEL[sort]}
            </option>
          ))}
        </LabeledSelect>
        <p className="pb-2 text-sm text-neutral-600" role="status">
          {visible.length} de {items.length} {items.length === 1 ? "postulación" : "postulaciones"}
        </p>
      </div>
      {error ? (
        <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">
          {error}
        </p>
      ) : null}
      {visible.length === 0 ? (
        <p className="text-sm text-neutral-600">Ninguna postulación coincide con el filtro.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-neutral-200 bg-white">
          <table className="w-full min-w-[60rem] text-left text-sm">
            <thead className="border-b border-neutral-200 bg-neutral-50 text-xs uppercase tracking-wide text-neutral-600">
              <tr>
                <th className="px-3 py-2 font-medium">Oferta</th>
                <th className="px-3 py-2 font-medium">Estado</th>
                <th className="px-3 py-2 font-medium">Link</th>
                <th className="px-3 py-2 font-medium">Creada</th>
                <th className="px-3 py-2 font-medium">Postulada</th>
                <th className="px-3 py-2 font-medium">Cobertura</th>
                <th className="px-3 py-2 font-medium">CV</th>
                <th className="px-3 py-2 font-medium">PDF</th>
                <th className="px-3 py-2 font-medium">
                  <span className="sr-only">Acciones</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200">
              {visible.map((item) => {
                const name = item.title ?? item.company ?? "Oferta sin título";
                return (
                  <tr key={item.id} className="align-top">
                    <td className="px-3 py-3">
                      <Link href={`/postulaciones/${item.jobPostingId}`} className="font-medium underline">
                        {item.company ?? "Sin empresa"}
                      </Link>
                      <p className="text-neutral-600">{item.title ?? "Oferta sin título"}</p>
                    </td>
                    <td className="px-3 py-3">
                      <select
                        aria-label={`Estado de ${name}`}
                        className="rounded-md border border-neutral-300 bg-white px-2 py-1.5"
                        value={item.status}
                        disabled={changing === item.id}
                        onChange={(event) => {
                          void changeStatus(item, event.target.value as ApplicationStatus);
                        }}
                      >
                        {APPLICATION_STATUSES.map((status) => (
                          <option key={status} value={status}>
                            {STATUS_LABEL[status]}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-3 py-3">
                      {item.sourceUrl ? (
                        <a
                          href={item.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline"
                          aria-label={`Abrir la oferta de ${name}`}
                        >
                          Abrir
                        </a>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">{formatDate(item.createdAt)}</td>
                    <td className="px-3 py-3 whitespace-nowrap">{formatDate(item.appliedAt)}</td>
                    <td className="px-3 py-3 whitespace-nowrap">{coverageLabel(item.coverage)}</td>
                    <td className="px-3 py-3 whitespace-nowrap">{CV_STATUS_LABEL[item.cvStatus]}</td>
                    <td className="px-3 py-3">
                      {item.exports.length === 0 ? (
                        "—"
                      ) : (
                        <ul className="flex flex-col gap-1">
                          {item.exports.map((pdf) => (
                            <li key={pdf.id}>
                              <button
                                type="button"
                                className="text-left underline disabled:opacity-50"
                                disabled={activity !== null}
                                onClick={() => {
                                  void download(item, pdf.id, pdf.version);
                                }}
                              >
                                {downloadLabel(activity, pdf.id, pdf.version, pdf.language)}
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <DeleteApplication
                        jobId={item.jobPostingId}
                        name={name}
                        onDeleted={() =>
                          setLoad((current) =>
                            current.phase === "ready"
                              ? { phase: "ready", items: current.items.filter((row) => row.id !== item.id) }
                              : current,
                          )
                        }
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
