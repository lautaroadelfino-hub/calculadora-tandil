// test/fundamentosDeDiseno.test.js
// Los fundamentos del rediseño "Portada D" (dueño, 27 y 28/11/2026), mirados en
// el texto de los archivos: los colores con nombre, las animaciones que no
// esconden nada y las pantallas que ya no usan la paleta de Tailwind.
//
// Va en Node y no en jsdom: jsdom no carga hojas de estilo, así que lo único
// que se puede comprobar de estas reglas es que estén escritas. Cómo se ven
// se mira con capturas (docs/diseno.md, "Cómo verificar").

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

const leer = (ruta) => readFileSync(new URL(`../${ruta}`, import.meta.url), "utf8");
/** El archivo sin sus comentarios: los comentarios cuentan la historia y nombran lo que ya no está. */
const sinComentarios = (texto) => texto.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

const css = leer("app/globals.css");
const cssLimpio = sinComentarios(css);

describe("los colores de la marca", () => {
  // Los eligió el dueño, con sus contrastes medidos. Cambiar uno es una decisión, no un retoque.
  const COLORES = {
    menta: "#9FE8B0",
    "menta-luz": "#E2FDE8",
    bosque: "#0B3D2E",
    "bosque-hover": "#14523F",
    "bosque-suave": "#1D5A46",
    musgo: "#3F6657",
    linea: "#E3EFE7",
    "borde-pildora": "#CFE6D7",
    "borde-hover": "#9FD9B1",
    hoja: "#E6F8EA",
    "hoja-hover": "#EFFAF2",
  };

  it.each(Object.entries(COLORES))("%s es %s", (nombre, valor) => {
    expect(cssLimpio).toMatch(new RegExp(`--color-${nombre}:\\s*${valor};`, "i"));
  });

  // Desde el modo noche (29/11/2026) las pantallas nombran los colores por su
  // función. De día valen lo mismo que eligió el dueño; los de noche y sus
  // contrastes están en test/modoNoche.test.js.
  const POR_FUNCION = {
    fondo: "#FFFFFF",
    papel: "#FFFFFF",
    tinta: COLORES.bosque,
    "tinta-suave": COLORES.musgo,
    principal: COLORES.bosque,
    "principal-hover": COLORES["bosque-hover"],
    "sobre-principal": "#FFFFFF",
    escenario: COLORES.menta,
    "escenario-luz": COLORES["menta-luz"],
    "sobre-escenario": COLORES["bosque-suave"],
  };
  const tema = /@theme\s*\{([\s\S]*?)\n\}/.exec(cssLimpio.replace(/\r/g, ""))?.[1] ?? "";

  it.each(Object.entries(POR_FUNCION))("de día, %s es %s", (nombre, valor) => {
    expect(tema).toMatch(new RegExp(`--color-${nombre}:\\s*${valor};`, "i"));
  });
});

describe("la letra y el fondo", () => {
  const cuerpo = /(^|\})\s*body\s*\{([^}]*)\}/.exec(cssLimpio)?.[2] ?? "";

  it("el body es liso, con el fondo y el texto de los colores por función (blanco y bosque, de día)", () => {
    expect(cuerpo).toMatch(/background:\s*var\(--color-fondo\);/);
    expect(cuerpo).toMatch(/color:\s*var\(--color-tinta\);/);
    expect(cuerpo).not.toMatch(/gradient/);
    // Ningún color escrito a mano: de noche tiene que poder cambiar.
    expect(cuerpo).not.toMatch(/#[0-9a-f]{3,8}\b/i);
  });

  it("las cifras son de ancho fijo en todo el sitio: Figtree las trae proporcionales", () => {
    expect(cuerpo).toMatch(/font-variant-numeric:\s*tabular-nums;/);
  });

  it("el body no fija una familia: le ganaría a la fuente del sitio", () => {
    expect(cuerpo).not.toMatch(/font-family/);
  });

  it("la fuente del sitio es Figtree, que llega del layout como variable", () => {
    expect(cssLimpio).toMatch(/--font-sans:\s*var\(--font-figtree\)/);
    const layout = sinComentarios(leer("app/layout.js"));
    expect(layout).toMatch(/Figtree\(\{[^}]*variable:\s*"--font-figtree"/);
    // `swap`: el texto se ve enseguida con la fuente del sistema.
    expect(layout).toMatch(/Figtree\(\{[^}]*display:\s*"swap"/);
    expect(layout).toMatch(/<html[^>]*className=\{figtree\.variable\}/);
  });
});

describe("el movimiento", () => {
  const cuadros = (nombre) => new RegExp(`@keyframes ${nombre}\\s*\\{((?:[^{}]*\\{[^{}]*\\})*)\\s*\\}`).exec(cssLimpio)?.[1] ?? "";

  it.each(["subir", "deriva"])("%s se anima sólo con transform: nunca deja nada invisible", (nombre) => {
    const cuerpo = cuadros(nombre);
    expect(cuerpo, `no encontré @keyframes ${nombre}`).not.toBe("");
    const propiedades = [...cuerpo.matchAll(/([a-z-]+)\s*:/g)].map((m) => m[1]);
    expect(new Set(propiedades)).toEqual(new Set(["transform"]));
    // Una captura, un robot de Google o un navegador sin animaciones nunca ven tarjetas invisibles.
    expect(cuerpo).not.toMatch(/opacity|visibility|display/);
  });

  it("la portada sólo anima si la persona no pidió menos movimiento", () => {
    const portada = sinComentarios(leer("components/Portada.jsx"));
    expect(portada).toContain("motion-safe:animate-subir");
    expect(portada).toContain("motion-safe:animate-deriva");
    // Ninguna animación suelta, sin el `motion-safe:` adelante.
    expect(portada).not.toMatch(/(?<!motion-safe:)animate-(subir|deriva)/);
    // Y las transiciones se apagan con animaciones reducidas.
    for (const pieza of ["TARJETA", "PILDORA"]) {
      const cadena = new RegExp(`const ${pieza} = "([^"]*)"`).exec(portada)?.[1] ?? "";
      expect(cadena, pieza).toContain("motion-reduce:transition-none");
    }
  });
});

describe("las pantallas que ya tienen la piel nueva", () => {
  // Se suman acá a medida que cada pantalla recibe la piel (Fase 4 del plan).
  // components/calculadora/ReciboOficial.jsx no entra nunca: es el modelo del
  // Anexo III del Decreto 407/2026 y no se toca.
  const REDISEÑADAS = [
    "app/layout.js",
    "components/Marco.jsx",
    "components/Header.jsx",
    "components/Portada.jsx",
    // El interruptor del modo noche, que va en la barra (29/11/2026).
    "components/InterruptorDeNoche.jsx",
    // El botón flotante "¿Te sirvió este cálculo?" (29/11/2026).
    "components/calculadora/CalificarExperiencia.jsx",
    "components/calculadora/calificacion/piezas.jsx",
    "components/calculadora/calificacion/Medidas.jsx",
    // Las novedades: tarjetas iguales a todo el ancho y las píldoras de los convenios (30/11/2026).
    "app/novedades/page.jsx",
    "app/novedades/[convenioId]/page.jsx",
    "components/ListaNovedades.jsx",
    "components/EncabezadoNovedades.jsx",
    // La calculadora: Fase 4 (30/11/2026). El recibo oficial no entra: no se toca.
    "app/calcular/[convenioId]/page.jsx",
    "components/calculadora/CalculadoraConvenio.jsx",
    "components/calculadora/TextoDeCalculadora.jsx",
    "components/EncabezadoConvenio.jsx",
    // Los acuerdos: Fase 4 (1/12/2026). Con ellos, las piezas de la piel que se repiten y la pantalla de "sin datos".
    "components/piel.js",
    "app/acuerdos/page.jsx",
    "app/acuerdos/[convenioId]/page.jsx",
    "app/acuerdos/[convenioId]/[slug]/page.jsx",
    "components/ListaAcuerdos.jsx",
    "components/EscalaDeAcuerdo.jsx",
    "components/SinDatos.jsx",
    // La página que no existe y la silueta de carga de la calculadora (1/12/2026).
    "app/not-found.js",
    "app/calcular/[convenioId]/loading.js",
    // El acceso al panel y el panelcito flotante de admin (2/12/2026).
    "app/login/page.jsx",
    "components/AuthNavFloating.jsx",
    // El cartel de "Reportar error / sugerencia" (3/12/2026): el último de la Fase 4.
    "components/ReportModal.jsx",
    // La nota de una novedad, en su página (21/12/2026).
    "app/novedades/nota/[slug]/page.jsx",
    "components/Nota.jsx",
  ];
  const PALETA_VIEJA = /(?:^|[\s"'`:])(?:text|bg|border|ring|outline|from|via|to|fill|stroke|shadow|divide|placeholder|decoration|accent|caret)-(?:slate|emerald|gray)-\d{2,3}/;

  it.each(REDISEÑADAS)("%s no usa la paleta de Tailwind (slate, emerald, gray): usa los colores con nombre", (ruta) => {
    expect(sinComentarios(leer(ruta))).not.toMatch(PALETA_VIEJA);
  });

  // `outline-none` de Tailwind v4 deja el estilo del contorno en "none" con una
  // variable, y `focus-visible:outline-[3px]` usa esa misma variable: juntas,
  // el contorno del foco queda con su ancho y su color pero sin dibujarse. Pasó
  // con los campos de la calculadora entre el 1 y el 2/12/2026 (medido en
  // liquidar.ar: outline-style "none" con el foco puesto). El contorno por
  // defecto del navegador sólo aparece con :focus-visible, que es justo cuando
  // lo reemplaza el del sitio: no hace falta apagarlo.
  it.each(REDISEÑADAS)("%s no apaga el contorno en la misma pieza que dibuja el del foco", (ruta) => {
    const cadenas = sinComentarios(leer(ruta)).match(/"[^"\n]*"|`[^`]*`/g) || [];
    const rotas = cadenas.filter((c) => /focus-visible:outline-/.test(c) && /(^|[\s"`])outline-none(?![\w-])/.test(c));
    expect(rotas).toEqual([]);
  });

  it.each(["components/Header.jsx", "components/Portada.jsx"])("%s no lleva vidrio esmerilado, fondos semitransparentes ni degradés sueltos", (ruta) => {
    const fuente = sinComentarios(leer(ruta));
    expect(fuente).not.toMatch(/backdrop-blur/);
    expect(fuente).not.toMatch(/bg-white\/\d/);
    expect(fuente).not.toMatch(/bg-gradient|bg-linear/);
  });

  it("los únicos degradés de la portada son las luces del escenario: la de siempre y la lila, sólo de noche", () => {
    const portada = sinComentarios(leer("components/Portada.jsx"));
    expect(portada.match(/bg-radial/g)).toHaveLength(2);
    expect(portada).toMatch(/bg-radial-\[closest-side\] from-escenario-luz\/95 to-escenario-luz\/0/);
    // La segunda (30/11/2026) no se ve de día: el escenario de día queda como lo eligió el dueño.
    expect(portada).toMatch(/"[^"]*\bhidden\b[^"]*bg-radial-\[closest-side\] from-escenario-luz-dos\/35 to-escenario-luz-dos\/0[^"]*\bnoche:block\b[^"]*"/);
  });

  it.each(["components/Header.jsx", "components/Portada.jsx"])("%s no recorta texto: nada de truncate ni line-clamp", (ruta) => {
    expect(sinComentarios(leer(ruta))).not.toMatch(/\btruncate\b|line-clamp/);
  });

  it("la portada no tiene emojis ni flechas pegadas a un link", () => {
    const portada = sinComentarios(leer("components/Portada.jsx"));
    expect(portada).not.toMatch(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u);
    expect(portada).not.toMatch(/[→←↗»›]/);
  });

  // Los acuerdos tenían "Ver los 14 acuerdos →" y "← Escala salarial…" (1/12/2026).
  const DE_ACUERDOS = ["app/acuerdos/page.jsx", "app/acuerdos/[convenioId]/page.jsx", "app/acuerdos/[convenioId]/[slug]/page.jsx", "components/ListaAcuerdos.jsx", "components/EscalaDeAcuerdo.jsx"];

  it.each(DE_ACUERDOS)("%s no tiene emojis, flechas escritas, vidrio esmerilado ni fondos semitransparentes", (ruta) => {
    const fuente = sinComentarios(leer(ruta));
    expect(fuente).not.toMatch(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u);
    expect(fuente).not.toMatch(/[→←↗»›]/);
    expect(fuente).not.toMatch(/backdrop-blur/);
    // Ni `bg-white/80` ni `bg-hoja/70`: el color entero, que de noche tiene su par.
    expect(fuente).not.toMatch(/\bbg-[a-z-]+\/\d/);
    expect(fuente).not.toMatch(/\btruncate\b|line-clamp/);
  });

  // La nota (21/12/2026): texto y tablas, sin adornos.
  it.each(["app/novedades/nota/[slug]/page.jsx", "components/Nota.jsx"])("%s no tiene emojis, flechas escritas, vidrio esmerilado, fondos semitransparentes ni texto recortado", (ruta) => {
    const fuente = sinComentarios(leer(ruta));
    expect(fuente).not.toMatch(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u);
    expect(fuente).not.toMatch(/[→←↗»›]/);
    expect(fuente).not.toMatch(/backdrop-blur/);
    expect(fuente).not.toMatch(/\bbg-[a-z-]+\/\d/);
    expect(fuente).not.toMatch(/\btruncate\b|line-clamp/);
    // Ni rótulos en mayúsculas chiquitas ni degradés.
    expect(fuente).not.toMatch(/\buppercase\b|bg-gradient|bg-linear|bg-radial/);
  });

  it("las piezas que se repiten (components/piel.js) son cadenas enteras, con el movimiento apagable", () => {
    const piel = sinComentarios(leer("components/piel.js"));
    // Tailwind encuentra las clases leyendo el texto: ninguna se arma con una variable adentro.
    expect(piel).not.toMatch(/\$\{/);
    for (const pieza of ["BOTON_PRINCIPAL", "BOTON_SUAVE"]) {
      const cadena = new RegExp(`export const ${pieza} =\\s*"([^"]*)"`).exec(piel)?.[1] ?? "";
      expect(cadena, pieza).toContain("rounded-full");
      // 44 px o más: lo que pide un dedo.
      expect(cadena, pieza).toContain("min-h-11");
      expect(cadena, pieza).toContain("motion-reduce:transition-none");
    }
    expect(piel).toMatch(/export const FOCO = "[^"]*focus-visible:outline-\[3px\][^"]*focus-visible:outline-principal[^"]*"/);
  });

  // Lo que encontró el repaso final del rediseño (3/12/2026), con Tab de punta
  // a punta en liquidar.ar: las casillas mostraban el contorno del navegador y
  // los botones de abajo del recibo se tocaban en 40 px.
  it("en la calculadora las casillas muestran el contorno del foco del sitio, no el del navegador", () => {
    const calc = sinComentarios(leer("components/calculadora/CalculadoraConvenio.jsx"));
    const casillas = calc.match(/<input\b[^>]*type="checkbox"[^>]*>/g) || [];
    expect(casillas.length).toBeGreaterThanOrEqual(3);
    for (const casilla of casillas) expect(casilla).toContain("${FOCO_DE_CASILLA}");
    expect(calc).toMatch(/const FOCO_DE_CASILLA = "[^"]*focus-visible:outline-\[3px\][^"]*focus-visible:outline-principal[^"]*"/);
  });

  it("en la calculadora lo que se ve de 40 px se toca en 44: los botones de abajo del recibo y \"Recalcular\"", () => {
    const calc = sinComentarios(leer("components/calculadora/CalculadoraConvenio.jsx"));
    // El `after` se cuenta desde adentro del borde: 40 - 1,5 - 1,5 + 3,5 + 3,5 = 44.
    const accion = (/const ACCION =\s*"([^"]*)"/.exec(calc)?.[1] ?? "").split(" ");
    expect(accion).toEqual(expect.arrayContaining(["relative", "min-h-10", "border-[1.5px]", "after:absolute", "after:inset-x-0", "after:-inset-y-[3.5px]", "after:content-['']"]));
    // "Recalcular" no tiene borde: 40 + 2 + 2.
    const recalcular = calc.match(/className=\{`([^`]*)`\}\s*>\s*Recalcular/)?.[1] ?? "";
    expect(recalcular.split(" ")).toEqual(expect.arrayContaining(["relative", "min-h-10", "after:absolute", "after:inset-x-0", "after:-inset-y-[2px]", "after:content-['']"]));
    expect(recalcular).not.toMatch(/\bborder-\[/);
  });
});
