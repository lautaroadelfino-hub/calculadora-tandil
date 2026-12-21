# Novedad: la versión 48 de SICOSS (21/12/2026)

El `carga.json` de esta carpeta publica una novedad general. No toca ninguna
escala ni ninguna tabla. La pidió el dueño el 21/12/2026: "hoy salió la
versión v48 de SICOSS donde se presenta el F.931 con la implementación del
FAL […] estaría bueno hacer una novedad explicando eso e informando las
alícuotas nuevas para el cálculo".

## Qué dice y de dónde sale

- **La versión 48.** ARCA la habilitó el lunes 21/12/2026 en el Libro de
  Sueldos Digital, con el cálculo del FAL para el devengado de diciembre de
  2026. Lo dicen tres notas de ese día
  ([iProfesional](https://www.iprofesional.com/impuestos/472813-arca-habilita-calculo-fal-que-revisar-pagar-aporte),
  [Ignacio Online](https://www.ignacioonline.com.ar/fal-sicoss-version-48-libro-sueldos-digital)
  y el [CPCE de Formosa](https://cpcef.org.ar/sicoss-version-48-fal-liquidaciones-diciembre-2026/));
  no se encontró un aviso de ARCA con esa fecha. Que las declaraciones de
  diciembre de 2026 en adelante van con la versión 48 de "Declaración en
  línea" lo dice la Resolución General ARCA 5907/2026, art. 17, con el cambio
  de la 5915/2026.
- **El vencimiento.** 11, 12 y 13 de enero de 2027
  ([aviso de ARCA del 1/12/2026](https://www.argentina.gob.ar/noticias/fondo-de-asistencia-laboral-como-deberan-declarar-los-empleadores-desde-el-periodo)).
- **Las alícuotas.** Las cuatro filas del anexo de la Resolución General
  5907/2026, que se volvió a leer de la imagen oficial el 21/12/2026. Son las
  de la tabla de contribuciones de diciembre
  (`docs/acuerdos/contribuciones-2026-12`), que el sitio usa desde el
  15/12/2026. Van en el orden del anexo: SIPA, asignaciones familiares, Fondo
  Nacional de Empleo, INSSJP y FAL.
- **El botón** ("Ver la fuente") lleva al
  [texto actualizado de la Resolución 5907/2026](https://www.argentina.gob.ar/normativa/nacional/norma-430768/actualizacion),
  que trae el anexo.

## Cómo está escrita

Es más larga que las demás novedades: lleva una tabla. Cada régimen ocupa
dos renglones, el nombre y sus cinco alícuotas, porque en una tarjeta de
300 px una lista corrida no se puede leer. Los nombres son los del
desplegable de la calculadora, acortados.

## Cómo se carga

```
node scripts/cargarMes.mjs docs/acuerdos/sicoss-48-2026-12 --por-api
```

muestra qué haría (crear `novedades/sicoss-48-fal-2026-12`) y la huella del
plan. Con `--aplicar --huella=<la del ensayo>` la publica. Repetirla no la
duplica: la clave es el id del documento.
