# Continuidad: qué hace falta para que liquidar.ar siga andando

Una carilla para el día que haya que recuperar algo, cambiar de máquina o
delegar. Escrita el 24/9/2026 a partir de la auditoría integral del 23/9.

## Las cuentas

| Qué | Cuenta | Para qué |
|---|---|---|
| Consola de Firebase (proyecto `liquidar-f01ab`) y Google Cloud | `info@liquidar.ar` | Reglas de Firestore, usuarios de Authentication, datos a mano |
| Usuario de Firebase Authentication con el que se entra a `/admin` | `admin@liquidar.ar` (alias de `info@liquidar.ar` en Google Workspace) | Es la única identidad que puede escribir en la base y en Storage: las reglas la identifican por su UID (`yx2H1OsUirUTvevmtTasVnSU5Zw1`), no por el mail, así que cambiar el mail o la contraseña no obliga a tocar las reglas. Hasta el 11/10/2026 era `admin@csueldos.com`, un dominio que nadie tenía registrado. La contraseña se cambia desde la consola con `info@liquidar.ar`, o con "Olvidé mi contraseña", que llega a `info@` |
| GitHub (`lautaroadelfino-hub/calculadora-tandil`) | la cuenta del dueño | El código. Todo lo que llega a `main` se despliega solo |
| Cloudflare Pages | la cuenta del dueño | Construye y publica el sitio en cada push; variables de entorno del build |
| Dominio `liquidar.ar` | la cuenta del dueño en el registrador | DNS apuntando a Cloudflare |
| Usuario de Firebase Authentication de la API de cargas | la cuenta de cargas (su mail es el secreto `CARGAS_EMAIL` de Cloudflare) | Con ella escribe `https://liquidar.ar/api/cargas` (desde el 14/12/2026). Las reglas la identifican por su UID (`esCargas()` en `firestore.rules`) y sólo le dejan crear y reemplazar escalas y tablas de contribuciones, cambiar cuatro campos de un convenio que ya existe (los tres de publicar una escala y, desde el 18/12/2026, sus reglas), crear y cambiar acuerdos y novedades (desde el 15/12/2026), crear el respaldo de cada carga y, desde el 29/12/2026, sumar las visitas del sitio (`https://liquidar.ar/api/visitas`, que escribe con la misma cuenta); `storage.rules`, con el mismo UID, le deja subir el archivo de un acuerdo. No puede borrar nada. El UID lo dice `node scripts/cargarMes.mjs --por-api --comprobar`. Su contraseña vive sólo en Cloudflare: no hace falta recordarla, se cambia desde la consola y se vuelve a pegar |
| Formspree (formulario `manaynzy`) | `info@liquidar.ar` | **Sin uso desde el 3/12/2026.** Los reportes de "Reportar error / sugerencia" se guardan en Firestore y se leen en `/admin` → Mensajes. La cuenta se puede cerrar |

## Qué se rompe si...

- **Se borra o se pisa una escala desde `/admin`:** se restaura desde el
  último respaldo (abajo). Sin respaldo, hay que volver a cargar el CSV del
  acuerdo y los valores del período a mano.
- **Se pushea código roto a `main`:** `npm run build` corre los tests antes de
  construir, así que Cloudflare no publica y queda la versión anterior en
  línea. La acción de GitHub deja la marca roja al lado del commit (y un mail,
  si en la cuenta de GitHub están prendidas las notificaciones de Actions). Se
  arregla y se vuelve a pushear.
- **Hay que publicar ya y un test falla por un dato, no por el código:** en el
  panel de Cloudflare Pages (Settings → Builds → Build command) poner
  `npm run build:sin-tests`, publicar, y volver a `npm run build` después.
- **Hay que subir a Next 17:** no todavía. El sitio usa el runtime `edge` en
  las páginas del servidor (que Next 16.3 ya marca como obsoleto) porque es lo
  que pide el adaptador de Cloudflare. Antes de cambiar de versión mayor hay
  que saber qué adaptador usa el build de Cloudflare y qué runtime pide.
  Hasta entonces, `next` se queda en `^16`.
  Lo que se sabe desde el 16/12/2026: liquidar.ar responde igual que el sitio
  armado con `npx @cloudflare/next-on-pages@1` (probado con la 1.13.16: la
  cabecera `x-matched-path` y el mismo 404 en la precarga de los links). Ese
  adaptador ya no se mantiene; npm manda a usar OpenNext
  (`@opennextjs/cloudflare`). El comando exacto está en el panel de Cloudflare
  Pages (Settings → Builds). Por ese adaptador los links del sitio no
  precargan (`components/Link.jsx`): el día que se cambie, se saca de ahí el
  `prefetch={false}`. Para probar algo contra el sitio armado como en
  Cloudflare, sin publicar: `npx @cloudflare/next-on-pages@1` y después
  `npx wrangler pages dev .vercel/output/static --compatibility-flag=nodejs_compat`.
- **Firestore no responde:** el sitio muestra "No pudimos traer los datos" y
  sigue en pie; vuelve solo cuando Firestore vuelve.
- **Hay que cambiar muchas reglas de un convenio juntas:** van por la API de
  cargas, como las escalas (desde el 18/12/2026; el dueño eligió ampliarla).
  La carpeta del cambio (`docs/acuerdos/…`) trae la copia del convenio,
  `convenio.json`, y un `carga.json` que la nombra (`"reglas":
  "convenio.json"`): `node scripts/cargarMes.mjs <carpeta> --por-api` ensaya
  y dice qué cambia, y con `--aplicar --huella=…` se publica. Lo que había
  queda en `cargas/<id>`. La copia sale de `/admin` → Convenios → el convenio
  → "Descargar copia de seguridad"; se le cambian las reglas y tiene que
  quedar como la guardaría el panel (si no, la API dice en qué campo no
  coincide). Las preguntas fijas y el alta de un convenio no van por acá.
  También sigue el camino de antes: `/admin` → Convenios → el convenio →
  "Cargar reglas desde una copia", leer qué cambia y "Guardar cambios". Así
  se cargan los conceptos de Camioneros del 18/12/2026
  (`docs/acuerdos/camioneros-2026-12-conceptos/`).
- **Alguien llena las calificaciones o los reportes de basura:** cualquiera
  puede crear calificaciones y reportes sin registrarse (lib/calificaciones.js,
  lib/reportes.js), así que un programa podría cargar miles iguales. Las
  calificaciones se limpian desde `/admin` → Calificaciones →
  "Todas las calificaciones del filtro": filtrar por días y convenio, bajar
  el CSV por las dudas, y "Borrar las N del filtro". Los reportes, de a uno
  desde `/admin` → Mensajes. Si pasa seguido, la salida es que la tarjeta y
  el cartel escriban por una ruta del propio sitio en Cloudflare
  que limite por IP y escriba con una cuenta propia, y
  que firestore.rules deje crear sólo a esa cuenta. App Check no sirve: se
  fuerza para todo Firestore y cortaría las lecturas sin sesión del sitio.
- **El cartel de "Reportar error / sugerencia" dice "Error al enviar":** casi
  seguro, las reglas de la consola no tienen el bloque de `reportes` de
  `firestore.rules` (se agregó el 3/12/2026). En `/admin` → Mensajes se nota
  porque dice que no se pudieron leer los reportes.
- **La tarjeta de calificaciones dice "No pudimos guardar tu calificación":**
  casi seguro, las reglas de la consola no son las de `firestore.rules` (se
  agregó un dato en lib/calificaciones.js y no se volvieron a pegar). En el
  panel se nota porque "semana a semana" muestra semanas en cero, marcadas.
- **En el panel, nadie figura como "Ya había calificado":** desde el
  28/11/2026 cada recibo se puede calificar, y la calificación de quien ya
  había calificado lleva una marca (`yaCalifico`). Con las reglas viejas en la
  consola no se pierde nada (el botón la manda sin la marca), pero todas
  figuran como primeras: falta pegar `firestore.rules`. Cómo comprobarlo:
  README, sección 5.
- **La pestaña Visitas queda en cero, o deja de sumar:** el sitio sigue igual;
  lo único que se pierde es la cuenta de esos días. Abrir liquidar.ar en una
  ventana de incógnito con las herramientas del navegador (F12 → Red) y mirar
  qué contesta `visitas`. Con 503 no pudo guardar: o las reglas de la consola no
  tienen el bloque de `visitas` de `firestore.rules` (se agregó el 29/12/2026),
  o la cuenta de cargas no puede iniciar sesión (lo dice
  `node scripts/cargarMes.mjs --por-api --comprobar`). Con 204 y sin
  `Set-Cookie`, faltan `CARGAS_EMAIL` o `CARGAS_PASSWORD` en Production. Si
  `visitas` no aparece, la página no avisa (`lib/avisoDeVisita.js`).
- **Alguien infla las visitas:** la cuenta la lleva el propio sitio, y un
  programa que se haga pasar por un navegador puede sumar de a uno. Se frena con
  una regla de límite por IP en Cloudflare para `/api/visitas` (Security → WAF →
  Rate limiting rules; el plan gratis trae una), y el número del día se corrige
  a mano en la consola de Firebase (Firestore → `visitas` → el día). Cada
  visita que suma es una escritura, y Firestore da 20.000 gratis por día.
- **Cloudflare deja de publicar:** pasó a fines de octubre de 2026: después
  del 28/10 ningún push (ni a `main` ni a otras ramas) llegó a armarse, sin
  ningún aviso. Se nota porque en GitHub los commits dejan de tener el check
  "Cloudflare Pages" y las direcciones `<rama>.calculadora-tandil.pages.dev`
  de las ramas nuevas dan 404. Hay que revisar la app "Cloudflare Workers and
  Pages" en GitHub (Settings → Applications: que no esté suspendida y tenga
  acceso al repo) y, en Cloudflare, Workers & Pages → calculadora-tandil →
  Settings → Builds (repositorio conectado y despliegues automáticos
  prendidos). **Lo que pasó esa vez (resuelto el 26/11/2026):** Cloudflare
  mostraba "Este proyecto está desconectado de tu cuenta de Git" porque la
  app de GitHub tenía acceso a "Solo repositorios seleccionados" y el único
  era `Fuerte-Code`: al configurar ese otro proyecto se reemplazó la lista en
  vez de sumarle uno. Se volvió a agregar `calculadora-tandil` (GitHub →
  Settings → Applications → Cloudflare Workers and Pages → Configure; pide
  confirmar con un código por mail). Al conectar otro repositorio a
  Cloudflare, **agregarlo a la lista, nunca dejar uno solo**. Después de
  reconectar no se publica nada hasta el próximo push.
- **Se filtra la clave de cargas** (la que usa quien llama a la API): en
  Cloudflare Pages → Settings → Variables and Secrets, cambiar `CARGAS_CLAVE`
  por otra al azar de 32 caracteres o más y volver a desplegar; la vieja deja
  de servir. Qué se publicó con ella está en la colección `cargas` de
  Firestore (una entrada por carga, con la fecha y lo que había antes en cada
  documento): con eso se ve qué restaurar. Para apagar la API del todo,
  borrar `CARGAS_CLAVE`: sin ella contesta 503 y no hace nada.
- **La API de cargas contesta 503:** falta `CARGAS_CLAVE` en Production (o
  tiene menos de 32 caracteres), o faltan `CARGAS_EMAIL` y `CARGAS_PASSWORD`
  (en ese caso ensaya pero no aplica). El mensaje del 503 dice cuál de las
  tres cosas es. Los tres van sólo en Production: una vista previa de una
  rama no tiene que poder escribir. **Cambiar un secreto no alcanza: rige
  recién en el despliegue siguiente** (Cloudflare → Deployments → el último
  de Production → Retry deployment, o cualquier cambio que llegue a `main`).
  Pasó el 15/12/2026, el día que se configuró: la primera clave tenía menos
  de 32 caracteres, y la corregida no se vio hasta volver a desplegar.
- **La API de cargas ensaya bien pero al aplicar dice que Firestore no aceptó
  la carga (HTTP 403):** las reglas de la consola no tienen el UID de la
  cuenta de cargas, o no son las de `firestore.rules`. Si la carga trae las
  reglas de un convenio, lo que falta en la consola es `'reglas_calculo'` en
  la lista de campos que la cuenta de cargas puede cambiar de un convenio
  (se agregó al archivo el 18/12/2026). No se escribió nada.
- **La API de cargas contesta 502 sin un cuerpo que se entienda:** no lo
  armó la API, que contesta siempre JSON, sino alguien del camino; el script
  muestra lo que llegó. Si fue al aplicar, ensayar de nuevo: con el mismo
  plan y la misma huella no se escribió nada (la carga entra entera o no
  entra) y se puede volver a aplicar. Pasó el 18/12/2026 con las reglas de
  Camioneros: el segundo intento anduvo.
- **La API de cargas ensaya bien pero al aplicar dice que no se pudo subir el
  archivo (HTTP 403):** lo mismo, en Storage: las reglas de la consola
  (Storage → Reglas) no tienen el UID de la cuenta de cargas, o no son las
  de `storage.rules`. No se escribió nada en la base. Si el archivo se sube
  y después falla la escritura, queda en Storage sin que nadie lo enlace: la
  carga siguiente lo pisa.
- **Se pierde la contraseña de `admin@liquidar.ar`:** se cambia desde la
  consola de Firebase (Authentication → Users) con `info@liquidar.ar`.
- **Se pierde el acceso a `info@liquidar.ar`:** es el único acceso a la
  consola. Conviene tener un segundo dueño del proyecto de Firebase (IAM) en
  otra cuenta de Google.
- **Cambia la máquina:** clonar el repo, `npm install`, crear `.env.local` con
  las tres claves del README, y listo. Los respaldos viven en la carpeta
  `respaldos/` de la máquina (no viajan en el repo): copiarlos aparte.

## Respaldo y restauración

**Respaldar** (no pide contraseña, tarda segundos): doble clic en
`respaldar.bat`, o `node scripts/respaldar.mjs`. Deja una carpeta
`respaldos/AAAA-MM-DD-HHMM/` con todas las colecciones que usa el sitio
(convenios, escalas, Ganancias, contribuciones, novedades, acuerdos) y un
`resumen.txt`. Los archivos de los acuerdos (PDF y demás) viven en Firebase
Storage y **no entran en este respaldo**: se bajan desde la consola de Firebase
(Storage → carpeta `acuerdos`). Las calificaciones, los reportes y las visitas
tampoco: sólo los lee el administrador, y el respaldo no usa sesión.
Conviene hacerlo **antes de cargar un mes** y guardar las carpetas en otro
lado (un pendrive, Drive).

**Restaurar** un documento o una colección entera desde un respaldo:

```
node scripts/restaurar.mjs respaldos/2026-09-24-1030 convenios/comercio-cct-130-75/escalas/2026-09
node scripts/restaurar.mjs respaldos/2026-09-24-1030 parametros_contribuciones --aplicar
```

Sin `--aplicar` sólo muestra qué haría: qué documentos se crean, cuáles se
reemplazan y, si es una colección, cuáles existen hoy y no estaban en el
respaldo (esos "sobrantes" quedan como están, salvo que se agregue
`--borrar-sobrantes`). Restaurar una escala restaura también el documento del
convenio del mismo respaldo, porque el panel los escribe juntos. Con
`--aplicar` pide la contraseña del administrador (sin mostrarla; o la toma de
la variable `ADMIN_PASSWORD`, seteada sólo para esa corrida en la consola, no
en `.env.local`) y reemplaza cada documento entero, tal como estaba en el
respaldo. El sitio lo refleja en menos de un minuto.

**Lo que no respalda esto:** los usuarios de Authentication, las reglas y los
archivos de Storage. Las reglas están en `firestore.rules` y `storage.rules`
(versionadas en el repo); el usuario administrador se recrea desde la consola;
los archivos de los acuerdos se bajan desde la consola (Storage → `acuerdos`).

## Cada cuánto

- Respaldo: antes de cada carga de mes, y una vez por mes aunque no se cargue nada.
- Dependencias: `npm audit` de vez en cuando; el 24/9/2026 quedó en cero.
- Reglas de Firestore y de Storage: cada vez que cambia el archivo, volver a pegarlo en la consola.

El vigía se sacó el 3/12/2026 porque lo pidió el dueño, y con él se fue el
respaldo diario de GitHub; el respaldo a mano (`scripts/respaldar.mjs`) sigue
igual.

## Meses futuros

Un mes que todavía no empezó (la circular de Comercio fija hasta noviembre) se
publica cuando el dueño quiere, sin esperar al mes. El sitio arranca en el mes
en curso o en el último anterior a él (`periodoPorDefecto`, en
`lib/periodos.js`); el mes futuro queda en el desplegable para quien lo elija,
y cuando llega pasa a ser el de arranque solo. El sitemap nunca lleva una
fecha de cambio futura. La portada y la descripción para Google sí dicen
"Escalas hasta Noviembre 2026": es verdad.
