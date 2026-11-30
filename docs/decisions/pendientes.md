# Decisiones pendientes

Cada una tiene una propuesta. Cuando se resuelva, crear un ADR nuevo (`ADR-0NN-...md`), cambiar el estado aquí a "Resuelta (ADR-0NN)" y actualizar `docs/README.md`.

Estados: Propuesta (esperando aprobación), Resuelta.

| ID | Tema | Propuesta | Estado |
| --- | --- | --- | --- |
| D11 | Proveedor de LLM | OpenAI, con fábrica de modelos cambiable por `.env` | Resuelta (ADR-011) |
| D12 | Política anti-invención | Permitir reformular y reordenar, prohibir términos nuevos, y permitir "habilidades declaradas por el usuario" marcadas como tales | Resuelta (ADR-018) |
| D13 | Edición | Formularios estructurados con vista previa HTML en vivo, sin editor WYSIWYG libre | Resuelta (ADR-023) |
| D14 | Idioma | El CV se mantiene en su idioma original; ofertas en otro idioma se informan sin traducir en el MVP | Resuelta (ADR-022) |
| D15 | Entrada del PDF | Solo PDFs con texto en el MVP, con corrección manual obligatoria; OCR más adelante | Resuelta (ADR-020) |
| D16 | Privacidad | No enviar datos de contacto al LLM, avisar la primera vez que el CV se envía al proveedor, documentar cómo apagar LangSmith | Resuelta (ADR-019) |
| D17 | Plantilla | Una columna, amigable para ATS, replicando el CV de referencia | Resuelta (ADR-026) |
| D18 | Entrada de la oferta | Texto pegado en el MVP; scraping de URLs después | Resuelta (ADR-021) |
| D19 | Generador de PDF | Playwright (Chromium) por fidelidad con CSS de impresión, aunque es más pesado que `html2pdf.js` | Resuelta (ADR-024) |
| D20 | Herramientas del monorepo | pnpm workspaces (Turborepo pasa a D26) | Resuelta (ADR-012) |
| D21 | Persistencia | PostgreSQL como servicio de Compose, con Prisma | Resuelta (ADR-013) |
| D22 | Servicio `renderer` separado | Servicio aparte con la imagen de Playwright, para aislar Chromium del contenedor `api` | Resuelta (ADR-014) |
| D23 | Revisión humana | En la capa de aplicación: estados de `Suggestion` en la base de datos; grafos de LangGraph sin estado ni checkpointer, en lugar de interrupciones de LangGraph | Resuelta (ADR-015) |
| D24 | Verificación de límites hexagonales | `dependency-cruiser` en CI (confirmado en la Fase 0) | Resuelta (ADR-016) |
| D25 | Conexión web a api | `rewrites` de Next.js (el navegador solo habla con `web`, sin CORS); alternativa: llamada directa a `api` con CORS restringido | Resuelta (ADR-017) |
| D26 | Turborepo | No adoptarlo al inicio; sumarlo si los tiempos de build o test lo justifican | Propuesta |
| D27 | Fase 3 del plan de auditoría: prioridad `unspecified`, detalle de `gap` y keywords por requisito | `priority` suma `unspecified`; `MatchStatus` no cambia (el detalle de la brecha es texto de la nota); `Requirement` guarda `keywordIds` explícito, resuelto por `analyzeJobPosting` | Resuelta (ADR-027) |
| D28 | Fase 4.4 del plan de auditoría: frase de categoría en el fabrication guard | El guard acepta la frase de la tabla solo si un bullet citado tiene la evidencia. No acepta otro producto, ni una cifra, una empresa o una fecha nuevas. Una habilidad sin bullet no alcanza | Resuelta (ADR-028) |
| D29 | Fase 5.2 del plan de auditoría: aviso de enlaces en el informe | `JobMatchReport` suma `linksNotice` cuando el texto de la oferta pide GitHub o portfolio y `contact.links` está vacío. No es un requisito. Cualquier enlace calla el aviso | Resuelta (ADR-029) |
| D30 | Fase 6 del plan de auditoría: orden de los bullets | Un tipo `bullet_order` reordena los bullets de un empleo o de un proyecto, sin borrar ni reescribir. La lista es la misma. El orden se aplica por id contra la instantánea | Resuelta (ADR-030) |
| D31 | PDF en español o en inglés | El idioma se elige al exportar. El cuerpo traducido es un documento revisado de la propuesta. El perfil, el matching y las sugerencias quedan en el idioma original | Resuelta (ADR-031) |
| D32 | Condición de contratación | Cada experiencia puede guardar una de seis condiciones, o ninguna. No se extrae del PDF. El rótulo se imprime solo si hay valor y sigue el idioma del CV | Resuelta (ADR-032) |
| D33 | Postulaciones, seguimiento y link de la oferta | Entidad `Application` 1:1 con la oferta (estado manual de una lista fija, historial, link, notas, qué se envió, eliminar). `JobPosting` no cambia. Rutas anidadas `/postulaciones` y `/postulaciones/[id]` | Resuelta (ADR-033), implementada (4 de 4 secciones) |
| D34 | Carta de presentación con largo controlado | `TailoredCv.coverLetter`, una por oferta, solo con el CV `final`. Máximo de caracteres verificado por el código, guard determinista, evidencia por párrafo y revisión humana. Salida: copiar y `.txt` | Resuelta (ADR-034), sin implementar |

Ninguna decisión bloquea ya la Fase 0. D12 y D16 quedaron resueltas antes de la Fase 1. D15 quedó resuelta al implementar `ImportProfileFromPdf` (ADR-020). D18 y D14 quedaron resueltas con el análisis de la oferta (ADR-021, ADR-022). D13 y D19 quedaron resueltas al empezar la Fase 4 (ADR-023, ADR-024). Exportar con sugerencias `pending` quedó cerrado en ADR-025: no se exporta mientras quede alguna. D17 quedó resuelta con el CV de referencia (ADR-026). D26 no bloquea ninguna fase. D27 quedó resuelta con la Fase 3 del plan de auditoría (ADR-027). D28 quedó resuelta con la Fase 4.4 (ADR-028): la frase de categoría entra solo con un bullet citado que tenga la evidencia. D29 quedó resuelta con la Fase 5.2 (ADR-029): el informe avisa si la oferta pide un enlace a GitHub o a un portfolio y el perfil no tiene enlaces. D30 quedó resuelta con la Fase 6.1 (ADR-030): se puede reordenar los bullets de un empleo o de un proyecto, sin cambiar el texto. D31 quedó resuelta con la exportación en español o en inglés (ADR-031): la traducción es un documento revisado de la propuesta y no reemplaza el perfil. D32 quedó resuelta con la condición de contratación (ADR-032): es opcional, no la inventa la importación, y el PDF la imprime en el idioma del CV. D33 y D34 quedaron resueltas el 2026-11-30 (ADR-033, ADR-034) y todavía no tienen código: el listado de postulaciones con estados y link, y la carta de presentación con tope de caracteres.
