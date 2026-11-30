import { readApiError } from "./api-error";

export function savePdf(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function filenameFrom(header: string | null): string | null {
  if (header === null) {
    return null;
  }
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(header);
  if (encoded?.[1] !== undefined) {
    return decodeURIComponent(encoded[1]);
  }
  const plain = /filename="([^"]+)"/.exec(header);
  return plain?.[1] ?? null;
}

// Descarga un PDF de la API. Si falla, lanza con el mensaje de la API.
export async function downloadPdf(jobId: string, exportId: string, fallbackName: string): Promise<void> {
  const response = await fetch(`/api/jobs/${jobId}/proposal/exports/${exportId}`);
  if (!response.ok) {
    throw new Error(await readApiError(response));
  }
  savePdf(await response.blob(), filenameFrom(response.headers.get("content-disposition")) ?? fallbackName);
}
