import { LatestRedirect } from "../latest-redirect";

export const metadata = { title: "Oferta" };

// Redirige a la última postulación (ADR-033).
export default function OfertaPage() {
  return <LatestRedirect view="offer" />;
}
