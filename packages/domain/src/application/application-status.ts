import { z } from "zod";

// Estados de una postulación (ADR-033). Los cambia el usuario a mano y
// cualquiera puede pasar a cualquiera. Los rótulos en pantalla son de la web.
export const applicationStatusSchema = z.enum([
  "saved",
  "applied",
  "in_process",
  "interview",
  "technical_test",
  "offer_received",
  "accepted",
  "rejected",
  "no_response",
  "withdrawn",
]);

export type ApplicationStatus = z.infer<typeof applicationStatusSchema>;
