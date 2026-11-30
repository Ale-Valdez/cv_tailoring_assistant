# 05 - Roadmap

Estado: Fase 5 hecha. La Fase 0 dejó el monorepo, Compose (`web`, `api`, `renderer`, `db`), la validación de variables al arrancar y el CI (`pnpm typecheck`, `pnpm test` y `pnpm boundaries`). LangSmith queda cableado solo por variables de entorno y traza los grafos de `adapter-ai` si `LANGSMITH_TRACING=true` (ADR-007). D12 (ADR-018), D14 (ADR-022), D15 (ADR-020), D16 (ADR-019) y D18 (ADR-021) están resueltas. D13 (ADR-023), D19 (ADR-024) y la exportación sin sugerencias `pending` (ADR-025) quedaron cerradas. D17 (ADR-026) quedó cerrada con el CV de referencia. El PDF en español o en inglés quedó cerrado en ADR-031. D26 sigue abierta y no bloquea. Ver `README.md`.

- **Fase 0 - Esqueleto** (hecha): monorepo (pnpm workspaces), Docker Compose (`web`, `api`, `renderer`, `db` con PostgreSQL), variables de entorno (`LLM_PROVIDER`, `OPENAI_API_KEY`, `DATABASE_URL`, LangSmith) y CI con `dependency-cruiser`. Las trazas de LangSmith se activan solo con variables de entorno; la primera sale con el primer grafo.
- **Fase 1 - Dominio y perfil maestro** (hecha): entidades de dominio, `ImportProfileFromPdf`, el lector de PDF (`unpdf`), el extractor con LangGraph, la pantalla de corrección, los endpoints y la persistencia del perfil confirmado.
- **Fase 2 - Oferta y matching** (hecha): `AnalyzeJobPosting`, normalización de keywords, matching con evidencia y reporte de brechas. La oferta se pega como texto (ADR-021) y queda en PostgreSQL. El informe se calcula al leer y no traduce (ADR-022).
- **Fase 3 - Sugerencias y revisión** (hecha): `GenerateTailoringProposal`, fabrication guard, `ReviewSuggestion` (aceptar, editar, rechazar). La propuesta queda en PostgreSQL.
- **Fase 4 - Render y exportación** (hecha), en cinco secciones:
  - Sección 1 (hecha): `profileForRender`. Aplica sugerencias `accepted` o `edited` con validación `valid`. `pending` y `rejected` dejan el texto original.
  - Sección 2 (hecha): plantilla HTML A4 de una columna en `adapter-cv-template`, según el CV de referencia (ADR-026).
  - Sección 3 (hecha): `GET /jobs/:id/proposal/preview` devuelve el HTML de `profileForRender`. La pantalla lo muestra junto a las sugerencias y lo vuelve a pedir al aceptar, editar o rechazar (ADR-023).
  - Sección 4 (hecha): `POST /pdf` en `apps/renderer` convierte el HTML en PDF A4 con Playwright. `adapter-pdf-renderer` implementa `PdfGenerator` y llama a esa URL (ADR-024, ADR-014).
  - Sección 5 (hecha): `ExportTailoredCv` guarda el PDF en `FileStorage` con versión, y la pantalla lo descarga. No exporta si queda alguna sugerencia `pending` (ADR-025).
- **Fase 5 - Pulido** (hecha), en cuatro secciones:
  - Sección 1 (hecha): si el navegador no llega al servidor, o la respuesta no trae `{ code, message }`, la pantalla dice «No hay conexión con el servidor.» o «No se pudo completar la operación.». El formulario se conserva. El mensaje de la API, cuando viene, se muestra tal cual.
  - Sección 2 (hecha): cada acción dice en qué está. Analizar, actualizar cobertura, proponer, aceptar, guardar, rechazar, exportar y descargar muestran su propio rótulo. Mientras una corre, las demás quedan deshabilitadas con el texto de siempre.
  - Sección 3 (hecha): [06-uso.md](06-uso.md) recorre el arranque (`.env`, `pnpm compose`, `pnpm db:migrate`) y el uso hasta descargar el PDF.
  - Sección 4 (hecha): `pnpm test:e2e` recorre la pantalla. `@playwright/test` queda en `tests/` y el paquete `playwright` sigue solo en `renderer` (ADR-016). `E2E_FIXTURES=true` reemplaza extractor, analizador y proponedor por respuestas fijas: la corrida no usa `OPENAI_API_KEY`. La base es `cv_tailor_e2e`. El PDF de la prueba lo responde el arnés. `pnpm check` y el CI no la ejecutan.

- **Fase 6 - Postulaciones y seguimiento** (hecha, a la espera de la prueba manual de la sección 4; ADR-033), en cuatro secciones:
  - Sección 1 (hecha): dominio y persistencia. `Application`, estados, historial, validación del link, `ApplicationRepository`, `list()` y `delete` en los repositorios, `FileStorage.delete`, tabla `Application` y creación al analizar. Hace falta `pnpm db:migrate`.
  - Sección 2 (hecha y aprobada): casos de uso y API. `listApplications`, `loadApplication`, `updateApplication`, `deleteApplication`; `GET /applications`, `GET` y `PATCH /jobs/:id/application`, `DELETE /jobs/:id`.
  - Sección 3 (hecha y aprobada): pantalla. `/postulaciones` (listado), `/postulaciones/nueva` (Nueva oferta) y `/postulaciones/[id]` (pestañas Oferta y Revisión, con el seguimiento), `JobFlow` por id, encabezado nuevo (Perfil, Postulaciones, Nueva oferta) y redirección de `/oferta` y `/revision` a la última.
  - Sección 4 (hecha, esperando prueba manual): `pnpm test:e2e` recorre el flujo nuevo (Nueva oferta con link, postulación con sus pestañas, seguimiento, listado con filtros y descarga, redirecciones y eliminar) y [06-uso.md](06-uso.md) explica Postulaciones. La prueba no se pudo correr en el entorno de desarrollo del asistente (sin Postgres ni Chromium): hay que correrla en el host.
- **Fase 7 - Carta de presentación** (decidida, sin implementar, ADR-034), en cuatro secciones:
  - Sección 1: dominio. `CoverLetter`, regla de largo, guard de carta y `TailoredCv.coverLetter`.
  - Sección 2: puerto `CoverLetterWriter`, `generateCoverLetterGraph` con reintentos por guard y por largo, y fixture.
  - Sección 3: casos de uso y endpoints. `generateCoverLetter` y `reviewCoverLetter`.
  - Sección 4: pestaña Carta con contador, revisión, copiar y `.txt`, y documentación. El PDF de la carta queda fuera.

El trabajo posterior a la Fase 5, salvo las fases 6 y 7, está en [07-plan-auditoria-matching.md](07-plan-auditoria-matching.md). No forma parte de las fases de este roadmap.

La Fase 0 no dejó decisiones abiertas. Ya resueltas: D11 (OpenAI), D12 (política anti-invención, ADR-018), D13 (edición y vista previa, ADR-023), D14 (idioma, ADR-022), D15 (entrada del PDF, ADR-020), D16 (privacidad, ADR-019), D17 (plantilla, ADR-026), D18 (entrada de la oferta, ADR-021), D19 (Playwright, ADR-024), D20 (pnpm), D21 (Postgres), D22 (renderer separado), D23 (revisión humana), D24 (verificación de límites) y D25 (proxy con `rewrites`). Exportar con sugerencias pendientes quedó cerrado en ADR-025.
