import { JobFlow } from "../../job-flow";

export const metadata = { title: "Nueva oferta" };

export default function NuevaOfertaPage() {
  return (
    <>
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">Nueva oferta</h1>
        <p className="text-neutral-600">Pegá el texto y mirá qué cubre el perfil.</p>
      </header>
      <JobFlow jobId={null} view="new" />
    </>
  );
}
