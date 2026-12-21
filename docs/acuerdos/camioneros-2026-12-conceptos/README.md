# Camioneros: los conceptos del convenio que faltaban (18/12/2026)

Hasta el 18/12/2026 la calculadora de Camioneros pedía los días trabajados,
la pernoctada y los kilómetros. El dueño preguntó por lo demás ("comida,
especial, control descarga, etc.") y aprobó sumarlo en un bloque de la
calculadora, "Viáticos y otras remuneraciones". Esta carpeta trae los datos
de ese cambio:

- **`convenio.json`**: el convenio con las reglas y las preguntas nuevas,
  tal como queda guardado. Es la copia que el `carga.json` nombra en
  `"reglas"`: va por la API de cargas, que desde el 18/12/2026 publica
  también las reglas de un convenio (el dueño eligió ampliarla; hasta ese
  día las guardaba sólo el administrador). También se puede cargar desde
  `/admin` → Convenios → Camioneros → "Cargar reglas desde una copia" →
  Guardar cambios: queda lo mismo.
- **`carga.json`**: le suma a las seis escalas publicadas, julio a diciembre
  de 2026, el valor del ítem 5.1.15, que ninguna tenía (entradas sin `csv`:
  no se vuelve a publicar ninguna escala), y publica las reglas de
  `convenio.json`.

## En qué orden

Se hizo todo el 18/12/2026. Desde entonces el ensayo de esta carpeta dice
que no hay nada que escribir.

1. El código. Con las reglas de antes la calculadora daba lo mismo que
   antes; las preguntas de siempre pasaban al bloque nuevo, con sus nombres
   viejos.
2. Los valores del `carga.json`, por la API, con el visto bueno del dueño,
   cuando la API todavía no llevaba reglas.
3. La regla nueva de `firestore.rules`, que el dueño pegó en la consola de
   Firebase: sin ella la cuenta de cargas no puede escribir las reglas de un
   convenio.
4. El `carga.json` otra vez, por la API: los valores ya estaban (no los
   tocó) y publicó las reglas, con el visto bueno del dueño. Lo que había
   quedó en `cargas/20261218T212239Z-14af7598`. El primer intento de aplicar
   volvió con un 502 y no escribió nada; el segundo anduvo.
5. `node scripts/capturarFixtures.mjs camioneros-cct-40-89`. El convenio
   como estaba antes quedó en `test/fixtures/antes-de-los-conceptos/`, para
   los tests de este cambio.

Las reglas no se publican sin el valor: la API las prueba contra las
escalas, y si a diciembre le falta el importe, frena.

## Qué se agrega

| Concepto | Ítem | Quién | Cuánto | |
|---|---|---|---|---|
| Permanencia fuera de residencia | 4.2.5 a) y b) | Larga distancia | Por día: `permanencia_fuera_residencia` (viáticos) más `simple_presencia` (remuneración) | No rem. y rem. |
| Control de descarga o reparto | 4.2.6 | Larga distancia | Por día: un jornal del conductor de primera | Rem. |
| Transporte de automóviles | 4.2.9 | Larga distancia | Por viaje con carga: un jornal del conductor de primera | Rem. |
| Cruce de frontera | 4.2.17 | Larga distancia | Por cruce: `cruce_frontera` | No rem. |
| Calentamiento de asfalto | 5.5.2 | Todos | Por viaje: un jornal del conductor de primera | Rem. |
| Limpieza de pozos, depósitos o tanques | 6.2.1 | Todos | Por cada uno: dos jornales de su categoría | Rem. |
| Servicio eventual de larga distancia | 5.1.15 | Caudales | Por día de labor: `servicio_eventual_larga_distancia` | No rem. |
| Adicional bitrenes | hoja 2 de la planilla | Conductor de primera a cargo de un bitren | Por mes: `adicional_bitrenes` | Rem. |

Y cambian tres cosas:

- **La pernoctada (4.1.14) es sólo de corta distancia.** Está en el capítulo
  4.1 y la planilla la lista con "Personal Corta Distancia y Locales"; lo de
  larga distancia es la permanencia del 4.2.5. Antes se podía cargar con la
  casilla de larga distancia tildada.
- **Expresos, mudanzas y encomiendas pasa del 10 % al 16 %**, y hay una
  casilla nueva para el 18 % (chofer de reparto, ítem 5.10.5, y quienes
  trabajan en cámaras de frío): es la referencia 25 de la cartilla
  ampliatoria N° 249. Con las dos tildadas va el 18 %, no los dos.
- **10 % de profesionalidad** para el chofer de larga distancia que no cobra
  un adicional de rama (referencia 305 de la cartilla), sobre el básico. Con
  cualquier casilla de rama tildada no va.

Lo no remunerativo es lo que dice el ítem 4.2.11: comida, viático especial,
pernoctada, viático por km, 4.2.5 a), 4.2.17 y 5.1.15, "en ningún caso
sufrirán descuentos ni carga social alguna". Va sin incidencia, como la
comida. Lo demás es remuneración: paga aportes y lleva la antigüedad del
6.1.5, como los kilómetros.

## El jornal

Es el básico dividido 24 (ítem 6.1.6), sin adicionales ni antigüedad y sin
proporcionar por la jornada. Para el control de descarga, el transporte de
automóviles y el calentamiento de asfalto es el del conductor de primera,
sea cual sea la categoría elegida: el 4.2.9 lo dice ("un jornal diario del
Chofer de Primera Categoría") y la planilla imprime ese mismo importe para
los tres (julio de 2026: $ 44.167,10 = 1.060.010,29 / 24). La limpieza de
pozos son "dos jornales de acuerdo a su categoría profesional": ahí va el de
la persona. No se carga ningún importe: sale del básico de cada mes.

## El valor que se suma a las escalas

`servicio_eventual_larga_distancia`, de la hoja 2 de cada planilla del
Sindicato de Choferes de Camiones ("Especial por Transporte de Caudales",
ítem 5.1.15, zona general):

| Mes | Planilla | Importe |
|---|---|---|
| Julio 2026 | 244 | 27.589,05 |
| Agosto 2026 | 245 | 28.002,89 |
| Septiembre 2026 | 246 | 28.506,94 |
| Octubre 2026 | 247 | 29.310,46 |
| Noviembre 2026 | 248 | 29.808,74 |
| Diciembre 2026 | 249 | 30.285,68 |

Cada uno es el anterior por el aumento del mes (1,5 %, 1,8 %, 2,8187 %,
1,7 % y 1,6 %), al centavo, como la comida. Desde ahora la revisión antes de
publicar una escala lo pide: enero lleva 13 valores.

## Lo que no está verificado en un acta

- **El adicional bitrenes** va como remunerativo. La planilla dice que se
  percibe "en forma mensual, además de la retribución propia de dicha
  categoría"; no se encontró el acta que lo crea.
- **El 10 % de profesionalidad** va sobre el básico, como los adicionales de
  rama. La cartilla dice "adicional remunerativo fijo" y no dice la base.

## Lo que sigue sin calcularse

Las zonas con coeficiente 1,2 y 1,4, el cruce a Tierra del Fuego, el mínimo
de 350 km por día, el recargo del adicional de rama sobre la comida y el
viático especial, las cámaras de frío de logística (22 %), los siete
jornales mensuales de combustibles (5.5.1 c) y los premios de rama.

Tampoco el mes en que un chofer hace días de corta distancia y viajes de
larga: la casilla es una cosa o la otra. El dueño lo sabe y lo dejó así
(18/12/2026; está en `docs/criterio.md`).

Fuentes: el CCT 40/89 (texto ordenado de la Federación), las planillas
[244 a 249](https://www.camioneros-ba.org.ar/index.php/gremiales/salarios/escalas-salariales)
y la cartilla ampliatoria N° 249 del sindicato.
