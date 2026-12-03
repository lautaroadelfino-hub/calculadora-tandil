// .design-sync/claude/armar.mjs
// Arma los archivos del sistema de diseño de LiquidAR que vive en Claude (un
// artefacto del tipo Design System, el lugar de Claude Design desde que
// claude.ai/design cierra, el 14/12/2026). Cómo se publica: .design-sync/NOTES.md.
//
// De dónde sale cada cosa:
//   - tokens.json: tokens.mjs (los valores de design/src/tokens.css, que son
//     los de app/globals.css; test/piezasDeClaudeDesign.test.js avisa si se
//     desfasan).
//   - components/bundle.js: las once piezas de design/src, en window.LiquidarUI,
//     con el React de la página.
//   - components/bundle.css: Tailwind sobre esas piezas y las vistas. Los
//     valores los pone el tokens.css que la página arma desde tokens.json: acá
//     las clases sólo los nombran (bg-papel -> var(--papel)).
//   - components/<Pieza>/preview.html: vistas.mjs.
//   - components/index.d.ts: los tipos que arma tsc (node design/build.mjs).
//   - README.md, el README de cada pieza y la portada: textos/, escritos a mano.
//
// Uso: node .design-sync/claude/armar.mjs [--indice] [--react <demo.json del tipo>] [--prueba]
//   --indice  escribe también project/design-system.json (sólo la primera vez:
//             después el índice se lee del artefacto y se cambia su lastChange).
//   --react   copia React 18 del ejemplo del tipo (artifact-type/demo.json); el
//             artefacto ya lo tiene, así que hace falta sólo para armarlo de cero.
//   --prueba  arma una hoja por vista y por tema en design/dist/ds-claude/prueba,
//             con un tokens.css como el de la página, para mirarlas en Chrome.
// Salida: design/dist/ds-claude/sistema/project/ (ignorado por git).
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { execSync } from "node:child_process";
import { tokensJson, COLORES, SOMBRAS, RADIOS, ESPACIOS, LETRA } from "./tokens.mjs";
import { VISTAS } from "./vistas.mjs";

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, "..", "..");
const TMP = join(RAIZ, "design", "dist", "ds-claude");
const P = join(TMP, "sistema", "project");
const args = process.argv.slice(2);
const conIndice = args.includes("--indice");
const conPrueba = args.includes("--prueba");
const demo = args.includes("--react") ? args[args.indexOf("--react") + 1] : null;
const { build, transform } = await import(pathToFileURL(join(RAIZ, "node_modules", "esbuild", "lib", "main.js")).href);

const barras = (ruta) => ruta.replace(/\\/g, "/");
const escribir = (ruta, texto) => { mkdirSync(dirname(ruta), { recursive: true }); writeFileSync(ruta, texto); };
const leer = (ruta) => readFileSync(ruta, "utf8");
const problemas = [];
const sinCierres = (nombre, texto) => {
  if (/<\/script/i.test(texto)) problemas.push(`${nombre}: tiene "</script"`);
  if (/<!--/.test(texto)) problemas.push(`${nombre}: tiene "<!--"`);
};

// El orden en que se muestran, por grupo.
const ORDEN = ["Boton", "Chip", "Campo", "CampoNumero", "Casilla", "Plegable", "Aviso", "Modal", "TarjetaConvenio", "BandaResumen", "EncabezadoRecibo"];
const sha = execSync("git rev-parse --short HEAD", { cwd: RAIZ, encoding: "utf8" }).trim();
const hoy = new Date().toISOString().slice(0, 10);

// Los tipos de las piezas salen de tsc.
execSync(`node "${join(RAIZ, "design", "build.mjs")}"`, { cwd: RAIZ, stdio: "ignore" });

// 1. tokens.json
const NOMBRE_VALIDO = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/;
const vistos = new Set();
for (const t of [...COLORES, ...SOMBRAS, ...RADIOS, ...ESPACIOS]) {
  if (!NOMBRE_VALIDO.test(t.name)) problemas.push(`nombre inválido: ${t.name}`);
  if (vistos.has(t.name)) problemas.push(`nombre repetido: ${t.name}`);
  vistos.add(t.name);
}
const COLOR_VALIDO = /^(#[0-9a-f]{6}|oklch\([\d.]+% [\d.]+ [\d.]+\))$/;
for (const c of COLORES) for (const v of typeof c.value === "string" ? [c.value] : Object.values(c.value)) if (!COLOR_VALIDO.test(v)) problemas.push(`color raro: ${c.name} = ${v}`);
const meta = {
  source: "github",
  repo: "lautaroadelfino-hub/calculadora-tandil",
  ref: `main@${sha}`,
  package: "design",
  paths: { tokens: ["design/src/tokens.css", "app/globals.css"], fonts: [], assets: [], docs: ["docs/diseno.md", ".design-sync/conventions.md"] },
  components: Object.fromEntries(ORDEN.map((n) => [n, `design/src/${n}.tsx`])),
  synced: hoy,
};
escribir(join(P, "tokens.json"), JSON.stringify(tokensJson(meta), null, 2) + "\n");

// 2. Las vistas previas.
for (const v of VISTAS) {
  const codigo = `(function () {\n${v.jsx}\nReactDOM.createRoot(document.getElementById("root")).render(React.createElement(Vista));\n})();`;
  const { code } = await transform(codigo, { loader: "jsx", jsx: "transform", jsxFactory: "React.createElement", jsxFragment: "React.Fragment", target: "es2018" });
  sinCierres(`${v.pieza}/preview.html`, code);
  escribir(
    join(P, "components", v.pieza, "preview.html"),
    `<!-- @dsCard group="${v.grupo}" height=${v.alto} -->\n<!doctype html>\n<html lang="es">\n<head><meta charset="utf-8"><title>${v.pieza} — vista previa</title></head>\n<body>\n<div id="root"></div>\n<script>\n${code.trim()}\n</script>\n</body>\n</html>\n`
  );
}

// 3. Los textos escritos a mano: el README, el de cada pieza y la portada.
// Salen con \n: en Windows git los deja con \r\n (core.autocrlf), y lo que se
// publica tiene que salir igual en cualquier máquina.
const copiarTextos = (desde, hasta) => {
  for (const f of readdirSync(desde, { withFileTypes: true })) {
    if (f.isDirectory()) copiarTextos(join(desde, f.name), join(hasta, f.name));
    else escribir(join(hasta, f.name), leer(join(desde, f.name)).replace(/\r\n/g, "\n"));
  }
};
copiarTextos(join(AQUI, "textos"), P);

// 4. bundle.js: una sola función que deja las piezas en window.LiquidarUI y usa el React de la página.
escribir(
  join(TMP, "entrada.ts"),
  ORDEN.map((n) => `import { ${n} } from "../../src/${n}";`).join("\n") +
    `\nimport { money, pct, num } from "../../src/formato";\n` +
    `const ventana = window as unknown as { LiquidarUI?: Record<string, unknown> };\n` +
    `ventana.LiquidarUI = Object.assign(ventana.LiquidarUI || {}, { ${ORDEN.join(", ")}, money, pct, num });\n`
);
const reactDeLaPagina = {
  name: "react-de-la-pagina",
  setup(b) {
    b.onResolve({ filter: /^react(-dom)?(\/jsx-runtime)?$/ }, (a) => ({ path: a.path, namespace: "global" }));
    b.onLoad({ filter: /.*/, namespace: "global" }, (a) => {
      if (a.path === "react/jsx-runtime")
        return { loader: "js", contents: "var R = window.React; export var Fragment = R.Fragment; export function jsx(t, p, k) { return R.createElement(t, k === undefined ? p : Object.assign({}, p, { key: k })); } export var jsxs = jsx;" };
      return { loader: "js", contents: `module.exports = window.${a.path === "react" ? "React" : "ReactDOM"};` };
    });
  },
};
const salida = await build({
  entryPoints: [join(TMP, "entrada.ts")], bundle: true, format: "iife", platform: "browser", target: "es2018", jsx: "automatic",
  minify: true, legalComments: "none", define: { "process.env.NODE_ENV": '"production"' }, plugins: [reactDeLaPagina], write: false,
});
const cabecera = `/* @ds-bundle: ${JSON.stringify({ format: 4, namespace: "LiquidarUI", components: ORDEN.map((name) => ({ name })) })} */`;
const bundle = `${cabecera}\n${salida.outputFiles[0].text}`;
sinCierres("bundle.js", bundle);
escribir(join(P, "components", "bundle.js"), bundle);

// 5. React 18, del ejemplo del tipo (sólo para armarlo de cero).
if (demo) {
  const archivos = JSON.parse(leer(demo)).content.files;
  for (const lib of ["react.production.min.js", "react-dom.production.min.js"]) escribir(join(P, "components", "lib", lib), archivos[`components/lib/${lib}`]);
}

// 6. bundle.css
const css = `@import url("https://fonts.googleapis.com/css2?family=Figtree:wght@300..900&display=swap");
@import "tailwindcss" source(none);
${ORDEN.map((n) => `@source "../../src/${n}.tsx";`).join("\n")}
@source "${barras(P)}/components/*/preview.html";

@theme {
  --font-sans: ${LETRA.families.sans};
}

/* Los colores, radios y sombras son los de tokens.json: las clases los toman de ahí. */
@theme inline reference {
${COLORES.map((c) => `  --color-${c.name}: var(--${c.name});`).join("\n")}
${RADIOS.map((r) => `  --${r.name}: var(--${r.name});`).join("\n")}
${SOMBRAS.map((s) => `  --${s.name}: var(--${s.name});`).join("\n")}
  --ease-suave: var(--ease-suave);
  --animate-subir: var(--animate-subir);
  --animate-deriva: var(--animate-deriva);
}

@source inline("bg-{fondo,papel,principal,escenario,hoja,menta,bosque}");
@source inline("hover:bg-{principal-hover,hoja-hover,bosque-hover}");
@source inline("text-{tinta,tinta-suave,sobre-principal,sobre-escenario,bosque,bosque-suave,musgo,menta}");
@source inline("{,hover:}border-{linea,borde-pildora,borde-hover}");
@source inline("{,hover:}shadow-{tarjeta,tarjeta-compacta,tarjeta-arriba,buscador}");
@source inline("rounded-{tarjeta,tarjeta-compacta,full} ease-suave motion-safe:animate-subir motion-safe:animate-deriva accent-principal");

/* El movimiento no es un token: vive acá. */
:root {
  --ease-suave: cubic-bezier(.2, .8, .2, 1);
  /* Las entradas se animan sólo con transform, nunca con opacity: 0. */
  --animate-subir: subir .6s cubic-bezier(.2, .8, .2, 1) backwards;
  /* La luz del escenario, que se desplaza despacio. */
  --animate-deriva: deriva 14s ease-in-out infinite alternate;
}
@keyframes subir { from { transform: translateY(22px); } to { transform: none; } }
@keyframes deriva { from { transform: translate3d(-6%, 0, 0); } to { transform: translate3d(6%, 8%, 0); } }

[data-theme="noche"] { color-scheme: dark; }

body {
  margin: 0;
  font-family: var(--font-sans);
  color: var(--tinta);
  background: var(--fondo);
  font-variant-numeric: tabular-nums;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}
`;
escribir(join(TMP, "entrada.css"), css);
const tailwind = join(RAIZ, "node_modules", ".bin", process.platform === "win32" ? "tailwindcss.cmd" : "tailwindcss");
execSync(`"${tailwind}" -i "${join(TMP, "entrada.css")}" -o "${join(TMP, "salida.css")}"`, { cwd: join(RAIZ, "design"), stdio: "ignore", shell: true });
const compilada = `/* LiquidAR: las clases de las piezas. Los colores, radios, sombras, la letra y el espaciado vienen de tokens.css. */\n${leer(join(TMP, "salida.css"))}`;
if (/<\/style/i.test(compilada)) problemas.push(`bundle.css: tiene "</style"`);
const ajenos = [...compilada.matchAll(/--color-([a-z]+)-\d+:/g)].map((m) => m[0]);
if (ajenos.length) problemas.push(`bundle.css trae colores de la paleta que no son tokens: ${ajenos.join(" ")}`);
escribir(join(P, "components", "bundle.css"), compilada);

// 7. index.d.ts: los tipos de cada pieza.
const nombresDeReact = new Set(["ReactElement"]);
const cuerpos = [];
for (const archivo of [...ORDEN, "formato"]) {
  let texto = leer(join(RAIZ, "design", "dist", `${archivo}.d.ts`));
  for (const m of texto.matchAll(/^import type \{([^}]+)\} from "react";$/gm)) m[1].split(",").map((s) => s.trim()).filter(Boolean).forEach((n) => nombresDeReact.add(n));
  cuerpos.push(texto.replace(/^import .*$\n?/gm, "").replace(/import\("react"\)\.JSX\.Element/g, "ReactElement").trim());
}
escribir(
  join(P, "components", "index.d.ts"),
  `// Las piezas de LiquidAR, en window.LiquidarUI (React 18). Los props van en castellano.\n` +
    `import type { ${[...nombresDeReact].sort().join(", ")} } from "react";\n\n` +
    cuerpos.join("\n\n") +
    `\n\ndeclare global {\n  interface Window {\n    LiquidarUI: {\n${ORDEN.map((n) => `      ${n}: typeof ${n};`).join("\n")}\n      money: typeof money;\n      pct: typeof pct;\n      num: typeof num;\n    };\n  }\n}\n`
);

// 8. El índice, sólo la primera vez.
if (conIndice) {
  const ahora = new Date().toISOString().replace(/\.\d+Z$/, "Z");
  escribir(
    join(P, "design-system.json"),
    JSON.stringify(
      {
        v: 3, layout: "files", createdOnFiles: { v: 1, at: ahora }, title: "LiquidAR", namespace: "LiquidarUI",
        libraries: [
          { name: "react", version: "18.3.1", global: "React", file: "components/lib/react.production.min.js" },
          { name: "react-dom", version: "18.3.1", global: "ReactDOM", file: "components/lib/react-dom.production.min.js" },
        ],
        sections: {}, groups: [], assetGroups: {}, blobs: {}, docs: { sections: [] },
        lastChange: { by: "Claude", at: ahora, via: `Claude Code · calculadora-tandil@${sha}`, note: "Armado desde las piezas del repositorio." },
      },
      null,
      2
    ) + "\n"
  );
}

// 9. Para mirarlas acá: un tokens.css como el que arma la página y una hoja por vista y por tema.
if (conPrueba) {
  const PRUEBA = join(TMP, "prueba");
  const valor = (t, tema) => (typeof t.value === "string" ? t.value : t.value[tema] ?? t.value.dia);
  escribir(
    join(PRUEBA, "tokens.css"),
    `:root, [data-theme="dia"] {\n${[...COLORES, ...SOMBRAS].map((t) => `  --${t.name}: ${valor(t, "dia")};`).join("\n")}\n}\n` +
      `[data-theme="noche"] {\n${[...COLORES, ...SOMBRAS].filter((t) => typeof t.value !== "string").map((t) => `  --${t.name}: ${valor(t, "noche")};`).join("\n")}\n}\n` +
      `:root {\n${[...ESPACIOS, ...RADIOS].map((t) => `  --${t.name}: ${t.value};`).join("\n")}\n  --font-sans: ${LETRA.families.sans};\n}\n`
  );
  const lib = (nombre) => (existsSync(join(P, "components", "lib", nombre)) ? `../sistema/project/components/lib/${nombre}` : `https://cdn.jsdelivr.net/npm/${nombre.startsWith("react-dom") ? "react-dom@18.3.1/umd" : "react@18.3.1/umd"}/${nombre}`);
  for (const pieza of readdirSync(join(P, "components"), { withFileTypes: true }).filter((d) => d.isDirectory() && d.name !== "lib").map((d) => d.name)) {
    const archivo = join(P, "components", pieza, "preview.html");
    if (!existsSync(archivo)) continue;
    const vista = leer(archivo);
    const cuerpo = (/<style>[\s\S]*?<\/style>/.exec(vista)?.[0] ?? "") + "\n" + /<body>([\s\S]*)<\/body>/.exec(vista)[1].trim();
    for (const tema of ["dia", "noche"]) {
      escribir(
        join(PRUEBA, `${pieza}-${tema}.html`),
        `<!doctype html>\n<html lang="es" data-theme="${tema}">\n<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">\n` +
          `<link rel="stylesheet" href="tokens.css">\n<link rel="stylesheet" href="../sistema/project/components/bundle.css">\n` +
          `<script src="${lib("react.production.min.js")}"></script>\n<script src="${lib("react-dom.production.min.js")}"></script>\n` +
          `<script src="../sistema/project/components/bundle.js"></script>\n</head>\n<body>\n${cuerpo}\n</body>\n</html>\n`
      );
    }
  }
}

console.log(`commit ${sha}; ${COLORES.length} colores, ${SOMBRAS.length} sombras, ${RADIOS.length} radios, ${LETRA.groups.reduce((n, g) => n + g.styles.length, 0)} estilos de letra`);
console.log(`salida: ${P}`);
console.log(problemas.length ? `PROBLEMAS:\n${problemas.join("\n")}` : "sin problemas");
