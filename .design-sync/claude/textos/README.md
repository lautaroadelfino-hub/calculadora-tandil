LiquidAR (liquidar.ar) simula recibos de sueldo por convenio colectivo argentino: Camioneros, Empleados de Comercio, Gastronómicos. El diseño es un escenario verde menta redondeado, tarjetas blancas que se salen por abajo, todo en píldoras y un solo color de marca. Limpio y amable, con movimiento corto, y con modo noche.

## Cómo se escribe

- Castellano rioplatense, con voseo: "Elegí el período", "Calculá", "Probá nuevamente".
- Poco texto, con datos. Un título corto con el dato, sin adjetivos ("Escala de noviembre 2026: +1,7 %") y, a lo sumo, una línea de detalle con números. Nada de texto que nadie pidió.
- Un botón dice lo que hace, con un verbo: "Calcular liquidación", "Copiar link", "Enviar reporte".
- Un error dice qué pasó en una frase, sin disculpas ni relleno: "El máximo es 48 hs, la jornada completa.", "Elegí el mes que querés liquidar.", "Error al enviar. Probá nuevamente."
- Importes en pesos con coma decimal ("$1.251.844,95") y fechas cortas ("03/11/26"); los meses, con su nombre ("Noviembre 2026"). Todo importe y toda fecha van con cifras de ancho fijo (`tabular-nums`).
- Sin emojis.

## Colores

Las pantallas nombran los colores por su función: así cambian solas de noche.

- La página va en `fondo`. Tarjetas, la barra, los campos y los carteles, en `papel`: nunca blanco escrito.
- El texto va en `tinta`; el secundario y las aclaraciones, en `tinta-suave`, que nunca va sobre el `escenario`.
- Lo principal (el botón lleno, la píldora activa, el neto, la casilla tildada, el foco) es `principal`, con `principal-hover` con el mouse encima y su texto en `sobre-principal`. Es bosque de día y menta de noche.
- Separadores y el borde de una tarjeta, en `linea`. El borde de 1,5 px de los botones con borde y de los campos, en `borde-pildora`, y `borde-hover` con el mouse encima.
- Fondos suaves (el chip, las bandas, los avisos informativos), en `hoja`, con `hoja-hover` con el mouse encima.
- El escenario de la portada es `escenario` con su luz, `escenario-luz`: un degradé radial que se desplaza despacio. Encima, el texto va en `tinta` o en `sobre-escenario`.
- La marca (`menta`, `menta-luz`, `bosque`, `bosque-hover`, `bosque-suave`, `musgo`) no cambia de noche: va sólo donde el color es ése y no otro, como el isotipo o el botón de la calificación.
- Los colores con significado de la calculadora dicen lo mismo de día y de noche: índigo es lo que paga el empleador (`indigo-50`, `indigo-200`, `indigo-700`, `indigo-900`); celeste, lo no remunerativo (`sky-800`); rosa, los descuentos y los errores (`rose-50`, `rose-300`, `rose-400`, `rose-700`, `rose-800`); ámbar, los avisos (`amber-50`, `amber-300`, `amber-800`, `amber-900`).
- Nada de grises, ni del verde esmeralda del diseño anterior, ni de negro: el único negro es el velo detrás de un cartel, al 50 %.

## Letra

- Figtree, una sola familia (`sans`). Los títulos van en 600, nunca gigantes ni negros; los nombres y los botones, en 700.
- `titulo-de-pagina` para el h1: 48 px, que en el celular baja a 34 (`clamp(34px, 4.2vw, 48px)`). `titulo-de-parte` (17 px) para "Datos del puesto" o la cabecera del recibo.
- El texto de siempre va en 15 px; lo que se escribe en un campo, en 16 (`campo`); las aclaraciones, en 13 y `tinta-suave` (`aclaracion`).
- Un texto largo envuelve; nunca se corta con puntos suspensivos.

## Formas

- Tarjetas de 24 px de radio (`radius-tarjeta`, con `shadow-tarjeta`) o de 22 las compactas (`radius-tarjeta-compacta`, con `shadow-tarjeta-compacta`), en `papel` con borde `linea`. Las partes de adentro, de 18 px con borde `linea`; los campos y los avisos, de 14.
- Botones y chips en píldora: el lleno en `principal`; los demás, con borde.
- Las sombras son dos capas teñidas de verde. `shadow-tarjeta-arriba` es la de una tarjeta con el mouse encima y la de un cartel. De noche las sombras son un filo de 1 px.
- Las páginas van al ancho de la barra de arriba, hasta 1536 px, centradas.

## Tamaños y foco

- Todo lo que se toca mide 44 px o más: los campos miden 48; el botón de calcular, 52. Lo que se ve más chico (las píldoras de 40, el interruptor de noche) lleva una zona invisible que completa los 44.
- El foco es un contorno de 3 px de `principal`, separado 3 px (2 en los campos). Nunca se apaga.

## Movimiento

- Corto, con la curva `cubic-bezier(.2, .8, .2, 1)` (`ease-suave`). Una tarjeta con el mouse encima sube 6 px en 0,28 s; un botón cambia de color en 0,18 s y al apretarlo se achica al 98 %; lo que entra sube 22 px (`animate-subir`).
- Las entradas se animan sólo con `transform`, nunca con `opacity: 0`. Con animaciones reducidas, nada se mueve.

## De noche

El tema `noche` es grafito, con grises sin tinte: el fondo casi negro, las tarjetas un tono más claro, el texto casi blanco, y lo principal en menta con el texto en bosque. En la app se prende con un interruptor de la barra, que le pone `data-tema="noche"` al `<html>`. Una pantalla que usa los colores por función sale bien de noche sola; lo que se rompe es un color de la marca o uno escrito en hexadecimal. El escenario de noche lleva una segunda luz, lila y quieta (`escenario-luz-dos`): no sumes otro color de noche.

## La marca

No hay un logo en imagen. El isotipo es un cuadrado de 34 px y radio 10 en `principal` con "AR" en `menta` (800, 15 px); de noche va en espejo: el cuadrado en menta y "AR" en `bosque`. Al lado va "LiquidAR" en `tinta` (estilo `marca`: 800, 23 px).

## Íconos

Casi no hay, y los pocos que hay dicen algo, no adornan: el sol y la luna del interruptor de noche, las estrellas y la flecha de la calificación, el de descarga de los acuerdos, las puntas de "anterior" y "siguiente", el menú del celular, la cruz de un cartel (dibujada con un trazo de 2 px de puntas redondas, en el color del texto) y la torta del recibo. Nada de dibujos, ilustraciones, pictogramas ni emojis.

## Lo que no va

- Dibujos, ilustraciones, pictogramas, emojis e íconos decorativos.
- Degradés (salvo las luces del escenario), vidrio esmerilado y fondos semitransparentes (salvo el velo de un cartel).
- Títulos gigantes o negros, líneas finas tipo formulario, tablas en la portada.
- Rótulos en mayúsculas chiquitas, chips de colores, "→" pegado a un link o a un botón.
- Grupos por sector y buscador en la portada: es una sola grilla alfabética con todos los convenios.

## Las piezas

`Boton`, `Chip`, `Campo`, `CampoNumero`, `Casilla`, `Plegable`, `Aviso`, `Modal`, `TarjetaConvenio`, `BandaResumen` y `EncabezadoRecibo` están en `window.LiquidarUI` (con React 18), junto con `money`, `pct` y `num`, que escriben pesos, porcentajes y números como en Argentina. No necesitan proveedor ni contexto: alcanza con la hoja de las piezas, que trae las clases de Tailwind que usan y las de los colores, radios y sombras por su nombre (`bg-papel`, `text-tinta`, `border-linea`, `rounded-tarjeta`, `shadow-tarjeta`).

El recibo de la app sigue el modelo oficial del Anexo III del Decreto 407/2026, con bordes negros y franjas grises que no cambian con el diseño, y no está acá. La regla del recibo: primero el resumen, después lo que paga el empleador, después haberes y descuentos, después el neto; cada número dice de dónde sale.

## Lo que no está

- Las cuatro piezas del recibo anterior al modelo oficial (`SeccionRecibo`, `LineaRecibo`, `TablaEmpleador`, `ComposicionCargas`): quedan en el repositorio, de referencia, y no van en pantallas nuevas.
- Los archivos de Figtree: la letra se carga de Google Fonts.
