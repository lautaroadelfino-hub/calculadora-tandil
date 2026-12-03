// Los tokens del sistema de diseño de LiquidAR en Claude, con los valores exactos de
// design/src/tokens.css (que son los de app/globals.css) y, para los colores con
// significado, los de la paleta de Tailwind 4 (de día) y su espejo (de noche).

const color = (name, dia, noche, usage) => ({ name, value: noche === undefined ? dia : { dia, noche }, usage });

export const COLORES = [
  // Por función: cambian de noche.
  color("fondo", "#ffffff", "#0e0f11", "La página entera, lisa. Nunca un degradé."),
  color("papel", "#ffffff", "#17181b", "Tarjetas, la barra de arriba, los campos y los carteles. En vez de blanco escrito: de noche el papel es grafito."),
  color("tinta", "#0b3d2e", "#ecedef", "El texto: títulos, labels, importes. Sobre `papel` y `fondo` (12,2:1 de día, 15,2 de noche), `hoja` (11,0 y 12,9) y `escenario` (8,5 y 13,6)."),
  color("tinta-suave", "#3f6657", "#a7abb2", "Texto secundario y aclaraciones, sobre `papel` y `fondo` (6,5:1 de día, 7,7 de noche) y `hoja` (5,8 y 6,6). Nunca sobre el `escenario`."),
  color("principal", "#0b3d2e", "#9fe8b0", "Lo principal: el botón lleno, la píldora activa, el neto del recibo, la casilla tildada y el contorno del foco (más de 10:1 sobre `papel`, `fondo` y `hoja` en los dos temas). Bosque de día, menta de noche."),
  color("principal-hover", "#14523f", "#b8f0c4", "El botón lleno con el mouse encima."),
  color("sobre-principal", "#ffffff", "#0b3d2e", "El texto sobre `principal` (12,2:1 de día, 8,5 de noche): blanco de día, bosque de noche."),
  color("escenario", "#9fe8b0", "#1f2226", "El escenario de la portada: el bloque redondeado de arriba, del que se salen las tarjetas por abajo."),
  color("escenario-luz", "#e2fde8", "#2e5a47", "La luz del escenario: un degradé radial que se desplaza despacio (`animate-deriva`). El único degradé del sitio, junto con `escenario-luz-dos`."),
  color("escenario-luz-dos", "#e2fde8", "#aaa0ff", "La segunda luz del escenario, lila y quieta abajo a la izquierda. Sólo se ve de noche: de día vale lo mismo que `escenario-luz`. No sumes otro color de noche."),
  color("sobre-escenario", "#1d5a46", "#c6cbd2", "El texto sobre el `escenario`, como la bajada de la portada (5,6:1 de día, 9,8 de noche)."),
  color("linea", "#e3efe7", "#282a2f", "Separadores y el borde fino de una tarjeta. Es un filo, no marca un control: sobre `papel` queda en 1,2:1."),
  color("borde-pildora", "#cfe6d7", "#3a3d43", "El borde de 1,5 px de los botones con borde, los campos y las casillas con marco. Sobre `papel` no llega a 3:1 (1,3 de día, 1,6 de noche): así es en el sitio; el campo se ve por su alto y su relleno."),
  color("borde-hover", "#9fd9b1", "#686d75", "El borde con el mouse encima; también el subrayado de un link de texto."),
  color("hoja", "#e6f8ea", "#24262a", "Fondos suaves: el chip, la banda de arriba del recibo y la del período, los avisos informativos, el bruto del resumen."),
  color("hoja-hover", "#effaf2", "#2a2c31", "El fondo de un botón con borde con el mouse encima; en una tabla, la fila con el mouse encima."),

  // La marca: no cambia de noche.
  color("menta", "#9fe8b0", undefined, "La marca. Es el `escenario` de día y la letra del isotipo. No cambia de noche: va sólo donde el color es éste y no otro."),
  color("menta-luz", "#e2fde8", undefined, "La marca, en claro: la luz del escenario de día. No cambia de noche."),
  color("bosque", "#0b3d2e", undefined, "La marca: el cuadrado del isotipo de día y el botón de la calificación (\"¿Te sirvió este cálculo?\"), que es bosque también de noche, con su texto en `menta` (8,5:1). No cambia de noche."),
  color("bosque-hover", "#14523f", undefined, "El bosque con el mouse encima (el botón de la calificación). No cambia de noche."),
  color("bosque-suave", "#1d5a46", undefined, "Texto sobre `menta` (5,6:1). No cambia de noche."),
  color("musgo", "#3f6657", undefined, "Texto secundario de la marca sobre blanco (6,5:1). No cambia de noche: sobre el `papel` de noche no llega (2,8:1). En pantallas, el secundario es `tinta-suave`."),

  // Los colores con significado de la calculadora: la paleta de Tailwind de día y su espejo de noche.
  color("indigo-50", "oklch(96.2% 0.018 272.314)", "#1e1a4d", "Lo que paga el empleador: el fondo de su caja en el resumen y de su parte del formulario."),
  color("indigo-200", "oklch(87% 0.065 274.039)", "#372aac", "El borde de la parte del formulario de lo que paga el empleador."),
  color("indigo-700", "oklch(45.7% 0.24 277.023)", "#a4b4ff", "Títulos y rótulos de lo que paga el empleador, sobre `indigo-50` (7,2:1 de día, 8,1 de noche) y `papel`."),
  color("indigo-900", "oklch(35.9% 0.144 278.697)", "#e0e7ff", "El importe del costo laboral, sobre `indigo-50` (10,3:1 de día, 13,0 de noche)."),
  color("sky-800", "oklch(44.3% 0.11 240.79)", "#b8e6fe", "Lo no remunerativo en el recibo, sobre `papel` (7,5:1 de día, 13,4 de noche)."),
  color("rose-50", "oklch(96.9% 0.015 12.422)", "#4d0218", "El fondo de un campo con error y de un aviso de error."),
  color("rose-300", "oklch(81% 0.117 11.638)", "#c1003a", "El borde de un aviso de error."),
  color("rose-400", "oklch(71.2% 0.194 13.428)", "#e60044", "El borde de un campo con error y su contorno de foco. De día no llega a 3:1 (2,9 sobre `papel`, 2,6 sobre `rose-50`): el error se dice además con el mensaje de abajo."),
  color("rose-700", "oklch(51.4% 0.222 16.935)", "#ffa3ae", "El mensaje de error debajo de un campo y los descuentos, sobre `papel` (6,1:1 de día, 9,4 de noche) y `rose-50` (5,5 y 8,3)."),
  color("rose-800", "oklch(45.5% 0.188 13.697)", "#ffccd3", "El texto de un aviso de error, sobre `rose-50` (7,2:1 de día, 11,1 de noche)."),
  color("amber-50", "oklch(98.7% 0.022 95.277)", "#461901", "El fondo de un aviso: algo que revisar."),
  color("amber-300", "oklch(87.9% 0.169 91.605)", "#b55200", "El borde de un aviso y de la franja \"Cambiaste datos\"."),
  color("amber-800", "oklch(47.3% 0.137 46.201)", "#fee685", "El texto de un aviso, sobre `amber-50` (6,9:1 de día, 12,1 de noche)."),
  color("amber-900", "oklch(41.4% 0.112 45.904)", "#fef3c6", "El texto de la franja \"Cambiaste datos\", sobre `amber-50` (8,8:1 de día, 13,5 de noche)."),
];

export const SOMBRAS = [
  { name: "shadow-tarjeta", value: { dia: "0 1px 2px rgba(11, 61, 46, .06), 0 22px 44px -22px rgba(11, 61, 46, .35)", noche: "0 0 0 1px #282a2f, 0 22px 44px -22px rgba(0, 0, 0, .6)" }, usage: "La tarjeta grande de la portada. Dos capas teñidas de verde; de noche, un filo de 1 px del color de `linea`." },
  { name: "shadow-tarjeta-compacta", value: { dia: "0 1px 2px rgba(11, 61, 46, .05), 0 18px 36px -22px rgba(11, 61, 46, .3)", noche: "0 18px 36px -22px rgba(0, 0, 0, .55)" }, usage: "Las tarjetas compactas y las de las demás páginas (la calculadora, las novedades, los acuerdos)." },
  { name: "shadow-tarjeta-arriba", value: { dia: "0 2px 4px rgba(11, 61, 46, .06), 0 34px 60px -24px rgba(11, 61, 46, .45)", noche: "0 0 0 1px #686d75, 0 34px 60px -24px rgba(0, 0, 0, .7)" }, usage: "Una tarjeta con el mouse encima (sube 6 px) y un cartel." },
  { name: "shadow-buscador", value: { dia: "0 1px 2px rgba(11, 61, 46, .08), 0 14px 28px -18px rgba(11, 61, 46, .45)", noche: "0 0 0 1px #3a3d43, 0 14px 28px -18px rgba(0, 0, 0, .7)" }, usage: "La del link \"Saltar al contenido\", la primera parada de Tab, que aparece arriba a la izquierda sobre `papel`. Era la del buscador de la portada, que ya no está." },
];

export const RADIOS = [
  { name: "radius-tarjeta", value: "24px", usage: "Las tarjetas (`rounded-tarjeta`) y los carteles. Las partes de adentro de una tarjeta van en 18 px; campos y avisos, en 14; botones y chips, en píldora (`rounded-full`)." },
  { name: "radius-tarjeta-compacta", value: "22px", usage: "Las tarjetas compactas (`rounded-tarjeta-compacta`): la portada desde 7 convenios, las novedades, los acuerdos." },
];

export const ESPACIOS = [
  { name: "spacing", value: "0.25rem", usage: "La unidad de los espaciados de Tailwind: `p-4` son 16 px, `gap-2.5` son 10. Lo que no cae en la grilla va escrito (`p-[22px]`)." },
];

export const LETRA = {
  fonts: [],
  families: { sans: "Figtree, ui-sans-serif, system-ui, -apple-system, \"Segoe UI\", Roboto, sans-serif" },
  groups: [
    {
      name: "Títulos",
      family: "sans",
      styles: [
        { name: "titulo-de-pagina", fontSize: "48px", lineHeight: 1.05, fontWeight: 600, letterSpacing: "-0.03em", sample: "Novedades", usage: "El h1 de una página: `clamp(34px, 4.2vw, 48px)`, 34 px en el celular. En `tinta`, nunca negro ni gigante." },
        { name: "titulo-de-convenio", fontSize: "40px", lineHeight: 1.1, fontWeight: 600, letterSpacing: "-0.025em", sample: "Camioneros", usage: "El nombre del convenio arriba de su calculadora: `clamp(28px, 3.4vw, 40px)`." },
        { name: "nombre-de-tarjeta", fontSize: "25px", lineHeight: 1.15, fontWeight: 700, letterSpacing: "-0.02em", sample: "Empleados de Comercio", usage: "El nombre en la tarjeta grande de la portada. En la compacta, 20 px (1,2; -0,015em)." },
        { name: "titulo-de-cartel", fontSize: "24px", lineHeight: 1.15, fontWeight: 600, letterSpacing: "-0.02em", sample: "Reportar error / sugerencia", usage: "El título de un cartel; 22 px en el celular." },
        { name: "marca", fontSize: "23px", lineHeight: 1.5, fontWeight: 800, letterSpacing: "-0.02em", sample: "LiquidAR", usage: "El nombre al lado del isotipo, en la barra." },
        { name: "titulo-de-parte", fontSize: "17px", lineHeight: 1.5, fontWeight: 600, sample: "Datos del puesto", usage: "El título de una parte: \"Datos del puesto\", \"Opciones de simulación\", la cabecera del recibo." },
      ],
    },
    {
      name: "Texto",
      family: "sans",
      styles: [
        { name: "campo", fontSize: "16px", lineHeight: 1.5, fontWeight: 400, sample: "Conductor de primera categoría", usage: "Lo que se escribe en un campo. Con menos de 16 px el celular agranda la página al tocarlo." },
        { name: "boton", fontSize: "16px", lineHeight: 1.5, fontWeight: 700, sample: "Calcular liquidación", usage: "El botón lleno de 52 px. El de 44 va en 15 px; el botón con borde, en 600." },
        { name: "etiqueta", fontSize: "15px", lineHeight: 1.5, fontWeight: 500, sample: "Años de Antigüedad", usage: "El label de un campo. El texto de siempre va en 15 px y 400." },
        { name: "chip", fontSize: "13px", lineHeight: 1.5, fontWeight: 700, sample: "CCT 40/89", usage: "El chip." },
        { name: "aclaracion", fontSize: "13px", lineHeight: 1.5, fontWeight: 400, sample: "Al 31/12 del año anterior. Más de 6 meses, un año más de antigüedad.", usage: "Aclaraciones debajo de un campo y avisos, en `tinta-suave`; los errores, en `rose-700`." },
      ],
    },
    {
      name: "Importes",
      family: "sans",
      styles: [
        { name: "neto", fontSize: "20px", lineHeight: 1.25, fontWeight: 900, sample: "$1.442.051,50", usage: "El neto a cobrar, sobre `principal`; 24 px cuando la banda es ancha. Todo importe y toda fecha van con cifras de ancho fijo (`tabular-nums`)." },
        { name: "importe", fontSize: "18px", lineHeight: 1.25, fontWeight: 700, sample: "$1.673.641,22", usage: "El bruto y el costo laboral del resumen." },
      ],
    },
  ],
};

export function tokensJson(meta) {
  return {
    name: "LiquidAR",
    version: 1,
    meta,
    color: { themes: [{ id: "dia", name: "Día" }, { id: "noche", name: "Noche" }], tokens: COLORES },
    type: LETRA,
    spacing: { tokens: ESPACIOS },
    radius: { tokens: RADIOS },
    shadow: { note: "Dos capas teñidas de verde; de noche no se ven sobre lo oscuro y son un filo de 1 px.", tokens: SOMBRAS },
  };
}
