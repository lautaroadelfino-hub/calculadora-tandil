// vitest.config.mjs
// Resuelve el alias "@/..." igual que Next.js (ver jsconfig.json).
//
// POR QUÉ HIZO FALTA: lib/calculoEmpleador.js importa sus datos con
// `@/data/basesImponibles.json`. Vitest no lee jsconfig.json, así que cualquier
// test que importara ese módulo fallaba con "Cannot find package '@'". Esa es,
// muy probablemente, la razón por la que el panel del empleador -que produce
// números que la gente usa- era el único módulo de cálculo sin una sola prueba.

import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const raiz = dirname(fileURLToPath(import.meta.url));

// Los tests de interfaz (test/ui/*.test.jsx) corren en jsdom y declaran el
// entorno con un comentario `// @vitest-environment jsdom` al principio del
// archivo: el resto de la suite sigue en Node, que es más rápido. El JSX lo
// compila oxc con el runtime automático de React, igual que en Next.
//
// NODE_ENV se fuerza a "test": Cloudflare Pages corre `npm run build` con
// NODE_ENV=production, y con eso React carga su build de producción, que no
// tiene `React.act`, y Testing Library se cae ("React.act is not a function").
// Tres builds del 11/10/2026 no salieron a producción por esto, mientras que
// en GitHub Actions y en la máquina local pasaban.
//
// Eso no alcanza para los imports: Vite los resuelve con el NODE_ENV de
// afuera. Por eso los tests de jsdom no importan módulos de Node (node:fs,
// node:path): con NODE_ENV=production los toma como del navegador y el archivo
// entero no carga ("No such built-in module: node:"). Para leer un archivo
// como texto: `import x from "../../archivo?raw"` (con .css no anda) o un test
// en Node. Pasó el 26/11/2026; se reproduce con NODE_ENV=production npx vitest run.
//
// QUÉ CAMBIÓ Y POR QUÉ (30/11/2026): dos publicaciones se frenaron porque un
// test de interfaz se pasó de tiempo en las máquinas de Cloudflare, más lentas
// (ver test/configurar.js). Cada test tiene ahora 20 s en vez de 5, y en el
// build de Cloudflare (que define CF_PAGES) un test que falla se reintenta
// dos veces antes de frenar la publicación: un error de verdad falla las tres
// veces. En la máquina y en GitHub no se reintenta, así que un test que empieza
// a fallar de a ratos se ve ahí.
export default defineConfig({
  test: {
    env: { NODE_ENV: "test" },
    setupFiles: ["./test/configurar.js"],
    testTimeout: 20000,
    retry: process.env.CF_PAGES ? 2 : 0,
  },
  resolve: {
    alias: {
      "@": resolve(raiz, "."),
    },
  },
});
