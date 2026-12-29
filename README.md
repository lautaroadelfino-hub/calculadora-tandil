# LiquidAR

Calculadora de sueldos por convenio colectivo argentino. Cada recibo muestra
también el costo laboral total para el empleador, como exige el art. 140
inc. j) de la LCT desde junio de 2026, y se dibuja con el modelo del Anexo III
del Decreto 407/2026 (la copia está en `docs/decreto-407-2026-anexo-III.pdf`;
las casillas que la simulación no conoce, como empresa, CUIT, nombre o legajo,
quedan en blanco). En producción: **https://liquidar.ar**

Este README es el manual del dueño, no documentación para programadores. Si
algo de acá no se entiende, está mal escrito: avisá.

---

## Lo primero: cómo está armado, en tres frases

1. **El código no sabe nada de convenios.** Hay un solo motor de cálculo
   (`lib/motorLiquidacion.js`) que lee las reglas de cada convenio desde la base
   de datos. Agregar un convenio nuevo **no requiere tocar código**.
2. **Los datos viven en Firestore** (proyecto `liquidar-f01ab`) y los cargás vos
   desde `/admin`.
3. **Publicar es pushear.** Todo lo que llega a la rama `main` se despliega solo
   a liquidar.ar. Por eso conviene trabajar en otra rama y mirar la preview.
4. **La portada y las calculadoras se arman en el servidor.** Cloudflare lee
   Firestore por su API REST (`lib/firestoreRest.js`) y manda el HTML con las
   tarjetas o el formulario ya puestos; el navegador no descarga el SDK de
   Firebase (sólo lo usa `/admin`). Esas lecturas se guardan en el edge un
   minuto: **un cambio hecho en `/admin` puede tardar hasta un minuto en verse
   en el sitio.** No es un error.

---

## Las tareas que vas a hacer siempre

### 1. Cargar la escala de un mes (lo más frecuente)

1. Entrá a `/admin` → pestaña **Escalas paritarias**.
2. Elegí el convenio.
3. Escribí el período con el formato **`AAAA-MM`** (por ejemplo `2026-09`).
   El mes va con dos dígitos: si ponés `2026-9`, los meses se ordenan mal y la
   calculadora elige el período equivocado. El panel ahora te frena si te
   equivocás.
4. Tocá **Buscar**. Si ya había algo cargado, lo trae.
5. **Descargar CSV** → se baja un archivo con las categorías y los sueldos
   actuales. Si el convenio es nuevo y no tiene categorías, baja una plantilla
   con filas de ejemplo para que veas el formato.
6. Abrilo en Excel, poné los sueldos del acuerdo, guardá.
7. **Subir CSV** → revisá la grilla. Lo que aparece **en rojo no tiene sueldo
   básico**: eso casi siempre es un error de carga.
8. **Guardar y publicar**. Antes de publicar te avisa si alguna categoría va a
   desaparecer, porque publicar reemplaza el mes entero.

**El formato del CSV** es una de estas dos formas:

```
categoria,basico,no_remunerativo
Vendedor A,1273746,0
```

```
zona,categoria,basico,no_remunerativo
Escala A,Nivel 1,999420,38700
```

Si el acuerdo tiene además una suma no remunerativa **sin incidencia** (como la
"Asignación Extraordinaria por Única Vez" de Comercio: no genera antigüedad ni
presentismo, y no paga aportes ni contribuciones), se agrega una cuarta columna
`no_remunerativo_sin_incidencia` y se escribe su nombre en el campo que está
debajo del período. Si el mes trae más de una (las cuatro de Gastronómicos de
diciembre de 2026), las que siguen van en `no_remunerativo_sin_incidencia_2`,
`no_remunerativo_sin_incidencia_3` y así, en orden y sin saltear ninguna: al
subir el CSV aparece un campo de nombre por cada una, y en el recibo cada una
tiene su renglón. Si ninguna categoría la tiene, no hace falta la columna.

Los números se pueden escribir como quieras: `1.273.746,00`, `1273746`,
`$ 1.273.746`. Lo que **no** se puede es dejar el básico vacío o poner texto:
ahí te avisa con el número de fila en vez de guardar un cero.

**Varios meses de una, desde la terminal.** Si los CSV ya están en una
carpeta con un `carga.json` que dice a qué convenio y período va cada uno
(como `docs/acuerdos/comercio-2026-10-27/`; el formato está en
`lib/cargaDeMes.js`), `node scripts/cargarMes.mjs <carpeta>` muestra qué
publicaría con las mismas revisiones del panel, y con `--aplicar` al final lo
publica (pide la contraseña de admin, y entra todo o no entra nada). Si el
`carga.json` trae el FFEP y las bases del art. 9 del mes, carga también la
tabla de contribuciones (tarea 4) a partir de la última que haya. El mes que
cambian las alícuotas (diciembre 2026, cuando empezó el FAL), el `carga.json`
trae además los `regimenes` completos y el ensayo avisa, régimen por régimen,
qué alícuotas había y cuáles quedan: `docs/acuerdos/contribuciones-2026-12/`.

**Sin la PC ni la contraseña de admin: la API de cargas** (desde el
14/12/2026). La misma carpeta se puede publicar desde cualquier lado con
`node scripts/cargarMes.mjs <carpeta> --por-api`. El plan lo arma el sitio
(`https://liquidar.ar/api/cargas`, `lib/apiDeCargas.js`), con las mismas
revisiones, y son dos pasos:

1. **Ensayo** (sin `--aplicar`): muestra qué crearía y qué reemplazaría, los
   avisos, y la **huella** de ese plan. No escribe nada.
2. **Aplicar** (`--aplicar --huella=<la del ensayo>`): publica ese plan y sólo
   ése. Si la carpeta o la base cambiaron desde el ensayo, la huella es otra y
   no se escribe nada. Si la carga borra categorías, además hay que agregar
   `--aceptar-borrados`.

Desde el 15/12/2026 la misma carga publica también lo que acompaña a la
escala: la **entrada de Acuerdos**, con su archivo, y la **novedad** que la
anuncia. Van en el `carga.json` (`acuerdos` y `novedades`; el formato está
en `lib/cargaDePublicaciones.js`) y el archivo, en la carpeta. El ensayo
dice qué documentos crea y qué archivo sube. Lo que ya está publicado tal
cual no se vuelve a escribir, así que repetir una carga no duplica nada. Un
acuerdo o una novedad cargados así se siguen pudiendo editar o borrar desde
`/admin`.

Desde el 18/12/2026 la misma carga publica también las **reglas de un
convenio**. El `carga.json` nombra el archivo (`"reglas": "convenio.json"`)
y la carpeta trae esa copia del convenio, que es la que descarga `/admin` →
Convenios. La API la pasa por el formulario del panel, como "Cargar reglas
desde una copia", y además revisa que cada opción exista en el modelo, que
la copia sea lo que el panel guardaría y que el recibo siga saliendo con las
escalas publicadas (`lib/cargaDeReglas.js`). Escribe sólo las reglas y las
preguntas que nacen de ellas; el ensayo dice qué concepto es nuevo, cuál
cambia y cuál se va.

Desde el 21/12/2026 una novedad puede traer su **nota**: el artículo
completo, con título, copete, texto, tablas y normativa, que se lee en
`/novedades/nota/<clave de la novedad>`. Va en el `carga.json`, adentro de
la novedad (el formato está en `lib/notas.js`); el botón de la tarjeta pasa
a decir "Leer la nota". El panel no la edita: se corrige en el `carga.json`
y se vuelve a cargar. Si se borra la novedad en `/admin`, se va con ella.

Quien llama tiene que tener la **clave de cargas** (variable `CARGAS_CLAVE`,
sólo para esa corrida; nunca en `.env.local` ni en el repo). La API escribe
con una cuenta de Firebase aparte de la de admin, que sólo puede crear y
cambiar escalas, tablas de contribuciones, acuerdos, novedades y cuatro
campos de un convenio que ya existe (los tres que cambia publicar una escala
y sus reglas), y subir el archivo de un acuerdo; no puede borrar nada. Antes
de escribir deja en la colección `cargas` lo que había en cada documento que
reemplaza, con la fecha: es el respaldo de esa carga (se lee desde la consola
de Firebase). Ganancias y el alta de un convenio siguen por `/admin`.
`node scripts/cargarMes.mjs --por-api
--comprobar` dice si la clave y la cuenta andan, sin cargar nada. Cómo se
configura y qué hacer si la clave se filtra: `docs/continuidad.md`.

### 2. Dar de alta un convenio nuevo

1. `/admin` → pestaña **Convenios** → **+ Nuevo convenio**.
2. Nombre, CCT, identificador (sólo minúsculas, números y guiones) y **sector**
   (hoy sólo le da el color al recuadro del convenio en la página de acuerdos:
   desde el 28/11/2026 las tarjetas de la portada son todas iguales, sin
   color ni grupos por sector, y la portada muestra todos los convenios
   siempre, sin buscador).
3. **Dejalo INACTIVO** mientras lo preparás. Va a aparecer en "Próximas
   actualizaciones" de la portada, que es exactamente lo que querés.
4. Cargá las reglas: antigüedad, presentismo, adicionales, retenciones
   sindicales. Ver abajo qué significa cada una.
5. Cargá las escalas de los meses que necesites (tarea 1).
6. Volvé a Convenios y marcalo **Activo**. Ahí pasa a ser una tarjeta de la
   portada y sale de la lista de próximas.

### 3. Actualizar el impuesto a las Ganancias

ARCA publica la escala por semestre. `/admin` → pestaña **Ganancias** → período
`AAAA-MM` → cargás los tramos y las deducciones.

Si liquidás un mes cuyo semestre no está cargado, **el recibo te lo avisa en
pantalla** y te dice qué tabla usó. No lo ignores: la escala cambia por
semestre.

### 4. Cargar la tabla de contribuciones patronales de un mes

Desde el 01/06/2026 el recibo muestra lo que paga el empleador por cada
trabajador (art. 140 inc. j) LCT, Decreto 407/2026), antes del bruto. Para eso
necesita la tabla del mes: alícuotas por régimen, detracción de la Ley 27.541,
sumas fijas (FFEP y seguro colectivo de vida), bases del art. 9 y los criterios
contables. `/admin` → pestaña **Contribuciones** → período `AAAA-MM` →
**Copiar del mes anterior** → cambiá las bases del art. 9 (Resolución de ANSES)
y el FFEP (Disposición de la SRT) → **Guardar y publicar**.

Desde diciembre de 2026 cada régimen lleva también el **FAL** (Fondo de
Asistencia Laboral: 2,5 % las MiPyME y las entidades sin fines de lucro, 1 %
el resto), que sale de las otras contribuciones nacionales, y los regímenes
son cuatro. El desplegable de la calculadora los muestra con el
predeterminado primero y los demás por nombre. De dónde sale cada alícuota:
`docs/acuerdos/contribuciones-2026-12/README.md`.

Si un mes no tiene tabla, la calculadora usa la del mes anterior más cercano y
lo avisa; si no hay ninguna anterior, el recibo sale **sin la sección del
empleador** y lo dice en ámbar. Junio a septiembre de 2026 ya están cargados.

Los dos criterios contables de esa pestaña (topes del art. 9 en los aportes,
SAC en la base patronal) arrancan **encendidos** por tu decisión del 13/9/2026.
Se apagan desde ahí, sin tocar código.

La obra social (3% del trabajador y 6% del empleador) va siempre sobre la
jornada completa de la categoría (art. 92 ter inc. 4 LCT), por tu decisión del
5/10/2026. No es un interruptor; por eso la calculadora acepta desde 20 horas
semanales.

### 5. Mirar qué opina la gente (calificaciones)

En cada recibo aparece **"¿Te sirvió este cálculo?"**, con 5 estrellas, en un
botón flotante: una píldora verde de una sola fila, en la esquina de abajo a
la derecha del recibo, que flota mientras lo mirás, en el celular y en la
compu, y que al final se apoya debajo del recibo. No es un cartel ni aparece
por tiempo: entra recién cuando ya se vieron los tres números de arriba (neto,
bruto y costo laboral), nunca queda encima del formulario y no tiene × ni
"Ahora no": el que no quiere calificar no toca nada. En el celular, al
calcular, el recibo queda arriba, debajo de la barra.

Con un toque en las estrellas la calificación queda guardada en el acto. El
botón crece hacia arriba, desde su esquina, y pregunta de a una, todo
opcional: qué falló (si puso 3 o menos), para qué usó la calculadora y un
comentario, con una pregunta según lo que contestó. **Seguir** y **Enviar**
funcionan sin contestar. Si la persona sigue leyendo el recibo sin contestar,
la pregunta vuelve a una fila que sigue flotando, y un toque la abre de nuevo
(no se achica si dejó un comentario escrito sin mandar). **Enviar** pliega el
panel y deja "¡Gracias por ayudar a mejorar!" (desde ahí puede borrar su
comentario), que a los pocos segundos queda quieto debajo del recibo. Si algo
no se pudo guardar (sin señal), el botón lo dice y deja reintentar, y cuando
la persona se va de la página se intenta mandar de nuevo lo que quedó sin
guardar.

**Cada recibo se puede calificar.** Quien liquida varios sueldos puede
calificar el primero y, si más tarde otro le sale mal, decirlo en ése: cada
recibo lleva su botón y cada calificación es de ese recibo. Lo que no se
repite es la invitación: a quien ya calificó en los últimos 4 meses (o en esa
visita) el botón no le flota ni se le anima. Lo espera quieto al final de
cada recibo, y si toca una estrella sigue igual que siempre. Tampoco se le
vuelve a preguntar para qué usa la calculadora si ya lo dijo: el navegador lo
recuerda y va solo con cada calificación.

Es un botón flotante por decisión tuya del 29/11/2026: es lo que habías
elegido el 26/11 entre cinco opciones (algo flotante en la esquina). Antes
fue, por dos días, una tira oscura del ancho del recibo; antes, por otros dos,
una tarjeta blanca que flotaba (en el celular tapaba entre un quinto y la
mitad de la pantalla, y en la compu, la columna de los importes), y antes, por
unas horas, una línea fija debajo de los tres números. Cada recibo se puede
calificar desde el 28/11/2026; hasta ese día, el que calificaba no volvía a
ver la pregunta por 4 meses. Ninguna versión estuvo publicada lo suficiente
como para dejar un "antes" con qué comparar: seguí cómo evoluciona la columna
**Siguieron** de **Semana a semana**, con **Sólo la primera de cada persona**
elegido arriba (quien vuelve a calificar casi nunca contesta lo opcional, y
mezclado baja el número). Si algún día se cambia el botón, compará esa columna
en las semanas de antes y de después, sin "Incluir pruebas" y en la misma
época del mes, porque las cargas de escalas mueven la nota. La semana del
23/11/2026 mezcla tres versiones, y la semana en que se publique el botón,
dos: no las uses para comparar.

**Para mirarlo en un teléfono de verdad:** la compu no tiene las barras del
navegador del celular ni su teclado, así que lo que va pegado al pie se
confirma en un teléfono. Abrí la calculadora con `#medidas` al final de la
dirección (por ejemplo `liquidar.ar/calcular/comercio-cct-130-75#medidas`) y
calculá. Con eso el botón aparece aunque ese teléfono ya haya calificado, lo
que contestes va como **prueba** (no cuenta en el panel) y no se recuerda, y
arriba aparece un cuadro con las medidas de la pantalla y el navegador. Si
algo se ve mal, una captura con ese cuadro alcanza para saber por qué.

**Qué se guarda:** las estrellas y lo que conteste, más el contexto del recibo
que calificó, que se toma solo: convenio, mes y categoría, si estaba en el
celular o la computadora, si ese recibo lo armó un link de "Copiar link" o lo
calculó a mano (un F5 cuenta como a mano), si le faltaban datos (una tabla del
mes que no está, o que se tomó de otro mes), cuántas cuentas lleva en esa
visita a la página y si ese navegador ya había calificado otro recibo en los
últimos 4 meses (no dice quién es ni une una calificación con otra: sirve para
contar una vez a cada persona). **Ningún importe del sueldo ni dato de la persona.** El
comentario le pide que no escriba datos personales; si alguien los escribe
igual, se borra desde el panel.

**Las pruebas no se mezclan:** una calificación hecha desde la PC (`npm run
dev`) o desde una preview de Cloudflare también va a la base de producción,
pero marcada como **prueba**, y el panel no la cuenta salvo que se tilde
"Incluir pruebas". Las que hagas en liquidar.ar mismo cuentan como reales:
borralas después desde el panel.

**Dónde se ve:** `/admin` → pestaña **Calificaciones** (fechas y semanas en
hora argentina). Arriba, los filtros: el período, el convenio y **Quiénes**
(todas las calificaciones, sólo la primera de cada persona, o sólo las de
quien ya había calificado otro recibo). Con todas, pesa más el que más
liquida; con **Sólo la primera de cada persona**, cada una cuenta una vez, que
es como se contaba hasta el 28/11/2026. Después, el porcentaje de 4 y 5
estrellas (la medida principal) y el promedio. Abajo, en este orden: qué falló en las bajas;
**Cuántos siguen después de la estrella** (total, celular y computadora: qué
parte contestó algo más o apretó "Enviar", qué parte dijo para qué la usó,
cuántas de las de 3 o menos dijeron qué falló, con la base al lado cuando son
pocas, y qué parte dejó comentario; si el botón lleva a completar, esos
números suben); semana a semana (incluidas las semanas en cero, con la columna
**Siguieron** para comparar antes y después de un cambio), por convenio, para qué la usan,
si es la primera vez o ya había calificado, desde dónde, cómo se armó el
recibo y si le faltaban datos; después los
comentarios, y al final todas las calificaciones del filtro, cada una con su
botón **Borrar**, y **Borrar las N del filtro** para limpiar de una (pruebas,
o una tanda de calificaciones falsas: ver `docs/continuidad.md`).
**Descargar CSV** baja lo que muestra el filtro, separado por punto y coma
para que el Excel en castellano lo abra en columnas. La columna `actualizado`
dice cuándo contestó lo último después de la estrella (vacía si no siguió), y
`ya_califico`, si ese navegador ya había calificado otro recibo.

**Cómo leerlo sin engañarse:** califica sobre todo el que quedó muy contento o
muy enojado, así que importan más las comparaciones y la tendencia que el
promedio. Con menos de 20 calificaciones en un grupo, una diferencia no dice
nada (el panel lo marca). Lo que más conviene mirar:

- **"El número no me cierra"** concentrado en un convenio o una categoría:
  revisar esa escala o esas reglas.
- **La nota baja la semana en que se cargó un mes** o se publicó un cambio:
  algo puede haber quedado mal.
- **"Los datos no están al día"**, o recibos a los que **les faltaban datos**
  que califican peor: cargar las tablas del mes a tiempo.
- **Celular peor que computadora**: revisar la pantalla chica.
- **Una semana en cero, marcada en rojo**, después de semanas con
  calificaciones: puede ser que el botón haya dejado de guardar (casi
  siempre, reglas sin pegar: ver `docs/continuidad.md`).

Quien no llega a calcular (por un error) no ve el botón: para eso el aviso
del error trae "Reportar error / sugerencia". El reporte lleva la página sin
la afiliación sindical ni los datos de la familia.

**Los reportes** de "Reportar error / sugerencia" (en la portada, al pie del
recibo y en el aviso de error) se guardan en la base desde el 3/12/2026 (hasta
ese día iban por mail, con Formspree): `lib/reportes.js`. Se leen en `/admin`
→ pestaña **Mensajes**, que es la primera y la que se abre al entrar: ahí
están juntos los reportes y los comentarios de las calificaciones, lo más
nuevo arriba y marcado "nuevo". No avisan por mail ni por otro lado. Cada
reporte trae lo que escribió la persona, su mail si lo dejó (para
contestarle), la página del cálculo y los datos que vio en "Datos que se
envían". Los hechos desde la PC o una preview van marcados de prueba, como las
calificaciones.

**Antes de que funcione hay que pegar las reglas** (ver `firestore.rules`, más
abajo): las calificaciones y los reportes son lo único que alguien sin sesión
puede escribir en la base, y las reglas validan cada campo. Sin el bloque de
"calificaciones" en la consola, el botón dice "No pudimos guardar tu
calificación" y la pestaña, que no puede leerlas. Si algún día se cambian
los motivos, los perfiles o cualquier dato que se guarda, se cambian en
`lib/calificaciones.js` **y** en `firestore.rules` (un test avisa si no
coinciden) y se vuelven a pegar las reglas.

**Hay que volver a pegarlas por el cambio del 28/11/2026.** Las reglas de este
repositorio aceptan un dato nuevo, `yaCalifico` (la marca de quien ya había
calificado otro recibo). Mientras la consola tenga las de antes no se pierde
ninguna calificación: el botón prueba con la marca y, si las reglas la
rechazan, la manda sin ella, como siempre. Pero sin la marca el panel no
distingue: todas figuran como "Primera calificación" y **Quiénes** no separa
nada. Para comprobar que quedaron pegadas, calificá dos recibos seguidos desde
la PC (van como prueba), tildá "Incluir pruebas" y fijate que la segunda diga
"ya había calificado".

### 6. Mirar cuánta gente entra (visitas)

`/admin` → pestaña **Visitas**. Desde el 29/12/2026 el sitio cuenta a su propia
gente, sin depender de Google ni de otro servicio (lo pediste el 27/12). Son dos
números:

- **Entraron**: cuántas personas abrieron el sitio.
- **Calcularon**: cuántas de ésas vieron un recibo, con el botón o desde un
  link compartido. También por convenio.

Son **personas distintas**, no clics: cada una cuenta una vez por día, una por
semana (de lunes a domingo) y una por mes. Por eso la semana no es la suma de
sus días.

**Cómo sabe que ya contó a alguien:** el navegador de cada persona guarda la
fecha en que se la contó, en una cookie del propio sitio. No se guarda el
nombre, la conexión (IP) ni nada que la identifique; en la base quedan sólo los
totales de cada día.

**Para leerlo bien:**

- Quien usa el celular y la compu cuenta como dos, y quien entra en modo
  incógnito se cuenta de nuevo cada vez.
- Con la sesión del panel abierta, vos no contás. En un navegador donde no
  entraste al panel (tu celular, por ejemplo), sí.
- No cuentan los robots que se presentan como tales (el de Google, el de Bing),
  ni las pruebas (el sitio corriendo en la PC, las vistas previas): sólo
  liquidar.ar.
- No va a dar igual que Cloudflare ni que Search Console: cuentan otra cosa
  (visitas y clics, no personas).
- **Un día en cero** después de días con gente: lo más probable es que haya
  dejado de contar. Qué revisar está en `docs/continuidad.md`.

Cómo está hecho y por qué así: `lib/visitas.js`.

---

## Qué significa cada regla de un convenio

| Regla | Qué hace |
|---|---|
| **Antigüedad — un porcentaje por año** | Se multiplica por los años. Comercio: 1% por año. |
| **Antigüedad — por tramos** | El porcentaje de cada tramo es el **total**, no se multiplica. Gastronómicos: desde los 5 años, 4% del básico. |
| **Presentismo** | Un porcentaje, o una fracción: `1/12` es la doceava parte exacta (Comercio, art. 40). Elegís si se calcula sobre el básico o sobre básico + antigüedad. Con "Se puede perder" tildado, la calculadora se lo pregunta a la persona y sólo lo paga si contesta que sí. |
| **Adicionales remunerativos** | Conceptos propios del convenio que suman al sueldo. En gastronómicos: complemento de servicio 12% y asistencia perfecta 10%. |
| **Adicionales por día, por km, por viaje o por mes** | Un importe que fija cada planilla. Por día, por km o por viaje se multiplica por la cantidad que informa la persona (la comida, el viático especial, la pernoctada y los kilómetros de Camioneros); por mes es un importe fijo, sin cantidad. Con el id `dias_vacaciones` la cantidad son los días de vacaciones, que la calculadora ya pregunta (el adicional por día de vacaciones de Camioneros, ítem 3.3.2): no lleva pregunta propia, su renglón va con las vacaciones y cuenta para el aguinaldo. El importe se carga por período en Escalas → Valores del período, con la clave que usa el adicional. Los no remunerativos van sin incidencia (viáticos del art. 106 LCT) salvo que lo marques. El de por mes remunerativo va como el presentismo: se proporciona por la jornada y cuenta para el aguinaldo, las vacaciones, el valor hora y las sindicales; no remunerativo se paga entero. |
| **Antigüedad: sobre qué** | Sobre el básico (Comercio, gastronómicos) o sobre básico + adicionales remunerativos (Camioneros, ítem 6.1.5). |
| **Divisor para el valor del día (feriados y vacaciones)** | Por cuánto se divide lo fijo del mes para sacar el día de los feriados (la calculadora pregunta cuántos trabajó y cuántos no, en días) y el de las vacaciones: el plus vacacional es ese día menos el que el sueldo ya trae pago, dividido 30 (con 25, lo fijo dividido 150; con 24, dividido 120). El trabajado paga un día más; el no trabajado, el plus feriado: ese día menos el que el sueldo ya trae pago, dividido 30. Vacío = 25, el de ley (arts. 169 y 155 LCT). Camioneros: 24 (ítem 6.1.6). El recibo dice cuál se usó. Donde las sumas no remunerativas generan adicionales (Comercio), también pagan su feriado trabajado, en un renglón aparte; el plus del no trabajado no lo pagan. |
| **Las sumas no remunerativas generan aguinaldo (SAC)** | Si lo tildás, cuando la persona incluye el SAC el recibo suma un renglón aparte, "SAC No Remunerativo": la mitad de las sumas no remunerativas del mes, con su antigüedad, su presentismo y sus adicionales, más lo que esas sumas pagaron ese mes de horas extras, feriado y vacaciones (el aguinaldo es la mitad de todo lo del mes). Va como no remunerativo: paga obra social, sindicales y contribuciones. Por defecto no. Comercio sí: sus acuerdos cuentan esas sumas para el aguinaldo. Donde no está tildado, la calculadora se lo pregunta a la persona con una casilla que viene tildada (15/12/2026). En los dos casos la persona puede cargar el mejor no remunerativo del semestre, si no fue el de este mes (16/12/2026). |
| **Las sumas no remunerativas cuentan para las horas extras** | Si lo tildás, cada hora extra suma además su parte sobre esas sumas (con su antigüedad, su presentismo y sus adicionales), con el mismo divisor y el mismo recargo, en un renglón no remunerativo aparte: "Horas Extras 50% No Remunerativo". Por defecto no. Comercio sí. |
| **Las sumas no remunerativas cuentan para las vacaciones** | Si lo tildás, con días de vacaciones cargados el recibo suma "Plus vacacional No Remunerativo": la cuenta del plus (dividido 150) sobre esas sumas. Si además cuentan para las horas extras, suma "Horas extras en vacaciones No Remunerativo": las horas extras del mes tomadas como promedio. Por defecto no. Comercio sí. |
| **Retenciones sindicales** | Descuentos. Pueden ser un porcentaje o un monto fijo, y pueden aplicarse sólo a afiliados o sólo a no afiliados. La base puede ser el remunerativo, el **remunerativo habitual** (sólo lo fijo del mes: sin horas extras, feriados, SAC, vacaciones ni lo que se paga por km, día o viaje; es el tope del Decreto 612/26 para las cuotas solidarias), remunerativo + no remunerativo, o sólo el no remunerativo. |
| **Reemplaza la obra social** | Marcala si esa retención va en lugar del 3% de obra social, para que no se cobren las dos. |
| **ART típica** | La alícuota de ART habitual de la actividad, en %. Es el valor que el recibo propone; el empleador la cambia, y siempre se muestra como estimada. Vacía = el recibo avisa que falta. Hoy Comercio, Gastronómicos y Camioneros tienen 5%, el valor de tu Nacional Sistema: cambialo si querés (el transporte de cargas suele pagar más). |
| **Contribuciones propias del convenio** | Lo que el CCT le cobra al empleador (cámaras, fondos, seguros), con su rubro del decreto. |

Las retenciones de ley (jubilación 11%, PAMI 3%, obra social 3%) las aplica el
motor solo: no hay que cargarlas en ningún convenio. Con la tabla de
contribuciones del mes, además, aplica los topes del art. 9 y prorratea la obra
social por la jornada (los dos se apagan desde la pestaña Contribuciones).

---

## Para trabajar en el código

```bash
npm install          # la primera vez
npm run dev          # levanta http://localhost:3000
npm test             # corre los tests (más de 700; los de interfaz, en test/ui, corren en jsdom)
npm run build        # corre los tests y después compila: es lo que hace Cloudflare al publicar
npm run lint         # revisa el código
```

También están `iniciar-calculadora.bat`, `probar-calculos.bat` y
`respaldar.bat` para hacer lo mismo con doble clic, y `cargar-mes.bat` para
publicar un mes desde una carpeta con sus CSV (tarea 1, "varios meses de
una"): primero muestra qué haría y recién si decís que sí pide la contraseña.

Hace falta un archivo `.env.local` con cuatro claves de Firebase. Son públicas
por diseño (se ven en el navegador de cualquiera que entre al sitio), pero no
viajan en el repositorio:

```
NEXT_PUBLIC_FIREBASE_API_KEY=...
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=liquidar-f01ab.firebaseapp.com
NEXT_PUBLIC_FIREBASE_PROJECT_ID=liquidar-f01ab
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=liquidar-f01ab.firebasestorage.app
```

La cuarta es el bucket de Firebase Storage, donde van los archivos de los
acuerdos que se cargan desde /admin (pestaña Acuerdos). Si falta, el sitio
funciona igual y el panel avisa que no puede subir archivos. En Cloudflare
Pages las cuatro van en Settings → Variables and Secrets, y después de
agregar una hay que volver a desplegar.

**Regla de oro con los tests:** si uno falla, se arregla el código, nunca el
test. Un test de regresión que se "arregla" cambiando el número esperado es la
forma más rápida de romper producción sin que nadie se entere.

### Antes de publicar

1. `npm test` — la cantidad de tests nunca baja.
2. `npm run build`.
3. Pushear a una rama que no sea `main` y mirar la preview que arma Cloudflare.
4. Probar a mano en producción: Comercio con Vendedor B, 5 años, jornada 48,
   no afiliado, con la casilla del presentismo tildada como viene,
   **septiembre 2026 → neto $1.251.844,95** (con la tabla de
   contribuciones de septiembre y Ganancias jul-dic 2026). Si cambió sin que lo
   hayas decidido, algo se rompió. Hasta el 2/12/2026 eran $1.251.841,10: ese
   día el presentismo de Comercio pasó de 8,333% a la doceava parte exacta
   (art. 40). Destildando la casilla del presentismo da $1.155.541,49.

   Ojo, son dos canarios distintos. Los tests con pesos fijos usan la foto
   congelada del 13/9/2026 en `test/fixtures/patron/`, que da
   **$1.166.249,70** con la escala de julio tal como estaba cargada antes de
   corregirla con la planilla firmada del acuerdo (los $120.000 no
   remunerativos sumados al básico y sin el tramo del 1,9%). Esa foto no se
   recaptura nunca: lo que vigila es la aritmética del motor, no la escala. El
   canario de producción de septiembre también está en
   `test/canarioProduccion.test.js`, sobre las capturas vivas de
   `test/fixtures/`.
5. Recién ahí, a `main`.

---

---

## Antes de tocar el código: leete el criterio

`docs/criterio.md` contesta la pregunta que vuelve cada vez que aparece un
convenio nuevo: **qué se carga como dato y qué obliga a tocar código**. Tiene la
regla madre (*el motor no adivina nunca: o entiende, o avisa*), los cuatro
criterios, los pasos para agregar una regla nueva, y la lista honesta de todo lo
que todavía no cumple.

Si vas a pedirle a alguien —persona o asistente— que toque este proyecto,
mandale esa hoja primero.

---

## Cosas que conviene saber

- **Un push con los tests rotos no llega a producción.** `npm run build`, que
  es lo que corre Cloudflare, ejecuta la suite antes de compilar: si algo
  falla, no se publica y queda la versión anterior. La acción de GitHub
  (`.github/workflows/tests.yml`) corre los tests, el lint y la compilación en
  cada push y deja la marca verde o roja al lado del commit (y un mail, si en
  tu cuenta de GitHub están prendidas las notificaciones de Actions). Para
  publicar sin tests en una urgencia está `npm run build:sin-tests` (ver
  `docs/continuidad.md`).
- **Respaldo de la base:** doble clic en `respaldar.bat` (o
  `node scripts/respaldar.mjs`) baja todas las colecciones a
  `respaldos/AAAA-MM-DD-HHMM/`. Hacelo antes de cargar un mes. Para volver
  atrás: `node scripts/restaurar.mjs <carpeta> <ruta> --aplicar` (ver
  `docs/continuidad.md`).
- **`firestore.rules` está en el repo pero NO se aplica solo.** Desde el
  13/9/2026 (10:56) la consola y el archivo dicen lo mismo: se lee sin registro
  sólo lo que la calculadora usa, y escribe únicamente el usuario con el que
  entrás a /admin, identificado por su UID; todo lo demás está cerrado. La
  única excepción, desde el 26/11/2026, son las calificaciones del pie del
  recibo (tarea 5): cualquiera puede crear una, con la forma exacta que valida
  el archivo, y nadie más que vos las lee. Si
  alguna vez cambiás el archivo, hay que volver a pegarlo en la consola
  (Firestore Database → Reglas → Publicar) con la cuenta de Google dueña del
  proyecto, que es `info@liquidar.ar`. Cambiar el mail o la contraseña del
  administrador no toca las reglas; crear otro usuario administrador sí (hay
  que poner su UID en el archivo y en la consola antes de usar el panel).
- **`storage.rules` es lo mismo para Firebase Storage** (los archivos de los
  acuerdos): se pega en Storage → Reglas → Publicar. Lee cualquiera, escribe
  sólo el administrador, hasta 10 MB y sólo PDF, JPG, PNG, DOC o DOCX.
- **Cada acuerdo tiene su propia página**: `liquidar.ar/acuerdos/<convenio>/<título-en-minúsculas>`
  (la URL se ve en la pestaña Acuerdos de /admin, debajo de cada uno). Esa
  dirección se arma del título al crear el acuerdo y **no cambia si después
  editás el título**: puede estar en Google o compartida. Despublicar un
  acuerdo deja su página en 404 y Google la saca sola.
- **La página de un acuerdo muestra la escala de sus meses** (desde el
  27/11/2026): los básicos de cada categoría, cuánto cambiaron respecto del
  mes anterior y, en Camioneros, los viáticos. No hay que cargar nada aparte:
  son las mismas escalas de la pestaña Escalas paritarias, las que usa la
  calculadora. Lo único que depende de vos es **la vigencia**, que es de
  donde la página saca los meses: escribila con el mes y el año, como
  "noviembre 2026", "abril a julio 2026" u "octubre 2026 a mayo 2027". Si no
  se entiende, la página sale como antes, con el documento y sin la tabla
  (una escala sin vigencia usa el mes de su fecha). Cada mes aparece en una
  sola página: si un acuerdo y su planilla cubren el mismo mes, va en la
  planilla (tipo "Escala salarial") y el acuerdo la enlaza; si un acuerdo
  posterior revisa un mes, va en el posterior. Las homologaciones no
  muestran escalas. La regla y sus casos están en `lib/escalasDeAcuerdo.js`.
- **La página de cada convenio** (`/acuerdos/<convenio>`) **empieza por la
  escala que rige** (desde el 21/12/2026): el mes de hoy y, al lado, el que
  sigue si ya está cargado o, si no, el anterior; los acuerdos siguen abajo.
  Tampoco hay que cargar nada: sale de las mismas escalas y cambia sola cuando
  empieza el mes. Es una dirección que Google ya conoce, así que la escala de
  cada mes aparece ahí sin esperar a que indexe una página nueva.
- **Novedades** (pestaña Novedades de /admin): cada una lleva fecha, título
  y, desde el 27/11/2026, un **detalle** de dos o tres líneas que se lee
  debajo del título; el enlace y el convenio son opcionales. Conviene
  publicar una con cada carga: la escala del mes, un acuerdo, su
  homologación, las contribuciones. Con convenio se ve en
  `/novedades/<convenio>` y en la lista general; sin convenio, en la general
  y, desde el 22/12/2026, también en la página de cada convenio, con el chip
  "Todos los convenios" (hasta ese día, sólo en la general). Para corregir
  una hay que eliminarla y volver a publicarla.
  Se ven en **tarjetas iguales, de la más nueva a la más vieja**, a todo el
  ancho de la pantalla (cuatro por fila en una compu), cada una con su
  convenio (las que no tienen convenio dicen "Todos los convenios"; hasta
  el 22/12/2026 decían "El sitio"). Arriba van las píldoras de los
  convenios, con "Todas" primero, también en la página de cada convenio:
  desde ahí se vuelve a todas con un toque (desde el
  30/11/2026; antes era una tapa de diario). El **enlace** se vuelve un
  botón que dice adónde lleva: "Ver la escala" si va a una escala, "Ver el
  acuerdo" si va a otra página de un acuerdo, "Leer la nota" si la novedad
  tiene la suya (desde el 21/12/2026). Si lleva a un índice (todos
  los acuerdos, todas las novedades) no hay botón: conviene enlazar la
  página del acuerdo del que se habla. Un título corto y un detalle de una
  o dos líneas es lo que mejor entra en una tarjeta.
- **Google**: el sitio está en Search Console, con la cuenta
  `info@liquidar.ar` (verificación por DNS). Cada página declara su propio
  título, descripción, canonical e imagen para compartir; `/sitemap.xml`
  lista todas las páginas con su fecha real de cambio y `/robots.txt`
  permite todo (el panel y el login llevan `noindex`). Una página de
  novedades sin ninguna publicada, o la de un convenio sin ninguna propia,
  no se indexa ni va al sitemap; cada nota publicada tiene su página en el
  sitemap. **No hace
  falta pedirle nada a Google cada mes**: un acuerdo publicado entra solo al
  sitemap. "Solicitar indexación" (Inspección de URLs) es un atajo para
  cuando algo tiene que aparecer rápido, y Google deja once por día.
  Desde el 21/12/2026 las novedades tienen además un feed,
  `/novedades/feed.xml` (`lib/feedDeNovedades.js`), que `/robots.txt` nombra
  como un segundo mapa y que está cargado en Search Console (Sitemaps).
  Cada vez que se escribe una novedad, desde el panel o desde la API de
  cargas, se le avisa al hub de Google (WebSub) que el feed cambió. Cómo se revisa y qué había el
  27/11/2026 y el 21/12/2026 (qué estaba indexado, qué no y por qué) está en
  `docs/indexacion.md`.
- **A `/admin` entra cualquier usuario autenticado de Firebase, pero guardar
  sólo puede `admin@liquidar.ar`**, porque las reglas llevan el UID de ese
  usuario (`yx2H1OsUirUTvevmtTasVnSU5Zw1`). El mail es un alias de
  `info@liquidar.ar` en Google Workspace, así que "Olvidé mi contraseña"
  llega ahí. `scripts/restaurar.mjs` entra con ese mail (o con `ADMIN_EMAIL`
  de `.env.local`, si está). Hasta el 11/10/2026 el usuario era
  `admin@csueldos.com`, un dominio que nadie tenía registrado.
- **Modo noche** (desde el 29/11/2026): el interruptor del sol y la luna, al
  final de la barra de arriba, pone el sitio en grises oscuros (grafito), con
  la menta en los botones y dos luces, menta y lila, en el escenario de la
  portada (desde el 30/11/2026; antes era todo verde). Sin tocarlo el
  sitio se ve de día (no sigue al modo oscuro del teléfono) y lo elegido queda
  guardado en ese navegador. El panel de administración se ve siempre de día,
  y el recibo se imprime siempre en blanco. En un celular de menos de 344 px
  de ancho el interruptor no entra en la barra de las páginas internas: ahí
  queda sólo el de la portada. Cómo está hecho y cómo agregar una pantalla
  sin romperlo: `docs/diseno.md`, "Modo noche".
- **Cloudflare también cuenta visitas por su lado** (Web Analytics): le agrega
  solo su medidor a cada página, sin que el código haga nada (hasta el
  29/12/2026 acá decía que sin una variable no se mandaba nada, y no era
  cierto). Se ve en su panel, en "Analytics & Logs → Web Analytics", y ahí se
  apaga. Cuenta visitas, no personas, y los bloqueadores de publicidad lo
  frenan. Las personas las cuenta el sitio: tarea 6.
- **`node scripts/capturarFixtures.mjs <id-del-convenio>`** baja el convenio y
  todas sus escalas a `test/fixtures/`, que es lo que leen los tests sobre
  datos actuales (invariantes, canario de producción). No toca
  `test/fixtures/patron/`, la foto congelada de los tests con pesos fijos, ni
  `test/fixtures/antes-de-los-conceptos/`, el convenio de Camioneros como
  estuvo publicado hasta el 18/12/2026, que usan los tests de ese cambio. No
  es un respaldo: para eso está `respaldar.bat`.
