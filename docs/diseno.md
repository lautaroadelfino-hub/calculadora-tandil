# Diseño de LiquidAR

Reglas de diseño del sitio público. Si vas a tocar una pantalla, leé esto primero.
Lo decidió el dueño el 27 y 28/11/2026; lo que no esté acá, preguntalo.

## Qué es
Un escenario verde menta redondeado, tarjetas blancas que se salen por abajo,
todo en píldoras, un solo color de marca. Limpio y amable, con movimiento corto.
Tiene modo noche, que se prende con el interruptor de la barra (ver abajo).

## Fundamentos
- Colores: los tokens de `app/globals.css`. Nunca clases `slate-` ni `emerald-`
  en pantallas públicas (salvo el recibo oficial). Hay dos clases de tokens:
  - Por función, que son los que usan las pantallas y cambian de noche:
    `fondo`, `papel`, `tinta`, `tinta-suave`, `principal`, `principal-hover`,
    `sobre-principal`, `escenario`, `escenario-luz`, `escenario-luz-dos` (la
    luz lila, sólo de noche), `sobre-escenario`, `linea`, `borde-pildora`,
    `borde-hover`, `hoja`, `hoja-hover`.
  - De la marca, que no cambian nunca: `menta`, `menta-luz`, `bosque`,
    `bosque-hover`, `bosque-suave`, `musgo`. Sólo donde el color es ése y no
    otro (el botón de la calificación; las letras del isotipo).
- Tipografía: Figtree. Títulos en 600, nombres y botones en 700. Importes y
  fechas siempre con `tabular-nums`.
- Formas: tarjetas de 24 px de radio (22 en compactas), botones y chips en
  píldora, sombras en dos capas teñidas de verde (`shadow-tarjeta` y sus
  hermanas).
- Movimiento: `cubic-bezier(.2,.8,.2,1)`; las tarjetas suben 6 px con el mouse;
  las entradas se animan solo con `transform`; con animaciones reducidas, nada.
- Foco: contorno de 3 px del color principal (bosque de día, menta de noche).
- Todo lo que se toca mide 44 px o más. Si se ve más chico (el interruptor, las
  píldoras de 40), un `after` que no se ve completa la zona, y se cuenta desde
  adentro del borde: con 1,5 px de borde, 3,5 de cada lado para pasar de 40 a
  44 (el repaso final, 3/12/2026, encontró zonas de 41 y 42).
- Las piezas que se repiten de una pantalla a otra (el ancho de la página, el
  título, la tarjeta, el chip, los dos botones en píldora, el link de texto y
  el foco) están en `components/piel.js`. Una pantalla nueva las toma de ahí.

## Modo noche
Lo pidió el dueño el 29/11/2026: un interruptor arriba para prenderlo y apagarlo.
- El interruptor (`components/InterruptorDeNoche.jsx`) va al final de la barra,
  en todas las páginas menos en el panel de administración, que se ve siempre
  de día. Sin nada elegido el sitio se ve de día: no sigue al modo oscuro del
  teléfono. La elección queda guardada en el navegador (`lib/tema.js`).
- De noche el `<html>` lleva `data-tema="noche"` y los tokens por función toman
  sus valores de noche: grafito, grises neutros sin tinte. Fondo casi negro,
  tarjetas un tono más claro, texto casi blanco, y lo principal en menta con
  el texto en bosque (el espejo de los botones de día): la menta queda sólo en
  lo que se toca. Ninguna pantalla pregunta por el tema.
- El escenario de la portada, de noche, lleva dos luces: la de siempre, en
  menta, y una lila quieta abajo a la izquierda (`escenario-luz-dos`, que de
  día no se ve). Lo eligió el dueño el 30/11/2026 entre la noche verde de antes
  y tres en grises: "me hace ruido todo verde". No sumes otro color de noche
  sin preguntarle.
- Una pantalla nueva sale bien de noche sola si usa los tokens por función. Lo
  que se rompe son los colores de la marca (`text-bosque`, `bg-menta`) y los
  escritos en hexadecimal: no cambian nunca, así que de noche quedan como de
  día. El blanco y la paleta de Tailwind no se rompen (de noche el blanco es el
  papel y cada tono toma su espejo), pero en una pantalla con la piel nueva
  tampoco van: se usa el token (`bg-papel`).
- `test/modoNoche.test.js` busca colores de la marca sólo en los archivos de su
  lista `CON_COLORES_POR_FUNCION`: cada pantalla que recibe la piel nueva se
  agrega ahí, y también a `REDISEÑADAS` en `test/fundamentosDeDiseno.test.js`.
  Un color en hexadecimal adentro de una clase (`shadow-[1px_0_0_0_#e2e8f0]`)
  lo marca en todo el sitio público: se escribe con la variable del tono
  (`var(--color-slate-200)`).
- Las sombras no se ven sobre lo oscuro: de noche `shadow-tarjeta` es un filo
  de 1 px. No hay que hacer nada, sale del token.
- `noche:` delante de una clase la aplica sólo de noche. Es para lo poco que no
  se resuelve cambiando un color (las letras del isotipo, la perilla del
  interruptor, la franja oscura de arriba del recibo).
- Las pantallas que todavía no tienen la piel nueva y los colores con
  significado usan la paleta de Tailwind: de noche cada tono vale su espejo de
  la misma paleta (50 con 950, 100 con 900, y así), definido una sola vez en
  `app/globals.css`. Si agregás un tono nuevo, el test te pide su color de noche.
- El recibo en pantalla también se ve de noche; impreso sale siempre con los
  colores de día (todo lo de noche es `@media screen`).
- El botón "¿Te sirvió este cálculo?" es siempre bosque. Lleva `data-de-dia`,
  que deja adentro los colores de día.
- Contrastes: los de día y los de noche se miden en `test/modoNoche.test.js`.
  Cambiar un color de noche es correr ese test.

## Novedades
Lo aprobó el dueño el 30/11/2026 (`components/ListaNovedades.jsx`,
`components/EncabezadoNovedades.jsx`).
- Tarjetas iguales, compactas, a todo el ancho de la barra de arriba (hasta
  1600 px): la grilla pone tantas columnas de 300 px como entren. Nada de
  columnas angostas en el medio ("no aprovecha todo el espacio de la
  pantalla").
- Arriba, el título y una píldora por convenio, con "Todas" primero. Van
  también en la página de cada convenio, con la suya marcada: desde ahí se
  vuelve a todas con un toque.
- En la página de todas, el chip de cada tarjeta dice de qué convenio es. Las
  que no son de uno solo dicen "Todos los convenios". Lo eligió el dueño el
  22/12/2026; hasta ese día decían "El sitio" ("eso de «el sitio» no me
  gusta, le pondría otro nombre"). El nombre está una sola vez, en
  `lib/novedadesPublicadas.js`, y lo toman la tarjeta, la nota, el feed y el
  formulario del panel.
- La página de un convenio muestra sus novedades y las de "Todos los
  convenios", mezcladas por fecha; con la misma fecha va primero la del
  convenio. Lo pidió el dueño el 22/12/2026: hasta ese día mostraba sólo las
  del convenio, y en "Novedades de Camioneros" no estaban ni el FAL ni la
  versión de SICOSS. Las de todos llevan su chip; las del convenio, ninguno.
  Mientras el renglón de arriba entre en una línea, la fecha va a la derecha
  y los títulos de una fila quedan a la misma altura, con chip o sin chip.
- El enlace de cada novedad es un botón que dice adónde lleva ("Ver la
  escala", "Ver el acuerdo", "Leer la nota"); el título no es un link. A un
  índice no se enlaza: no hay botón.
- Sólo se marcan los avisos, en ámbar.
- El texto da el dato y nada más. No cuenta de dónde salió ni cómo se sacó
  la cuenta: eso va en el README de la carga. Lo marcó el dueño el
  21/12/2026, sobre una novedad que decía que unas alícuotas "salen de un
  F.931" ("eso te lo pasé yo para sacar el dato, no para que lo chusmees en
  la noticia"; "hay que informarlo sí, porque sirve, pero no como lo
  redactás").
- Se escribe como una nota: oraciones completas y cada número al lado de su
  nombre. Nada de filas de números sueltos con el orden explicado arriba, ni
  de frases cortadas con dos puntos ("no se descuenta: se suma"). Lo marcó
  el dueño el 21/12/2026, sobre la primera versión de la novedad de SICOSS
  48: "muy mal redactado, no se entiende nada", "se nota la IA".

## La nota de una novedad
`/novedades/nota/<id>` (`app/novedades/nota/[slug]/page.jsx`,
`components/Nota.jsx`). La pidió el dueño el 21/12/2026: "algo piola tipo
portal de noticias como Errepar, Ignacio Online", para que el sitio aparezca
en Google cuando la gente busca el tema. Aprobó la forma ese día, sobre un
boceto con la nota de SICOSS 48.
- Arriba, el chip de la sección (el convenio, o "Todos los convenios") y la
  fecha con el mes entero. Después el título, el copete, el texto con sus
  subtítulos y, al pie, "Normativa".
- El texto va en una columna de 760 px. Lo demás del ancho es de dos
  recuadros: el paso a las calculadoras (el primer botón, lleno) y "Más
  novedades". Van al costado desde los 1280 px y abajo si no (a 1024 el
  costado quedaba de 128 px).
- Una tabla con títulos de columna es una tabla desde los 768 px (a 640 la de
  siete columnas se salía de su recuadro). En el celular cada fila es un
  bloque: el nombre en negrita y cada valor al lado del título de su columna.
  La columna destacada va sobre `hoja` y el total, en negrita.
- Lo que se llega a buscar con una dirección con `#` (una parte de la nota, o
  una tarjeta desde "Más novedades") queda a la vista, debajo de la barra.
- El texto se escribe en el `carga.json` de la novedad y sale por la API de
  cargas (`lib/notas.js`); se redacta como dice "Novedades". Los únicos
  rótulos que pone la página son "Normativa" y "Más novedades".
- El día de una corrección lo leen los buscadores; en la página no se
  muestra.

## Acuerdos
La piel de la Fase 4 (1/12/2026): `app/acuerdos/`, `components/ListaAcuerdos.jsx`
y `components/EscalaDeAcuerdo.jsx`.
- Las tres páginas van al ancho de la barra de arriba, como la calculadora y
  las novedades: el encabezado del convenio no cambia de lugar al pasar de
  "Calcular" a "Acuerdos".
- El índice: una tarjeta por convenio, sin el color del sector (un solo color
  de marca, como en la portada). Cada acuerdo lleva la fecha arriba del título
  y la descarga en un botón redondo de 44 px.
- Los acuerdos de un convenio: tarjetas iguales en una grilla que usa todo el
  ancho, como las de novedades. El tipo va en un chip de un solo color.
- La página de un acuerdo: la tarjeta del documento, con "Descargar" como
  botón lleno, y las tablas. En las tablas el mes en curso y las zonas van
  sobre `hoja`, y la fila con el mouse encima sobre `hoja-hover`; la letra es
  de 15 px en la compu y de 13 en el celular, que es lo que deja entrar tres
  meses sin deslizar.
- Cuando lo no remunerativo cambia según la categoría va en una segunda tabla,
  "Suma no remunerativa por categoría". Si algún mes paga varias sumas
  (Gastronómicos, desde diciembre de 2026), esa tabla da lo que suman y se
  llama "Total no remunerativo por categoría"; el nombre de cada una está en
  el recibo.
- Ningún botón lleva una flecha escrita. "Anterior" y "siguiente" llevan una
  punta dibujada, que dice para qué lado se va.
- Tres meses entran en el celular sin deslizar sólo si los importes no llevan
  centavos y la pantalla es de 390 px o más (medido el 21/12/2026). Una tabla
  que no entra se desliza adentro de su tarjeta: la grilla es de una columna
  que se achica (`grid-cols-1`); sin eso la tarjeta se salía de la pantalla y
  el último mes quedaba cortado.
- La página de un convenio (desde el 21/12/2026) empieza por la escala que
  rige: la tabla de la página de un acuerdo, con el mes de hoy y el de al lado
  (dos meses entran en 360 px aun con centavos). Al lado del título de la
  escala, "Ver los N acuerdos", el botón con borde, baja a la lista, que sigue
  con su título "Acuerdos y escalas". El título de la página es "Escala
  salarial y acuerdos de <convenio>". Sin escala cargada, la página es la de
  antes.

## Pantallas de estado
La que no existe (`app/not-found.js`), "no pudimos traer…"
(`components/SinDatos.jsx`) y la silueta que se ve mientras carga la
calculadora (`app/calcular/[convenioId]/loading.js`), desde el 1/12/2026.
- Las dos primeras: un título en 600 y un botón en píldora de 48 px, el mismo
  en las dos, centrados.
- La silueta copia el ancho, las píldoras y las dos columnas de la
  calculadora, para que al llegar la de verdad nada cambie de lugar. Si se
  cambia la grilla de la calculadora, se cambia la de la silueta (un test lo
  avisa). Con animaciones reducidas no late.

## El acceso al panel
`/login` y el panelcito flotante de admin (`components/AuthNavFloating.jsx`,
que se abre con Ctrl + Alt + L o con `?admin=1`), desde el 2/12/2026.
- `/login`: una tarjeta centrada con el título en 600, los campos de la
  calculadora (48 px, letra de 16) y el botón lleno en píldora a todo el
  ancho. El error va en rosa, como los de la calculadora, y se anuncia.
- El panelcito: una píldora de papel con los dos botones del sitio ("Admin",
  lleno; "Salir" o "Ingresar", con borde). El panel de administración queda
  afuera del rediseño.

## El cartel de "Reportar error / sugerencia"
`components/ReportModal.jsx`, desde el 3/12/2026. Es el mismo en la portada y
en la calculadora.
- Una tarjeta de 24 px de radio con la sombra de lo que va arriba
  (`shadow-tarjeta-arriba`), que sube al abrirse. Los campos son los de la
  calculadora (48 px, letra de 16); "Enviar reporte" es el botón lleno y
  "Cancelar", el de borde; la ✕ es el botón redondo de 44 px del menú del
  celular, con la cruz dibujada.
- "Datos que se envían" va sobre `hoja`, sin borde (con borde parecía un
  campo más), y se abre con "Ver" y "Ocultar", como los paneles de la
  calculadora. En el celular cada dato va abajo de su nombre.
- El error va en rosa y el agradecimiento sobre `hoja`. El mensaje es siempre
  el nuestro: lo que dicen el navegador sin conexión o Firestore viene en
  inglés. El reporte se guarda en Firestore y se lee en /admin, en Mensajes
  (`lib/reportes.js`); hasta el 3/12/2026 iba a Formspree.
- Detrás, el velo de los modales: negro al 50 %, sin esmerilar. Es el único
  negro del sitio público y lo único semitransparente.

## Viáticos y otras remuneraciones
El bloque de la calculadora para lo que un convenio paga por día, por km, por
viaje o por vez (Camioneros). Lo aprobó el dueño el 18/12/2026 sobre un boceto.
- Va entre los datos del puesto y las opciones de simulación, con la forma de
  las opciones: una parte de 18 px de radio con su título.
- Un renglón por concepto: el nombre, abajo una aclaración de 13 px y, a la
  derecha, la cantidad en un campo corto. Una casilla es un renglón más, sin
  recuadro ni "Sí, aplicar".
- Al tildar una casilla cambian los renglones: se ven sólo los que cuentan.
- Lo que casi nadie cobra va en "Otros conceptos", plegado, con "Ver" y
  "Ocultar". Se abre solo si llega con algo cargado o si adentro hay un error.
- Los nombres y las aclaraciones se cargan en /admin; no se escriben acá.
- En la grilla del puesto quedan las preguntas de sí o no de los adicionales,
  cada una en su recuadro.

## Las piezas de Claude Design
`design/` (el paquete `liquidar-ui`) y `.design-sync/conventions.md` son lo
que lee Claude Design para armar pantallas con este diseño; están al día
desde el 3/12/2026. Copian las clases de la app a mano: si cambia una
pantalla, se cambia su pieza y su vista previa (`.design-sync/previews/`).
Desde el 3/12/2026 el sistema de diseño también está en Claude, como
artefacto: lo arma `.design-sync/claude/` con esas mismas piezas, y si
cambian se vuelve a armar y a publicar. Cómo se arman y se suben, en
`.design-sync/NOTES.md`.

## Lo que no va
- Dibujos, ilustraciones, pictogramas, emojis e íconos decorativos. Los pocos
  que hay dicen algo, no adornan: el sol y la luna del interruptor (son su
  rótulo), las estrellas y la flecha de la calificación, el ícono de descarga
  de /acuerdos, las puntas de "anterior" y "siguiente" de un acuerdo, el del
  menú del celular (con 4 links o más) y la torta del recibo.
- Degradés (salvo las luces del escenario), vidrio esmerilado, fondos semitransparentes
  (salvo el velo negro detrás de un cartel).
- Títulos gigantes o negros, líneas finas tipo formulario, tablas en la portada.
- Rótulos en mayúsculas chiquitas, chips de colores, "→" pegado a un link.
- Grupos por sector y buscador en la portada: es una sola grilla alfabética
  que muestra todos los convenios siempre (el buscador lo sacó el dueño el
  29/11/2026).
- Texto nuevo que el dueño no pidió.

## Lo que no se toca
- El recibo oficial (`ReciboOficial.jsx`): es el modelo del Anexo III. La
  única excepción, autorizada por el dueño el 30/11/2026: el borde de las
  porciones de la torta toma el color del papel (`stroke-white`), así de
  noche no queda un contorno blanco.
- Los colores con significado de la calculadora: índigo (empleador), celeste
  (no remunerativo), rosa (descuentos y errores), ámbar (avisos). De noche son
  los mismos colores, en su tono para fondo oscuro.

## Cómo verificar
Capturas a 1440 y 390 px, de día y de noche, con el mouse encima y navegando
con Tab, antes de dar algo por terminado.
