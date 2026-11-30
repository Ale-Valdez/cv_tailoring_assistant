"use client";

import { jobPostingSchema, type JobPosting } from "@cv-tailor/contracts";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { ApplicationPanel } from "./application-panel";
import { DeleteApplication } from "./delete-application";
import { JobFlow } from "./job-flow";

export type DetailTab = "offer" | "review";

const TABS: { id: DetailTab; label: string }[] = [
  { id: "offer", label: "Oferta" },
  { id: "review", label: "Revisión" },
];

// `/postulaciones/[id]` agrupa Oferta y Revisión de una postulación (ADR-033). La
// pestaña Carta llega con la Fase 7. El `id` es el de la oferta (`jobPostingId`).
export function ApplicationDetail({ jobId, initialTab }: { jobId: string; initialTab: DetailTab }) {
  const router = useRouter();
  const [tab, setTab] = useState<DetailTab>(initialTab);
  const [job, setJob] = useState<JobPosting | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch(`/api/jobs/${jobId}`, { signal: controller.signal });
        if (response.status === 404) {
          setMissing(true);
        } else if (response.ok) {
          setJob(jobPostingSchema.parse(await response.json()));
        }
      } catch {
        // Sin encabezado la pantalla sigue; JobFlow muestra el error de carga.
      }
    })();
    return () => controller.abort();
  }, [jobId]);

  function select(next: DetailTab): void {
    setTab(next);
    window.history.replaceState(null, "", next === "review" ? "?vista=revision" : window.location.pathname);
  }

  const subtitle = job
    ? [job.company, job.language].filter((part) => part !== null && part.length > 0).join(" · ")
    : "";
  const name = job?.title ?? job?.company ?? "esta postulación";

  if (missing) {
    return (
      <section className="flex flex-col gap-4 rounded-lg border border-neutral-200 bg-white p-5">
        <p className="text-sm leading-6 text-neutral-700">No se encontró la postulación.</p>
        <Link
          href="/postulaciones"
          className="w-fit rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white"
        >
          Ir a postulaciones
        </Link>
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <Link href="/postulaciones" className="w-fit text-sm text-neutral-600 underline">
          Postulaciones
        </Link>
        <h1 className="text-3xl font-semibold tracking-tight">{job?.title ?? "Postulación"}</h1>
        {subtitle ? <p className="text-neutral-600">{subtitle}</p> : null}
      </header>
      <div role="tablist" aria-label="Postulación" className="flex gap-1 border-b border-neutral-200">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={
              tab === item.id
                ? "-mb-px border-b-2 border-neutral-900 px-3 py-2 text-sm font-medium"
                : "-mb-px border-b-2 border-transparent px-3 py-2 text-sm text-neutral-600"
            }
            onClick={() => select(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      {tab === "offer" ? <ApplicationPanel jobId={jobId} /> : null}
      <JobFlow jobId={jobId} view={tab} />
      <div className="border-t border-neutral-200 pt-4">
        <DeleteApplication jobId={jobId} name={name} onDeleted={() => router.push("/postulaciones")} />
      </div>
    </div>
  );
}
