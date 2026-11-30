import { applicationSchema, type Application, type UpdateApplicationRequest } from "@cv-tailor/contracts";

import { readApiError } from "./api-error";

// Lanza con el mensaje de la API si no se pudo. Un campo ausente no cambia (ADR-033).
export async function patchApplication(jobId: string, body: UpdateApplicationRequest): Promise<Application> {
  const response = await fetch(`/api/jobs/${jobId}/application`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(await readApiError(response));
  }
  return applicationSchema.parse(await response.json());
}
