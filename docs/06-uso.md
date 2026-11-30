# 06 - Uso

Recorrido para una persona: levantar CV Tailor, confirmar el perfil, pegar una oferta, revisar los cambios y descargar el PDF. Un solo usuario local, sin login.

## 1. Primera vez

Hace falta Docker, Node `24.19.0` (`.nvmrc`) y pnpm `12.18.0`.

1. Copiá `.env.example` a `.env`.
2. Completá `OPENAI_API_KEY`. El ejemplo ya trae `LLM_PROVIDER=openai` y `LLM_MODEL=gpt-6-luna`. Dejá `LLM_TEMPERATURE` vacía: ese modelo solo acepta la temperatura por defecto.
3. Dejá `LANGSMITH_TRACING=false` salvo que quieras trazas. Con `true` hacen falta `LANGSMITH_API_KEY` y `LANGSMITH_PROJECT`, y el texto que sí viaja al modelo queda guardado en LangSmith.
4. En la raíz del repo: `pnpm install`.
5. `pnpm compose`. Usa `docker-compose.dev.yml`: monta el repo y la pantalla se recarga al cambiar el código. Hace falta el `node_modules` del host. La terminal queda ocupada mientras los contenedores corren.
6. En otra terminal, con Postgres ya en marcha: `pnpm db:migrate`. Sin eso, confirmar el perfil, analizar una oferta o proponer cambios falla.

Abrí `http://localhost:3000`, o el puerto de `WEB_PORT` si lo cambiaste en el `.env`. La raíz abre Perfil. El encabezado fijo tiene Perfil, Postulaciones y Nueva oferta, y tiene que decir «API disponible.». Nueva oferta y la pestaña Revisión de una postulación piden un perfil confirmado. Si falta ese paso, la página lo dice y enlaza al anterior. `/oferta` y `/revision` ya no son pantallas: llevan a la última postulación, en su pestaña Oferta o Revisión, o a Nueva oferta si todavía no hay ninguna.

`pnpm compose:prod` levanta la imagen compilada, sin esa recarga. `pnpm dev` sirve `web`, `api` y `renderer` en el host y lee el `.env`; el PDF igual se genera con el Chromium de la imagen de `renderer`, así que para exportar conviene Compose.

Para frenar Compose: Ctrl+C en la terminal de `pnpm compose`.

## 2. Importar y confirmar el perfil

En Perfil, la primera vez, antes de elegir el PDF, la pantalla explica que el texto se envía a OpenAI. De ese texto se quitan emails y teléfonos. El nombre, la ubicación y los enlaces pueden seguir. El bloque de contacto queda vacío y lo completás vos. El aviso también dice si LangSmith está apagado o activo. **Entiendo, continuar** guarda esa aceptación en el navegador (`cv-tailor.llm-consent`). Para volver a verla, borrala en los datos del sitio y recargá sin un perfil guardado.

**Importar** pide un PDF con texto seleccionable, de hasta 10 MiB. Un archivo vacío, que no es PDF, más grande o sin texto seleccionable se rechaza en la pantalla, con el motivo. Importar, analizar, proponer y traducir pueden tardar más de un minuto: la pantalla espera hasta cinco. Si se recarga antes, el borrador de la importación se pierde; un análisis que la API ya guardó vuelve a aparecer.

Después corregí el borrador. Para poder confirmar hacen falta el nombre, el idioma del texto (una etiqueta corta, por ejemplo `es`) y, en cada bloque que hayas dejado, lo mínimo: organización y rol en cada experiencia, institución y título en cada formación, y nombre en cada proyecto. Una habilidad repetida no se confirma. El origen de una habilidad es «Extraída del CV» o «Declarada por vos».

El idioma del CV elige los rótulos y los meses del PDF (`Español` o `English`) y no traduce el texto. Los idiomas hablados son opcionales: cada fila tiene el nombre y el nivel (nativo, A1…C2). Español nativo e inglés B1 son dos filas. No salen del PDF importado. En cada experiencia, Condición también es opcional: tiempo completo, medio tiempo, contrato, freelance, pasantía o voluntariado. «Sin especificar» no se imprime. Tampoco sale del PDF importado. La foto de perfil también es opcional, circular en el PDF, en JPEG, PNG o WebP y de hasta 1 MiB. Teléfono, email, enlaces y ubicación se imprimen en una sola línea, en ese orden y separados por « · », sin iconos. Cada enlace imprime la URL, sin el rótulo.

**Confirmar perfil** lo guarda. El aviso pasa a «Perfil confirmado y guardado.». Al recargar, vuelve ese perfil. Lo que no confirmaste se pierde al recargar. **Importar otro PDF** avisa que se pierde la corrección todavía no confirmada; el perfil ya guardado sigue hasta que confirmes el nuevo. El PDF original no se guarda.

Un nombre de una sola palabra se puede confirmar. Debajo del campo, la pantalla avisa que el PDF imprime ese texto tal cual. Un apellido con guion, como García-López, cuenta como una sola palabra.

Si la oferta pide TypeScript, testing, SOLID o arquitectura hexagonal y el CV no lo trae, escribilo en un bullet de un empleo o de un proyecto. Una habilidad declarada, sin ese bullet, deja el requisito en brecha; igual se puede reordenar en una propuesta. El inglés técnico se carga como idioma hablado, con su nivel.

El índice salta a Contacto, Resumen, Idioma, Idiomas hablados, Experiencia, Formación, Habilidades y Proyectos. En una pantalla ancha queda fijo al costado.

## 3. Pegar la oferta

En Nueva oferta, en **Analizar oferta**, pegá el texto y, si querés, el link de la oferta (solo `http` o `https`; no se descarga nada). El máximo es 50.000 caracteres. El texto se envía a OpenAI para clasificar requisitos y keywords, sin traducir. Un texto vacío no se envía. Sin un perfil confirmado, la página no muestra el formulario.

**Analizar** abre la postulación (`/postulaciones/<id>`), en la pestaña Oferta. Arriba están el título, la empresa y el idioma, y el seguimiento: estado, fecha de postulación, link, PDF enviado y notas (ver «Postulaciones» más abajo). Después, el recuento: cubiertos, parciales y brechas. Mientras el análisis está en curso, el botón dice «Analizando…» y se ve un spinner. Requisitos y Keywords son dos pestañas. Cada requisito queda cubierto, parcial o brecha, con los bullets que lo sostienen. Si hay una nota, se lee debajo del estado: por ejemplo, que Qdrant respalda la categoría y no alcanza para cubrir el requisito, y si ese bullet es de un empleo o de un proyecto. Cada keyword dice si está en el perfil y, por tanto, si se puede incorporar. Si el idioma de la oferta y el del perfil difieren, un aviso lo dice y el informe no traduce. Si el texto pide un enlace a GitHub o a un portfolio y el perfil no tiene enlaces, otro aviso lo dice, en su propio recuadro. Un enlace cualquiera alcanza para que no aparezca. GitHub como tecnología, por ejemplo GitHub Actions o GitHub/GitLab, no dispara ese aviso.

La misma oferta, con el mismo texto, no vuelve a llamar al modelo. **Actualizar cobertura** vuelve a comparar contra el perfil confirmado, también sin llamarlo. Cada oferta analizada queda como una postulación en la lista, y se abre desde ahí.

### Postulaciones

**Postulaciones** (`/postulaciones`) lista todas, las más nuevas primero. Cada fila muestra la empresa y el título (con enlace a la postulación), el estado, que se cambia ahí mismo, el link, la fecha de creación y la de postulación, la cobertura («5 de 8» es cubiertos sobre total, tomada de la propuesta guardada), el estado del CV (sin propuesta, borrador, en revisión o final) y los PDF, con una descarga por versión e idioma. Se puede filtrar por estado, buscar por empresa o título y ordenar por creación o por postulación. **Eliminar** pide confirmación y borra la oferta, la propuesta y los PDF: no se deshace.

En la pestaña Oferta de una postulación, **Estado** se guarda al elegirlo y el resto con **Guardar**: fecha de postulación, link, **PDF enviado** (una versión exportada) y notas. La primera vez que pasa a «Postulada» se toma la fecha de hoy y se registra la última versión de PDF, si hay; ambas se pueden corregir. El historial lista cada cambio de estado con su fecha.

## 4. Revisar y previsualizar

En la pestaña Revisión de la postulación, **Proponer cambios** arma la propuesta. Si ya existe para este perfil y esta oferta, **Actualizar propuesta** la reutiliza; si el perfil cambió, la genera de nuevo. Al modelo va el perfil sin contacto. Solo quedan reformulaciones que el perfil ya respalda: una herramienta, una empresa, una cifra o una fecha nuevas se descartan. Si no queda ningún cambio así, la pantalla lo dice y no hay PDF para exportar.

Cada sugerencia muestra el antes, el después, el motivo y la evidencia. Un orden de bullets, además, nombra el empleo (el rol y la organización) o el proyecto (su nombre). Aceptarlo cambia el orden y deja el texto de cada bullet igual: no agrega ni borra ninguno. Editar una frase de esa lista no se guarda. Mientras está pendiente podés:

- **Aceptar**, si el texto ya se sostiene.
- Editar el campo y **Guardar edición**. Si el texto nuevo no se sostiene, no se guarda y el aviso lo dice.
- **Rechazar**. Queda el texto original.

La vista previa, a la derecha, es el mismo HTML que después se exporta. Se actualiza al aceptar, guardar o rechazar. Lo que todavía está en el campo entra cuando lo guardás. Una sugerencia pendiente o rechazada deja el texto original en esa vista. El contacto va en una sola línea de texto, sin iconos: teléfono, email, la URL de cada enlace y la ubicación. El rótulo del enlace no se imprime. Experiencia y formación salen de la más reciente a la más vieja: un puesto o un estudio en curso va primero, y uno sin fechas queda al final. En Perfil siguen en el orden en que los cargaste. Si elegiste una condición, se lee en la fecha del puesto: en español «Tiempo completo» y en inglés «Full-time», y el resto de la lista igual.

Mientras una de estas acciones corre, su botón dice en qué está («Analizando…», «Exportando…», «Guardando…», y el resto igual). Los demás quedan deshabilitados con su rótulo habitual.

## 5. Exportar el PDF

Cuando la propuesta está en `final`, arriba se elige **Español** o **English**. **Exportar PDF** baja el documento en ese idioma y suma una versión. Debajo queda **Descargar versión 1 · Español**, **Descargar versión 2 · English**, y las que sigan. El archivo lleva el idioma y la versión. Esos PDF quedan en el volumen `files` de Compose.

Si el texto del CV ya está en el idioma elegido, no hay otra llamada al modelo: cambian los rótulos, los meses y el nombre del nivel. Si el texto está en el otro, primero va **Traducir al inglés** o **Traducir al español**. Cada frase se ve junto al original. Se puede corregir una línea y **Guardar edición**. **Aceptar traducción** habilita la vista previa y el PDF en ese idioma. Una cifra nueva, o una tecnología que el campo no tenía, no se guarda. Si después cambiara el cuerpo ya aceptado, esa traducción queda vieja y hay que generarla de nuevo. El perfil, el matching y las sugerencias siguen en el idioma original.

Si el navegador no llega al servidor, el aviso es «No hay conexión con el servidor.». Si la respuesta no trae el error de la API, es «No se pudo completar la operación.». Si la API manda su mensaje (por ejemplo «No se pudo generar el PDF.»), se muestra ese. El formulario se conserva.

## 6. Qué queda guardado

En PostgreSQL: el perfil confirmado, cada oferta analizada, su postulación (estado, historial, link, fecha, PDF enviado y notas) y la propuesta de cada par perfil-oferta, con el estado de las sugerencias y la lista de versiones. Eliminar una postulación borra todo eso y sus PDF. El informe de cobertura se calcula al leer y no se guarda. El PDF de la importación no se guarda. Los PDF exportados sí.

## 7. Prueba automática del recorrido

`pnpm test:e2e` abre la pantalla con Playwright y recorre Perfil, Postulaciones y una postulación: importar, confirmar, ver el listado vacío, analizar una oferta con link, revisar, aceptar y exportar, pasar a «Postulada» y guardar notas, filtrar, buscar y cambiar el estado en el listado, descargar el PDF desde la fila, comprobar que `/oferta` y `/revision` redirigen, y eliminar la postulación con confirmación. Usa la Postgres de `DATABASE_URL`, en la base `cv_tailor_e2e`, y vacía esas tablas (perfil, ofertas, propuestas y postulaciones) al empezar. El proceso de `api` arranca con `E2E_FIXTURES=true` y sin `OPENAI_API_KEY`: el extractor, el analizador y el proponedor devuelven un perfil, una oferta y una reformulación fijos. El PDF de la descarga lo sirve un proceso del propio test en `POST /pdf`, en los puertos 3025 (`web`), 3026 (`api`) y 3027 (ese PDF).

Hace falta que el host llegue a Postgres. `pnpm compose` publica `DB_PORT` (5432 si no lo cambiaste). La primera corrida descarga el Chromium de `@playwright/test`. Esta prueba no entra en `pnpm check` ni en el CI.
