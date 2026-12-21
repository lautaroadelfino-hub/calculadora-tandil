// test/modoNoche.test.js
// Los colores del modo noche (dueño, 29/11/2026), mirados en la hoja de
// estilos: que estén todos, que se lean (contraste WCAG medido acá mismo), que
// sean sólo de pantalla y que ninguna pantalla pública use un tono sin su
// color de noche.
//
// Va en Node porque lee archivos; jsdom no carga CSS. Cómo se ve se mira con
// capturas (docs/diseno.md). El interruptor y la lógica están en
// test/ui/modoNoche.test.jsx.

import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { COLOR_DEL_NAVEGADOR, GUION_DEL_TEMA } from "../lib/tema.js";

const RAIZ = new URL("../", import.meta.url);
const leer = (ruta) => readFileSync(new URL(ruta, RAIZ), "utf8");
const sinComentarios = (texto) => texto.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

const css = sinComentarios(leer("app/globals.css")).replace(/\r/g, "");

/** Lo que hay entre las llaves del bloque que empieza con ese encabezado (con sus bloques de adentro). */
function bloque(texto, encabezado) {
  const inicio = texto.indexOf(encabezado);
  if (inicio === -1) return null;
  const abre = texto.indexOf("{", inicio + encabezado.length - 1);
  let hondo = 0;
  for (let i = abre; i < texto.length; i++) {
    if (texto[i] === "{") hondo++;
    else if (texto[i] === "}" && --hondo === 0) return texto.slice(abre + 1, i);
  }
  return null;
}
/** Las variables declaradas en un bloque: { "--color-tinta": "#0B3D2E", … }. */
const variables = (texto) => Object.fromEntries([...texto.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;{}]+);/g)].map((m) => [m[1], m[2].trim()]));

// El bloque de pantalla que trae los colores de noche.
const dondeEmpieza = css.indexOf('@media screen {\n  :root[data-tema="noche"] {');
const DE_PANTALLA = dondeEmpieza === -1 ? "" : (bloque(css.slice(dondeEmpieza), "@media screen {") ?? "");
const dia = { ...variables(bloque(css, "@theme {") ?? ""), ...variables(bloque(css, "\n:root {") ?? "") };
const noche = variables(bloque(DE_PANTALLA, ':root[data-tema="noche"] {') ?? "");
const deDia = variables(bloque(DE_PANTALLA, ':root[data-tema="noche"] [data-de-dia] {') ?? "");

// --- colores ---
/** El color de una variable, siguiendo los var(--otra) hasta llegar a un #hex. */
function color(nombre, mapa, respaldo = dia) {
  let valor = mapa[nombre] ?? respaldo[nombre];
  for (let i = 0; i < 5 && valor; i++) {
    const otra = /^var\((--[a-z0-9-]+)\)$/.exec(valor);
    if (!otra) break;
    valor = mapa[otra[1]] ?? respaldo[otra[1]];
  }
  return valor;
}
const canales = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
function luminancia(hex) {
  const [r, g, b] = canales(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contraste(a, b) {
  const [clara, oscura] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (clara + 0.05) / (oscura + 0.05);
}
/** `arriba` con esa opacidad, pintado sobre `abajo`. */
const mezclar = (arriba, abajo, alfa) =>
  "#" + canales(arriba).map((v, i) => Math.round(v * alfa + canales(abajo)[i] * (1 - alfa)).toString(16).padStart(2, "0")).join("");
const HEX = /^#[0-9a-f]{6}$/i;

const MARCA = ["menta", "menta-luz", "bosque", "bosque-hover", "bosque-suave", "musgo"];
const POR_FUNCION = [
  "fondo", "papel", "tinta", "tinta-suave", "principal", "principal-hover", "sobre-principal",
  "escenario", "escenario-luz", "escenario-luz-dos", "sobre-escenario", "linea", "borde-pildora", "borde-hover", "hoja", "hoja-hover",
];
const SOMBRAS = ["tarjeta", "tarjeta-compacta", "tarjeta-arriba", "buscador"];

describe("la hoja de estilos se pudo leer", () => {
  it("están el tema de día, el bloque de noche y el de lo que queda siempre como de día", () => {
    expect(Object.keys(dia).length).toBeGreaterThan(20);
    expect(Object.keys(noche).length).toBeGreaterThan(60);
    expect(Object.keys(deDia).length).toBeGreaterThan(15);
  });
});

describe("los colores por función cambian de noche; los de la marca, nunca", () => {
  it.each(POR_FUNCION)("%s tiene su color de día y su color de noche, distintos", (nombre) => {
    const [deDiaVale, deNocheVale] = [dia[`--color-${nombre}`], noche[`--color-${nombre}`]];
    expect(deDiaVale, "de día").toMatch(HEX);
    expect(deNocheVale, "de noche").toMatch(HEX);
    expect(deNocheVale.toLowerCase()).not.toBe(deDiaVale.toLowerCase());
  });

  it.each(MARCA)("%s no se toca de noche", (nombre) => {
    expect(dia[`--color-${nombre}`]).toMatch(HEX);
    expect(noche).not.toHaveProperty(`--color-${nombre}`);
    expect(deDia).not.toHaveProperty(`--color-${nombre}`);
  });

  it("de noche lo principal es la menta de la marca con el texto en bosque: el espejo de los botones de día", () => {
    expect(noche["--color-principal"].toLowerCase()).toBe(dia["--color-menta"].toLowerCase());
    expect(noche["--color-sobre-principal"].toLowerCase()).toBe(dia["--color-bosque"].toLowerCase());
    expect(dia["--color-principal"].toLowerCase()).toBe(dia["--color-bosque"].toLowerCase());
  });

  it("el navegador pinta sus cosas (campos, barras de scroll) oscuras de noche", () => {
    expect(bloque(DE_PANTALLA, ':root[data-tema="noche"] {')).toMatch(/color-scheme:\s*dark;/);
    expect(bloque(DE_PANTALLA, ':root[data-tema="noche"] [data-de-dia] {')).toMatch(/color-scheme:\s*light;/);
  });

  it("la barra del navegador del celular toma el color del fondo: lib/tema.js y la hoja de estilos dicen lo mismo", () => {
    expect(COLOR_DEL_NAVEGADOR.dia.toLowerCase()).toBe(dia["--color-fondo"].toLowerCase());
    expect(COLOR_DEL_NAVEGADOR.noche.toLowerCase()).toBe(noche["--color-fondo"].toLowerCase());
  });
});

describe("se lee: los contrastes, de día y de noche (WCAG)", () => {
  // [lo que va escrito o dibujado, sobre qué, mínimo]. 4,5 para texto; 3 para lo que no es texto.
  const PARES = [
    ["tinta", "fondo", 4.5],
    ["tinta", "papel", 4.5],
    ["tinta", "escenario", 4.5],
    ["tinta", "hoja", 4.5],
    ["tinta", "hoja-hover", 4.5],
    ["tinta-suave", "fondo", 4.5],
    ["tinta-suave", "papel", 4.5],
    // El rótulo "este mes" y las aclaraciones de las tablas de escalas, y el de "Bruto + no remunerativo" del recibo.
    ["tinta-suave", "hoja", 4.5],
    ["tinta-suave", "hoja-hover", 4.5],
    ["sobre-escenario", "escenario", 4.5],
    ["sobre-principal", "principal", 4.5],
    ["sobre-principal", "principal-hover", 4.5],
    // La píldora activa, el botón lleno, el foco y la perilla del interruptor, contra lo que tienen atrás.
    ["principal", "fondo", 3],
    ["principal", "papel", 3],
    ["principal", "escenario", 3],
    ["principal", "hoja", 3],
  ];
  const TEMAS = [
    ["de día", dia],
    ["de noche", { ...dia, ...noche }],
  ];

  for (const [cuando, mapa] of TEMAS) {
    it.each(PARES)(`${cuando}, %s sobre %s llega a %s`, (encima, debajo, minimo) => {
      expect(contraste(color(`--color-${encima}`, mapa), color(`--color-${debajo}`, mapa))).toBeGreaterThanOrEqual(minimo);
    });

    it(`${cuando}, lo escrito sobre el escenario se lee también donde la luz pega de lleno`, () => {
      // La luz es escenario-luz al 95 % en su centro (components/Portada.jsx).
      const conLuz = mezclar(color("--color-escenario-luz", mapa), color("--color-escenario", mapa), 0.95);
      expect(contraste(color("--color-tinta", mapa), conLuz)).toBeGreaterThanOrEqual(4.5);
      expect(contraste(color("--color-sobre-escenario", mapa), conLuz)).toBeGreaterThanOrEqual(4.5);
      expect(contraste(color("--color-principal", mapa), conLuz)).toBeGreaterThanOrEqual(3);
    });
  }

  it("de noche, lo escrito sobre el escenario se lee también donde pega la luz lila", () => {
    // La segunda luz: escenario-luz-dos al 35 % en su centro, sólo de noche (components/Portada.jsx, 30/11/2026).
    const mapa = { ...dia, ...noche };
    const conLuz = mezclar(color("--color-escenario-luz-dos", mapa), color("--color-escenario", mapa), 0.35);
    expect(contraste(color("--color-tinta", mapa), conLuz)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(color("--color-sobre-escenario", mapa), conLuz)).toBeGreaterThanOrEqual(4.5);
    expect(contraste(color("--color-principal", mapa), conLuz)).toBeGreaterThanOrEqual(3);
  });

  it("de noche los grises son grafito: sin el tinte verde de antes", () => {
    // El dueño pidió grises (30/11/2026): fondo, tarjetas y escenario casi sin color (los tres canales a menos de 12 entre sí).
    for (const nombre of ["fondo", "papel", "escenario", "linea", "hoja", "tinta", "tinta-suave"]) {
      const [r, g, b] = canales(noche[`--color-${nombre}`]);
      expect(Math.max(r, g, b) - Math.min(r, g, b), nombre).toBeLessThan(12);
    }
  });

  it("el isotipo y el dibujo del interruptor: menta sobre bosque de día, bosque sobre menta de noche", () => {
    expect(contraste(dia["--color-menta"], dia["--color-principal"])).toBeGreaterThanOrEqual(4.5);
    expect(contraste(dia["--color-bosque"], noche["--color-principal"])).toBeGreaterThanOrEqual(4.5);
  });

  it("de noche las tarjetas se despegan del fondo por su filo: una sombra no se ve sobre lo oscuro", () => {
    expect(noche["--sombra-tarjeta"]).toMatch(/^0 0 0 1px var\(--color-linea\)/);
    expect(noche["--sombra-tarjeta-arriba"]).toMatch(/^0 0 0 1px var\(--color-borde-hover\)/);
    expect(contraste(noche["--color-linea"], noche["--color-fondo"])).toBeGreaterThanOrEqual(1.3);
    // Con el mouse encima el filo se nota más.
    expect(contraste(noche["--color-borde-hover"], noche["--color-papel"])).toBeGreaterThan(contraste(noche["--color-linea"], noche["--color-papel"]));
  });
});

describe("las sombras", () => {
  it.each(SOMBRAS)("shadow-%s pasa por una variable, que es lo que le deja valer otra cosa de noche", (nombre) => {
    // En `@theme inline`: escrita directo en el tema, Tailwind copia el valor en cada clase.
    expect(bloque(css, "@theme inline {")).toMatch(new RegExp(`--shadow-${nombre}:\\s*var\\(--sombra-${nombre}\\);`));
    expect(dia[`--sombra-${nombre}`], "de día").toBeTruthy();
    expect(noche[`--sombra-${nombre}`], "de noche").toBeTruthy();
    expect(noche[`--sombra-${nombre}`]).not.toBe(dia[`--sombra-${nombre}`]);
  });
});

describe("es sólo de pantalla: el recibo se imprime siempre con los colores de día", () => {
  it("todo lo que depende de data-tema está adentro de @media screen", () => {
    // Sacando el bloque de pantalla y la definición de `noche:` (que también es de pantalla), no queda nada.
    const variante = bloque(css, "@custom-variant noche {");
    expect(variante).toMatch(/^\s*@media screen\s*\{/);
    const resto = css.replace(DE_PANTALLA, "").replace(variante, "");
    expect(DE_PANTALLA).toContain("data-tema");
    expect(resto).not.toContain("data-tema");
  });

  it("`noche:` se aplica a lo que está adentro del <html data-tema=\"noche\">", () => {
    expect(bloque(css, "@custom-variant noche {")).toContain('&:where([data-tema="noche"] *)');
  });

  it("al imprimir el fondo sigue siendo blanco", () => {
    expect(bloque(css, "@media print {")).toMatch(/html, body\s*\{\s*background:\s*#fff !important;/);
  });
});

// --- las paletas de Tailwind ---
const PALETAS = ["slate", "gray", "zinc", "neutral", "stone", "red", "orange", "amber", "yellow", "lime", "green", "emerald", "teal", "cyan", "sky", "blue", "indigo", "violet", "purple", "fuchsia", "pink", "rose"];
const PROPIEDADES = "bg|text|border|border-[trblxyse]|ring|ring-offset|from|to|via|divide|outline|fill|stroke|decoration|placeholder|accent|caret|shadow";
const CON_TONO = new RegExp(`(?<![\\w-])(?:[a-z0-9\\[\\]&>:*.="'()/-]+:)*(?:${PROPIEDADES})-(${PALETAS.join("|")})-(\\d{2,3})(?!\\d)`, "g");
const BLANCO = new RegExp(`(?<![\\w-])(?:[a-z0-9\\[\\]&>:*.="'()/-]+:)*(?:${PROPIEDADES})-white(?![\\w-])`);

// Un tono también se puede usar por su variable, adentro de una clase con
// corchetes: `shadow-[1px_0_0_0_var(--color-slate-200)]`.
const TONO_EN_VARIABLE = new RegExp(`var\\(--color-(${PALETAS.join("|")})-(\\d{2,3})\\)`, "g");

/** Los tonos de Tailwind ("amber-300") que usa un archivo. */
const tonosDe = (ruta) => {
  const fuente = leer(ruta);
  return [...new Set([...fuente.matchAll(CON_TONO), ...fuente.matchAll(TONO_EN_VARIABLE)].map((m) => `${m[1]}-${m[2]}`))];
};

/** Los archivos del sitio público: todo menos el panel de administración, que no tiene modo noche. */
function archivosPublicos() {
  const lista = [];
  const andar = (carpeta) => {
    for (const nombre of readdirSync(new URL(carpeta, RAIZ))) {
      const ruta = `${carpeta}/${nombre}`;
      if (statSync(new URL(ruta, RAIZ)).isDirectory()) {
        if (ruta !== "app/admin" && ruta !== "components/admin") andar(ruta);
      } else if (/\.(jsx?|mjs)$/.test(nombre)) lista.push(ruta);
    }
  };
  for (const carpeta of ["app", "components", "lib"]) andar(carpeta);
  return lista;
}

describe("las pantallas que todavía usan la paleta de Tailwind", () => {
  const usados = new Map();
  for (const ruta of archivosPublicos()) for (const tono of tonosDe(ruta)) usados.set(tono, [...(usados.get(tono) || []), ruta]);

  it("la búsqueda encuentra lo que tiene que encontrar", () => {
    // Si un día no encuentra nada, el test de abajo pasaría sin mirar nada.
    expect(usados.size).toBeGreaterThan(40);
    expect(usados.get("slate-900")).toContain("components/calculadora/ReciboOficial.jsx");
    expect(usados.get("amber-400")).toContain("components/calculadora/calificacion/piezas.jsx");
    expect(usados.get("slate-200")).toContain("components/calculadora/ReciboOficial.jsx");
    // Un tono usado por su variable también cuenta. Lo hacía la raya de las
    // tablas de escalas, hasta que pasó a `var(--color-linea)` (1/12/2026).
    expect([..."shadow-[1px_0_0_0_var(--color-slate-200)]".matchAll(TONO_EN_VARIABLE)].map((m) => `${m[1]}-${m[2]}`)).toEqual(["slate-200"]);
    expect([...usados.values()].flat().some((ruta) => ruta.includes("admin/"))).toBe(false);
  });

  it("ninguna clase lleva un color escrito en hexadecimal: de noche quedaría igual que de día", () => {
    // Pasó con la raya de las tablas de escalas (`shadow-[1px_0_0_0_#e2e8f0]`)
    // y con el subrayado de /novedades: de noche seguían con el color de día.
    // Se escribe con la variable del tono, `var(--color-slate-200)`, que de
    // noche toma su espejo (revisión del 29/11/2026).
    const HEX_EN_UNA_CLASE = /\[[^\]\s"'`]*#[0-9a-f]{3,8}(?![0-9a-z])[^\]\s"'`]*\]/gi;
    expect("shadow-[1px_0_0_0_#e2e8f0]".match(HEX_EN_UNA_CLASE)).toHaveLength(1);
    expect('stroke="#ffffff" href="#contenido"'.match(HEX_EN_UNA_CLASE)).toBeNull();
    const fijos = archivosPublicos().flatMap((ruta) => [...sinComentarios(leer(ruta)).matchAll(HEX_EN_UNA_CLASE)].map((m) => `${ruta}: ${m[0]}`));
    expect(fijos).toEqual([]);
  });

  it("cada tono que usa una pantalla pública tiene su color de noche", () => {
    const sinColorDeNoche = [...usados].filter(([tono]) => !(`--color-${tono}` in noche)).map(([tono, rutas]) => `${tono} (${rutas[0]})`);
    // Si falla: agregá el tono al bloque de noche de app/globals.css con su
    // espejo de la misma paleta (50 con 950, 100 con 900, 200 con 800, 300 con
    // 700, 400 con 600; el 500 queda). Los valores están en
    // node_modules/tailwindcss/theme.css. Los grises (slate, gray) van a la rampa gris.
    expect(sinColorDeNoche).toEqual([]);
  });

  it("en cada paleta, de noche los tonos van de oscuro a claro: es el espejo de día", () => {
    const porPaleta = new Map();
    for (const nombre of Object.keys(noche)) {
      const m = /^--color-([a-z]+)-(\d{2,3})$/.exec(nombre);
      if (m && PALETAS.includes(m[1])) porPaleta.set(m[1], [...(porPaleta.get(m[1]) || []), Number(m[2])]);
    }
    expect(porPaleta.size).toBeGreaterThan(10);
    for (const [paleta, tonos] of porPaleta) {
      const luces = tonos.sort((a, b) => a - b).map((t) => luminancia(color(`--color-${paleta}-${t}`, noche)));
      for (let i = 1; i < luces.length; i++) expect(luces[i], `${paleta}-${tonos[i]} tiene que ser más claro que ${paleta}-${tonos[i - 1]}`).toBeGreaterThan(luces[i - 1]);
    }
  });

  it("los grises de noche comparten valores con los colores por función, así las pantallas viejas y las nuevas combinan", () => {
    expect(noche["--color-slate-200"]).toBe("var(--color-linea)");
    expect(noche["--color-slate-600"]).toBe("var(--color-tinta-suave)");
    expect(noche["--color-slate-900"]).toBe("var(--color-tinta)");
    for (const tono of [50, 100, 300, 700, 800, 900]) {
      if (`--color-gray-${tono}` in noche) expect(noche[`--color-gray-${tono}`], `gray-${tono}`).toBe(noche[`--color-slate-${tono}`]);
    }
  });

  it("el texto gris se lee sobre las tarjetas de noche", () => {
    for (const tono of [400, 500, 600, 700, 800, 900]) {
      expect(contraste(color(`--color-slate-${tono}`, noche), noche["--color-papel"]), `slate-${tono}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("los colores con significado se leen de noche sobre su propio fondo y sobre las tarjetas", () => {
    // índigo: lo del empleador; celeste: no remunerativo; rosa: descuentos y errores; ámbar: avisos; esmeralda: lo que va bien.
    for (const paleta of ["indigo", "sky", "rose", "amber", "emerald"]) {
      const fondoDelColor = color(`--color-${paleta}-50`, noche);
      for (const tono of [700, 800, 900]) {
        const texto = color(`--color-${paleta}-${tono}`, noche);
        if (!texto) continue;
        expect(contraste(texto, fondoDelColor), `${paleta}-${tono} sobre ${paleta}-50`).toBeGreaterThanOrEqual(4.5);
        expect(contraste(texto, noche["--color-papel"]), `${paleta}-${tono} sobre una tarjeta`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("el blanco pasa a ser el papel de noche, y el negro no cambia (es el velo de los modales)", () => {
    expect(noche["--color-white"]).toBe("var(--color-papel)");
    expect(noche).not.toHaveProperty("--color-black");
    // Por eso ningún botón público puede ir a negro con el mouse encima: la letra, que era blanca, ya no lo es.
    for (const ruta of archivosPublicos()) expect(sinComentarios(leer(ruta)), ruta).not.toMatch(/hover:bg-black(?![\w/-])/);
  });

  it("el texto \"blanco\" sobre un botón de color se lee de noche: el botón pasó a su tono claro", () => {
    // De día: blanco sobre el 600 o el 700. De noche: papel sobre el espejo de ese tono.
    for (const paleta of ["emerald", "amber", "sky", "indigo", "violet", "blue"]) {
      for (const tono of [600, 700]) {
        const fondoDelBoton = color(`--color-${paleta}-${tono}`, noche);
        if (!fondoDelBoton) continue;
        expect(contraste(noche["--color-papel"], fondoDelBoton), `${paleta}-${tono}`).toBeGreaterThanOrEqual(4.5);
      }
    }
    expect(contraste(noche["--color-papel"], color("--color-slate-900", noche))).toBeGreaterThanOrEqual(4.5);
    expect(contraste(noche["--color-papel"], color("--color-slate-800", noche))).toBeGreaterThanOrEqual(4.5);
  });
});

describe("lo que queda siempre como de día", () => {
  // El botón "¿Te sirvió este cálculo?": es bosque con el texto en blanco, de día y de noche.
  const SIEMPRE_DE_DIA = ["components/calculadora/CalificarExperiencia.jsx", "components/calculadora/calificacion/piezas.jsx"];

  it("el botón de la calificación lleva la marca data-de-dia", () => {
    expect(sinComentarios(leer(SIEMPRE_DE_DIA[0]))).toMatch(/<section[^>]*\sdata-de-dia=""/);
  });

  it.each([...POR_FUNCION.map((n) => `--color-${n}`), ...SOMBRAS.map((n) => `--sombra-${n}`)])("adentro, %s vuelve a valer lo de día", (nombre) => {
    expect(deDia[nombre]).toBeTruthy();
    expect(deDia[nombre].toLowerCase()).toBe(dia[nombre].toLowerCase());
  });

  it("adentro vuelven el blanco y los tonos de Tailwind que usa (el ámbar de las estrellas, el rosa del error)", () => {
    const fuente = SIEMPRE_DE_DIA.map(leer).join("\n");
    expect(fuente).toMatch(BLANCO);
    expect(deDia["--color-white"].toLowerCase()).toBe("#ffffff");

    const tonos = [...new Set(SIEMPRE_DE_DIA.flatMap(tonosDe))];
    expect(tonos.sort()).toEqual(["amber-300", "amber-400", "rose-300"]);
    for (const tono of tonos) {
      // De noche ese tono vale otra cosa afuera: adentro tiene que estar repuesto, y claro (va sobre bosque).
      expect(noche, tono).toHaveProperty(`--color-${tono}`);
      expect(deDia[`--color-${tono}`], tono).toMatch(HEX);
      expect(contraste(deDia[`--color-${tono}`], dia["--color-bosque"]), tono).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("nada de lo repuesto queda con el valor de noche", () => {
    for (const [nombre, valor] of Object.entries(deDia)) {
      if (nombre in noche) expect(valor.toLowerCase(), nombre).not.toBe(noche[nombre].toLowerCase());
    }
  });
});

describe("las pantallas con la piel nueva nombran los colores por su función", () => {
  // En éstas no puede haber un color de la marca haciendo de fondo, de texto o
  // de botón: de noche quedaría igual que de día (texto bosque sobre fondo casi
  // negro, una tarjeta blanca). El botón de la calificación no entra: es
  // siempre bosque, a propósito.
  const CON_COLORES_POR_FUNCION = [
    "app/layout.js",
    "components/Marco.jsx",
    "components/Header.jsx",
    "components/Portada.jsx",
    "components/InterruptorDeNoche.jsx",
    "app/novedades/page.jsx",
    "app/novedades/[convenioId]/page.jsx",
    "components/ListaNovedades.jsx",
    "components/EncabezadoNovedades.jsx",
    "app/calcular/[convenioId]/page.jsx",
    "components/calculadora/CalculadoraConvenio.jsx",
    "components/calculadora/TextoDeCalculadora.jsx",
    "components/EncabezadoConvenio.jsx",
    "components/piel.js",
    "app/acuerdos/page.jsx",
    "app/acuerdos/[convenioId]/page.jsx",
    "app/acuerdos/[convenioId]/[slug]/page.jsx",
    "components/ListaAcuerdos.jsx",
    "components/EscalaDeAcuerdo.jsx",
    "components/SinDatos.jsx",
    "app/not-found.js",
    "app/calcular/[convenioId]/loading.js",
    "app/login/page.jsx",
    "components/AuthNavFloating.jsx",
    "components/ReportModal.jsx",
    "app/novedades/nota/[slug]/page.jsx",
    "components/Nota.jsx",
  ];
  const DE_MARCA = /(?:^|[\s"'`:])(?:text|bg|border|ring|outline|from|via|to|fill|stroke|decoration|placeholder|divide)-(?:white|black|bosque|bosque-hover|bosque-suave|menta|menta-luz|musgo)(?![\w-])/g;
  // El velo de los modales: negro con transparencia, igual de día y de noche
  // (app/globals.css). Es el único negro que puede ir; sin transparencia, no.
  const VELO = /(?<![\w:-])bg-black\/\d{2}(?![\w-])/g;

  it("el velo negro está sólo en el cartel de 'Reportar error'", () => {
    const conVelo = CON_COLORES_POR_FUNCION.filter((ruta) => sinComentarios(leer(ruta)).match(VELO));
    expect(conVelo).toEqual(["components/ReportModal.jsx"]);
  });

  it.each(CON_COLORES_POR_FUNCION)("%s no usa colores fijos, salvo las letras del isotipo y el dibujo del interruptor", (ruta) => {
    const usos = [...sinComentarios(leer(ruta)).replace(VELO, "").matchAll(DE_MARCA)].map((m) => m[0].trim().replace(/^["'`:]/, ""));
    // Lo único fijo: menta de día y bosque de noche, sobre el color principal (que de noche es la menta).
    expect(usos.filter((uso) => uso !== "text-menta" && uso !== "text-bosque")).toEqual([]);
    const fuente = sinComentarios(leer(ruta));
    expect((fuente.match(/(?<!noche:)text-bosque(?![\w-])/g) || []).length, "text-bosque sin noche: adelante").toBe(0);
    // Cada menta fija tiene su bosque de noche, en el mismo elemento.
    for (const cadena of fuente.match(/"[^"\n]*\btext-menta(?![\w-])[^"\n]*"/g) || []) expect(cadena).toContain("noche:text-bosque");
    expect((fuente.match(/noche:text-bosque/g) || []).length).toBe((fuente.match(/(?<![\w:-])text-menta(?![\w-])/g) || []).length);
  });
});

describe("la torta del recibo, de noche", () => {
  it("separa las porciones con el color del papel: de noche no queda un contorno blanco (dueño, 30/11/2026)", () => {
    const recibo = sinComentarios(leer("components/calculadora/ReciboOficial.jsx"));
    expect(recibo).not.toMatch(/stroke="#fff(fff)?"/i);
    expect(recibo).toMatch(/<path[^>]*className="stroke-white"/);
  });
});

describe("el guion que evita el fogonazo blanco", () => {
  const layout = sinComentarios(leer("app/layout.js"));

  it("va en el <head>, antes del <body>, tal cual lo arma lib/tema.js", () => {
    const cabeza = /<head>([\s\S]*?)<\/head>/.exec(layout)?.[1] ?? "";
    // data-cfasync="false": Rocket Loader de Cloudflare, si se prende, no lo demora.
    expect(cabeza).toMatch(/<script data-cfasync="false" dangerouslySetInnerHTML=\{\{ __html: GUION_DEL_TEMA \}\} \/>/);
    expect(layout.indexOf("<head>")).toBeLessThan(layout.indexOf("<body"));
    expect(layout).toMatch(/import \{[^}]*GUION_DEL_TEMA[^}]*\} from "\.\.\/lib\/tema";/);
    expect(GUION_DEL_TEMA.length).toBeLessThan(500);
  });

  it("el <html> acepta el atributo que le pone el guion antes de que llegue React", () => {
    expect(layout).toMatch(/<html[^>]*\ssuppressHydrationWarning/);
  });

  it("el color de la barra del navegador que manda el servidor es el de día", () => {
    expect(layout).toMatch(/themeColor:\s*COLOR_DEL_NAVEGADOR\.dia/);
  });
});
