# Notas de sincronización con Claude Design (liquidar-ui)

- El repo es la app de Next.js, no una biblioteca: las piezas viven en `design/` (paquete `liquidar-ui`, TSX + Tailwind) y se extrajeron de `app/` y `components/` el 13/9/2026. Si cambia una pieza en la app, hay que reflejarlo en `design/src/` (y viceversa): todavía no se comparte código entre ambos.
- Build: `npm run build --prefix design` (esbuild para JS, `tsc` para los `.d.ts`, CLI de Tailwind v4 para `dist/styles.css`). Las herramientas están como devDependencies del repo raíz; `--node-modules ./node_modules` (raíz) porque `react` vive ahí. Entrada: `--entry ./design/dist/index.js`.
- Fuente Figtree (desde el 3/12/2026; antes, Inter): llega por `@import url(fonts.googleapis.com)` en `src/styles.css` (`[FONT_REMOTE]`), más `runtimeFontPrefixes: ["Figtree"]`. No se envían archivos de fuente.
- Playwright: la caché de esta máquina tiene chromium 1228 y 1234; `playwright@1.62.0` (chromium 1234) instalado en `.ds-sync/`. npm 11 no corre scripts de instalación por defecto (avisos `install-scripts`): esbuild y playwright funcionan igual porque sus binarios vienen como dependencias opcionales.
- Las vistas previas no pueden mostrar el comportamiento responsive por historia (el viewport es el de la tarjeta entera): las historias "en celular" de BandaResumen y TablaEmpleador se quitaron. Para ver el apilado móvil hay que abrir la app a 400 px.
- Todas las tarjetas van en `cardMode: column` (son anchas: recibo, tablas); `Modal` en `single` con viewport 760x560 porque es `fixed`.
- Los heredocs de Bash de más de ~10 KB fallan en esta máquina: los archivos largos se escriben con la herramienta Write.

- El servidor de revisión (`node .ds-sync/storybook/http-serve.mjs ./ds-bundle`) hay que lanzarlo desde la raíz del repo: desde `ds-bundle/` no encuentra el módulo. Imprime el puerto; la página es `http://127.0.0.1:<puerto>/.review.html`.
- La primera sincronización se completó el 13/9/2026 por la vía incremental (proyecto nuevo y vacío): 83 archivos, 15 piezas con vista previa calificada `good`, `_ds_sync.json` subido al final como ancla. A partir de acá toda re-sincronización va por la vía atómica (proyecto pinneado en `config.json`).
- Vía única de re-sync: `cp -r` de los scripts staged, `npm run build --prefix design` si cambió `design/src`, bajar `_ds_sync.json` del proyecto a `.design-sync/.cache/remote-sync.json` y correr el driver `resync.mjs --remote` desde la raíz; subir sólo si `upload.any` es true.

- `.design-sync/overrides/dts.mjs` es un fork declarado en `cfg.libOverrides`: sólo reemplaza `jsdocFor`, porque el original limpia la descripción con `\w` sin la bandera `u` y borraba las letras acentuadas del índice del README ("Botn", "ttulo"), que es lo que la pestaña del sistema de diseño muestra como descripción de cada pieza. No importa `ts-morph` (usa `getKindName()`), así que no hace falta el symlink `.design-sync/node_modules`. Agregar el fork movió el contrato de calificación una sola vez (los 15 se recalificaron con la misma imagen); si un release del skill corrige el regex, borrar el fork y la entrada de config, y esperar otra recalificación completa.

- 23/9/2026: el recibo de la app pasó al formato del Anexo III del Decreto 407/2026 (`components/calculadora/ReciboOficial.jsx`, celdas en `lib/reciboOficial.js`). `TablaEmpleador`, `ComposicionCargas`, `SeccionRecibo` y `LineaRecibo` de `design/src` **ya no reflejan lo que muestra la app**; la pieza nueva se lleva a `design/src` en una re-sincronización aparte. `BandaResumen` y `EncabezadoRecibo` siguen vigentes.

- 3/12/2026: las piezas tomaron la piel del rediseño "Portada D" (`docs/diseno.md`): `TarjetaConvenio`, `Boton`, `Chip`, `Campo`, `CampoNumero`, `Casilla`, `Plegable`, `Aviso`, `Modal`, `BandaResumen` y `EncabezadoRecibo`, con sus vistas previas. `tokens.css` tiene los colores por función con sus valores de día y de noche (`data-tema="noche"`), y `conventions.md` se reescribió con las reglas nuevas. Cambiaron props: `Chip` sin `tono`, `Boton` sin la variante `peligro`, `TarjetaConvenio` sin `color` y con `compacta`, `ultimoAcuerdo` y los links de abajo, `EncabezadoRecibo` sin `sello`, `BandaResumen` sin `notaCosto`. Las cuatro del recibo viejo quedaron como estaban, marcadas como formato anterior.
- `styles.css` registra los tokens con `@theme inline reference`: las variables las escribe `tokens.css` (por eso de noche cambian) y no se repiten. Escanea también las vistas previas (`@source`) y deja en la hoja las clases de los tokens aunque ninguna pieza las use (`@source inline`).
- La re-sincronización con claude.ai/design quedó sin hacer (3/12/2026): en esta máquina no están los scripts staged (`.ds-sync/`) ni el skill `/design-sync`, y claude.ai/design, donde está el proyecto de `config.json`, cierra el 14/12/2026. En su lugar, el sistema se armó en Claude (abajo).

## En Claude (desde el 3/12/2026)

El dueño contestó "lo de design ok" a armar el sistema de diseño en Claude, que es donde pasó Claude Design. Es un artefacto del tipo Design System: https://claude.ai/artifact/AoJrUMMH59XQec8rLLFTcX ("LiquidAR"), privado hasta que el dueño lo comparta.

- Lleva las once piezas nuevas (no las cuatro del recibo viejo), los tokens de día (`dia`) y de noche (`noche`), el README y una portada. Las piezas corren de verdad: `window.LiquidarUI`, con React 18 adentro del artefacto.
- Todo sale de `.design-sync/claude/`: `node .design-sync/claude/armar.mjs` deja los archivos en `design/dist/ds-claude/sistema/project/`. Los textos (el README, el de cada pieza y la portada) están en `claude/textos/`, escritos a mano; las vistas, en `claude/vistas.mjs`; los tokens, en `claude/tokens.mjs`, y `test/piezasDeClaudeDesign.test.js` avisa si se desfasan de `design/src/tokens.css`.
- Para mirar las vistas antes de subirlas: `--prueba` arma una hoja por vista y por tema en `design/dist/ds-claude/prueba/`, con un `tokens.css` como el que arma la página.
- Para publicar un cambio: la herramienta Artifact, `publish` con `url` el del artefacto, `root` en `design/dist/ds-claude/sistema` y sólo los archivos que cambiaron (`index.d.ts` con `contentType: "text/plain"`). El índice (`project/design-system.json`) no lo vuelve a escribir el armador: se lee del artefacto, se le cambia `lastChange` y se manda último.
- Desde una sesión de Claude Code en la nube no está la herramienta Artifact: se publica con las de `claude-artifacts` (18/12/2026). `list_files` trae el `sha256` de cada archivo del artefacto: se compara con lo armado y se manda sólo lo distinto, con `publish_files` en `mode: "patch"` y cada archivo con su ruta entera (`project/components/bundle.js`). `index.d.ts` se cambió con `edit_version` (reemplazos de texto), que le deja el tipo `text/plain`; mandarlo con `publish_files` no se probó. El índice va al final, también con `edit_version`: sólo `lastChange`.
- Si cambia la fuente de las reglas (`docs/diseno.md`), se cambia también `claude/textos/README.md`.
- 18/12/2026: el bloque "Viáticos y otras remuneraciones" de la calculadora llegó a las piezas. `Casilla` con `descripcion` se alinea con el primer renglón y `Plegable` tiene `anidado` ("Otros conceptos"); cambiaron sus vistas y sus textos, y el ejemplo de error de `CampoNumero`. Está en el artefacto desde ese mismo día, con el cambio ya en producción: `components/bundle.js`, `components/bundle.css`, `components/index.d.ts`, el `preview.html` y el README de `Casilla` y de `Plegable`, el README de `CampoNumero` (su vista no cambió) y `tokens.json`, que sólo cambia el commit y la fecha.

## Known render warns

- Ninguno pendiente: la validación final salió sin warns.

## Re-sync risks

- `design/src/*` duplica clases de la app: si la app cambia el diseño (por ejemplo tras iterar en Claude Design), hay que traer los cambios a `design/` a mano y rearmar.
- El build asume Node 24 y Tailwind v4 (`@tailwindcss/cli`); un cambio de versión mayor de Tailwind puede cambiar los nombres de las variables de color en `dist/styles.css`.
- Las historias usan importes reales de agosto/septiembre 2026: no se rompen con el tiempo, pero quedan viejas como ejemplo.
- Nada de la app depende de `design/`: el paquete existe sólo para Claude Design. Si alguna vez la app lo consume, `design/dist` deja de ser ignorable.
