import { ApplicationDetail } from "../../application-detail";

export const metadata = { title: "Postulación" };

// `id` es el de la oferta. `?vista=revision` abre la pestaña Revisión.
export default async function PostulacionPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ vista?: string | string[] }>;
}) {
  const { id } = await params;
  const { vista } = await searchParams;
  return <ApplicationDetail jobId={id} initialTab={vista === "revision" ? "review" : "offer"} />;
}
