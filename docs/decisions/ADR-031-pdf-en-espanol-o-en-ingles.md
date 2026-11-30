# ADR-031: PDF en español o en inglés

- Estado: Aceptada (resuelve D31)
- Fecha: 2026-11-18

## Contexto

`displayLanguage` cambia los rótulos, los meses y el nombre del nivel, y el cuerpo queda en el idioma en que se escribió (ADR-022). Una oferta en el otro idioma se informa y el matching no traduce. Hacía falta poder bajar el PDF en español o en inglés sin convertir esa traducción en el perfil maestro ni en las sugerencias.

## Decisión

El catálogo es `es` o `en`. El idioma se elige en cada exportación y puede diferir del `displayLanguage` guardado en el perfil.

Si el idioma del texto ya es el elegido, no hay llamada al modelo. Los rótulos salen del diccionario de la plantilla. El nombre de un idioma hablado sale de un mapa fijo; si no está, se deja como está.

Si el idioma del texto es el otro, la exportación espera una traducción aceptada de esa propuesta. El grafo `translateCvGraph`, en `adapter-ai`, traduce por id: resumen, rol, bullets, descripción de proyecto, título de estudio y habilidades que no están en el diccionario. Empresa, institución, nombre de proyecto, habilidades del diccionario, contacto, foto, fechas y URLs se copian. El contacto no va al modelo (ADR-019).

`checkTranslation` es un guard de dominio, distinto del fabrication guard. Exige los mismos ids, rechaza una cifra que el campo de origen no tiene, y rechaza un término del diccionario que se agrega o que desaparece. Reintenta hasta 3 veces. La traducción queda `pending` hasta que se acepta. Una edición vuelve a correr el guard y deja el estado en `pending`. Si después cambia el cuerpo renderizado, la huella no coincide y hay que traducir de nuevo.

`CvExport` guarda el idioma. Una exportación anterior, sin ese dato, se lee con el `displayLanguage` de la instantánea. Una propuesta anterior se lee con la lista de traducciones vacía. No hay migración.

ADR-022 sigue vigente para el perfil, el matching y las sugerencias.

## Consecuencias

- En Revisión se elige Español o English. Exportar en el otro idioma pide traducir, revisar y aceptar. La vista previa de ese idioma aparece con la traducción aceptada.
- El fabrication guard no revisa este texto: una frase en inglés introduciría palabras que el perfil no tiene.
- El archivo se llama con el idioma y la versión, por ejemplo `Ada Lovelace-en-v1.pdf`.
