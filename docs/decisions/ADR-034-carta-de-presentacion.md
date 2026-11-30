# ADR-034: Carta de presentación con largo controlado

- Estado: Aceptada (resuelve D34). Decidida, todavía sin implementar.
- Fecha: 2026-11-30

## Contexto

Además de adaptar el CV, el usuario quiere una carta de presentación para esa oferta, basada en ese CV, con un máximo de caracteres para hacerla corta, mediana o larga. La carta se guarda con la oferta y es opcional.

Es prosa libre, así que es donde más fácil se inventa experiencia. La regla central sigue: nunca se inventa experiencia ni conocimientos (ADR-018).

## Decisión

### Dónde vive

`TailoredCv` suma `coverLetter`, o null. Hay **una sola carta por oferta**: generar de nuevo la reemplaza. Un documento guardado sin el campo se lee con null, sin migración SQL. La carta comparte la instantánea del CV, así que la evidencia se valida contra ella.

### Cuándo se genera

Solo con el `TailoredCv` en estado `final`, igual que la exportación (ADR-025). La carta parte de `profileForRender`, es decir, del CV que se va a enviar con las sugerencias ya aceptadas.

### Qué guarda

`text`, `language` (`es` o `en`, por defecto el de la oferta), `maxChars`, `tone`, `focus` (instrucción libre) o null, `paragraphs` con su evidencia (bullets del perfil), `status` (`pending` o `accepted`), `sourceHash` (huella del CV renderizado, como en la traducción, ADR-031) y `createdAt`. Si el perfil cambia y la propuesta se regenera, la carta queda «desactualizada» y no se pisa en silencio.

### Control de largo

- Presets: corta ~600, mediana ~1.200 y larga ~2.000 caracteres, o un número libre.
- **El tope lo cumple el código, no el modelo.** Una regla de dominio exige `largo ≤ maxChars` y un piso blando de ~80 %, para que «larga» no salga corta. El grafo reintenta hasta 3 veces con el mensaje de cuánto se pasó o faltó.
- Cuentan todos los caracteres, con espacios y saltos de línea (un salto es 1). Saludo y firma entran: el modelo recibe el máximo menos ese margen, y el nombre se inserta después. Algunos portales cuentan el salto como 2, así que hay que dejar colchón.
- La pantalla muestra un contador en vivo. Editar a mano vuelve a validar el largo.

### Anti-invención

- Al modelo viaja `profileForModel` (sin contacto, ADR-019), la oferta y los `matchResults`. Solo se presenta como fortaleza lo cubierto o parcial; una brecha no.
- Un guard determinista nuevo en `domain`, sin LLM, reutiliza el control de términos de `checkFabrication`: rechaza cifras, fechas, empresas, acrónimos, tecnologías y nombres propios que el perfil no respalda. Permite el nombre de la empresa y el cargo de la oferta, que no son afirmaciones sobre el usuario.
- Cada párrafo cita evidencia del perfil.
- Revisión humana antes de dejarla `accepted`: aceptar o editar. Editar vuelve a correr el guard y el largo.
- Límite conocido: el guard no atrapa una afirmación cualitativa inventada («tengo mucho liderazgo»). Lo cubren la evidencia por párrafo, el prompt estricto y la revisión.

### Controles al generar

Tono (formal o cercano), instrucción libre opcional, y largo con presets o número libre. La instrucción libre no autoriza nada: el guard sigue rechazando lo que el perfil no tiene.

### Salida

En esta etapa, copiar al portapapeles y descargar `.txt`. El PDF A4 queda fuera: si se hace después, reutiliza `renderer` con una plantilla nueva en `adapter-cv-template`, y el contacto se inserta al renderizar.

### Capas

- `domain`: `CoverLetter`, regla de largo, guard de carta.
- `application`: puerto `CoverLetterWriter`; casos de uso `generateCoverLetter` y `reviewCoverLetter`.
- `adapter-ai`: `generateCoverLetterGraph`, sin estado persistente, con reintentos por guard y por largo. Versión de fixture para `E2E_FIXTURES`.
- `api`: endpoints bajo `/jobs/:id/proposal/cover-letter`.
- `web`: pestaña Carta en `/postulaciones/[id]`.

### Privacidad

Viaja lo mismo que ya viaja al proponer cambios. No hay un consentimiento nuevo. El contacto no va al modelo.

## Consecuencias

- Una sola carta: quien quiera una corta para el portal y una larga para el email tiene que regenerar. Se puede ampliar a una lista más adelante, con otro ADR.
- La instantánea del CV y la carta quedan en el mismo documento: crece el `jsonb` de `TailoredCV`.
- El guard de carta es distinto del fabrication guard de sugerencias y de `checkTranslation` (ADR-031).
