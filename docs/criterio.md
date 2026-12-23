# Criterio para programar convenios

Esta hoja existe para contestar una sola pregunta, la que vuelve cada vez que
aparece un convenio nuevo: **¿esto se carga como dato, o hay que tocar código?**

Sin una respuesta escrita, la salida más fácil siempre va a ser meter un "si el
convenio es tal, hacé esto otro" adentro del motor. Ese camino ya se recorrió:
eran tres motores separados por gremio y costó 3.726 líneas borrarlos (commit
`b1f7b31`, 10 de julio de 2026).

---

## Qué queda afuera

**El sector público.** Es una decisión tomada, no una función pendiente. Cada
municipio y cada provincia tiene su propio régimen, con caja jubilatoria y obra
social propias que no son las nacionales que aplica el motor. Equivocarse ahí es
mucho más fácil y mucho más caro que no ofrecerlo.

No agregarlo sin hablarlo antes. Hay un test que frena el intento distraído.

---

## La decisión de fondo

**Un solo motor. El convenio es dato.**

Ninguna particularidad de un gremio se resuelve con código propio para ese
gremio. Si el modelo no la puede expresar, **se agranda el modelo para todos**,
nunca se hace una excepción para uno.

La consecuencia práctica, que es el punto: cargar un convenio nuevo no necesita
un programador.

---

## La regla madre

> **El motor no adivina nunca. O entiende, o avisa.**

Todo lo demás sale de ahí. En concreto:

- Si el motor recibe una palabra que no conoce, **frena con un mensaje en
  castellano**. No elige una por su cuenta.
- Si le falta un número que la regla necesita, **frena**. No usa el de otro
  convenio.
- Si el usuario cargó algo que el recibo no usó, **lo dice en pantalla**.

Esto no es prolijidad. Los tres errores más caros del proyecto fueron todos el
mismo: algo se guardaba bien, el recibo salía mal, y **no había ni un mensaje**.

| Qué pasó | Cuánto duró |
|---|---|
| El panel guardaba `aplica_sobre` del presentismo y el motor lo ignoraba | Desde julio de 2026 |
| El motor procesaba adicionales que el formulario no sabía crear | Igual |
| Un convenio sin porcentaje cargado se liquidaba con el 1% y el 8,333% de Comercio | Igual |

---

## Las cuatro reglas

### 1. Lo que se guarda, se lee

Todo campo que el panel guarda dentro de `reglas_calculo` tiene que estar
declarado en `lib/vocabularioConvenios.js` y ser leído por el motor. Si sobra,
se saca.

Un campo escrito que nadie lee es una bomba con temporizador: el panel te lo
acepta, te lo muestra guardado, y el día que alguien cargue un convenio distinto
el recibo sale mal sin un solo aviso.

**Se controla solo:** `test/vocabulario.test.js`. Compara las tres cosas —lo que
el formulario guarda, lo que el modelo declara y lo que el motor lee— y falla
nombrando el campo exacto.

### 2. Ningún número suelto adentro del motor

Todo número que no venga del convenio va a `lib/parametrosLaborales.js`, con
nombre y con el porqué al lado.

Y cuidado con una trampa: **que un número esté escrito fijo no prueba que sea
universal. Prueba que todavía nadie necesitó otro.** La prueba está en este
mismo repositorio: el motor gastronómico que se borró tenía el divisor de horas
como **parámetro** (con 200 apenas como valor por defecto) y la base de la obra
social como una **opción de tres valores**. Hoy las dos están clavadas, y
Comercio y Gastronómicos —que en aquel motor elegían valores distintos— reciben
el mismo criterio.

Cuando un parámetro tenga que poder venir del convenio, la forma es: **si el
convenio lo dice, se usa el del convenio; si no lo dice, se usa el de ley y se
muestra en el recibo cuál se usó.** Nunca el número de un gremio aplicándose
callado a otro.

Mover un número de lugar **no puede cambiar ni un centavo**. Si `npm test` se
pone rojo, el que se equivocó es el cambio.

### 3. La calculadora no lee archivos de `data/`

Los datos que el dueño actualiza viven en Firestore y se cargan desde `/admin`.
Los archivos de `data/` sirven como **semilla** para la base vacía; después,
cada mes se copia del anterior desde el panel.

El motivo es el que da la medición: los datos que viajan adentro del código
aparecen al instante (el Panel Empleador está visible a los 710 ms) pero
actualizarlos requiere editar el repositorio y desplegar. Los que viven en la
base tardan un segundo pero los actualiza el dueño solo. Para un proyecto que
mantiene una persona que no programa, **la segunda gana siempre**.

**Se cumple desde el 13 de septiembre de 2026.** El módulo que importaba de
`data/` (`calculoEmpleador.js`) se retiró junto con el panel del empleador, y
las bases del art. 9 y las alícuotas de las contribuciones pasaron a Firestore
(colección `parametros_contribuciones`, pestaña Contribuciones), con
`data/contribuciones.seed.json` como semilla de la base vacía.

**Se controla solo:** `test/criterio.test.js` lee el código del motor y de
los módulos que usa, y falla si alguno importa de `data/`.

### 4. Qué pregunta es del convenio y qué es de la ley

La prueba no es mirar el código, es contestar en voz alta:
**¿dónde tengo que ir a mirar para saber cuánto vale esto?**

- Si la respuesta es **`/admin`** → la pregunta es **del convenio**.
- Si la respuesta es el **Boletín Oficial** → la pregunta es **universal**.

| Del convenio | Universales |
|---|---|
| categoría, zona, años de antigüedad, afiliación al gremio | jornada, horas extras, feriados (los trabajados y los no trabajados), aguinaldo, vacaciones, cónyuge, hijos, hijos con discapacidad, régimen de contribuciones, alícuota y cuota fija de ART |

Un caso mixto que conviene tener claro: la **ART** es universal (cada empleador
negocia la suya, no la fija el convenio), pero el **valor propuesto** sale del
convenio (`art.alicuota_tipica`, cargado en `/admin`). El recibo la muestra
siempre como estimada.

Otro caso mixto, del 1/12/2026: los **feriados** son universales (los paga la
ley, art. 166 LCT), pero **por cuánto se divide el mes para sacar el día**
puede decirlo el convenio (`jornada.divisor_dias_mensuales`, en `/admin`). Si no
lo dice vale el de ley, y el recibo muestra cuál se usó. Vale para los dos
campos (el día de más del feriado trabajado y el plus del no trabajado) y,
desde el 2/12/2026, para el día de las vacaciones.

La lista completa está en `lib/vocabularioConvenios.js`.

---

## Cómo se agrega una regla nueva

**Paso 0 — ¿de qué tipo es?** Son tres tipos, no dos. La pasada del costo
laboral (septiembre de 2026) mostró que confundir los dos últimos termina con
un dato que cambia por período clavado adentro del código.
- **¿Podrían dos convenios cargar números distintos?** → es **del convenio**:
  va a `reglas_calculo` y al panel. Seguí todos los pasos.
- **¿Es de ley y no cambia** (el 11% de jubilación, el /150 del plus
  vacacional)? → es una **constante**: va a `parametrosLaborales.js`, con nombre
  y con el porqué. Sólo los pasos 1, 2 y 6.
- **¿Es de ley pero cambia por período** (bases del art. 9, alícuotas de las
  contribuciones, escala de Ganancias)? → es **dato del período**: va a
  Firestore con su pestaña en `/admin` (el patrón de Ganancias y de
  Contribuciones), con una semilla en `data/` sólo para la base vacía: el mes
  siguiente se copia del anterior. La pantalla se la
  pasa al motor como tabla; el motor no la busca. Pasos 1, 2, 5 y 6.

1. **Declarala** en `lib/vocabularioConvenios.js`. Si no está ahí, no existe.
2. **Que el motor la lea**, con el valor por defecto igual al comportamiento de
   hoy, así ningún convenio ya cargado cambia.
3. **Agregala al formulario** (`convenioForm.js` + `ConveniosTab.jsx`), con su
   validación.
4. **Si necesita un dato nuevo de la persona**, agregalo a `inputs_requeridos`
   y probalo con un convenio que no lo tenga.
5. **Escribí el test**, y después borrá a propósito la línea del motor que lee
   el campo: si el test sigue en verde, el test no sirve.
6. **Verificá que nada se movió:** `npm test`, el canario de producción del
   README (Vendedor B, 5 años, septiembre 2026 → **$1.251.844,95**; hasta el
   2/12/2026, con el presentismo en 8,333%, $1.251.841,10) y la foto
   del motor: `node scripts/fotoDelMotor.mjs --comparar respaldos/foto-motor/<la última>.ndjson`
   tiene que dar cero diferencias salvo lo decidido. La foto vive en
   `respaldos/foto-motor/`, que está fuera de git: es una herramienta de esta
   máquina (se regenera con un respaldo de Firestore), y Cloudflare no la corre,
   sólo corre `npm test`. Lo que la foto cuida tiene que estar también en un test.

---

## Criterios normativos decididos por el dueño

**Decreto 612/2026 (B.O. 20/7/2026), decidido el 5/10/2026.** Reglamenta el
art. 9 de la Ley 14.250: lo que el convenio descuenta a favor del sindicato no
pasa del 2%, y se calcula sobre el básico de convenio más las sumas
remunerativas normales, habituales y de pago mensual (afuera horas extras, SAC,
plus vacacional, premios y no remunerativos). En el motor esa base es
`remunerativo_habitual`.

- **Contribución solidaria** de Camioneros y Gastronómicos: `remunerativo_habitual`. Ya estaba así.
- **Cuota de afiliado:** el decreto la deja afuera del tope; va sobre la base de cada convenio.
- **Comercio (solidario 2% + FAECyS 0,5%):** sigue sobre remunerativo + no
  remunerativo mientras rija la cautelar de la Justicia Federal de San Martín
  que suspendió los arts. 131 y 133 de la Ley 27.802 para los convenios de
  FAECyS (130/75, 547/08, 781/20). Si la cautelar cae, pasa a 2% sobre
  `remunerativo_habitual`.
- **Seguro de sepelio** (Camioneros 1,5%, Gastronómicos 1%): no se suma a la
  solidaria para el tope del 2%; es un seguro, no un aporte al sindicato.
- **Presentismo, y cualquier adicional remunerativo de importe fijo por mes
  que fije el convenio** (el premio asistencia de Camioneros, por ejemplo):
  integran la base habitual. Son adicionales mensuales del convenio, no premios
  en el sentido del decreto, aunque la paritaria los llame "premio". Así se lee
  el paréntesis de arriba, y así lo aplica la decisión del 15/10/2026 de más
  abajo.

Fuentes: DDAS, PASBBA Abogados, Raskovsky & Asociados e Ignacio Online (julio
de 2026).

**Topes del art. 9 en PAMI y obra social:** van, por el Decreto 1448/2008. Las
contribuciones del empleador no se topean.

**SAC, decidido el 5/10/2026:** la mitad del sueldo del mes simulado, no la
mejor remuneración del semestre. Desde el 2/12/2026 "el sueldo del mes" es
todo lo remunerativo del mes, con las horas extras, los feriados y las
vacaciones (está más abajo, en "La auditoría de las fórmulas"); hasta ese día
era sólo lo fijo. Desde el 15/12/2026 la persona puede cargar el mejor sueldo
del semestre, el mejor no remunerativo y los días trabajados (más abajo, "El
aguinaldo completo").

**SAC en Ganancias, decidido el 5/10/2026:** la persona elige (RG 5531/2024):
1/12 por mes, que es el default, o entero cuando se cobra. Los viáticos de
Camioneros no entran en Ganancias.

**Horas extras por km de Camioneros, decidido el 5/10/2026:** pagan aportes,
pero no entran en el SAC, el plus vacacional ni la solidaria.

**Antigüedad sobre lo que se paga por km, día o viaje, decidido el 15/10/2026:**
se calcula (ítem 6.1.5 del 40/89) y va como eso: paga aportes, pero no entra en
el SAC, el plus vacacional, la solidaria, el valor hora ni el ajuste de la obra
social a jornada completa. En el recibo es una sola línea de antigüedad; "Cómo
se hizo esta cuenta" dice cuánto es esa parte (y nombra el ajuste de la obra
social sólo en jornada parcial, que es donde existe). El recibo impreso, donde
ese bloque no sale, lleva un renglón al pie con el mismo importe. Por esto
mismo la etiqueta de la base `remunerativo_habitual` dice "lo fijo del mes".

**Adicional remunerativo de importe fijo por mes, decidido el 15/10/2026:** va
como el presentismo. Se proporciona por la jornada y entra en el SAC, el plus
vacacional, la solidaria, el valor hora y el ajuste de la obra social a jornada
completa. Los no remunerativos por mes siguen como estaban (no se proporcionan):
eso no se decidió.

**Tope mínimo del art. 9 en jornadas cortas:** no se resuelve porque no se da.
Desde 20 horas, el básico más bajo cargado (Camioneros, $949.566 a 44 hs) da
unos $431.000, el triple de la base mínima.

**Tope del SAC, decidido el 5/10/2026:** el SAC se topea aparte, a la mitad de la base máxima.
Si el SAC es proporcional, el tope también (15/12/2026).

**Detracción de la Ley 27.541, decidido el 5/10/2026:** en el mes del SAC sube un 50%.
Si el SAC es proporcional, ese 50% también (15/12/2026).

**Valor de la hora extra, decidido el 5/10/2026:** básico + antigüedad +
presentismo + adicionales remunerativos, sin los no remunerativos. Desde el
15/10/2026, con los adicionales fijos por mes y sin la antigüedad que sale de
los km. Desde el 2/12/2026 un convenio puede declarar que sus sumas no
remunerativas también pagan horas extras, aparte y como no remunerativo
(Comercio lo declara; está más abajo).

**Obra social, decidido el 5/10/2026.** El 3% del trabajador y el 6% del
empleador van siempre sobre la jornada completa de la categoría (art. 92 ter
inc. 4 LCT); la diferencia la paga el trabajador, y por eso la calculadora
liquida desde 20 horas semanales.

**Feriados, decidido el 1 y el 2/12/2026.** Hasta ese día el motor no tenía
el feriado: sólo las horas extras al 100%, y quien cargaba ahí las ocho horas de
un feriado cobraba dos días en vez de uno. El dueño lo vio ("no están incluidos
los feriados en los cálculos"), pidió mirar la normativa vigente y los tres
convenios con calculadora, y aprobó seis propuestas. Al día siguiente cambió una
(la del feriado no trabajado: punto 7) y dijo dónde van los campos:

1. **Un campo "Feriados trabajados", en días**, con su renglón en el recibo. Por
   cada feriado nacional trabajado se paga **un día más** (art. 166 LCT: "la
   remuneración normal de los días laborables más una cantidad igual"; al
   mensualizado el día ya se lo paga el sueldo). El día no laborable no agrega
   nada (art. 167). "Horas extras al 100%"
   queda para las horas que ese día pasan la jornada (art. 201); si la persona
   carga las dos cosas, el recibo se lo avisa.
2. **Comercio (CCT 130/75): el día es lo fijo del mes dividido 25.** El convenio
   no dice nada propio; rige la ley (el art. 169 manda calcular el feriado como
   las vacaciones, y el art. 155 inc. a divide el sueldo mensual por 25).
3. **Camioneros (CCT 40/89): dividido 24.** El ítem 6.1.6 fija el jornal en el
   sueldo dividido 24 "a todos los efectos legales y convencionales". Son 24
   jornales de 8 horas: las mismas 192 del valor hora.
4. **Gastronómicos (CCT 389/04): dividido 25.** El art. 13 paga el feriado
   trabajado con "un recargo del 100%" sobre el salario simple, que es el día de
   más de la ley. El art. 8.5 (que el feriado "se abonará en forma ordinaria" a
   cambio de un franco) queda afuera: es otro régimen y la calculadora no sabe
   si se dio el franco.
5. **La base es la del valor hora**: lo fijo del mes (básico, antigüedad,
   presentismo y adicionales remunerativos fijos), sin los no remunerativos, sin
   horas extras y sin lo que se paga por km, día o viaje. **En Comercio las
   sumas no remunerativas también pagan su feriado**, en un renglón aparte y
   como no remunerativo (el dueño: "le pagaría como feriado trabajado no
   remunerativo, sí en Comercio"). En el motor eso lo gobierna la palanca que ya
   existía, `no_remunerativo_genera_adicionales`: donde la suma genera
   antigüedad y presentismo (Comercio), genera su feriado; donde no
   (Gastronómicos, art. 11.3.3), no. La suma sin incidencia no genera nada.
6. **El día de cada gremio se carga como un feriado más**: el 26/9
   de Comercio (Ley 26.541), el 15/12 de Camioneros (ítem 3.3.3) y el 2/8 de
   Gastronómicos (art. 12.3).
7. **El feriado no trabajado paga el "plus feriado"** (2/12/2026; el 1/12 había
   quedado en que no agregaba nada). El dueño pidió un segundo campo, "feriado
   trabajado y feriado no trabajado". Se le preguntó qué hacía el segundo: no
   sumar plata, que es lo que dice la lectura mayoritaria de la ley y lo
   aprobado el día anterior, o pagar el plus. Eligió **"Paga el plus feriado"**.
   La cuenta: el sueldo mensual ya trae pago ese día, dividido 30
   (`DIVISORES.diaYaPagoEnElSueldo`); se suma la diferencia hasta el día de los
   puntos 2 a 4 (dividido 25, o el divisor del convenio). Con 25 es lo fijo del
   mes dividido 150: la misma cuenta del plus vacacional. Va en su renglón,
   "Plus feriado no trabajado (n días)". **Las sumas no remunerativas no pagan
   este plus**, tampoco en Comercio: según las fuentes de práctica del informe,
   el acuerdo las cuenta para el feriado trabajado y no para el no trabajado.
   (Hasta el 2/12/2026 acá decía además que "tampoco pagan el plus de las
   vacaciones": dejó de ser cierto ese mismo día, cuando el dueño sumó las
   vacaciones de esas sumas. Se le mostró la diferencia, $910 por feriado en
   Vendedor B, y contestó "dejarlo así": el acuerdo nombra las vacaciones y
   no los feriados.) Es una práctica
   discutida (el informe la da como minoritaria), y por eso "Cómo se hizo esta
   cuenta" dice que no todos los empleadores lo liquidan.

Dónde se cargan (el dueño, 2/12/2026: "abajo de horas extras al 100 o al 50",
"a la misma altura que donde completás horas extras"): los dos campos van en la
grilla de "Datos del puesto", en la fila de abajo de las horas extras y con su
mismo formato, no con las opciones de simulación. Los errores de la pantalla
salen en ese orden (`ordenDePantalla` en `lib/validacionEntradas.js`).

Cómo van en el recibo: el día de más del trabajado y el plus del no trabajado
son **remunerativos y variables, como las horas
extras**. Pagan aportes y contribuciones y entran en Ganancias, pero no son
remuneración habitual: no entran en el plus vacacional, el valor hora,
el ajuste de la obra social a jornada completa ni en lo que se descuenta sobre
`remunerativo_habitual` (la solidaria de Camioneros y de Gastronómicos). En
Comercio el solidario y FAECyS sí los alcanzan, porque van sobre todo lo
remunerativo y lo no remunerativo mientras rija la cautelar. La parte no
remunerativa del feriado trabajado va con las demás sumas con incidencia: paga obra social,
sindicales y contribuciones. En el SAC entran desde el 2/12/2026, cuando
el dueño decidió que el aguinaldo es la mitad de todo lo remunerativo del mes
(antes, tampoco). El divisor es dato del convenio
(`jornada.divisor_dias_mensuales`), con el de ley por defecto
(`DIVISORES.diaDeFeriado`), y "Cómo se hizo esta cuenta" dice cuál se usó,
cuánto vale el día y cuánto es el plus de cada feriado no trabajado.

La Ley 27.802 (B.O. 6/3/2026) no tocó los arts. 155, 166, 167, 168, 169 ni 201
de la LCT. El informe completo, con las citas de cada convenio, quedó en
`reports/Liquidación de feriados por convenio.md` (fuera de git, como los
respaldos).

**El SAC de las sumas no remunerativas, decidido el 2/12/2026.** El dueño:
"sumemos en empleados de comercio el sac sobre el no remunerativo". Los
acuerdos de Comercio cuentan esas sumas para el aguinaldo: según las fuentes de
práctica del informe de feriados, el de diciembre de 2025 y el de julio de 2026
las nombran para el "SAC" junto con la antigüedad, el presentismo, las horas
extras y los feriados trabajados (el texto homologado no se leyó). El motor
sólo pagaba el SAC de lo remunerativo.

- **Lo declara el convenio**: `no_remunerativo_genera_sac`, la casilla "Las
  sumas no remunerativas generan aguinaldo (SAC)" de /admin. Por defecto no,
  que es lo que el motor hacía. Comercio la tiene tildada.
- **La cuenta es la del SAC**, del lado no remunerativo: la mitad de lo no
  remunerativo con incidencia del mes. La suma de la escala con su antigüedad,
  su presentismo y sus adicionales y, desde que el SAC es la mitad de todo lo
  del mes (2/12/2026, más abajo), sus horas extras, su feriado y sus
  vacaciones. No entran la suma sin incidencia ni lo que se paga por unidad.
- **Va en un renglón aparte, "SAC No Remunerativo"**, y sólo cuando la persona
  incluye el SAC. Es no remunerativo con incidencia, como la suma de la que
  sale: paga obra social, los aportes del gremio que van sobre lo no
  remunerativo y contribuciones. Si el criterio `sac_integra_base_contribuciones`
  dice que el SAC no paga contribuciones, éste tampoco. En el tope del art. 9,
  el SAC de la base de la obra social es el remunerativo más éste. No entra en
  Ganancias, como el resto de lo no remunerativo.
- Las mismas fuentes dicen que esas sumas cuentan también para las vacaciones
  y las horas extras. Se le dijo ese día, y las sumó (el punto que sigue).

**Las horas extras y las vacaciones de las sumas no remunerativas, decidido el
2/12/2026.** Se le preguntó si las sumaba a las dos, con el ejemplo en pesos, y
contestó "sí". Antes de tocar el motor se leyó el acta: el acuerdo de Comercio
del 26/3/2026 (FAECYS con CAC, CAME y UDECA), cláusula tercera, en la
transcripción de jorgevega.com.ar, manda tomar los incrementos no remunerativos
en cuenta para el sueldo anual complementario, las indemnizaciones por despido
sin causa, las "horas extraordinarias" y la licencia ordinaria por vacaciones,
además del presentismo (art. 40) y la antigüedad (art. 24). El acuerdo del
5/12/2025 dice lo mismo. Ninguno nombra los feriados, y ninguno dice con qué
naturaleza se pagan esos conceptos; sí que las sumas sólo aportan a OSECAC y a
los arts. 100 y 101 del convenio.

- **Cada una la declara el convenio**: `no_remunerativo_genera_horas_extras` y
  `no_remunerativo_genera_vacaciones`, dos casillas de /admin. Por defecto no.
  Comercio tiene las dos tildadas. Esto cambia, para Comercio, la decisión del
  5/10/2026 (la hora extra sin no remunerativos): la hora remunerativa sigue
  igual y se suma, aparte, la de las sumas.
- **La base** es lo no remunerativo fijo del mes, la misma del SAC de esas
  sumas. **Las horas**: el mismo divisor y los mismos recargos, en un renglón
  por recargo ("Horas Extras 50% No Remunerativo"). **Las vacaciones**: la
  cuenta del plus (dividido 150), en "Plus vacacional No Remunerativo", y
  desde que las horas extras del mes van a las vacaciones como promedio
  (2/12/2026, más abajo), también las de estas sumas, en "Horas extras en
  vacaciones No Remunerativo".
- **Van como no remunerativo con incidencia**, igual que el feriado y el SAC
  de esas sumas: pagan obra social, los aportes del gremio que van sobre lo no
  remunerativo y contribuciones. Son variables: no entran en el feriado ni
  en el ajuste de la obra social a jornada completa. En el SAC no remunerativo
  entran desde que es la mitad de todo lo del mes.
- **El feriado trabajado no remunerativo de Comercio** queda como lo decidió el
  dueño el 1/12/2026: el acta no lo nombra.

**La auditoría de las fórmulas, decidida el 2/12/2026.** El dueño pidió "una
auditoría de las fórmulas que calculan cada remuneración" y que sólo se le
informara. Se armaron 13.829 recibos con los datos de producción: ninguna suma
daba mal, y salieron catorce cosas de criterio o que faltaban. Las contestó una
por una. Lo que cambió:

- **El aguinaldo es la mitad de todo lo remunerativo del mes** ("contar todo
  lo del mes"): lo fijo, las horas extras, los feriados y las vacaciones. Es
  lo que dice el art. 122 LCT, "la mayor remuneración mensual devengada por
  todo concepto" (el texto vigente se leyó ese día en Infoleg: la Ley 27.802
  no lo tocó). Hasta ahí era la mitad de lo fijo. **Siguen afuera** lo que se
  paga por km, día o viaje y la antigüedad que sale de eso (5 y 15/10/2026):
  se le dijo en la pregunta y lo mantuvo. El SAC de las sumas no remunerativas
  sigue la misma cuenta de su lado.
- **Las vacaciones usan el divisor de días del convenio** ("24, como el
  feriado"): el plus es el día dividido por ese divisor menos el dividido 30.
  Con 25, el de ley, sigue siendo lo fijo dividido 150; con el 24 de
  Camioneros, dividido 120. Antes el 150 era fijo, y el mismo recibo de
  Camioneros pagaba el día de feriado con 24 y el de vacaciones con 25.
- **Las horas extras del mes van a las vacaciones como promedio** ("usar las
  extras del mes"). La ley suma el promedio de lo variable del año o de los
  últimos seis meses (art. 155 incs. c y d LCT); la calculadora ve un solo
  mes y se le ofreció dejarlo como estaba. Eligió tomar las de ese mes: su
  importe dividido por el divisor de días, por cada día de vacaciones, en el
  renglón "Horas extras en vacaciones". No es la cuenta del plus (en
  vacaciones no se hacen horas extras: va el día entero). Las horas por km de
  Camioneros y los feriados no entran.
- **Camioneros paga el adicional por día de vacaciones del ítem 3.3.2**
  ("sumarlo, con aportes"). El importe venía en la escala de cada mes
  (`plus_vacacional_dia`) y ninguna regla lo usaba. Es un adicional por
  unidad cuya cantidad sale de los días de vacaciones, que la calculadora
  pregunta siempre (`CANTIDADES_UNIVERSALES`). Va con las vacaciones, es
  remunerativo, lleva antigüedad como todo lo remunerativo de ese convenio
  (ítem 6.1.5) y cuenta para el aguinaldo. El texto del 3.3.2 no dice si lleva
  aportes; no está entre los no remunerativos del 4.2.11, y por eso se le
  recomendó con aportes.
- **El presentismo de Comercio se puede perder** ("agregar la pregunta"): el
  art. 40 lo quita con más de una falta, y el recibo lo pagaba siempre. El
  presentismo ahora puede colgarse de una pregunta (`presentismo.depende_de`),
  como un adicional. Y es **la doceava parte exacta** ("corregirlo"): el
  panel acepta "1/12"; con 8,333% pagaba unos cuatro pesos de menos por mes.
- **Nunca más horas que la jornada completa** (escribió: "bloquea el maximo es
  48, nunca puede superar la jornada completa, pero no sumes texto de relleno
  como hace la ia"). Era un aviso que prometía "el resto como horas extras" y
  no sumaba ninguna. Ahora es un error corto, en la pantalla y en el motor.
- **Los años de antigüedad, enteros** (escribió: "solo año entero y no dejes
  que se complete con decimales solo numeros enteros"). Con 4,7 años se pagaba
  4,7%. El campo no deja escribir decimales (de "4,7" queda 4) y el motor no
  liquida una fracción. En Camioneros (ítem 6.1.5) los años se cuentan una vez
  por año, al 31 de diciembre, y si sobran más de seis meses se cuenta uno
  más; ese número vale todo el año siguiente. La calculadora lo dice abajo del
  campo (3/12/2026; el dueño: "lo que diga la norma"): "Al 31/12 del año
  anterior. Más de 6 meses, un año más de antigüedad." El primer texto, "Más
  de seis meses cuentan como un año.", el dueño lo leyó como "cada 6 meses 1
  año"; el corto lo pidió él ("muy largo" al de antes, y sumó "de
  antigüedad"). Ese texto se carga desde /admin, en Antigüedad ("Aclaración
  abajo de los años"), y se guarda en la pregunta de los años como `ayuda`.
- **Los renglones, siempre en el mismo orden** ("sí, orden fijo"): los
  descuentos del sindicato, los adicionales, lo que se paga por unidad y lo
  que paga el empleador van por nombre. Firestore devuelve esos mapas en un
  orden distinto en cada lectura. El panel muestra sus listas igual.
- **Con "1/12 por mes", cobrar el aguinaldo no mueve Ganancias** ("arreglalo"):
  los descuentos del mes sin el aguinaldo se calculan, no se estiman en
  proporción. Y las opciones de Ganancias de la pantalla aparecen sólo si el
  sueldo llega a pagar (`metodo.llegaAGanancias`, mirado sin cónyuge ni
  hijos y con las dos formas de tomar el aguinaldo).
- **Los textos**: "(1 día)" en singular y los decimales con coma ("7,5 hs").
- **Los km de Camioneros van en el recuadro de la casilla de larga distancia**
  (escribió: "yo lo pondria en el mismo recuadro. cuadradito donde tildas, si,
  aplica y si tildas al costadito se desbloquea para escribir"). Una cantidad
  atada al sí de una pregunta se dibujaba al lado de su casilla y quedaba
  bloqueada hasta que se tildaba; sin tildar vale cero. Antes era un campo
  suelto: 5.000 km sin la casilla no pagaban nada y no avisaban. **El dibujo
  cambió el 18/12/2026** (más abajo, "Los conceptos de Camioneros que
  faltaban"): los km son un renglón que aparece al tildar la casilla. Lo que
  se buscaba sigue igual: sin la casilla no hay dónde escribirlos, y valen
  cero.

Los datos se cargaron desde /admin ese mismo día a la noche: en Camioneros, el
adicional por día de vacaciones; en Comercio, la doceava parte y la pregunta
"¿Cobra el presentismo este mes?" (viene contestada que sí). Con eso el caso de
referencia de producción pasó de $1.251.841,10 a **$1.251.844,95**, y sin
presentismo da $1.155.541,49. Las capturas de `test/fixtures/` quedaron como
la base.

Lo que quedó como estaba, porque así lo contestó: los centavos (el motor no
redondea cada renglón: sumar los renglones impresos puede dar hasta tres
centavos distinto del total), la suma "por única vez" de Camioneros de
septiembre de 2026 (genera antigüedad, adicionales y feriado) y el plus de
feriado no trabajado de las sumas no remunerativas de Comercio (no lo pagan).
Lo no remunerativo sigue sin entrar en Ganancias.

**El aguinaldo completo, 15/12/2026.** El dueño: "te lo calcula con lo de ese
mes, si vos tuviste un mejor sueldo otro mes no se puede calcular". Y sobre
diciembre: "la mayoría lo paga en recibos separados", "dejarlo ahí, incorporar
estas funciones nuevas y poner como una opción que liquidar solo SAC". Todo va
adentro de "Incluir SAC" y se pregunta recién al tildarlo:

- **Mejor sueldo bruto del semestre** (`sac_mejor_sueldo`). El aguinaldo es la
  mitad del mayor entre ése y lo remunerativo del mes (art. 122 LCT). Si se
  carga uno menor, vale el del mes y el recibo lo avisa. Vacío es el del mes,
  lo de siempre.
- **Días trabajados en el semestre** (`sac_dias_trabajados`). Va en proporción
  al tiempo trabajado (art. 1° del Decreto 1078/84, que reglamenta la Ley
  23.041), sobre los días corridos del semestre: 181, 182 en año bisiesto o
  184. Con el aguinaldo se prorratean su tope del art. 9 (Decreto 433/94: "el
  proporcional diario del tope [...] por la cantidad de días por los que
  corresponda el pago") y lo que le suma a la detracción (Ley 27.541, art. 22:
  "deberá proporcionarse de acuerdo con el tiempo por el que corresponda su
  pago"). Los dos textos se leyeron ese día.
- **Liquidar sólo el SAC** (`solo_sac`). El recibo lleva el aguinaldo y lo que
  el aguinaldo paga: los aportes con su tope y sin el mínimo, lo del sindicato
  que va en porcentaje y las contribuciones, con la parte de la detracción que
  el aguinaldo le suma al mes. No lleva lo que es del sueldo: las sumas fijas
  (la solidaria fija, el FFEP, el seguro de vida, la cuota fija de ART), la
  solidaria sobre lo habitual, el ajuste de la obra social a jornada completa
  ni lo que el convenio le cobra al empleador sobre el básico. Ganancias: con
  "1/12 por mes" no retiene; con "cuando se cobra", lo que el aguinaldo le
  suma al impuesto del mes. **La regla que lo cuida:** el sueldo sin aguinaldo
  más este recibo dan el sueldo con el aguinaldo adentro, peso por peso
  (`test/motorLiquidacion.sacCompleto.test.js`, en todos los convenios y meses
  capturados).
- **SAC por lo no remunerativo** (`sac_sobre_no_remunerativo`). El dueño: "en
  la ley no dice, pero normalmente la gente paga SAC por los no
  remunerativos". Donde el convenio lo declara (Comercio) va siempre, como
  antes. Donde no, lo decide la persona con una casilla que viene tildada. El
  motor no lo supone: la que lo tilda es la pantalla (`normalizarEntradas`).
- **Mejor no remunerativo del semestre** (`sac_mejor_no_remunerativo`,
  16/12/2026). El dueño, al ver el campo del mejor sueldo: "¿y mejor sueldo no
  rem?". Hasta ese día ese aguinaldo iba sólo sobre lo no remunerativo del
  mes: en diciembre de Gastronómicos daba cero, aunque hubo sumas hasta
  septiembre. Es la misma regla que el sueldo: la mitad del mayor entre el
  que se carga y lo no remunerativo con incidencia del mes, con el mismo
  aviso si se carga uno menor, y en proporción a los días. El campo va con la
  casilla (o solo, donde el convenio lo declara): destildada, no se pregunta
  ni cuenta. Lo que sale es "SAC No Remunerativo", con incidencia: paga obra
  social y lo del gremio que va sobre lo no remunerativo. Las sumas sin
  incidencia del mes (la comida y los viáticos de Camioneros) siguen sin
  pagar aguinaldo solas: quien lo paga carga el importe en ese campo, y sale
  con incidencia. **Lo decidió el dueño el 16/12/2026** ("lo dejamos así"),
  después de preguntar si no tenían que contar por ser habituales. Para el
  CCT 40/89 no son remuneración: los ítems 4.1.12 y 4.1.13 se pagan "por cada
  día efectivamente trabajado" y el 4.2.11 dice que esos ítems, la pernoctada
  y el viático por kilómetro no llevan descuentos ni cargas "por no formar
  parte de las remuneraciones" (art. 106 de la LCT). El convenio no trae regla
  propia para el aguinaldo (se leyeron dos versiones del texto, con parte del
  capítulo 5 sólo en resumen), así que vale la ley: la mitad de la mejor
  remuneración. Lo avalan, según las notas de abogados.com.ar y Microjuris, el
  plenario 247 de la CNAT ("Aiello", 1985) y "J. A. R. c/ Covelia" (CNAT,
  Sala VIII, 20/12/2024); hay fallos que tratan como sueldo los viáticos que
  se pagan siempre y sin comprobantes, pero no se encontró ninguno sobre este
  convenio. En números, diciembre de 2026, conductor de primera con 22 días:
  aguinaldo de $581.809,32 y nada por los $588.276,92 de comida y viático
  especial.

Lo que el dueño no dijo y quedó así (se le contó ese día): los días corridos
del semestre en vez de 180, y que el recibo del aguinaldo solo no lleva las
sumas fijas del mes. Él pidió textos cortos en la pantalla ("no generar el
texto ese IA [...] que explica todo por demás"): las aclaraciones nuevas son de
una frase, y "Cómo se hizo esta cuenta" no repite lo que ya dice el renglón
del aguinaldo.

Con los mismos datos el motor da lo mismo que antes: se compararon 54.968
recibos (los tres convenios y la foto de `patron/`) contra el motor de `main`,
y no cambió ninguno. Por la pantalla cambia sólo lo decidido: el aguinaldo de
las sumas no remunerativas en los meses que las tienen (Gastronómicos de abril
a septiembre de 2026 y Camioneros en septiembre). Al comparar la foto del motor
hay que ignorar los campos nuevos de `metodo` (`soloSac`,
`mejorRemuneracionDelSemestre`, `mejorSueldoCargado`, `sacProporcional`,
`sacNoRemunerativoLoDeclaraElConvenio`, `baseSacNoRemunerativo`,
`mejorNoRemunerativoCargado`, `mejorNoRemunerativoDelSemestre`),
`noRemunerativoGeneraSac`, que ahora también dice que sí cuando lo pidió la
persona, y `costoEmpleador.detraccion.soloSac`.

**Los conceptos de Camioneros que faltaban, 18/12/2026.** El dueño: "¿no falta
que la gente pueda agregar los demás componentes de convenio, comida,
especial, control descarga, etc.?". Se le mostró un boceto y contestó
"Implementar así" a: el bloque del boceto, la pernoctada sólo en corta
distancia, mudanzas al 16 % y 18 %, y el 10 % de larga distancia sobre el
básico. Los datos, con sus fuentes, están en
`docs/acuerdos/camioneros-2026-12-conceptos/`.

- **El bloque "Viáticos y otras remuneraciones".** Lo que se paga por día, por
  km, por viaje o por vez sale de la grilla del puesto y va en un bloque
  propio, un renglón por concepto. Cada renglón aparece sólo si alguna de sus
  reglas corresponde con lo tildado (`bloqueDePorUnidad`, en
  `lib/validacionEntradas.js`): al tildar "Chofer de larga distancia" se van
  la comida y la pernoctada y aparecen los km y lo del capítulo 4.2. Lo que
  no se ve vale cero, aunque llegue cargado por un link. Lo que casi nadie
  cobra va plegado en "Otros conceptos". El nombre, la aclaración y si va
  plegado se cargan en /admin, en cada adicional por unidad.
- **Un adicional puede pagarse en jornales** (`jornales`, en vez de `valor`):
  jornales × básico ÷ los días del mes del convenio (24 en Camioneros, ítem
  6.1.6). Es el básico pelado, sin adicionales ni antigüedad y sin
  proporcionar por la jornada; la antigüedad del 6.1.5 se le suma aparte,
  como a los km. No hay importe que cargar cada mes.
- **De qué categoría es el jornal** (`jornal_de`). El control de descarga
  (4.2.6), el transporte de automóviles (4.2.9) y el calentamiento de asfalto
  (5.5.2) pagan el jornal del conductor de primera, sea cual sea la categoría:
  el 4.2.9 lo dice y la planilla imprime ese importe para los tres. La
  limpieza de pozos (6.2.1) paga dos jornales "de acuerdo a su categoría
  profesional". Al publicar una escala se revisa que traiga esa categoría.
- **La pernoctada (4.1.14) es sólo de corta distancia**: está en el capítulo
  4.1. Lo de larga distancia es la permanencia fuera de residencia (4.2.5),
  que paga por día dos cosas: viáticos (inciso a, no remunerativos) y
  remuneración (inciso b). A la comida y al viático especial los excluye el
  texto mismo: los cobran todos "a excepción de los comprendidos en el
  capítulo 4.2" (4.1.12 y 4.1.13). La pernoctada no trae esa frase: va por
  el capítulo en que está y por la planilla, que la lista con la corta
  distancia. Con las reglas ya publicadas el dueño volvió a preguntarlo
  ("¿o sea que si es de larga distancia comida y viático y pernoctada no
  cobra?"); se le avisó además que la casilla es una cosa o la otra, y que
  un mes con días de corta y viajes de larga no se puede cargar. Contestó
  **"lo dejamos así"** (18/12/2026).
- **Expresos, mudanzas y encomiendas: 16 %, o 18 %** para el chofer de reparto
  y las cámaras de frío (cartilla N° 249, referencia 25). Eran 10 %. Con las
  dos casillas va el 18 %, no los dos: una regla puede decir con qué otras
  preguntas no va (`salvo_con`).
- **10 % de profesionalidad** para el chofer de larga distancia que no cobra
  un adicional de rama (cartilla, referencia 305), sobre el básico.
- **Lo no remunerativo es lo que lista el 4.2.11** (comida, viático especial,
  pernoctada, viático por km, 4.2.5 a, 4.2.17 y 5.1.15), sin incidencia. Lo
  demás es remuneración.

Quedó sin un acta que lo respalde: que el adicional bitrenes sea remunerativo,
y que el 10 % vaya sobre el básico. Con los datos publicados el
motor da lo mismo que antes: se compararon los 54.968 recibos de la vez
anterior contra el motor de `main`, y no cambió ninguno.

**Las reglas de un convenio, por la API de cargas, 18/12/2026.** Las reglas
nuevas de Camioneros quedaron para cargar desde `/admin`, y el dueño
preguntó: "¿no lo cargás por API, que creamos?". Se le explicó que la cuenta
de cargas sólo podía tocar tres campos de un convenio, y eligió "Ampliar la
API". Desde ese día una carga puede llevar la copia de un convenio
(`lib/cargaDeReglas.js`):

- **Es el camino del panel.** La copia pasa por `aplicarCopiaDeReglas` y el
  formulario, como "Cargar reglas desde una copia", y se escribe lo que arma
  el formulario. Regla 3, lo que se guarda tiene que ser lo que el motor lee:
  si la copia no es, campo por campo, lo que el panel guardaría, no se
  publica y se dice en qué campo.
- **Las opciones se revisan contra el modelo.** En el panel salen de un
  desplegable; en un archivo se pueden escribir mal, y el formulario las deja
  pasar. Una regla o una opción que `lib/vocabularioConvenios.js` no tiene,
  frena.
- **Las preguntas fijas no se tocan**: ni se agregan, ni se sacan, ni se
  cambian. Las categorías las administra "Escalas paritarias".
- **Las reglas se prueban antes de publicarse.** Al último mes publicado no
  le puede faltar un valor ni una categoría que usen, y su recibo tiene que
  salir sin tocar nada y con cada concepto cargado (ahí se ve, por ejemplo,
  un adicional sobre básico más antigüedad en un convenio con la antigüedad
  sobre básico más adicionales, que frena recién al tildar la casilla). A un
  mes anterior le puede faltar el importe de un concepto nuevo: se avisa, y
  frena sólo si deja sin recibo a quien no lo carga.
- **Del convenio se escriben las reglas y las preguntas que nacen de ellas**,
  nunca el documento entero, y lo que había queda en el respaldo de la carga.
  La cuenta de cargas no puede crear un convenio ni cambiarle el nombre.

---

## Lo que todavía NO cumple este criterio

Escrito acá a propósito: una regla con excepciones no anotadas se convierte en
una regla que nadie sigue.

| Qué | Contra qué regla va |
|---|---|
| Los recargos de la hora extra (1,5 y 2,0), el aguinaldo (50%) y los aportes de ley (11%, 3%, 3%) son constantes con nombre en `parametrosLaborales.js`, pero **un convenio no puede declarar otros**. (El plus vacacional dejó de serlo el 2/12/2026: sale del divisor de días del convenio.) Hay convenios con el sábado al 100% y hay actividades con caja propia | Modelo incompleto |
| La obra social va siempre sobre la jornada completa (decisión del 5/10/2026, art. 92 ter inc. 4 LCT); que su base **incluya el no remunerativo** sigue fijo. Los dos motores viejos lo tenían como opción y Comercio y Gastronómicos elegían valores **distintos** | Regla 2 |
| El feriado trabajado paga siempre **un día más** (`FERIADO_TRABAJADO.diasAdicionales`) y su parte no remunerativa cuelga de `no_remunerativo_genera_adicionales`: un convenio no puede declarar otra cosa. Quedó sin resolver, dicho al dueño el 1/12/2026: los kilómetros recorridos en feriado de Camioneros (ítem 4.2.3, al 100%), el 15/12 de Camioneros cuando cae sábado o domingo (ítem 3.3.3, 200%) y la lectura de "dos días" del 2/8 de Gastronómicos (art. 12.3). El art. 8.5 del 389/04 (feriado pagado "en forma ordinaria" con franco) tampoco está. Y del plus del no trabajado (2/12/2026): se paga sólo por los no trabajados y sólo sobre lo remunerativo. Quien liquida el plus también en el feriado trabajado (dos días a 25 y el descuento a 30), o sobre las sumas no remunerativas, no lo puede reproducir; se le dijo al dueño ese día | Modelo incompleto |
| Los adicionales de importe fijo van como "por unidad" con unidad `mes` y el importe en la escala del período; lo que todavía no existe es un adicional porcentual sobre otro adicional ("15% sobre el valor comida", ítem 5.3.11 del 40/89) ni los coeficientes zonales del sur (1,20 y 1,40) | Modelo incompleto |
| Un adicional remunerativo de importe fijo por mes integra siempre la remuneración habitual (SAC, plus vacacional, solidaria, valor hora, obra social a jornada completa). El día que aparezca un premio que de verdad no sea normal y habitual, hace falta una palanca por regla (`integra_habitual: false`) con su casilla en /admin, porque la base de una retención es una sola palabra | Modelo incompleto |
| Las bases de una contribución patronal son dos palabras (`remunerativo`, `remunerativo_mas_no_remunerativo`). Alcanzan para los convenios cargados; el día que uno tenga dos sumas no remunerativas con tratamiento distinto, la línea tiene que crecer | Modelo incompleto |
| El panel no sabe guardar una retención colgada de una pregunta: al guardar desde /admin se pierde. Ningún convenio cargado lo usa. `test/vocabulario.test.js` (chequeo 5) lo lleva anotado y avisa si aparece otro. (Los adicionales colgados de la pregunta de otra regla, o que se activan con el "no", se guardan desde el 18/12/2026) | Lo que se guarda tiene que ser lo que el motor lee |
| `firestore.rules` y la consola coinciden desde el 13/9/2026 (lectura sólo de lo que usa la calculadora; escribe sólo el usuario admin, por UID; el resto cerrado). Lo que sigue siendo cierto: **el archivo no se aplica solo**, y cada cambio hay que volver a pegarlo en la consola con la cuenta `info@liquidar.ar` | A recordar al agregar una colección |

**Ya saldado (22 de diciembre de 2026, por Gastronómicos):** un mes puede traer
**varias** sumas sin incidencia, cada una con su nombre y su renglón en el
recibo (`lib/sumasSinIncidencia.js`; entran hasta nueve). El acuerdo del
16/12/2026 paga cuatro con el sueldo de diciembre, cuatro con el de enero y tres
con los de febrero y marzo, y dice con qué nombre va cada una. La primera se
sigue guardando en `no_remunerativo_sin_incidencia`; las que siguen llevan su
número atrás (`no_remunerativo_sin_incidencia_2`…), igual que sus nombres. El
dueño pidió adaptar primero el motor y después subir todo junto, y que las
atrasadas de octubre y noviembre vayan para todos: "no preguntaría si trabajó,
esos son los valores nuevos y listo". Con los datos de antes el motor da lo
mismo: 67.896 recibos comparados contra el de `main`, ninguno distinto.

**Ya saldado (13 de septiembre de 2026, tercera pasada, por Camioneros):** los
adicionales **por unidad** (`adicionales_por_unidad`: por día, por km, por viaje o
por mes, remunerativos o no, con el importe en `valores_del_periodo` de la escala
y la cantidad en una pregunta del convenio; la unidad `mes` no lleva cantidad) y la antigüedad **sobre básico más
adicionales** (`antiguedad.aplica_sobre`, ítem 6.1.5 del CCT 40/89). Un importe
que la escala no trae frena: no se inventa.

**Ya saldado (13 de septiembre de 2026, segunda pasada):** la escala acepta una
segunda suma no remunerativa **sin incidencia** (`no_remunerativo_sin_incidencia`,
con su nombre en el período): no genera antigüedad ni presentismo, no entra en
ninguna base y va derecho al neto. Salió del acuerdo de Comercio de julio de
2026, que paga $120.000 con incidencia y $25.000 sin ella el mismo mes. Y las
retenciones sindicales pueden calcularse sobre la remuneración habitual
(`remunerativo_habitual`: lo fijo del mes, sin horas extras, SAC, vacaciones ni
lo que se paga por km, día o viaje), que es la base
de la contribución solidaria de UTHGRA con el tope del Decreto 612/26. Una base
que el motor no conoce ahora frena, en vez de caer callada al remunerativo.

**Ya saldado (13 de septiembre de 2026, con la pasada del costo laboral):** el
motor y todo lo que importa dejaron de leer `data/` (Regla 3); las alícuotas de
las contribuciones, la detracción, las sumas fijas y las bases del art. 9 son
una tabla por período en Firestore; los topes del art. 9 y el prorrateo de la
obra social son criterios de esa tabla, encendidos por decisión del dueño; los
números que el motor tenía sueltos (11%, 3%, 3%, 1,5, 2,0, 0,5, /150, /30)
tienen nombre en `parametrosLaborales.js`; y los dos convenios en Firestore
quedaron sin el `antiguedad.aplica_sobre` viejo, porque se guardaron desde
`/admin` al cargarles la ART típica.

**Ya saldado:** si las sumas no remunerativas generan antigüedad, presentismo y
adicionales es una casilla del convenio (13 de septiembre de 2026). Salió de
leer el art. 11.3.3 del CCT 389/04, que dice que la base es "únicamente los
salarios básicos de la categoría": es criterio contable y cambia por convenio,
así que lo decide el dueño, no el código.

**Ya saldado:** un adicional puede colgarse de una pregunta en vez de estar
siempre prendido, y la pregunta la escribe el dueño desde el panel (13 de
septiembre de 2026). Es el mecanismo que faltaba para que lo que depende del
empleado lo conteste el que usa la calculadora, y no lo decida el código.

**Ya saldado:** la jornada completa del convenio y el divisor de horas mensuales
salieron del motor y ahora se cargan desde el panel (13 de septiembre de 2026).
Eran el primer muro contra el que chocaba cualquier convenio que no fuera de 48
horas.

Cada línea de esta tabla es un convenio futuro que va a chocar. No hay que
arreglarlas todas ahora: hay que arreglar la que bloquee al próximo convenio que
quieras cargar, y tacharla de acá.
