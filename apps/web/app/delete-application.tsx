"use client";

import { useState } from "react";

import { messageFromUnknown, readApiError } from "./api-error";

// Eliminar es irreversible (ADR-033): pide confirmación antes de borrar la oferta,
// la propuesta y los PDF.
export function DeleteApplication({
  jobId,
  name,
  onDeleted,
}: {
  jobId: string;
  name: string;
  onDeleted: () => void;
}) {
  const [step, setStep] = useState<"idle" | "confirm" | "deleting">("idle");
  const [error, setError] = useState<string | null>(null);

  async function remove(): Promise<void> {
    setStep("deleting");
    setError(null);
    try {
      const response = await fetch(`/api/jobs/${jobId}`, { method: "DELETE" });
      if (!response.ok) {
        setError(await readApiError(response));
        setStep("confirm");
        return;
      }
      onDeleted();
    } catch (failure: unknown) {
      setError(messageFromUnknown(failure, "No se pudo eliminar la postulación."));
      setStep("confirm");
    }
  }

  if (step === "idle") {
    return (
      <button
        type="button"
        className="w-fit rounded-md border border-red-200 bg-white px-3 py-1.5 text-sm text-red-800"
        aria-label={`Eliminar ${name}`}
        onClick={() => setStep("confirm")}
      >
        Eliminar
      </button>
    );
  }

  return (
    <div className="flex max-w-64 flex-col gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-900">
      <p role="alert">Se borran la oferta, la propuesta y los PDF de «{name}». No se puede deshacer.</p>
      {error ? <p>{error}</p> : null}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="rounded-md bg-red-700 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
          disabled={step === "deleting"}
          onClick={() => {
            void remove();
          }}
        >
          {step === "deleting" ? "Eliminando…" : "Confirmar eliminación"}
        </button>
        <button
          type="button"
          className="rounded-md border border-neutral-300 bg-white px-3 py-1.5 text-sm text-neutral-800 disabled:opacity-50"
          disabled={step === "deleting"}
          onClick={() => {
            setError(null);
            setStep("idle");
          }}
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}
