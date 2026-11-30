# ADR-032: Condición de contratación

- Estado: Aceptada (resuelve D32)
- Fecha: 2026-11-19

## Contexto

El curso de filtros pide que cada empleo deje clara la relación con la empresa. El perfil guardaba rol, organización, fechas y ubicación, y no la condición. Hacía falta un dato opcional, con una lista corta, sin inventarlo al importar el PDF.

## Decisión

Cada `Experience` suma `engagement`, o null. Los valores son `full_time`, `part_time`, `contract`, `freelance`, `internship` y `volunteer`.

- En Perfil es un desplegable. La opción vacía es «Sin especificar» y se guarda como null.
- La importación del PDF deja el campo en null. El extractor no tiene ese dato en el esquema, y el prompt le pide que no lo meta en el rol ni en un bullet.
- Un documento ya guardado, sin el campo, se lee con null. No hay migración.
- La plantilla imprime el rótulo solo si hay valor, en la línea de la fecha y antes de la ubicación. El texto sigue `displayLanguage`: «Tiempo completo» o «Full-time», y el resto de la lista igual. No es un campo de la traducción: el cuerpo no cambia.
- El valor no autoriza una frase nueva en un bullet. El fabrication guard sigue mirando el texto del perfil, no este rótulo.

## Consecuencias

- La forma impositiva (relación de dependencia, monotributo) y la modalidad (remoto, híbrido, presencial) no entran en este campo.
- Sumar otra condición exige ampliar el enum, el desplegable y los dos rótulos.
