"use client";

import {
  apiErrorSchema,
  jobMatchReportSchema,
  jobPostingSchema,
  privacyResponseSchema,
  tailoredCvSchema,
  type JobMatchReport,
  type JobPosting,
  type PrivacyResponse,
  type ReviewSuggestionRequest,
  type ReviewTranslationRequest,
  type TailoredCv,
} from "@cv-tailor/contracts";
import { useEffect, useState } from "react";

import Link from "next/link";

import { messageFromUnknown, readApiError } from "./api-error";
import { canPreviewLanguage } from "./export-language";
import { analyzeLabel, matchLabel, type JobActivity } from "./job-activity";
import { ProposalPanel } from "./proposal-panel";

const KIND = { technical: "Técnico", functional: "Funcional" } as const;
const PRIORITY = { required: "Obligatorio", preferred: "Deseable", unspecified: "Sin especificar" } as const;
const STATUS = { covered: "Cubierto", partial: "Parcial", gap: "Brecha" } as const;

type Ready = {
  phase: "ready";
  privacy: PrivacyResponse;
  text: string;
  activity: JobActivity | null;
  error: string | null;
  job: JobPosting | null;
  match: JobMatchReport | null;
  matchNotice: string | null;
  proposal: TailoredCv | null;
  proposalError: string | null;
  previewHtml: string | null;
  previewError: string | null;
  exportLanguage: "es" | "en";
};

type Flow =
  | { phase: "loading" }
  | { phase: "error"; message: string }
  | { phase: "needs-profile" }
  | { phase: "needs-job" }
  | Ready;

export function JobFlow({ view }: { view: "offer" | "review" }) {
  const [attempt, setAttempt] = useState(0);
  const [flow, setFlow] = useState<Flow>({ phase: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    void (async () => {
      try {
        const privacyResponse = await fetch("/api/privacy", { signal: controller.signal });
        if (!privacyResponse.ok) {
          throw new Error(await readApiError(privacyResponse));
        }
        const privacy = privacyResponseSchema.parse(await privacyResponse.json());
        const profile = await fetch("/api/profiles/current", { signal: controller.signal });
        if (!active) {
          return;
        }
        if (profile.status === 404) {
          setFlow({ phase: "needs-profile" });
          return;
        }
        if (!profile.ok) {
          throw new Error(await readApiError(profile));
        }
        const current = await fetch("/api/jobs/current", { signal: controller.signal });
        if (!active) {
          return;
        }
        if (current.status === 404) {
          if (view === "review") {
            setFlow({ phase: "needs-job" });
            return;
          }
          setFlow({
            phase: "ready",
            privacy,
            text: "",
            activity: null,
            error: null,
            job: null,
            match: null,
            matchNotice: null,
            proposal: null,
            proposalError: null,
            previewHtml: null,
            previewError: null,
            exportLanguage: "es",
          });
          return;
        }
        if (!current.ok) {
          throw new Error(await readApiError(current));
        }
        const job = jobPostingSchema.parse(await current.json());
        const coverage = await loadMatch(job.id);
        const proposal = view === "review" ? await loadProposal(job.id) : null;
        const exportLanguage = proposal?.snapshot.displayLanguage ?? "es";
        const preview = await previewFor(job.id, proposal, exportLanguage);
        if (!active) {
          return;
        }
        setFlow({
          phase: "ready",
          privacy,
          text: job.rawText,
          activity: null,
          error: null,
          job,
          match: coverage.match,
          matchNotice: coverage.notice,
          proposal,
          proposalError: null,
          previewHtml: preview.previewHtml,
          previewError: preview.previewError,
          exportLanguage,
        });
      } catch (error: unknown) {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        if (!active) {
          return;
        }
        setFlow({ phase: "error", message: messageFromUnknown(error, "La respuesta no es válida.") });
      }
    })();

    return () => {
      active = false;
      controller.abort();
    };
  }, [attempt, view]);

  if (flow.phase === "loading") {
    return <p className="text-neutral-500">{view === "review" ? "Cargando la revisión…" : "Cargando la oferta…"}</p>;
  }

  if (flow.phase === "needs-profile") {
    return (
      <MissingStep
        message={
          view === "offer"
            ? "Confirmá el perfil para analizar una oferta."
            : "Confirmá el perfil para revisar los cambios."
        }
        href="/perfil"
        action="Ir al perfil"
      />
    );
  }

  if (flow.phase === "needs-job" || (view === "review" && flow.phase === "ready" && flow.job === null)) {
    return (
      <MissingStep
        message="Analizá una oferta para revisar los cambios."
        href="/oferta"
        action="Ir a la oferta"
      />
    );
  }

  if (flow.phase === "error") {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-red-700" role="alert">
          No se pudo preparar {view === "review" ? "la revisión" : "la oferta"} ({flow.message}).
        </p>
        <button
          type="button"
          className="w-fit rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm"
          onClick={() => {
            setFlow({ phase: "loading" });
            setAttempt((value) => value + 1);
          }}
        >
          Reintentar
        </button>
      </div>
    );
  }
  
  if (view === "review") {
    if (flow.job === null) {
      return (
        <MissingStep
          message="Analizá una oferta para revisar los cambios."
          href="/oferta"
          action="Ir a la oferta"
        />
      );
    }
    return (
      <section className="flex flex-col gap-6">
        <p className="text-sm text-neutral-600">
          {[flow.job.title ?? "Oferta sin título", flow.job.company, flow.job.language]
            .filter((part) => part !== null && part.length > 0)
            .join(" · ") || "Sin empresa ni idioma"}
        </p>
        {flow.match?.languageNotice ? (
          <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
            {flow.match.languageNotice}
          </p>
        ) : null}
        <ProposalPanel
          proposal={flow.proposal}
          previewHtml={flow.previewHtml}
          previewError={flow.previewError}
          activity={flow.activity}
          error={flow.proposalError}
          canPropose={flow.match !== null}
          onPropose={() => {
            void propose(flow, setFlow);
          }}
          onReview={(suggestionId, body) => {
            void review(flow, setFlow, suggestionId, body);
          }}
          onExport={() => {
            void exportPdf(flow, setFlow);
          }}
          onDownload={(exportId) => {
            void downloadExport(flow, setFlow, exportId);
          }}
          exportLanguage={flow.exportLanguage}
          onExportLanguage={(language) => {
            void selectExportLanguage(flow, setFlow, language);
          }}
          onTranslate={() => {
            void translateCv(flow, setFlow);
          }}
          onReviewTranslation={(body) => {
            void reviewTranslation(flow, setFlow, body);
          }}
        />
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-6">
      <form
        className="flex flex-col gap-4 rounded-lg border border-neutral-200 bg-white p-5"
        onSubmit={(event) => {
          event.preventDefault();
          void submit(flow, setFlow);
        }}
      >
        <h2 className="text-lg font-semibold">Analizar oferta</h2>
        <p className="text-sm leading-6 text-neutral-700">
          Pegá el texto de la oferta. Se envía a OpenAI para clasificar requisitos y keywords, sin traducir.{" "}
          {langsmithCopy(flow.privacy.langsmithTracing)} El máximo es {formatChars(flow.privacy.maxJobTextChars)}{" "}
          caracteres.
        </p>
        <label className="grid gap-1 text-sm">
          <span className="font-medium">Texto de la oferta</span>
          <textarea
            className="min-h-40 rounded-md border border-neutral-300 px-3 py-2"
            value={flow.text}
            maxLength={flow.privacy.maxJobTextChars}
            disabled={flow.activity !== null}
            onChange={(event) => setFlow({ ...flow, text: event.target.value, error: null })}
          />
        </label>
        <p className="text-xs text-neutral-500">
          {formatChars(flow.text.trim().length)} / {formatChars(flow.privacy.maxJobTextChars)}
        </p>
        {flow.error ? (
          <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">
            {flow.error}
          </p>
        ) : null}
        <button
          type="submit"
          className="w-fit rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          disabled={flow.activity !== null}
        >
          {analyzeLabel(flow.activity)}
        </button>
      </form>
      {flow.activity?.kind === "analyze" ? (
        <p role="status" className="flex items-center gap-3 text-sm text-neutral-700">
          <span
            className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-neutral-300 border-t-neutral-900"
            aria-hidden="true"
          />
          Analizando la oferta…
        </p>
      ) : flow.job ? (
        <JobReport
          job={flow.job}
          match={flow.match}
          matchNotice={flow.matchNotice}
          activity={flow.activity}
          onRefresh={() => {
            void refreshMatch(flow, setFlow);
          }}
        />
      ) : null}
    </section>
  );
}

function JobReport({
  job,
  match,
  matchNotice,
  activity,
  onRefresh,
}: {
  job: JobPosting;
  match: JobMatchReport | null;
  matchNotice: string | null;
  activity: JobActivity | null;
  onRefresh: () => void;
}) {
  const [tab, setTab] = useState<"requirements" | "keywords">("requirements");
  const evidence = new Map(match?.citedBullets.map((bullet) => [bullet.bulletId, bullet.text]) ?? []);
  const results = new Map(match?.matchResults.map((result) => [result.requirementId, result]) ?? []);
  const counts = countResults(match);

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">{job.title ?? "Oferta sin título"}</h2>
        <p className="text-sm text-neutral-600">
          {[job.company, job.language].filter((part) => part !== null && part.length > 0).join(" · ") || "Sin empresa ni idioma"}
        </p>
      </header>
      {match?.languageNotice ? (
        <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          {match.languageNotice}
        </p>
      ) : null}
      {match?.linksNotice ? (
        <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          {match.linksNotice}
        </p>
      ) : null}
      {matchNotice ? <p className="text-sm text-neutral-700">{matchNotice}</p> : null}
      <button
        type="button"
        className="w-fit rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm disabled:opacity-50"
        disabled={activity !== null}
        onClick={onRefresh}
      >
        {matchLabel(activity)}
      </button>
      {counts ? (
        <p className="text-sm font-medium text-neutral-800">
          {counts.covered} cubiertos, {counts.partial} parciales, {counts.gap} brechas.
        </p>
      ) : null}
      <div role="tablist" aria-label="Informe de la oferta" className="flex gap-1 border-b border-neutral-200">
        <ReportTab selected={tab === "requirements"} onSelect={() => setTab("requirements")}>
          Requisitos
        </ReportTab>
        <ReportTab selected={tab === "keywords"} onSelect={() => setTab("keywords")}>
          Keywords
        </ReportTab>
      </div>
      {tab === "requirements" ? (
      <section className="flex flex-col gap-3">
        <h3 className="font-medium">Requisitos</h3>
        {job.requirements.length === 0 ? <p className="text-sm text-neutral-600">La oferta no trajo requisitos.</p> : null}
        <ul className="flex flex-col gap-3">
          {job.requirements.map((requirement) => {
            const result = results.get(requirement.id);
            return (
              <li key={requirement.id} className="rounded-lg border border-neutral-200 bg-white p-4">
                <p className="text-sm">{requirement.text}</p>
                <p className="mt-2 flex flex-wrap gap-2 text-xs">
                  <span className="rounded-full bg-neutral-100 px-2 py-1">{KIND[requirement.kind]}</span>
                  <span className="rounded-full bg-neutral-100 px-2 py-1">{PRIORITY[requirement.priority]}</span>
                  {result ? <span className={statusClass(result.status)}>{STATUS[result.status]}</span> : null}
                </p>
                {result?.note ? <p className="mt-2 text-sm text-neutral-700">{result.note}</p> : null}
                {result && result.evidenceBulletIds.length > 0 ? (
                  <ul className="mt-2 flex flex-col gap-1 text-sm text-neutral-700">
                    {result.evidenceBulletIds.map((bulletId) => (
                      <li key={bulletId}>«{evidence.get(bulletId) ?? bulletId}»</li>
                    ))}
                  </ul>
                ) : null}
              </li>
            );
          })}
        </ul>
      </section>
      ) : (
      <section className="flex flex-col gap-3">
        <h3 className="font-medium">Keywords</h3>
        {job.keywords.length === 0 ? <p className="text-sm text-neutral-600">La oferta no trajo keywords.</p> : null}
        <ul className="flex flex-col gap-3">
          {job.keywords.map((keyword) => {
            const coverage = match?.keywords.find((item) => item.keywordId === keyword.id);
            return (
              <li key={keyword.id} className="rounded-lg border border-neutral-200 bg-white p-4 text-sm">
                <p className="font-medium">{keyword.canonical}</p>
                <p className="mt-1 text-neutral-600">
                  {keyword.aliases.length > 0 ? `Alias: ${keyword.aliases.join(", ")}. ` : ""}
                  {keyword.frequency} {keyword.frequency === 1 ? "mención" : "menciones"}.
                </p>
                {coverage ? (
                  <p className="mt-2">
                    {coverage.present
                      ? "Presente en el perfil: se puede incorporar."
                      : "Ausente: no se puede incorporar."}
                  </p>
                ) : null}
                {coverage && coverage.skillNames.length > 0 ? (
                  <p className="mt-1 text-neutral-700">Habilidades: {coverage.skillNames.join(", ")}.</p>
                ) : null}
                {coverage && coverage.evidenceBulletIds.length > 0 ? (
                  <ul className="mt-1 flex flex-col gap-1 text-neutral-700">
                    {coverage.evidenceBulletIds.map((bulletId) => (
                      <li key={bulletId}>«{evidence.get(bulletId) ?? bulletId}»</li>
                    ))}
                  </ul>
                ) : null}
              </li>
            );
          })}
        </ul>
      </section>
      )}
    </div>
  );
}

function ReportTab({
  selected,
  onSelect,
  children,
}: {
  selected: boolean;
  onSelect: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={selected}
      className={
        selected
          ? "-mb-px border-b-2 border-neutral-900 px-3 py-2 text-sm font-medium"
          : "-mb-px border-b-2 border-transparent px-3 py-2 text-sm text-neutral-600"
      }
      onClick={onSelect}
    >
      {children}
    </button>
  );
}

function MissingStep({ message, href, action }: { message: string; href: string; action: string }) {
  return (
    <section className="flex flex-col gap-4 rounded-lg border border-neutral-200 bg-white p-5">
      <p className="text-sm leading-6 text-neutral-700">{message}</p>
      <Link href={href} className="w-fit rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white">
        {action}
      </Link>
    </section>
  );
}

async function refreshMatch(flow: Ready, setFlow: (flow: Flow) => void): Promise<void> {
  if (flow.job === null) {
    return;
  }
  setFlow({ ...flow, activity: { kind: "match" }, error: null });
  try {
    const coverage = await loadMatch(flow.job.id);
    setFlow({
      ...flow,
      activity: null,
      error: null,
      match: coverage.match,
      matchNotice: coverage.notice,
    });
  } catch (error: unknown) {
    setFlow({ ...flow, activity: null, error: messageFromUnknown(error, "No se pudo comparar la oferta.") });
  }
}

async function submit(flow: Ready, setFlow: (flow: Flow) => void): Promise<void> {
  const text = flow.text.trim();
  if (text.length === 0) {
    setFlow({ ...flow, error: "Pegá el texto de la oferta." });
    return;
  }
  if (text.length > flow.privacy.maxJobTextChars) {
    setFlow({
      ...flow,
      error: `La oferta supera el máximo de ${formatChars(flow.privacy.maxJobTextChars)} caracteres.`,
    });
    return;
  }
  setFlow({ ...flow, activity: { kind: "analyze" }, error: null });
  try {
    const response = await fetch("/api/jobs/analyze", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text }),
    });
    if (!response.ok) {
      setFlow({ ...flow, activity: null, error: await readApiError(response) });
      return;
    }
    const parsed = jobPostingSchema.safeParse(await response.json());
    if (!parsed.success) {
      setFlow({ ...flow, activity: null, error: "La respuesta del análisis no es una oferta válida." });
      return;
    }
    const coverage = await loadMatch(parsed.data.id);
    const proposal = await loadProposal(parsed.data.id);
    const preview = await previewFor(parsed.data.id, proposal, flow.exportLanguage);
    setFlow({
      ...flow,
      text,
      activity: null,
      error: null,
      job: parsed.data,
      match: coverage.match,
      matchNotice: coverage.notice,
      proposal,
      proposalError: null,
      previewHtml: preview.previewHtml,
      previewError: preview.previewError,
    });
  } catch (error: unknown) {
    setFlow({ ...flow, activity: null, error: messageFromUnknown(error, "No se pudo analizar la oferta.") });
  }
}

async function propose(flow: Ready, setFlow: (flow: Flow) => void): Promise<void> {
  if (flow.job === null) {
    return;
  }
  setFlow({ ...flow, activity: { kind: "propose" }, proposalError: null });
  try {
    const response = await fetch(`/api/jobs/${flow.job.id}/proposals`, { method: "POST" });
    if (!response.ok) {
      setFlow({ ...flow, activity: null, proposalError: await readApiError(response) });
      return;
    }
    const parsed = tailoredCvSchema.safeParse(await response.json());
    if (!parsed.success) {
      setFlow({ ...flow, activity: null, proposalError: "La respuesta de la propuesta no es válida." });
      return;
    }
    const preview = await previewFor(flow.job.id, parsed.data, flow.exportLanguage);
    setFlow({
      ...flow,
      activity: null,
      proposal: parsed.data,
      proposalError: null,
      previewHtml: preview.previewHtml,
      previewError: preview.previewError,
    });
  } catch (error: unknown) {
    setFlow({ ...flow, activity: null, proposalError: messageFromUnknown(error, "No se pudieron proponer cambios.") });
  }
}

async function review(
  flow: Ready,
  setFlow: (flow: Flow) => void,
  suggestionId: string,
  body: ReviewSuggestionRequest,
): Promise<void> {
  if (flow.proposal === null) {
    return;
  }
  setFlow({ ...flow, activity: { kind: "review", suggestionId, decision: body.decision }, proposalError: null });
  try {
    const response = await fetch(`/api/proposals/${flow.proposal.id}/suggestions/${suggestionId}/review`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      setFlow({ ...flow, activity: null, proposalError: await readApiError(response) });
      return;
    }
    const parsed = tailoredCvSchema.safeParse(await response.json());
    if (!parsed.success) {
      setFlow({ ...flow, activity: null, proposalError: "La respuesta de la revisión no es válida." });
      return;
    }
    const preview = flow.job === null ? { previewHtml: null, previewError: null } : await previewFor(flow.job.id, parsed.data, flow.exportLanguage);
    setFlow({
      ...flow,
      activity: null,
      proposal: parsed.data,
      proposalError: null,
      previewHtml: preview.previewHtml,
      previewError: preview.previewError,
    });
  } catch (error: unknown) {
    setFlow({ ...flow, activity: null, proposalError: messageFromUnknown(error, "No se pudo revisar la sugerencia.") });
  }
}

async function exportPdf(flow: Ready, setFlow: (flow: Flow) => void): Promise<void> {
  if (flow.job === null) {
    return;
  }
  setFlow({ ...flow, activity: { kind: "export" }, proposalError: null });
  try {
    const response = await fetch(`/api/jobs/${flow.job.id}/proposal/export`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ language: flow.exportLanguage }),
    });
    if (!response.ok) {
      setFlow({ ...flow, activity: null, proposalError: await readApiError(response) });
      return;
    }
    const parsed = tailoredCvSchema.safeParse(await response.json());
    if (!parsed.success) {
      setFlow({ ...flow, activity: null, proposalError: "La respuesta de la exportación no es válida." });
      return;
    }
    const newest = [...parsed.data.exports].sort((left, right) => right.version - left.version)[0];
    if (newest === undefined) {
      setFlow({ ...flow, activity: null, proposal: parsed.data, proposalError: "La exportación no trajo un PDF." });
      return;
    }
    const file = await fetch(`/api/jobs/${flow.job.id}/proposal/exports/${newest.id}`);
    if (!file.ok) {
      setFlow({ ...flow, activity: null, proposal: parsed.data, proposalError: await readApiError(file) });
      return;
    }
    savePdf(await file.blob(), filenameFrom(file.headers.get("content-disposition")) ?? `cv-v${newest.version}.pdf`);
    setFlow({ ...flow, activity: null, proposal: parsed.data, proposalError: null });
  } catch (error: unknown) {
    setFlow({ ...flow, activity: null, proposalError: messageFromUnknown(error, "No se pudo exportar el PDF.") });
  }
}

async function downloadExport(flow: Ready, setFlow: (flow: Flow) => void, exportId: string): Promise<void> {
  if (flow.job === null) {
    return;
  }
  setFlow({ ...flow, activity: { kind: "download", exportId }, proposalError: null });
  try {
    const response = await fetch(`/api/jobs/${flow.job.id}/proposal/exports/${exportId}`);
    if (!response.ok) {
      setFlow({ ...flow, activity: null, proposalError: await readApiError(response) });
      return;
    }
    const version = flow.proposal?.exports.find((item) => item.id === exportId)?.version;
    savePdf(await response.blob(), filenameFrom(response.headers.get("content-disposition")) ?? `cv-v${version ?? 1}.pdf`);
    setFlow({ ...flow, activity: null });
  } catch (error: unknown) {
    setFlow({ ...flow, activity: null, proposalError: messageFromUnknown(error, "No se pudo descargar el PDF.") });
  }
}

function savePdf(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function filenameFrom(header: string | null): string | null {
  if (header === null) {
    return null;
  }
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(header);
  if (encoded?.[1] !== undefined) {
    return decodeURIComponent(encoded[1]);
  }
  const plain = /filename="([^"]+)"/.exec(header);
  return plain?.[1] ?? null;
}

async function loadProposal(jobId: string): Promise<TailoredCv | null> {
  const response = await fetch(`/api/jobs/${jobId}/proposal`);
  if (response.status === 404) {
    return null;
  }
  if (!response.ok) {
    throw new Error(await readApiError(response));
  }
  const parsed = tailoredCvSchema.safeParse(await response.json());
  if (!parsed.success) {
    throw new Error("La respuesta de la propuesta no es válida.");
  }
  return parsed.data;
}

async function selectExportLanguage(
  flow: Ready,
  setFlow: (flow: Flow) => void,
  language: "es" | "en",
): Promise<void> {
  if (flow.job === null || flow.proposal === null) {
    setFlow({ ...flow, exportLanguage: language });
    return;
  }
  const preview = await previewFor(flow.job.id, flow.proposal, language);
  setFlow({
    ...flow,
    exportLanguage: language,
    previewHtml: preview.previewHtml,
    previewError: preview.previewError,
    proposalError: null,
  });
}

async function translateCv(flow: Ready, setFlow: (flow: Flow) => void): Promise<void> {
  if (flow.job === null) {
    return;
  }
  setFlow({ ...flow, activity: { kind: "translate" }, proposalError: null });
  try {
    const response = await fetch(`/api/jobs/${flow.job.id}/proposal/translations`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ language: flow.exportLanguage }),
    });
    if (!response.ok) {
      setFlow({ ...flow, activity: null, proposalError: await readApiError(response) });
      return;
    }
    const parsed = tailoredCvSchema.safeParse(await response.json());
    if (!parsed.success) {
      setFlow({ ...flow, activity: null, proposalError: "La respuesta de la traducción no es válida." });
      return;
    }
    const preview = await previewFor(flow.job.id, parsed.data, flow.exportLanguage);
    setFlow({
      ...flow,
      activity: null,
      proposal: parsed.data,
      proposalError: null,
      previewHtml: preview.previewHtml,
      previewError: preview.previewError,
    });
  } catch (error: unknown) {
    setFlow({ ...flow, activity: null, proposalError: messageFromUnknown(error, "No se pudo traducir el CV.") });
  }
}

async function reviewTranslation(
  flow: Ready,
  setFlow: (flow: Flow) => void,
  body: ReviewTranslationRequest,
): Promise<void> {
  if (flow.job === null) {
    return;
  }
  setFlow({ ...flow, activity: { kind: "translation", decision: body.decision }, proposalError: null });
  try {
    const response = await fetch(`/api/jobs/${flow.job.id}/proposal/translations/review`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      setFlow({ ...flow, activity: null, proposalError: await readApiError(response) });
      return;
    }
    const parsed = tailoredCvSchema.safeParse(await response.json());
    if (!parsed.success) {
      setFlow({ ...flow, activity: null, proposalError: "La respuesta de la traducción no es válida." });
      return;
    }
    const preview = await previewFor(flow.job.id, parsed.data, flow.exportLanguage);
    setFlow({
      ...flow,
      activity: null,
      proposal: parsed.data,
      proposalError: null,
      previewHtml: preview.previewHtml,
      previewError: preview.previewError,
    });
  } catch (error: unknown) {
    setFlow({ ...flow, activity: null, proposalError: messageFromUnknown(error, "No se pudo revisar la traducción.") });
  }
}

async function readPreview(jobId: string, language: "es" | "en"): Promise<{ previewHtml: string | null; previewError: string | null }> {
  try {
    const response = await fetch(`/api/jobs/${jobId}/proposal/preview?language=${language}`);
    if (response.status === 404) {
      return { previewHtml: null, previewError: null };
    }
    if (!response.ok) {
      return { previewHtml: null, previewError: await readApiError(response) };
    }
    return { previewHtml: await response.text(), previewError: null };
  } catch (error: unknown) {
    return { previewHtml: null, previewError: messageFromUnknown(error, "No se pudo mostrar la vista previa.") };
  }
}

async function previewFor(
  jobId: string,
  proposal: TailoredCv | null,
  language: "es" | "en",
): Promise<{ previewHtml: string | null; previewError: string | null }> {
  if (proposal === null || !canPreviewLanguage(proposal, language)) {
    return { previewHtml: null, previewError: null };
  }
  return readPreview(jobId, language);
}

async function loadMatch(jobId: string): Promise<{ match: JobMatchReport | null; notice: string | null }> {
  const response = await fetch(`/api/jobs/${jobId}/match`);
  if (response.status === 404) {
    const body: unknown = await response.json().catch(() => null);
    const parsed = apiErrorSchema.safeParse(body);
    if (parsed.success && parsed.data.code === "profile_not_found") {
      return { match: null, notice: parsed.data.message };
    }
  }
  if (!response.ok) {
    throw new Error(await readApiError(response));
  }
  const parsed = jobMatchReportSchema.safeParse(await response.json());
  if (!parsed.success) {
    throw new Error("La respuesta de la cobertura no es válida.");
  }
  return { match: parsed.data, notice: null };
}

function countResults(match: JobMatchReport | null): { covered: number; partial: number; gap: number } | null {
  if (match === null) {
    return null;
  }
  return {
    covered: match.matchResults.filter((item) => item.status === "covered").length,
    partial: match.matchResults.filter((item) => item.status === "partial").length,
    gap: match.matchResults.filter((item) => item.status === "gap").length,
  };
}

function statusClass(status: JobMatchReport["matchResults"][number]["status"]): string {
  if (status === "covered") {
    return "rounded-full bg-emerald-50 px-2 py-1 text-emerald-900";
  }
  if (status === "partial") {
    return "rounded-full bg-amber-50 px-2 py-1 text-amber-950";
  }
  return "rounded-full bg-red-50 px-2 py-1 text-red-800";
}

function langsmithCopy(tracing: boolean): string {
  if (tracing) {
    return "LangSmith está activo: esa llamada y su resultado también quedan guardados allí.";
  }
  return "LangSmith está apagado en este servidor.";
}

function formatChars(value: number): string {
  return new Intl.NumberFormat("es-AR").format(value);
}
