// test/piezasDeClaudeDesign.test.js
// Las piezas de Claude Design (design/ y .design-sync/) copian a mano el
// diseño de la app: docs/diseno.md, "Las piezas de Claude Design". Desde el
// 3/12/2026 tienen la piel del rediseño "Portada D". Estos tests avisan si se
// desfasan: los colores, radios, sombras y movimientos de
// design/src/tokens.css tienen que ser los de app/globals.css, de día y de
// noche, y las piezas no pueden volver a la paleta de antes.
//
// Va en Node porque lee archivos. Cómo se ven las piezas se mira con capturas.

import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { COLORES, SOMBRAS, RADIOS } from "../.design-sync/claude/tokens.mjs";

const RAIZ = new URL("../", import.meta.url);
const leer = (ruta) => readFileSync(new URL(ruta, RAIZ), "utf8").replace(/\r/g, "");
const sinComentarios = (texto) => texto.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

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
const variables = (texto) => Object.fromEntries([...(texto ?? "").matchAll(/(--[a-z0-9-]+)\s*:\s*([^;{}]+);/g)].map((m) => [m[1], m[2].trim()]));
/** Un valor escrito de otra manera sigue siendo el mismo: espacios y mayúsculas no cuentan. */
const normal = (valor) => valor.replace(/\s+/g, " ").replace(/\s*,\s*/g, ", ").toLowerCase();

// La app: los tokens de día en @theme, las sombras de día en :root (como
// --sombra-*), y los de noche adentro de @media screen.
const app = sinComentarios(leer("app/globals.css"));
const appDia = { ...variables(bloque(app, "@theme {")), ...variables(bloque(app, "\n:root {")) };
const appNoche = variables(bloque(app, ':root[data-tema="noche"] {'));
// En el paquete las sombras se llaman como su clase (--shadow-tarjeta); en la app, --sombra-tarjeta.
const enLaApp = (nombre) => nombre.replace(/^--shadow-/, "--sombra-");

const tokens = sinComentarios(leer("design/src/tokens.css"));
const piezasDia = variables(bloque(tokens, ":root {"));
const piezasNoche = variables(bloque(tokens, ':root[data-tema="noche"] {'));

// Las cuatro del recibo anterior al modelo oficial quedaron como estaban (NOTES.md).
const VIEJAS = ["SeccionRecibo", "LineaRecibo", "TablaEmpleador", "ComposicionCargas"];
const nuevas = (carpeta) =>
  readdirSync(new URL(carpeta, RAIZ))
    .filter((f) => f.endsWith(".tsx") && !VIEJAS.includes(f.replace(".tsx", "")))
    .map((f) => [`${carpeta}${f}`, leer(`${carpeta}${f}`)]);
const PIEZAS = nuevas("design/src/");
const VISTAS = nuevas(".design-sync/previews/");

describe("se pudo leer todo", () => {
  it("los tokens de la app y los del paquete, de día y de noche, y las piezas", () => {
    expect(Object.keys(appDia).length).toBeGreaterThan(20);
    expect(Object.keys(appNoche).length).toBeGreaterThan(20);
    expect(Object.keys(piezasDia).length).toBeGreaterThan(20);
    expect(Object.keys(piezasNoche).length).toBeGreaterThan(20);
    expect(PIEZAS.map(([ruta]) => ruta)).toContain("design/src/TarjetaConvenio.tsx");
    expect(VISTAS.map(([ruta]) => ruta)).toContain(".design-sync/previews/Modal.tsx");
  });
});

describe("los tokens del paquete son los de la app", () => {
  it("de día: los mismos colores, radios, sombras y movimientos, con los mismos valores", () => {
    const nombres = Object.keys(appDia).filter((n) => /^--(color|radius|ease|animate|sombra)-/.test(n));
    const esperado = Object.fromEntries(nombres.map((n) => [n.replace(/^--sombra-/, "--shadow-"), normal(appDia[n])]));
    const tiene = Object.fromEntries(Object.entries(piezasDia).map(([n, v]) => [n, normal(v)]));
    expect(tiene).toEqual(esperado);
  });

  it("de noche: cada color por función y cada sombra de la app está, con su valor de noche", () => {
    const porFuncion = Object.keys(appNoche).filter((n) => n.startsWith("--color-") && n in appDia);
    const sombras = Object.keys(appNoche).filter((n) => n.startsWith("--sombra-"));
    expect(porFuncion.length).toBeGreaterThan(10);
    for (const n of porFuncion) expect([n, normal(piezasNoche[n] ?? "falta")]).toEqual([n, normal(appNoche[n])]);
    for (const n of sombras) {
      const enElPaquete = n.replace(/^--sombra-/, "--shadow-");
      expect([enElPaquete, normal(piezasNoche[enElPaquete] ?? "falta")]).toEqual([enElPaquete, normal(appNoche[n])]);
    }
  });

  it("de noche no hay nada que la app no tenga, ni con otro valor", () => {
    for (const [n, v] of Object.entries(piezasNoche)) {
      expect([n, normal(v)]).toEqual([n, normal(appNoche[enLaApp(n)] ?? "no está en la app")]);
    }
  });

  it("cada tono de Tailwind que usa una pieza o una vista previa tiene su color de noche", () => {
    const tonos = new Set();
    for (const [, texto] of [...PIEZAS, ...VISTAS]) {
      for (const m of texto.matchAll(/(?<![\w-])(?:bg|text|border|outline|accent|decoration|from|to|fill|stroke)-((?:amber|rose|indigo|sky|red|orange|lime|green|teal|blue|violet)-\d{2,3})(?![\w-])/g)) tonos.add(`--color-${m[1]}`);
    }
    expect(tonos.size).toBeGreaterThan(5);
    const sinNoche = [...tonos].filter((t) => !(t in piezasNoche));
    expect(sinNoche).toEqual([]);
  });

  it("styles.css registra cada token como clase (bg-papel, rounded-tarjeta, shadow-tarjeta…)", () => {
    const registro = variables(bloque(sinComentarios(leer("design/src/styles.css")), "@theme inline reference {"));
    for (const n of Object.keys(piezasDia)) expect([n, registro[n]]).toEqual([n, `var(${n})`]);
  });
});

describe("las piezas tienen la piel nueva", () => {
  it("ninguna usa la paleta de antes, el blanco o el negro escritos, ni apaga el contorno del foco", () => {
    const PROHIBIDO = [
      /(?<![\w-])(?:[a-z-]+:)*[a-z]+-(?:slate|gray|emerald)-\d{2,3}(?![\w-])/,
      /(?<![\w-])(?:[a-z-]+:)*(?:bg|text|border)-(?:white|black)(?![\w/-])/,
      /(?<![\w-])(?:[a-z-]+:)*outline-none(?![\w-])/,
      /(?<![\w-])(?:[a-z-]+:)*ring-\d/,
      /backdrop-blur/,
    ];
    const conLoViejo = [...PIEZAS, ...VISTAS].filter(([, texto]) => PROHIBIDO.some((re) => re.test(sinComentarios(texto)))).map(([ruta]) => ruta);
    expect(conLoViejo).toEqual([]);
  });

  it("el único negro es el velo del cartel", () => {
    const conNegro = [...PIEZAS, ...VISTAS].filter(([, texto]) => /bg-black\/\d{2}/.test(texto)).map(([ruta]) => ruta);
    expect(conNegro).toEqual(["design/src/Modal.tsx"]);
  });

  it("la fuente es Figtree", () => {
    const estilos = sinComentarios(leer("design/src/styles.css"));
    expect(estilos).toMatch(/fonts\.googleapis\.com\/css2\?family=Figtree:/);
    expect(variables(bloque(estilos, "@theme {"))["--font-sans"]).toMatch(/^"Figtree",/);
    expect(estilos).not.toMatch(/\bInter\b/);
    expect(JSON.parse(leer(".design-sync/config.json")).runtimeFontPrefixes).toEqual(["Figtree"]);
  });
});

describe("el sistema de diseño en Claude tiene los valores del paquete (3/12/2026)", () => {
  // .design-sync/claude/tokens.mjs arma el tokens.json del artefacto, con los
  // nombres que usa la página de Claude (`papel`, no `--color-papel`). Los
  // colores con significado son de Tailwind de día y su espejo de noche.
  const tailwind = variables(bloque(leer("node_modules/tailwindcss/theme.css"), "@theme default {"));
  const deDia = (t) => (typeof t.value === "string" ? t.value : t.value.dia);
  const deNoche = (t) => (typeof t.value === "string" ? t.value : t.value.noche);

  it("cada color, de día y de noche", () => {
    for (const c of COLORES) {
      const nombre = `--color-${c.name}`;
      const dia = piezasDia[nombre] ?? tailwind[nombre];
      const noche = piezasNoche[nombre] ?? appNoche[nombre] ?? dia;
      expect([c.name, normal(deDia(c))]).toEqual([c.name, normal(dia ?? "falta")]);
      expect([c.name, normal(deNoche(c))]).toEqual([c.name, normal(noche ?? "falta")]);
    }
  });

  it("cada sombra, de día y de noche (de noche, con el color de su variable escrito)", () => {
    const conColores = (v) => v.replace(/var\((--color-[a-z-]+)\)/g, (_, n) => piezasNoche[n] ?? piezasDia[n]);
    for (const s of SOMBRAS) {
      expect([s.name, normal(deDia(s))]).toEqual([s.name, normal(piezasDia[`--${s.name}`] ?? "falta")]);
      expect([s.name, normal(deNoche(s))]).toEqual([s.name, normal(conColores(piezasNoche[`--${s.name}`] ?? "falta"))]);
    }
  });

  it("los radios", () => {
    for (const r of RADIOS) expect([r.name, r.value]).toEqual([r.name, piezasDia[`--${r.name}`]]);
  });

  it("no falta ningún color ni ninguna sombra del paquete", () => {
    const colores = new Set(COLORES.map((c) => `--color-${c.name}`));
    const sombras = new Set(SOMBRAS.map((s) => `--${s.name}`));
    const faltan = [...Object.keys(piezasDia), ...Object.keys(piezasNoche)].filter(
      (n) => (n.startsWith("--color-") && !colores.has(n)) || (n.startsWith("--shadow-") && !sombras.has(n))
    );
    expect(faltan).toEqual([]);
  });
});

describe("las reglas escritas", () => {
  it("lo que lee Claude Design habla del diseño nuevo, no del de antes", () => {
    const reglas = leer(".design-sync/conventions.md");
    for (const nuevo of ["Figtree", "bg-papel", "text-tinta", "bg-principal", "rounded-full", "data-tema=\"noche\""]) expect(reglas).toContain(nuevo);
    expect(reglas).not.toMatch(/\bInter\b|rounded-xl|rounded-2xl|shadow-sm|paleta estándar/);
  });

  it("CLAUDE.md carga las reglas de diseño", () => {
    expect(leer("CLAUDE.md").split("\n")).toContain("@docs/diseno.md");
  });
});
