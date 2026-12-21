# Novedades: la versión 48 de SICOSS y las alícuotas del agro (21/12/2026)

El `carga.json` de esta carpeta publica dos novedades generales. No toca
ninguna escala ni ninguna tabla. Las pidió el dueño el 21/12/2026: "hoy salió
la versión v48 de SICOSS donde se presenta el F.931 con la implementación del
FAL […] estaría bueno hacer una novedad explicando eso e informando las
alícuotas nuevas para el cálculo". Vio el borrador de la primera y preguntó
por el agro ("¿calculaste para agropecuario?"): esas alícuotas "no las
publicaron", las había sacado él de un F.931, y las aportó.

## La de SICOSS: qué dice y de dónde sale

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

## La del agro: qué dice y de dónde sale

- **Por qué no está en el anexo.** El anexo es para el empleador que paga
  los cuatro subsistemas. El del agro no paga el Fondo Nacional de Empleo:
  en su lugar va el 1,5 % del RENATRE (Ley 25.191, art. 14), que el FAL no
  toca. El 21/12/2026 no se encontró ninguna publicación con las alícuotas
  del agro.
- **De dónde salen.** De un F.931 de diciembre de 2026, hecho con la versión
  48, y de su nómina: los de un empleador agrario MiPyME, que aportó el dueño
  el 21/12/2026. No están en el repositorio ni se copia nada de ellos acá:
  tienen los datos del empleador y del trabajador. La nómina trae el importe
  de cada contribución: el Fondo de Empleo en cero, y SIPA, INSSJP y
  asignaciones familiares, que juntas son justo el 14,56 % de la
  remuneración 10.
- **La cuenta.** Sin el Fondo de Empleo, el 18 % de antes queda en 17,06:
  10,77 de SIPA, 1,59 de INSSJP y 4,70 de asignaciones familiares. El FAL de
  2,5 sale de esas tres en la misma proporción (Decreto 408/2026, art. 24),
  así que cada una es la de antes × 14,56 / 17,06: 9,1917, 1,3570 y 4,0113.
  Es la regla que arma el anexo (10,77 × 15,5 / 18 = 9,27). Con las alícuotas
  sin redondear, los importes de la nómina dan al centavo: el INSSJP y las
  asignaciones redondeados, y SIPA por diferencia contra el 14,56 %
  (calculado directo da un centavo más).
- **Por qué con cuatro decimales.** Con dos (9,19, 1,36 y 4,01) el total da
  igual, pero cada contribución se aparta de la que calculó ARCA: unos $ 47
  en el INSSJP de ese sueldo. Con cuatro, menos de un peso.
- **Lo que no dice.** El agro que no es MiPyME paga 1 % de FAL. Con la misma
  regla le quedarían 10,1387 de SIPA, 4,4245 de asignaciones y 1,4968 de
  INSSJP, pero eso no se vio en ninguna declaración: no se publica hasta
  verlo.
- **No lleva botón:** ninguna norma trae esas alícuotas.

## Cómo están escritas

La de SICOSS es más larga que las demás novedades: lleva una tabla. Cada
régimen ocupa dos renglones, el nombre y sus cinco alícuotas, porque en una
tarjeta de 300 px una lista corrida no se puede leer. Los nombres son los
del desplegable de la calculadora, acortados.

El agro va en una tarjeta aparte. Sumado a la primera la dejaba en 24
renglones, y hacía falta un cero en el lugar del Fondo de Empleo. Sola es
corta y cada alícuota lleva su nombre. Las dos tienen la misma fecha; queda
primero la de SICOSS porque, con la fecha igual, las novedades salen en el
orden de su id.

## Cómo se carga

```
node scripts/cargarMes.mjs docs/acuerdos/sicoss-48-2026-12 --por-api
```

muestra qué haría (crear `novedades/sicoss-48-fal-2026-12` y
`novedades/sicoss-48-fal-agro-2026-12`) y la huella del plan. Con
`--aplicar --huella=<la del ensayo>` las publica. Repetirla no las duplica:
la clave es el id del documento.
