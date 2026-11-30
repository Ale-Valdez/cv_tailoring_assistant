import { LatestRedirect } from "../latest-redirect";

export const metadata = { title: "Revisión" };

// Redirige a la revisión de la última postulación (ADR-033).
export default function RevisionPage() {
  return <LatestRedirect view="review" />;
}
