// components/piel.js
// Las piezas de la piel del rediseño "Portada D" (docs/diseno.md) que se
// repiten de una pantalla a otra: el ancho de la página, el título, la
// tarjeta, el chip, los botones en píldora, el link de texto y el foco.
//
// POR QUÉ EXISTE (1/12/2026): la portada, las novedades y la calculadora
// escriben cada una sus cadenas de clases. Con las páginas de acuerdos (tres
// páginas y dos componentes) el mismo botón iba a quedar escrito cinco veces
// más, y cambiarle un borde era acordarse de los cinco lugares. Lo que es de
// una sola pantalla sigue en su archivo.
//
// Son cadenas ENTERAS: Tailwind v4 encuentra las clases leyendo el texto de
// este archivo. Los colores se nombran por su función (`papel`, `tinta`,
// `principal`; app/globals.css): de noche cambian solos.

/** El contorno del foco: 3 px del color principal (bosque de día, menta de noche). */
export const FOCO = "focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-principal";

/**
 * El ancho de una página: el del contenido de la barra de arriba (1600 px con
 * su margen de 32 a cada lado), así todo empieza donde la marca y termina
 * donde el último link, igual que en la calculadora y en las novedades.
 */
export const ANCHO_DE_PAGINA = "mx-auto w-full max-w-[1536px] min-h-[calc(100svh-var(--h-header))]";

/** El título (h1) de una página que no lleva el encabezado de un convenio. */
export const TITULO_DE_PAGINA = "text-balance text-[clamp(34px,4.2vw,48px)] font-semibold leading-[1.05] tracking-[-0.03em] [overflow-wrap:anywhere]";

/** El título (h2) de una parte de la página: "Básicos de noviembre de 2026", "Acuerdos y escalas". */
export const TITULO_DE_SECCION = "text-[22px] font-semibold leading-[1.2] tracking-[-0.015em] text-tinta";

/** Una tarjeta: papel, borde fino y la sombra en dos capas (de noche, un filo). El relleno lo pone cada una. */
export const TARJETA = "rounded-tarjeta-compacta border border-linea bg-papel shadow-tarjeta-compacta";

/** Un chip: el CCT, el tipo de un acuerdo. Uno solo, sin colores. */
export const CHIP = "rounded-full bg-hoja px-[11px] py-[5px] text-[13px] font-bold text-tinta";

/** El botón lleno, en píldora: la acción principal de una tarjeta. */
export const BOTON_PRINCIPAL =
  "inline-flex min-h-11 items-center justify-center rounded-full bg-principal px-[18px] py-2 text-center text-[15px] font-bold text-sobre-principal transition-[background-color] duration-[180ms] hover:bg-principal-hover motion-reduce:transition-none";

/** El botón con borde, en píldora: las demás acciones. */
export const BOTON_SUAVE =
  "inline-flex min-h-11 items-center justify-center rounded-full border-[1.5px] border-borde-pildora bg-papel px-[18px] py-2 text-center text-[15px] font-semibold text-tinta transition-[background-color,border-color] duration-[180ms] hover:border-borde-hover hover:bg-hoja-hover motion-reduce:transition-none";

/** Un link adentro de un texto: subrayado fino, que se oscurece con el mouse encima. */
export const LINK_DE_TEXTO = "rounded-[4px] font-semibold text-tinta underline decoration-borde-hover underline-offset-4 hover:decoration-tinta";
