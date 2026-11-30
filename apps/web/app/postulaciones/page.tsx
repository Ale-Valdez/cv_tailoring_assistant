import Link from "next/link";

import { ApplicationsList } from "../applications-list";

export const metadata = { title: "Postulaciones" };

export default function PostulacionesPage() {
  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="text-3xl font-semibold tracking-tight">Postulaciones</h1>
          <p className="text-neutral-600">Todas tus ofertas, su estado y sus PDF.</p>
        </div>
        <Link
          href="/postulaciones/nueva"
          className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white"
        >
          Nueva oferta
        </Link>
      </header>
      <ApplicationsList />
    </>
  );
}
