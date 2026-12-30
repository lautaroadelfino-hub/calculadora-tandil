# Comercio: acuerdo del 27/10/2026 (octubre 2026 a enero 2027)

Enero de 2027 se sumó el 29/12/2026 y sale de la circular de FAECYS (ver
"Enero de 2027"). Lo demás de este archivo es de la carga de octubre.

Los tres primeros CSV de esta carpeta son las escalas de Comercio (CCT 130/75)
de octubre, noviembre y diciembre de 2026, listas para subir en `/admin` →
**Escalas paritarias**. Están calculadas desde la escala de septiembre que hoy
está en producción, con la misma cuenta que usó la planilla firmada del
acuerdo de julio. FAECYS publicó las planillas del acuerdo nuevo el
28/10/2026 y coinciden (ver "Contra la circular de FAECYS").

## Qué dice el acuerdo

Firmado el 27/10/2026 por FAECYS con CAC, CAME y UDECA:

- **5,7% no acumulativo en tres tramos de 1,9%**: octubre, noviembre y
  diciembre. Cada tramo se calcula sobre el básico de septiembre 2026 **más**
  la suma no remunerativa vigente en septiembre ($120.000), y va al básico.
- **Suma extraordinaria de $50.000**, no remunerativa y por única vez, en dos
  cuotas de $25.000: con el sueldo de octubre y con el de noviembre.
  Proporcional a la jornada.
- **La suma de $120.000 sigue**, y desde diciembre empieza a pasar al básico
  en seis cuotas de $20.000 (diciembre 2026 a mayo 2027), como ya estaba
  pactado: en diciembre el básico suma $20.000 y la suma baja a $100.000.
- Próxima revisión: enero 2027.

Fuentes: [Infobae](https://www.infobae.com/politica/2026/10/27/los-empleados-de-comercio-acordaron-un-nuevo-aumento-salarial-para-el-ultimo-trimestre-y-sumaran-un-bono-de-50-mil/),
[Tributum](https://tributum.news/acuerdo-27-10-2026-empleados-de-comercio-paritaria-cct-130-75-aumento-salarial-del-57-y-suma-extraordinaria-de-50-000/),
[Ignacio Online](https://www.ignacioonline.com.ar/empleados-de-comercio-aumento-del-57-y-un-bono-de-50-000-para-octubre-noviembre-y-diciembre-2026/),
[CAC](https://www.cac.com.ar/noticias/se-firmo-la-revision-paritaria-mercantil-5yny4),
[Calcular Sueldo (incorporación de los $120.000)](https://calcularsueldo.com.ar/sueldos/15517/sueldos-de-comercio-hasta-2027-cuando-y-como-se-incorporan-los-120-000-al-basico.html).

## La cuenta

Para cada categoría, con `B` = básico de septiembre 2026:

| Mes | Básico | No remunerativo | Sin incidencia |
|---|---|---|---|
| Octubre | B + 1 × 1,9% × (B + 120.000) | 120.000 | 25.000 |
| Noviembre | B + 2 × 1,9% × (B + 120.000) | 120.000 | 25.000 |
| Diciembre | B + 3 × 1,9% × (B + 120.000) + 20.000 | 100.000 | — |

Redondeado al peso. Es la misma cuenta que reproduce, desde junio, las
escalas de julio, agosto y septiembre cargadas desde la planilla firmada: 19
de las 21 categorías con menos de $0,50 de diferencia (la planilla trae
centavos que la base no guarda). Las otras dos, Auxiliar Especializado B y
Personal Auxiliar B, no cierran porque **junio 2026 está mal cargado en
producción**, no por la cuenta: julio en adelante están bien (ver
"Pendiente"). Los básicos de octubre coinciden al peso con la escala
estimada que publicó Ignacio Online (Maestranza A $1.208.674,
Administrativo A $1.221.648, Vendedor B $1.251.930, Vendedor D $1.279.611).

Lo único de los CSV que **no sale del acuerdo del 27/10** son los $20.000 de
diciembre: vienen del cronograma pactado en julio, que la prensa da por
vigente pero que nadie cita del acta nueva. Si la circular lo posterga, en
diciembre el básico de las 21 categorías baja $20.000 y la suma vuelve a
$120.000; el total no cambia, pero sí los aportes (Vendedor B, 48 h, 5 años:
neto $1.322.327,58 en vez de $1.318.927,58). Octubre y noviembre no dependen
de eso.

## Los tres meses juntos

Se publican los tres de una (decisión del 28/10/2026). La calculadora
arranca en el **mes en curso** (hora argentina) aunque haya meses más nuevos
cargados: con los tres publicados, Comercio sigue abriendo en "Octubre 2026",
noviembre y diciembre quedan en el desplegable para quien los elija, y cada
uno pasa a ser el de arranque solo cuando llega su mes (ver "Meses futuros"
en `docs/continuidad.md`). La tarjeta de la portada dice "Escalas hasta
Diciembre 2026", que es la verdad. Si la planilla de FAECYS cambia
diciembre, se corrige el CSV y se vuelve a correr la carga: reemplaza el mes.

## Cómo se carga

Hacé un respaldo antes (`respaldar.bat`). Lo que se publica está en
`carga.json`: las tres escalas y la tabla de contribuciones de octubre (FFEP
$1.971 y bases del art. 9 $146.759,98 / $4.769.631,49, Resolución ANSES
284/2026, sobre la tabla de septiembre que ya está revisada). Desde la
terminal, parado en el repo:

```
node scripts/cargarMes.mjs docs/acuerdos/comercio-2026-10-27
```

muestra qué haría y los avisos de la revisión (las 21 categorías suben 2,1%
en octubre, 2,0% en noviembre y entre 3,5% y 3,6% en diciembre, porque se
suman los $20.000 que dejan de ser no remunerativos). Con `--aplicar` al
final pide la contraseña de admin y lo escribe todo de una: entra todo o no
entra nada. Sin terminal: doble clic en `cargar-mes.bat` (en la raíz del
repo) y pegarle la ruta de esta carpeta cuando la pida; hace las dos cosas,
el ensayo y, si decís que sí, la publicación. Los nombres de los períodos y de la suma sin incidencia salen del
`carga.json`, así que no hay nada que tipear. Después, `node
scripts/capturarFixtures.mjs comercio-cct-130-75` para que los tests vean los
meses nuevos.

El nombre de la suma ("Asignación Extraordinaria por Única Vez – Revisión
Octubre 2026") es provisorio: en julio la planilla decía "… – Revisión 2026".
Si la nueva le pone otro, se cambia en `carga.json` y se vuelve a correr.

**A mano, desde `/admin`** (si no se puede usar la terminal): para cada mes,
Escalas paritarias → Empleados de Comercio → período → Buscar → Subir CSV →
revisar el nombre del período (desde el 28/10/2026 el panel lo propone solo)
y el de la suma sin incidencia (en diciembre va vacío) → Guardar y publicar.
La tabla de contribuciones de octubre: si el vigía ya la dejó en la
**Bandeja**, Abrir → revisar → Guardar y publicar; si no, Contribuciones →
`2026-10` → Copiar del mes anterior → FFEP $1.971 y las bases del art. 9 de
octubre → Guardar y publicar.

## Para controlar en el sitio

Vendedor B, 5 años, jornada 48, no afiliado (los mismos datos del canario del
README), calculado con el motor sobre estas escalas:

| Mes | Bruto | Neto |
|---|---|---|
| Septiembre (hoy en producción) | $1.394.967,70 | $1.251.841,10 |
| Octubre | $1.424.065,99 | $1.300.265,23 |
| Noviembre | $1.453.163,15 | $1.323.688,44 |
| Diciembre | $1.505.011,38 | $1.318.927,58 |

Esos números son los del día de la carga. Desde el 2/12/2026 el presentismo es
la doceava parte exacta (antes, 8,333%) y todos suben unos pesos:

| Mes | Bruto | Neto |
|---|---|---|
| Septiembre | $1.394.971,99 | $1.251.844,95 |
| Octubre | $1.424.070,38 | $1.300.269,15 |
| Noviembre | $1.453.167,63 | $1.323.692,44 |
| Diciembre | $1.505.016,01 | $1.318.931,64 |

Diciembre da un neto menor que noviembre aunque el bruto sube: se va la
cuota de $25.000 y los $20.000 que pasan al básico pagan aportes.

## Contra la circular de FAECYS

FAECYS publicó las escalas el 28/10/2026
([circular](https://www.faecys.org.ar/circular-escalas-acuerdo-octubre-2026-cct-130/),
de octubre 2026 a mayo 2027). Comparadas el 29/10/2026 con lo publicado en
el sitio: de los 63 básicos (21 categorías por 3 meses), 22 difieren en $1
exacto, por redondeo, y las sumas no remunerativas son iguales. Diciembre
queda confirmado: $20.000 al básico y $100.000 no remunerativos. Ninguno
difiere en más de $1, así que no hubo nada que corregir.

## Enero de 2027

Publicado el 29/12/2026 desde `/admin`, con `comercio-2027-01.csv`. No es un
aumento: es el segundo de los seis tramos de $20.000 que pasan de la suma no
remunerativa al básico. En las 21 categorías el básico es el de diciembre más
$20.000 y la suma baja a $80.000.

- Los importes son los de la circular de FAECYS del 28/10/2026 (en la pestaña
  Acuerdos, "Escalas salariales octubre 2026 a mayo 2027"), leídos hoja por
  hoja. De paso se volvieron a comparar octubre, noviembre y diciembre con lo
  publicado: ninguno difiere en más de $1, y las sumas son iguales.
- Van sin tocar. En cinco categorías (Administrativo C y E, Cajero B,
  Maestranza B y Vendedor C) enero sube $19.999, porque el diciembre publicado
  tiene $1 más que el de la circular, por redondeo.
- Comparado después contra la base: un documento nuevo (la escala de enero) y,
  en el del convenio, sólo el último período.

Para controlar en el sitio, con los datos del canario (Vendedor B, 5 años,
jornada 48, no afiliado): bruto $1.527.766,01, no remunerativo $91.000,00 y
neto **$1.315.746,64**. Son $3.185 menos que en diciembre: los $20.000 que
pasan al básico pagan aportes. Visto en liquidar.ar el 29/12/2026.

## Pendiente

- **La revisión de enero.** El acuerdo prevé volver a negociar en enero de
  2027. Si sale un aumento para ese mes, se corrige `comercio-2027-01.csv` y
  se vuelve a cargar: reemplaza el mes.
- **Febrero a mayo de 2027.** La circular ya trae los cuatro meses (el básico
  sube $20.000 por mes y la suma es de $60.000, $40.000, $20.000 y nada). No se
  cargaron: la revisión de enero los puede cambiar. Si no sale, febrero se
  carga antes de que empiece, con los importes de la circular.
- **Junio 2026 estaba mal en producción y se corrigió el 27/11/2026.**
  Desde la carga del 20/5/2026, Personal Auxiliar B tenía el básico de abril
  ($1.102.315) y Auxiliar Especializado B, el que le correspondía a Personal
  Auxiliar B ($1.137.677). Ahora dicen lo que dice la circular de FAECYS de
  abril a julio de 2026 (la que está en la pestaña Acuerdos como "Escalas
  salariales abril a julio 2026"): **Personal Auxiliar B $1.137.677 y
  Auxiliar Especializado B $1.153.743**. Se hizo desde /admin, después del
  respaldo `respaldos/2026-11-27-202237`: Escalas paritarias → Empleados de
  Comercio → `2026-06` → Buscar → Subir CSV (el del mes, con esos dos
  importes cambiados) → Guardar y publicar. El panel avisó, como
  correspondía, que las 21 categorías suben 1,6% respecto de mayo: antes de
  corregir, esas dos se salían de la fila. Comparado después contra la base:
  junio quedó igual que antes salvo esos dos básicos, y el documento del
  convenio no cambió. Sólo afectaba las liquidaciones de junio de esas dos
  categorías. El fixture de datos actuales
  (`test/fixtures/comercio-cct-130-75.escalas.json`) lleva los dos importes
  corregidos; el de `patron/` es una foto congelada y no se toca.
- **La homologación en la pestaña Acuerdos.** Salió: Disposición
  DI-2026-1424-APN-DNRYRT#MCH del 3/11/2026, que homologa el acuerdo y las
  escalas sin tocar ningún importe. La copia firmada y numerada la publicó
  la [CAC el 5/11](https://www.cac.com.ar/noticias/se-homologo-el-ultimo-acuerdo-paritario-para-empleados-de-comercio-3)
  y está en esta carpeta (`comercio-homologacion-2026-11-03.pdf`). FAECYS
  [la subió el 3/11](https://www.faecys.org.ar/14433-2/) sin número ni
  firma. Al 26/11/2026 todavía no estaba en el Boletín Oficial. **Cargada
  el 26/11/2026** (tipo homologación, fecha 2026-11-03, con ese PDF y la
  nota de la CAC como fuente), en
  [/acuerdos/comercio-cct-130-75/homologacion-del-acuerdo-del-27-de-octubre-de-2026](https://liquidar.ar/acuerdos/comercio-cct-130-75/homologacion-del-acuerdo-del-27-de-octubre-de-2026).
  El acuerdo (2026-10-27) y las escalas de octubre 2026 a mayo 2027
  (2026-10-01) ya están ahí desde el 29/10/2026, con los PDF de FAECYS. De
  paso: la homologación del acuerdo de julio (Disposición 964/2026, que la
  pestaña ya muestra con fecha 5/8/2026) recién salió en el
  [Boletín Oficial del 25/11/2026](https://www.boletinoficial.gob.ar/detalleAviso/primera/350793/20261125),
  por si se quiere poner ese link como fuente.
- **Recapturar los fixtures** después de publicar
  (`node scripts/capturarFixtures.mjs comercio-cct-130-75`), para que los
  tests sobre datos actuales vean los meses nuevos. **Antes hay que ajustar
  5 tests**: probado el 26/11/2026, con octubre a diciembre en los fixtures
  fallan dos de `test/cargaDeMes.test.js` y dos de
  `test/publicarEscala.test.js`, que usan las escalas de Comercio como
  ejemplo y dan por hecho que el último mes cargado es septiembre ("publicar
  2026-10 es un mes nuevo"), y uno de `test/ui/calculadoraConvenio.test.jsx`,
  que espera que la calculadora arranque en el último mes cargado
  (diciembre) cuando arranca en el mes en curso (noviembre), como dice
  "Meses futuros" en `docs/continuidad.md`. Ninguno es un número del motor:
  los cuatro primeros tienen que usar las escalas hasta septiembre y el de
  la calculadora, la regla del mes en curso con una fecha fija. Por eso los
  fixtures de Comercio siguen en septiembre.

## Auditoría del 28/10/2026, antes de subir

Dos revisiones separadas (una sin acceso a estas conclusiones), con el mismo
resultado:

- Los 63 básicos y las sumas de los tres CSV coinciden con la derivación
  independiente desde septiembre. Las lecturas alternativas del acuerdo
  (base sin los $120.000, acumulativo, el 1,9% de los $120.000 como no
  remunerativo) quedan descartadas por el texto "no acumulativo" y por la
  cuenta que FAECYS aplicó en julio; la única que queda abierta es la de
  diciembre.
- Los CSV pasan por el lector del panel sin errores ni advertencias, con las
  21 categorías con el mismo nombre que septiembre (ninguna se borra), y los
  avisos al publicar son los de arriba.
- Los tests de invariantes del repo corren en verde sobre los tres meses
  (207 tests: neto que cierra, nada negativo, el trabajador cobra lo mismo con
  y sin tabla de contribuciones, las líneas suman los totales con SAC,
  vacaciones, horas extras, jornada 24 y afiliado).
- Los netos de control dan igual calculados como lo hace el sitio, con
  Ganancias jul–dic 2026 y la tabla de contribuciones de septiembre.
  Ganancias no aparece, ni en diciembre con SAC.
