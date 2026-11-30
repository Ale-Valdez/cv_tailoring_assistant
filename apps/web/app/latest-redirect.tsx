"use client";

import { jobPostingSchema } from "@cv-tailor/contracts";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { messageFromUnknown, readApiError } from "./api-error";

// `/oferta` y `/revision` ya no tienen pantalla propia: llevan a la última postulación
// (ADR-033), en la pestaña que corresponde. Sin ofertas, a Nueva oferta.
export function LatestRedirect({ view }: { view: "offer" | "review" }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch("/api/jobs/current", { signal: controller.signal });
        if (response.status === 404) {
          router.replace("/postulaciones/nueva");
          return;
        }
        if (!response.ok) {
          throw new Error(await readApiError(response));
        }
        const job = jobPostingSchema.parse(await response.json());
        router.replace(`/postulaciones/${job.id}${view === "review" ? "?vista=revision" : ""}`);
      } catch (failure: unknown) {
        if (failure instanceof DOMException && failure.name === "AbortError") {
          return;
        }
        setError(messageFromUnknown(failure, "La respuesta no es válida."));
      }
    })();
    return () => controller.abort();
  }, [router, view]);

  if (error !== null) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-red-700" role="alert">
          No se pudo abrir la última postulación ({error}).
        </p>
        <Link href="/postulaciones" className="w-fit rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white">
          Ir a postulaciones
        </Link>
      </div>
    );
  }
  return <p className="text-neutral-500">Abriendo la última postulación…</p>;
}
