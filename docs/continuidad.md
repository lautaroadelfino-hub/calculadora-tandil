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
| Formspree (formulario `manaynzy`, el botón "Reportar error / sugerencia") | `info@liquidar.ar` | Cada envío llega por mail a `info@liquidar.ar`; el formulario se administra en formspree.io con esa cuenta |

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
- **Firestore no responde:** el sitio muestra "No pudimos traer los datos" y
  sigue en pie; vuelve solo cuando Firestore vuelve.
- **Alguien llena las calificaciones de basura:** cualquiera puede crear
  calificaciones sin registrarse (lib/calificaciones.js), así que un programa
  podría cargar miles iguales. Se limpian desde `/admin` → Calificaciones →
  "Todas las calificaciones del filtro": filtrar por días y convenio, bajar
  el CSV por las dudas, y "Borrar las N del filtro". Si pasa seguido, la
  salida es que la tarjeta escriba por una ruta del propio sitio en Cloudflare
  que limite por IP y escriba con una cuenta propia (como la del vigía), y
  que firestore.rules deje crear sólo a esa cuenta. App Check no sirve: se
  fuerza para todo Firestore y cortaría las lecturas sin sesión del sitio.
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
(Storage → carpeta `acuerdos`).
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

- Respaldo: antes de cada carga de mes, y una vez por mes aunque no se cargue nada. Desde que corre el vigía (abajo), además, uno por día en GitHub Actions.
- Dependencias: `npm audit` de vez en cuando; el 24/9/2026 quedó en cero.
- Reglas de Firestore y de Storage: cada vez que cambia el archivo, volver a pegarlo en la consola.

## El vigía (desde octubre de 2026)

`scripts/vigia.mjs` corre todos los días a las 09:00 en GitHub Actions
(`.github/workflows/vigia.yml`): hace un respaldo de Firestore (queda 14 días
como *artifact* de la corrida), lee las fuentes (Boletín Oficial, Camioneros,
FAECYS, UTHGRA, ARCA), deja lo nuevo como **borrador** en Firestore y avisa por
Telegram. **No publica nada.** Lo que prepara se revisa y se publica desde la
pestaña Bandeja de `/admin`. El plan completo está en
`.claude/plans/` (sesión del 21/10/2026) y la forma de cada pieza, en los
comentarios de `scripts/vigia/`.

| Qué | Dónde | Para qué |
|---|---|---|
| Usuario `vigia@liquidar.ar` en Firebase Authentication | Consola de Firebase, con `info@liquidar.ar` | Es la sesión del robot. Las reglas (`firestore.rules`, `storage.rules`) la identifican por su UID y sólo le dejan escribir en `borradores`, `vigia`, `vigia_corridas`, `vigia_tramos`, `vigia_acuerdos_leidos` y en Storage `borradores/` (y crear archivos en `acuerdos/`). Aunque el código se equivoque, no puede tocar una escala ni una tabla |
| Bot de Telegram | @BotFather, con la cuenta de Telegram del dueño | Los avisos. El token se regenera con `/revoke` en BotFather; el `chat.id` se lee en `https://api.telegram.org/bot<TOKEN>/getUpdates` después de mandarle `/start` al bot (dentro de las 24 horas) |
| Secretos de GitHub Actions | GitHub → Settings → Secrets and variables → Actions | Secrets: `VIGIA_PASSWORD`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`. Variables: `NEXT_PUBLIC_FIREBASE_API_KEY`, `VIGIA_EMAIL`. Nunca van en el código ni en `.env.local` |

**Pendiente al 28/10/2026: el workflow está desactivado** (GitHub → Actions →
Vigía → "Enable workflow" lo vuelve a encender) hasta terminar la puesta en
marcha, que se hace a mano:

1. Pegar `firestore.rules` y `storage.rules` en la consola de Firebase. Hasta
   entonces la **Bandeja** de `/admin` muestra un error (lee colecciones que
   las reglas viejas no conocen); el resto del panel y el sitio funcionan
   igual. Se pueden pegar ya, con `UID_DEL_VIGIA` sin reemplazar.
2. Crear el usuario `vigia@liquidar.ar` en Authentication, poner su UID donde
   dice `UID_DEL_VIGIA` en las dos reglas, y volver a pegarlas.
3. Crear el bot de Telegram y cargar en GitHub los tres secretos y las dos
   variables de la tabla de arriba (hoy no hay ninguno).
4. `node scripts/vigia.mjs --probar-permisos` tiene que decir "Todo como tiene
   que ser". Recién entonces, activar el workflow.

**Cómo se usa, cada mes:** `/admin` abre en la **Bandeja**. Cada borrador dice
qué es (contribuciones de Noviembre 2026, por ejemplo), de dónde salió cada
número (la Resolución de ANSES y la Disposición de la SRT, con el link al aviso)
y qué le falta, en rojo ("el FFEP es el de Octubre 2026: todavía no salió la
Disposición"). **Abrir** lleva a la pestaña de siempre con todo precargado;
revisás y apretás **Guardar y publicar**: el confirm repite de dónde sale cada
parte, y si editaste un número a mano, lo dice. **Descartar** lo saca de la
lista y el vigía no lo vuelve a crear. La franja de arriba dice hace cuánto
corrió el vigía: en rojo si pasaron más de 48 horas o una fuente viene fallando.

Si un mes no llegó (el vigía no corría, el Boletín cambió), en la pestaña
Contribuciones está **Copiar del mes anterior**: la última tabla cargada con el
nombre del mes nuevo, para cambiarle las bases y el FFEP a mano. Un aviso suelto
del Boletín se le puede dar al vigía con `node scripts/vigia.mjs --item <url del
aviso>` (o la entrada "item" al correrlo a mano en Actions), y los días que se
perdió, con `--desde AAAA-MM-DD`. El Boletín limita los pedidos seguidos (HTTP
429): si corta una corrida, lo leído queda guardado y lo que falta sigue en la
siguiente; por eso sólo se bajan los avisos de ANSES, la SRT y ARCA.

**Meses futuros:** un borrador de un mes que todavía no empezó (la circular de
Comercio fija hasta noviembre) se publica cuando el dueño quiere, sin esperar
al mes. El sitio arranca en el mes en curso o en el último anterior a él
(`periodoPorDefecto`, en `lib/periodos.js`); el mes futuro queda en el
desplegable para quien lo elija, y cuando llega pasa a ser el de arranque
solo. El sitemap nunca lleva una fecha de cambio futura. La portada y la
descripción para Google sí dicen "Escalas hasta Noviembre 2026": es verdad.

**El FFEP:** sale en una Disposición de la SRT a mitad o fin del mismo mes.
Hasta que sale, el borrador del mes lleva el último conocido, en rojo; el día
28, si no salió ni está publicada la tabla, el vigía lo recuerda por Telegram.
Los avisos de Telegram se encolan en `vigia/estado` antes de mandarse: si
Telegram falla, salen en la corrida siguiente.

**Comprobar que las reglas están bien pegadas:** `node scripts/vigia.mjs --probar-permisos`
(con `VIGIA_EMAIL` y `VIGIA_PASSWORD` en la consola, sólo para esa corrida).
Tiene que decir "Todo como tiene que ser": el vigía NO puede crear un convenio,
una escala, una tabla ni un acuerdo, y SÍ puede escribir en lo suyo. Se corre
también desde GitHub (Actions → Vigía → Run workflow) después de cada cambio de
reglas.

**Qué se rompe si...**
- **Una fuente cambia su página:** el vigía avisa por Telegram ("cambió el
  formato de …") la primera vez y después cada 7 días, y la Bandeja la marca en
  rojo. Es un arreglo de código.
- **GitHub apaga el cron:** lo hace cuando el repo lleva 60 días sin commits.
  La señal es que deja de llegar el mensaje mensual "Vigía vivo" y la Bandeja
  dice que la última corrida fue hace muchos días. Se reactiva en la pestaña
  Actions del repo (el workflow aparece como deshabilitado, con un botón para
  habilitarlo).
- **Se pierde la contraseña del vigía:** se cambia desde la consola de
  Firebase (Authentication → Users) y se actualiza el secreto en GitHub.
- **Telegram no entrega:** la corrida termina en rojo y GitHub manda un mail (si
  están prendidas las notificaciones de Actions). Revisar el token y el chat.
