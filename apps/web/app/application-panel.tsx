"use client";

import {
  applicationSchema,
  tailoredCvSchema,
  type Application,
  type ApplicationStatus,
  type TailoredCv,
} from "@cv-tailor/contracts";
import { useEffect, useState } from "react";

import { patchApplication } from "./application-api";
import { draftFrom, isEmptyPatch, patchFrom, rebaseDraft, type ApplicationDraft } from "./application-draft";
import { APPLICATION_STATUSES, STATUS_LABEL } from "./application-labels";
import { formatDate } from "./application-view";
import { messageFromUnknown, readApiError } from "./api-error";
import { languageName } from "./export-language";
import { LabeledSelect } from "./labeled-select";

type Load =
  | { phase: "loading" }
  | { phase: "error"; message: string }
  | { phase: "ready"; application: Application; draft: ApplicationDraft; exports: TailoredCv["exports"] };

type Busy = "status" | "save" | null;

// Seguimiento de la postulación (ADR-033): estado, fecha, link, versión de PDF enviada
// y notas. El estado se guarda al elegirlo; el resto, con «Guardar».
export function ApplicationPanel({ jobId }: { jobId: string }) {
  const [attempt, setAttempt] = useState(0);
  const [load, setLoad] = useState<Load>({ phase: "loading" });
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    void (async () => {
      try {
        const applicationResponse = await fetch(`/api/jobs/${jobId}/application`, { signal: controller.signal });
        if (!applicationResponse.ok) {
          throw new Error(await readApiError(applicationResponse));
        }
        const application = applicationSchema.parse(await applicationResponse.json());
        const proposalResponse = await fetch(`/api/jobs/${jobId}/proposal`, { signal: controller.signal });
        let exports: TailoredCv["exports"] = [];
        if (proposalResponse.ok) {
          exports = tailoredCvSchema.parse(await proposalResponse.json()).exports;
        } else if (proposalResponse.status !== 404) {
          throw new Error(await readApiError(proposalResponse));
        }
        if (active) {
          setLoad({ phase: "ready", application, draft: draftFrom(application), exports });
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
  }, [jobId, attempt]);

  if (load.phase === "loading") {
    return <p className="text-neutral-500">Cargando el seguimiento…</p>;
  }

  if (load.phase === "error") {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-red-700" role="alert">
          No se pudo cargar el seguimiento ({load.message}).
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

  const { application, draft, exports } = load;
  const patch = patchFrom(application, draft);
  const working = busy !== null;

  function edit(change: Partial<ApplicationDraft>): void {
    setLoad((current) =>
      current.phase === "ready" ? { ...current, draft: { ...current.draft, ...change } } : current,
    );
    setSaved(false);
    setError(null);
  }

  async function changeStatus(status: ApplicationStatus): Promise<void> {
    setBusy("status");
    setError(null);
    setSaved(false);
    try {
      const next = await patchApplication(jobId, { status });
      setLoad({ phase: "ready", application: next, draft: rebaseDraft(draft, application, next), exports });
    } catch (failure: unknown) {
      setError(messageFromUnknown(failure, "No se pudo cambiar el estado."));
    } finally {
      setBusy(null);
    }
  }

  async function save(): Promise<void> {
    setBusy("save");
    setError(null);
    setSaved(false);
    try {
      const next = await patchApplication(jobId, patch);
      setLoad({ phase: "ready", application: next, draft: draftFrom(next), exports });
      setSaved(true);
    } catch (failure: unknown) {
      setError(messageFromUnknown(failure, "No se pudo guardar la postulación."));
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="flex flex-col gap-4 rounded-lg border border-neutral-200 bg-white p-5">
      <h2 className="text-lg font-semibold">Seguimiento</h2>
      <form
        className="grid gap-4 md:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (!isEmptyPatch(patch)) {
            void save();
          }
        }}
      >
        <LabeledSelect
          label="Estado"
          value={application.status}
          disabled={working}
          onChange={(event) => {
            void changeStatus(event.target.value as ApplicationStatus);
          }}
        >
          {APPLICATION_STATUSES.map((status) => (
            <option key={status} value={status}>
              {STATUS_LABEL[status]}
            </option>
          ))}
        </LabeledSelect>
        <label className="grid gap-1 text-sm">
          <span className="font-medium">Fecha de postulación</span>
          <input
            type="date"
            className="rounded-md border border-neutral-300 px-3 py-2"
            value={draft.appliedAt}
            disabled={working}
            onChange={(event) => edit({ appliedAt: event.target.value })}
          />
        </label>
        <div className="grid gap-1 text-sm md:col-span-2">
          <label className="grid gap-1">
            <span className="font-medium">Link de la oferta</span>
            <input
              type="url"
              className="rounded-md border border-neutral-300 px-3 py-2"
              placeholder="https://…"
              value={draft.sourceUrl}
              disabled={working}
              onChange={(event) => edit({ sourceUrl: event.target.value })}
            />
          </label>
          {application.sourceUrl ? (
            <a
              href={application.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-fit text-xs text-neutral-700 underline"
            >
              Abrir la oferta original
            </a>
          ) : null}
        </div>
        {exports.length === 0 ? (
          <div className="grid gap-1 text-sm md:col-span-2">
            <span className="font-medium">PDF enviado</span>
            <span className="text-xs text-neutral-500">Todavía no exportaste un PDF de esta oferta.</span>
          </div>
        ) : (
          <LabeledSelect
            label="PDF enviado"
            wrapperClassName="md:col-span-2"
            value={draft.exportId}
            disabled={working}
            onChange={(event) => edit({ exportId: event.target.value })}
          >
            <option value="">Ninguno</option>
            {[...exports]
              .sort((left, right) => left.version - right.version)
              .map((item) => (
                <option key={item.id} value={item.id}>
                  Versión {item.version} · {languageName(item.language)} · {formatDate(item.createdAt)}
                </option>
              ))}
          </LabeledSelect>
        )}
        <label className="grid gap-1 text-sm md:col-span-2">
          <span className="font-medium">Notas</span>
          <textarea
            className="min-h-24 rounded-md border border-neutral-300 px-3 py-2"
            value={draft.notes}
            disabled={working}
            onChange={(event) => edit({ notes: event.target.value })}
          />
        </label>
        {error ? (
          <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800 md:col-span-2" role="alert">
            {error}
          </p>
        ) : null}
        <div className="flex items-center gap-3 md:col-span-2">
          <button
            type="submit"
            className="w-fit rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            disabled={working || isEmptyPatch(patch)}
          >
            {busy === "save" ? "Guardando…" : "Guardar"}
          </button>
          {busy === "status" ? (
            <span role="status" className="text-sm text-neutral-600">
              Cambiando el estado…
            </span>
          ) : null}
          {saved ? (
            <span role="status" className="text-sm text-emerald-800">
              Guardado.
            </span>
          ) : null}
        </div>
      </form>
      <section aria-label="Historial de estados" className="flex flex-col gap-1">
        <h3 className="text-sm font-medium">Historial</h3>
        <ul className="flex flex-col gap-0.5 text-sm text-neutral-700">
          {[...application.statusHistory].reverse().map((change) => (
            <li key={`${change.status}-${change.changedAt}`}>
              {STATUS_LABEL[change.status]} · {formatDate(change.changedAt)}
            </li>
          ))}
        </ul>
      </section>
    </section>
  );
}
