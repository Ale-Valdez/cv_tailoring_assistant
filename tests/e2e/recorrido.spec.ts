import { PDFDocument, StandardFonts } from "pdf-lib";
import { expect, test, type Locator, type Page } from "@playwright/test";

const OFFER_URL = "https://empleos.example.com/backend";
const POSTULACION = /\/postulaciones\/[0-9a-f-]{36}$/;

test("recorre importar, confirmar, analizar, revisar, seguir la postulación y eliminarla", async ({ page }) => {
  await test.step("importa y confirma el perfil", async () => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/perfil$/);
    await expect(page.getByText("API disponible.")).toBeVisible();

    await page.getByRole("button", { name: "Entiendo, continuar" }).click();
    await page.getByLabel("Archivo PDF").setInputFiles({
      name: "cv.pdf",
      mimeType: "application/pdf",
      buffer: await pdfWithText("Ada Lovelace. Experiencia con TypeScript."),
    });
    await page.getByRole("button", { name: "Importar", exact: true }).click();

    await page
      .locator("section")
      .filter({ has: page.getByRole("heading", { name: "Contacto", exact: true }) })
      .getByLabel("Nombre", { exact: true })
      .fill("Ada Lovelace");
    await page.getByRole("button", { name: "Confirmar perfil" }).click();
    await expect(page.getByText("Perfil confirmado y guardado.")).toBeVisible();
  });

  await test.step("sin postulaciones, el listado invita a analizar una oferta", async () => {
    await sections(page).getByRole("link", { name: "Postulaciones", exact: true }).click();
    await expect(page).toHaveURL(/\/postulaciones$/);
    await expect(page.getByText("Todavía no hay postulaciones.")).toBeVisible();
  });

  await test.step("analiza una oferta con link y abre la postulación", async () => {
    await sections(page).getByRole("link", { name: "Nueva oferta", exact: true }).click();
    await expect(page).toHaveURL(/\/postulaciones\/nueva$/);
    await page.getByLabel("Texto de la oferta").fill("Buscamos experiencia con TypeScript.");
    await page.getByLabel("Link de la oferta").fill(OFFER_URL);
    await page.getByRole("button", { name: "Analizar", exact: true }).click();

    await expect(page).toHaveURL(POSTULACION);
    await expect(page.getByRole("heading", { name: "Backend", level: 1 })).toBeVisible();
    await expect(page.getByLabel("Estado", { exact: true })).toHaveValue("saved");
    await expect(page.getByLabel("Link de la oferta")).toHaveValue(OFFER_URL);
    const original = page.getByRole("link", { name: "Abrir la oferta original" });
    await expect(original).toHaveAttribute("href", OFFER_URL);
    await expect(original).toHaveAttribute("rel", "noopener noreferrer");
    await expect(page.getByText("Experiencia con TypeScript", { exact: true })).toBeVisible();
    await expect(page.getByText("Cubierto", { exact: true })).toBeVisible();
  });

  await test.step("revisa, acepta y exporta el PDF", async () => {
    await page.getByRole("tab", { name: "Revisión", exact: true }).click();
    await expect(page).toHaveURL(/\?vista=revision$/);
    await page.getByRole("button", { name: "Proponer cambios" }).click();
    await expect(page.getByText("Nombra el servicio sin agregar herramientas.")).toBeVisible();
    await page.getByRole("button", { name: "Aceptar", exact: true }).click();
    await expect(page.getByText("Aceptada", { exact: true })).toBeVisible();

    const exported = page.waitForEvent("download");
    await page.getByRole("button", { name: "Exportar PDF" }).click();
    expect(await pdfHeader(await exported)).toBe("%PDF-");
    await expect(page.getByRole("button", { name: "Descargar versión 1" })).toBeVisible();

    const again = page.waitForEvent("download");
    await page.getByRole("button", { name: "Descargar versión 1" }).click();
    expect(await pdfHeader(await again)).toBe("%PDF-");
  });

  await test.step("pasa a Postulada: toma la fecha y el PDF enviado, y guarda notas", async () => {
    await page.getByRole("tab", { name: "Oferta", exact: true }).click();
    await page.getByLabel("Estado", { exact: true }).selectOption({ label: "Postulada" });
    await expect(page.getByLabel("Estado", { exact: true })).toHaveValue("applied");
    await expect(page.getByLabel("Fecha de postulación")).not.toHaveValue("");
    await expect(page.getByLabel("PDF enviado")).not.toHaveValue("");
    await expect(page.getByRole("region", { name: "Historial de estados" })).toContainText("Postulada");

    const save = page.getByRole("button", { name: "Guardar", exact: true });
    await expect(save).toBeDisabled();
    await page.getByLabel("Notas").fill("Hablar con Ada el lunes.");
    await save.click();
    await expect(page.getByText("Guardado.")).toBeVisible();
    await page.reload();
    await expect(page.getByLabel("Notas")).toHaveValue("Hablar con Ada el lunes.");
    await expect(page.getByLabel("Estado", { exact: true })).toHaveValue("applied");
  });

  await test.step("el listado muestra la postulación, filtra y cambia el estado", async () => {
    await sections(page).getByRole("link", { name: "Postulaciones", exact: true }).click();
    await expect(page).toHaveURL(/\/postulaciones$/);
    const row = page.getByRole("row", { name: /Analytical Engines/ });
    await expect(row).toContainText("Backend");
    await expect(row).toContainText("1 de 1");
    await expect(row).toContainText("Final");
    await expect(row.getByRole("link", { name: "Abrir la oferta de Backend" })).toHaveAttribute("href", OFFER_URL);
    await expect(row.getByLabel("Estado de Backend")).toHaveValue("applied");

    const download = page.waitForEvent("download");
    await row.getByRole("button", { name: "Descargar versión 1" }).click();
    expect(await pdfHeader(await download)).toBe("%PDF-");

    await page.getByLabel("Estado", { exact: true }).selectOption({ label: "Rechazada" });
    await expect(page.getByText("Ninguna postulación coincide con el filtro.")).toBeVisible();
    await page.getByLabel("Estado", { exact: true }).selectOption({ label: "Postulada" });
    await expect(row).toBeVisible();
    await page.getByLabel("Estado", { exact: true }).selectOption({ label: "Todos" });

    await page.getByLabel("Buscar por empresa").fill("zzz");
    await expect(page.getByText("Ninguna postulación coincide con el filtro.")).toBeVisible();
    await page.getByLabel("Buscar por empresa").fill("analytical");
    await expect(row).toBeVisible();

    await row.getByLabel("Estado de Backend").selectOption({ label: "Entrevista" });
    await expect(row.getByLabel("Estado de Backend")).toHaveValue("interview");
    await page.reload();
    await expect(page.getByLabel("Estado de Backend")).toHaveValue("interview");
  });

  await test.step("/oferta y /revision llevan a la última postulación", async () => {
    await page.goto("/oferta");
    await expect(page).toHaveURL(POSTULACION);
    await expect(page.getByRole("heading", { name: "Backend", level: 1 })).toBeVisible();
    await expect(page.getByRole("tab", { name: "Oferta", exact: true })).toHaveAttribute("aria-selected", "true");

    await page.goto("/revision");
    await expect(page).toHaveURL(/\/postulaciones\/[0-9a-f-]{36}\?vista=revision$/);
    await expect(page.getByRole("tab", { name: "Revisión", exact: true })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("button", { name: "Actualizar propuesta" })).toBeVisible();
  });

  await test.step("elimina la postulación con confirmación", async () => {
    await page.goto("/postulaciones");
    await page.getByRole("button", { name: "Eliminar Backend" }).click();
    await page.getByRole("button", { name: "Cancelar" }).click();
    await expect(page.getByRole("row", { name: /Analytical Engines/ })).toBeVisible();

    await page.getByRole("button", { name: "Eliminar Backend" }).click();
    await page.getByRole("button", { name: "Confirmar eliminación" }).click();
    await expect(page.getByText("Todavía no hay postulaciones.")).toBeVisible();

    const response = await page.request.get("/api/applications");
    expect(await response.json()).toEqual([]);

    await page.goto("/oferta");
    await expect(page).toHaveURL(/\/postulaciones\/nueva$/);
  });
});

// El encabezado fijo. «Postulaciones» y «Nueva oferta» también aparecen como enlaces en la página.
function sections(page: Page): Locator {
  return page.getByRole("navigation", { name: "Secciones" });
}

async function pdfWithText(text: string): Promise<Buffer> {
  const document = await PDFDocument.create();
  const page = document.addPage();
  const font = await document.embedFont(StandardFonts.Helvetica);
  page.drawText(text, { x: 50, y: 700, size: 18, font });
  return Buffer.from(await document.save());
}

async function pdfHeader(download: { path: () => Promise<string | null> }): Promise<string> {
  const path = await download.path();
  if (path === null) {
    return "";
  }
  const file = await import("node:fs/promises");
  const bytes = await file.readFile(path);
  return bytes.subarray(0, 5).toString("utf8");
}
