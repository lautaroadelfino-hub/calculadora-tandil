# LiquidAR — cómo se construye con estas piezas

LiquidAR (liquidar.ar) simula recibos de sueldo por convenio colectivo argentino. Las piezas de `liquidar-ui` copian las de la app; toda pantalla nueva se arma con ellas y con utilidades de Tailwind, en castellano rioplatense (voseo: "Elegí", "Calculá").

El diseño lo eligió el dueño el 28/11/2026 (las reglas enteras están en `docs/diseno.md` del repo): un escenario verde menta redondeado, tarjetas blancas que se salen del escenario por abajo, todo en píldoras y un solo color de marca. Limpio y amable, con movimiento corto. Tiene modo noche.

## Sin proveedor, con la hoja de estilos

No hay ThemeProvider ni contexto: los componentes funcionan solos. Lo único imprescindible es que `styles.css` esté cargada (trae Tailwind, la fuente Figtree y los tokens). Sin ella, las piezas se ven sin estilo.

## Los colores, por lo que hacen

Las pantallas nombran los colores por su función, no por cómo son: así cambian solos de noche.

| Para qué | Clases |
|---|---|
| La página | `bg-fondo` |
| Tarjetas, barra y campos | `bg-papel` |
| El texto; el secundario | `text-tinta`; `text-tinta-suave` |
| Lo principal: el botón lleno, la píldora activa, el foco | `bg-principal` `hover:bg-principal-hover` con `text-sobre-principal`; `outline-principal` |
| Separadores y el borde de una tarjeta | `border-linea` |
| El borde de los botones con borde y de los campos | `border-borde-pildora`, con el mouse encima `hover:border-borde-hover` |
| Fondos suaves: el chip, las bandas, los avisos | `bg-hoja`, con el mouse encima `hover:bg-hoja-hover` |
| El escenario de la portada | `bg-escenario` y su luz, `escenario-luz` (un degradé radial); encima, el texto en `text-tinta` o `text-sobre-escenario` |

Los de la marca (`menta`, `menta-luz`, `bosque`, `bosque-hover`, `bosque-suave`, `musgo`) no cambian de noche: van sólo donde el color es ése y no otro.

Los colores con significado de la calculadora son la paleta de Tailwind, y se quedan:

| Significado | Clases |
|---|---|
| Lo que paga el empleador | `bg-indigo-50` `border-indigo-200` `text-indigo-700` `text-indigo-900` |
| No remunerativo | `text-sky-800` |
| Descuentos y errores | `bg-rose-50` `border-rose-300` `border-rose-400` `text-rose-700` `text-rose-800` |
| Avisos | `bg-amber-50` `border-amber-300` `text-amber-800` `text-amber-900` |

Nunca `slate-`, `gray-` ni `emerald-` (eran el diseño anterior), ni `bg-white` (es `bg-papel`), ni negro: el único negro es el velo detrás de un cartel (`bg-black/50`).

## Letra, formas y movimiento

- Figtree. Títulos en 600 (`font-semibold`), nunca gigantes ni negros; nombres y botones en 700. Título de página `text-[clamp(34px,4.2vw,48px)] font-semibold leading-[1.05] tracking-[-0.03em]`; título de una parte `text-[17px] font-semibold`; texto de 15 px; aclaraciones de 13 px en `text-tinta-suave`. Importes y fechas con `tabular-nums whitespace-nowrap`; textos largos con `[overflow-wrap:anywhere]`, nunca `truncate` ni `line-clamp`.
- Las páginas van al ancho de la barra de arriba: `mx-auto w-full max-w-[1536px]`.
- Tarjetas: `rounded-tarjeta-compacta border border-linea bg-papel shadow-tarjeta-compacta` (22 px), o `rounded-tarjeta` con `shadow-tarjeta` (24 px, la grande de la portada). Las partes de adentro: `rounded-[18px] border border-linea`.
- Botones y chips en píldora (`rounded-full`): el lleno en `bg-principal`, los demás con borde. Ningún botón ni link lleva una flecha escrita.
- Campos y desplegables: `min-h-12 rounded-[14px] border-[1.5px] border-borde-pildora bg-papel px-3.5 text-[16px] text-tinta hover:border-borde-hover`; con error, `border-rose-400 bg-rose-50` y el mensaje debajo en `text-rose-700`.
- Todo lo que se toca mide 44 px o más.
- Foco: `focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-principal`. Nunca `outline-none`: apaga ese contorno.
- Movimiento corto, con `ease-suave`: una tarjeta con el mouse encima sube 6 px (`hover:-translate-y-[6px] hover:shadow-tarjeta-arriba`, 0,28 s); un botón cambia de color en 0,18 s y al apretarlo `active:scale-[.98]`; lo que entra sube 22 px (`motion-safe:animate-subir`), sólo con `transform`, nunca con `opacity: 0`. Con animaciones reducidas, nada (`motion-reduce:transition-none`).

## De noche

En la app, cuando la persona lo prende, el `<html>` lleva `data-tema="noche"` (para verlo en un diseño, se pone a mano). Los colores por función toman sus valores de noche (grafito; lo principal en menta con el texto en bosque) y los de significado, su tono para fondo oscuro. Una pantalla que usa los colores por función sale bien de noche sin hacer nada; lo que se rompe es un color de la marca o uno escrito en hexadecimal.

## Lo que no va

- Dibujos, ilustraciones, pictogramas, emojis e íconos decorativos.
- Degradés (salvo la luz del escenario), vidrio esmerilado (`backdrop-blur`) y fondos semitransparentes (salvo el velo de un cartel).
- Títulos gigantes o negros, líneas finas tipo formulario, tablas en la portada.
- Rótulos en mayúsculas chiquitas, chips de colores, "→" pegado a un link o a un botón.
- Grupos por sector en la portada: es una sola grilla alfabética con todos los convenios.
- Texto que el dueño no pidió.

## Dónde está la verdad

- `styles.css` y `tokens.css` (los que vienen con el paquete): la hoja compilada, y los nombres de los colores, radios, sombras y movimientos con sus valores de día y de noche. En CSS a mano: `var(--color-papel)`.
- Cada componente trae su `.d.ts` (la API) y su `.prompt.md` (cómo se usa, con ejemplos). Leelos antes de componer: los props están en castellano (`variante`, `tamano`, `ancho`, `abierto`, `compacta`).

## Las piezas, y para qué es cada una

`TarjetaConvenio` (portada: la grande hasta 6 convenios, `compacta` desde 7), `BandaResumen` (arriba del recibo: neto, bruto y costo), `EncabezadoRecibo` (la banda de arriba del recibo y la de "Cambiaste datos"), `Campo` y `CampoNumero` (formulario, con el error debajo), `Casilla`, `Plegable` (partes que se abren con "Ver" y "Ocultar"), `Boton`, `Chip`, `Aviso`, `Modal`. También `money`, `pct` y `num` para formatear en es-AR.

El recibo de la app sigue el modelo oficial del Anexo III del Decreto 407/2026, con bordes negros y franjas grises que no cambian con el diseño, y no está en este paquete. `SeccionRecibo`, `LineaRecibo`, `TablaEmpleador` y `ComposicionCargas` son del formato anterior: quedan de referencia, no para pantallas nuevas.

Regla de oro del recibo: primero el resumen, después lo que paga el empleador, después haberes y descuentos, después el neto; cada número dice de dónde sale.

## Un ejemplo idiomático

```jsx
import { EncabezadoRecibo, BandaResumen, Aviso, Boton } from "liquidar-ui";

<div className="overflow-hidden rounded-tarjeta border border-linea bg-papel shadow-tarjeta-compacta">
  <EncabezadoRecibo subtitulo="Camioneros · Agosto 2026" />
  <div className="space-y-5 p-5">
    <BandaResumen neto={1442051.5} brutoMasNoRemunerativo={1673641.22} costoLaboral={2050459.88} />
    <Aviso tono="info">Este convenio no usa la antigüedad: los años que cargaste no cambian el resultado.</Aviso>
    <div className="flex flex-wrap gap-2">
      <Boton variante="secundario" tamano="sm">Copiar link</Boton>
      <Boton variante="secundario" tamano="sm">Imprimir o guardar en PDF</Boton>
    </div>
  </div>
</div>
```
