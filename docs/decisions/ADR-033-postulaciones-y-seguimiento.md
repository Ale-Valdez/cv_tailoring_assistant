# ADR-033: Postulaciones, seguimiento y link de la oferta

- Estado: Aceptada (resuelve D33). Implementada: las cuatro secciones de la Fase 6 están hechas (dominio y persistencia, casos de uso y API, pantalla, e2e y documentación). La prueba e2e espera su primera corrida en el host.
- Fecha: 2026-11-30

## Contexto

Hoy la app trabaja con una sola oferta: Oferta y Revisión leen `GET /jobs/current`, que devuelve la última por `updatedAt`. Analizar otra deja la anterior fuera de la pantalla. Hace falta ver todas las postulaciones con su PDF, su oferta y su fecha, darles seguimiento con un estado que cambia el usuario, y guardar el link de la oferta.

`JobPosting` es el resultado de un análisis y su clave es el hash del texto (ADR-021): pegar el mismo texto devuelve la fila existente. Los datos que carga el usuario no pertenecen ahí.

## Decisión

### Entidad `Application`

Una entidad nueva, 1:1 con `JobPosting`, guarda lo que el usuario carga. `JobPosting` no cambia.

- Campos: `id`, `jobPostingId` (único), `status`, `statusHistory` (cada cambio con su fecha), `sourceUrl` o null, `notes` o null, `appliedAt` o null, `sentWith` o null, `createdAt`, `updatedAt`.
- Se crea sola al analizar una oferta, con estado `saved`. Una oferta que ya existía y no tiene `Application` se lee con el estado `saved` por defecto, sin migración de datos.
- Persistencia como en ADR-013: tabla `Application` con las columnas consultables (`jobPostingId` único, `status`, fechas) y el agregado en `document` (`jsonb`), validado con Zod al leer y al escribir.

### Estados

Los cambia el usuario a mano, y cualquier estado puede pasar a cualquier otro: `saved`, `applied`, `in_process`, `interview`, `technical_test`, `offer_received`, `accepted`, `rejected`, `no_response` y `withdrawn`. Los rótulos en pantalla son Guardada, Postulada, En proceso, Entrevista, Prueba técnica, Oferta recibida, Aceptada, Rechazada, Sin respuesta y Descartada por mí.

Cada cambio agrega una entrada al historial. La primera vez que pasa a `applied`, `appliedAt` toma esa fecha. El usuario puede corregirla.

### Link de la oferta

`sourceUrl` es opcional, editable en la oferta y se puede cargar al analizar. Solo se aceptan `http` y `https`, con un largo máximo. Se muestra con `rel="noopener noreferrer"`. No se descarga ni se scrapea: ADR-021 sigue vigente.

### Extras incluidos

- **Notas** libres por postulación.
- **Qué se envió.** Al marcar `applied`, el usuario puede elegir la versión de PDF (`exportId`, por defecto la última) y registrar la carta. `sentWith` guarda `exportId` y una copia del texto de la carta en ese momento, porque hay una sola carta por oferta y generar de nuevo la reemplaza (ADR-034).
- **Eliminar** una postulación. Borra la `Application`, el `TailoredCv`, los PDF de `FileStorage` y también el `JobPosting`: si la oferta quedara, reaparecería como `saved`. Pegar el mismo texto después la vuelve a analizar. La pantalla pide confirmación. `FileStorage` suma `delete(key)`.

### Listado

`/postulaciones` muestra por fila: empresa, título, estado (editable en la fila), link, fecha de creación y de postulación, cobertura (cubiertos sobre total, desde los `matchResults` guardados, sin recalcular), estado del CV (sin propuesta, en revisión o final), los PDF con descarga por versión e idioma, y si hay carta. Tiene filtro por estado, búsqueda por empresa y orden por fecha.

### Capas

- `domain`: `Application`, estados, historial, validación del link.
- `application`: puerto `ApplicationRepository`; casos de uso `listApplications`, `updateApplication`, `deleteApplication` y la creación al analizar. `JobPostingRepository` y `TailoredCvRepository` suman `list()` (y `delete`) para armar el listado en un caso de uso, sin un puerto de lectura aparte.
- `adapter-persistence`: modelo Prisma `Application` y migración.
- `contracts` y `api`: `GET /applications`, `GET` y `PATCH /jobs/:id/application`, `DELETE /jobs/:id`. `/jobs/current` queda declarada antes de `/jobs/:id`.
- `web`: rutas anidadas. `/postulaciones` es el listado y `/postulaciones/[id]` agrupa Oferta, Revisión y Carta. `JobFlow` recibe el id de la oferta en vez de leer `/jobs/current`. `/oferta` y `/revision` redirigen a la última. El encabezado pasa a Perfil, Postulaciones y Nueva oferta. Hay que actualizar `tests/e2e`.

## Detalles de la implementación (sección 2)

- El resumen de una fila (`ApplicationSummary`) es una función pura del dominio, `summarizeApplication`. Si una oferta tiene varias propuestas (por ejemplo, de perfiles distintos), el listado usa la más reciente. `coverage` es `null` sin propuesta; `cvStatus` es `none`, `draft`, `in_review` o `final`.
- `GET /applications` devuelve la lista ordenada por fecha de creación, de la más nueva a la más vieja. El filtro por estado, la búsqueda por empresa y el orden elegido por el usuario son de la pantalla.
- `PATCH /jobs/:id/application` acepta `status`, `sourceUrl`, `notes`, `appliedAt` y `sentWith`. `appliedAt` es una fecha ISO o `AAAA-MM-DD`; esta última se guarda a mediodía UTC. `sentWith` es `{ exportId }` y el `exportId` tiene que ser de una versión de PDF de esa oferta. Si no hay cambios, no se guarda ni cambia `updatedAt`. Un dato inválido no deja guardado ni el estado.
- Al pasar a `applied`, si `sentWith` no viene ni estaba registrado y la oferta tiene PDF, se registra la última versión. Un `applied` posterior no pisa lo registrado.
- `sentWith.coverLetter` queda en null hasta la Fase 7: ahí se copia el texto de la carta (ADR-034). El listado tampoco informa todavía si hay carta.
- `DELETE /jobs/:id` responde 204. Borra los PDF, la propuesta, la postulación y, al final, la oferta, para que un fallo a mitad se pueda repetir. Una oferta inexistente responde 404 `job_not_found`.

## Detalles de la implementación (sección 3)

- Rutas: `/postulaciones` (listado), `/postulaciones/nueva` (Nueva oferta, el formulario de análisis) y `/postulaciones/[id]`. El `id` de la ruta es el de la oferta (`jobPostingId`), porque todos los endpoints de la oferta se indexan así. `/postulaciones/nueva` es un segmento fijo y gana a `[id]`.
- `/postulaciones/[id]` tiene las pestañas Oferta y Revisión, con una sola instancia de `JobFlow`: cambiar de pestaña no recarga nada. `?vista=revision` abre Revisión, y es adonde redirige `/revision`. La pestaña Carta llega con la Fase 7. Una oferta inexistente muestra «No se encontró la postulación.».
- `JobFlow` recibe `jobId` (o `null` en Nueva oferta) y `view` (`offer`, `review` o `new`). Carga la oferta con `GET /jobs/:id`. Sin perfil confirmado, la pestaña Oferta se ve igual (el informe de cobertura trae el aviso), y Revisión y Nueva oferta piden confirmarlo.
- Nueva oferta acepta un link opcional. Se manda con `PATCH /jobs/:id/application` después de analizar, sin tocar `POST /jobs/analyze`. Si el `PATCH` falla, la oferta ya quedó analizada: se avisa y volver a enviar el mismo texto reintenta el link (ADR-021). Al terminar, abre la postulación.
- El seguimiento (estado, fecha, link, PDF enviado y notas) está arriba del informe, en la pestaña Oferta. El estado se guarda al elegirlo. El resto se guarda con «Guardar», que manda solo los campos que cambiaron: guardar sin tocar nada no reescribe la fecha. Si el servidor completa algo por su cuenta (al pasar a «Postulada» pone la fecha y la última versión de PDF), se toma lo nuevo en los campos que el usuario no tocó.
- El listado busca por empresa **o título** (la oferta puede no tener empresa). El filtro por estado, la búsqueda y el orden (creación o postulación) corren en el navegador sobre lo que devuelve `GET /applications`. Cobertura se muestra como «cubiertos de total». El listado no informa de la carta hasta la Fase 7.
- Eliminar pide confirmación en el lugar y vuelve al listado (desde la postulación) o saca la fila (desde el listado).
- `/oferta` y `/revision` siguen existiendo solo para redirigir, con `GET /jobs/current`.
- Los selectores de la pantalla (`LabeledSelect`) llevan el rótulo al lado y no envolviéndolos, para que su nombre accesible sea solo «Estado», «PDF enviado» u «Ordenar por».

## Detalles de la implementación (sección 4)

- `tests/e2e/recorrido.spec.ts` es un solo recorrido en pasos (`test.step`): perfil, listado vacío, Nueva oferta con link, Revisión con exportación, paso a «Postulada» (fecha y PDF enviado completados), notas, listado (fila, filtros, búsqueda, cambio de estado, descarga), redirecciones de `/oferta` y `/revision`, y eliminar con cancelar y confirmar. Termina con `GET /api/applications` vacío y `/oferta` llevando a Nueva oferta.
- El arnés (`serve.ts`) vacía también `Application` al empezar.
- La prueba no corre en `pnpm check` ni en el CI (ADR-016, Fase 5.4) y todavía no se ejecutó: el entorno donde se escribió no tenía Postgres ni Chromium. Los selectores se escribieron contra el código y pasan `tsc`.

## Consecuencias

- Un solo usuario y pocas filas: el listado lee todo y se ordena en memoria. Si crece, se pagina.
- El estado y el link no cambian el análisis ni el matching, y el hash de la oferta tampoco.
- `JobPosting` sigue sin saber de seguimiento: se puede volver a analizar sin perder estado.
- Eliminar es irreversible. No hay papelera.
