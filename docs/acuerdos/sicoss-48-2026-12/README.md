# Novedades: la versión 48 de SICOSS y las alícuotas del agro (21/12/2026)

El `carga.json` de esta carpeta publica dos novedades generales, y la primera
lleva su nota: el artículo completo, que se lee en
`/novedades/nota/sicoss-48-fal-2026-12`. No toca ninguna escala ni ninguna
tabla. Las pidió el dueño el 21/12/2026: "hoy salió
la versión v48 de SICOSS donde se presenta el F.931 con la implementación del
FAL […] estaría bueno hacer una novedad explicando eso e informando las
alícuotas nuevas para el cálculo". Vio el borrador de la primera y preguntó
por el agro ("¿calculaste para agropecuario?"): esas alícuotas "no las
publicaron", las había sacado él de un F.931, y las aportó.

**Las dos tarjetas están publicadas en el sitio desde el 21/12/2026**, por la
API de cargas (huella `ba8cabac…`, respaldo
`cargas/20261221T180831Z-ba8cabac`). El dueño aprobó el texto reescrito ese
día (ver "Cómo están escritas"). **La nota se publicó ese mismo día**, con la
página de notas ya en el sitio y con el visto bueno del dueño ("Publicar la
nota"): huella `8a01d7b4…`, respaldo `cargas/20261221T192051Z-8a01d7b4` (ver
"La nota").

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
- **Las alícuotas.** Las del anexo de la Resolución General 5907/2026, que
  se volvió a leer de la imagen oficial el 21/12/2026. Son las de la tabla
  de contribuciones de diciembre (`docs/acuerdos/contribuciones-2026-12`),
  que el sitio usa desde el 15/12/2026. La tarjeta trae sólo las de una
  MiPyME, que es el régimen predeterminado de la calculadora; las cuatro
  filas van en la nota (ver "Cómo están escritas").
- **El RIFL.** Es el único caso en que el FAL encarece el costo. Por las
  altas del Régimen de Incentivo a la Formalización Laboral (modalidad 710:
  2 % para SIPA, Fondo de Empleo y asignaciones familiares y 3 % de INSSJP
  durante 48 meses,
  [Ley 27.802](https://biblioteca.arca.gob.ar/dcp/LEY_C_027802_2026_02_27),
  art. 159) el FAL se paga igual, pero las otras contribuciones no bajan:
  Ley 27.802, art. 76;
  [Decreto 315/2026](https://biblioteca.arca.gob.ar/dcp/DEC_C_000315_2026_04_30),
  art. 8;
  [Decreto 408/2026](https://biblioteca.afip.gob.ar/dcp/DEC_C_000408_2026_05_29),
  art. 24, y la
  [página de ARCA sobre la contribución](https://www.arca.gob.ar/fal/caracteristicas/contribucion.asp).
  Se miró el 21/12/2026, cuando el dueño preguntó si había "alguno más
  diferenciado que tengamos que tener en cuenta". Va en la nota; en la
  tarjeta no entra. La calculadora no tiene ese régimen.
- **El botón.** Con la nota dice "Leer la nota" y lleva a su página. Hasta
  entonces la tarjeta dice "Ver la fuente" y lleva al
  [texto actualizado de la Resolución 5907/2026](https://www.argentina.gob.ar/normativa/nacional/norma-430768/actualizacion),
  que trae el anexo; ese link pasa a "Normativa", al pie de la nota.

## La del agro: de dónde sale

- **La novedad da las alícuotas y nada más.** El primer borrador contaba que
  salían de un F.931. El dueño lo hizo sacar el 21/12/2026: "eso te lo pasé
  yo para sacar el dato, no para que lo chusmees en la noticia"; "hay que
  informarlo sí, porque sirve, pero no como lo redactás". De dónde salen
  queda sólo en este archivo.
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

## Los otros casos que se miraron (21/12/2026)

Ninguno va en las tarjetas. La nota dice quiénes no pagan FAL (los del
primer punto); de los demás no hay con qué dar un número.

- **Construcción y casas particulares** no pagan FAL: las leyes 22.250 y
  26.844 son las únicas que excluye el art. 58 de la Ley 27.802. Tampoco el
  sector público (Decreto 408/2026, art. 2;
  [página de ARCA](https://www.arca.gob.ar/fal/caracteristicas/exclusiones.asp)).
- **El agro con convenio de corresponsabilidad gremial** (Ley 26.377): el
  Decreto 408/2026, art. 2, encarga normas complementarias a la Secretaría
  de Trabajo y a ARCA. No se encontró ninguna.
- **Las alícuotas adicionales** de los regímenes diferenciales o especiales
  (el 2 % del agro) quedan enteras: Decreto 408/2026, art. 24. Así vino en
  el F.931.
- **Los regímenes de reducción.** El FAL se calcula entero (Resolución
  5907/2026, art. 15) y, si es más que las contribuciones que quedan por
  pagar, el sobrante no pasa a otro mes (art. 9).
- **Jubilados que siguen trabajando y colegios privados.** Pagan
  contribuciones con un esquema propio y ninguna norma dice cómo quedan con
  el FAL. Por la regla del art. 24 saldría, como en el agro, de lo que cada
  uno paga y en la misma proporción. No se publica sin ver una declaración.

## Cómo están escritas

En oraciones completas, con cada alícuota al lado de su nombre.

La primera versión traía los cuatro regímenes del anexo en filas de cinco
números separados por puntos, con una frase arriba que decía el orden, y
frases cortadas con dos puntos ("no se descuenta: se suma"). El dueño la vio
el 21/12/2026 y la rechazó entera: "muy mal redactado, no se entiende nada",
"se nota la IA". Las dos tarjetas se reescribieron ese día, mirando cómo
contaron la noticia Ignacio Online e iProfesional (por el registro; ninguna
de las dos da alícuotas).

La de SICOSS da las alícuotas de una MiPyME y no las de los cuatro
regímenes: escritas así, con su nombre, no entran en una tarjeta. La tabla
completa necesita una página.

El agro va en una tarjeta aparte, con la misma fecha; queda primero la de
SICOSS porque, con la fecha igual, las novedades salen en el orden de su id.

## La nota

El 21/12/2026 el dueño pidió además "algo piola tipo portal de noticias como
Errepar, Ignacio Online", para que el sitio aparezca en Google cuando la
gente busca el tema. Vio la nota en un boceto, dibujado sobre la página de
novedades, y lo aprobó ese día ("Tarjetas y portal").

La nota es el campo `nota` de la novedad de SICOSS, en el `carga.json`: lo
de las dos tarjetas, más la tabla de los cuatro regímenes, el RIFL y quiénes
no pagan FAL. Cómo se escribe una nota, en `lib/notas.js`; cómo se ve, en
`docs/diseno.md` ("La nota de una novedad").

- **El título de la nota** no es el de la tarjeta: "SICOSS versión 48: cómo
  quedan las contribuciones patronales con el FAL". La tarjeta conserva el
  suyo y su texto, que son los que aprobó el dueño.
- **Normativa.** La Ley 27.802 (Título II), el Decreto 408/2026 y la
  Resolución General ARCA 5907/2026, cada una con su link. Los tres
  respondían el 21/12/2026.
- **"Calculá con estas alícuotas"** lleva a las tres calculadoras
  publicadas, con Comercio primero. Si un convenio dejara de tener
  calculadora, la carga no pasa hasta sacarlo de la lista.
- **La tarjeta del agro no cambia:** no tiene nota propia. Sus alícuotas van
  también adentro de la nota, en "Empleadores agrarios".

## Cómo se carga

```
node scripts/cargarMes.mjs docs/acuerdos/sicoss-48-2026-12 --por-api
```

muestra qué haría y la huella del plan; con `--aplicar --huella=<la del
ensayo>` lo publica. La carga de la nota, el 21/12/2026, reemplazó
`novedades/sicoss-48-fal-2026-12` (la misma tarjeta, ahora con su nota y con
el botón a su página) y dejó la del agro sin cambios. Repetirla no escribe
nada: se ensayó de nuevo después de publicar y las dos figuran como "ya
está".

La nota necesita que el sitio ya tenga la página de notas. La API de antes
pasaba el campo `nota` por alto y habría dejado la tarjeta sin nota y sin
botón: el script lo nota (la respuesta no nombra la nota) y no sigue. Se
probó el 21/12/2026 contra el sitio de antes del despliegue.

Publicada, se revisó en liquidar.ar: la página de la nota trae todo el texto
de la carga, la tarjeta lleva "Leer la nota" y la nota está en el mapa del
sitio.
