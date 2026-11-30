import type { ApplicationCvStatus, ApplicationStatus } from "@cv-tailor/contracts";

// Rótulos de ADR-033. El orden de las claves es el orden en los selectores.
export const STATUS_LABEL: Record<ApplicationStatus, string> = {
  saved: "Guardada",
  applied: "Postulada",
  in_process: "En proceso",
  interview: "Entrevista",
  technical_test: "Prueba técnica",
  offer_received: "Oferta recibida",
  accepted: "Aceptada",
  rejected: "Rechazada",
  no_response: "Sin respuesta",
  withdrawn: "Descartada por mí",
};

export const APPLICATION_STATUSES = Object.keys(STATUS_LABEL) as ApplicationStatus[];

export const CV_STATUS_LABEL: Record<ApplicationCvStatus, string> = {
  none: "Sin propuesta",
  draft: "Borrador",
  in_review: "En revisión",
  final: "Final",
};

export function statusLabel(status: ApplicationStatus): string {
  return STATUS_LABEL[status];
}
