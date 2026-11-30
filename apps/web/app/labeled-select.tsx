"use client";

import { useId, type ComponentProps } from "react";

// Un `select` con su rótulo al lado, no envolviéndolo: así el nombre accesible es solo
// el rótulo y no incluye el texto de todas las opciones.
export function LabeledSelect({
  label,
  wrapperClassName = "",
  className = "rounded-md border border-neutral-300 bg-white px-3 py-2",
  ...select
}: { label: string; wrapperClassName?: string } & ComponentProps<"select">) {
  const id = useId();
  return (
    <div className={`grid gap-1 text-sm ${wrapperClassName}`}>
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      <select id={id} className={className} {...select} />
    </div>
  );
}
