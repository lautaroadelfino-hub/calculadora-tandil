// test/paginasDeEstado.test.js
// Las pantallas que no son una página del sitio sino un estado: la que no
// existe (404), la de "no pudimos traer los datos" y la silueta que se ve
// mientras el servidor arma la calculadora. Son las que nadie mira hasta que
// algo falla, y por eso tenían la piel de antes cuando el resto ya había
// cambiado (Fase 4 del rediseño, 1/12/2026).
//
// SinDatos se pasa a HTML con react-dom/server, como en
// paginasDeConvenio.test.js. Las otras dos son archivos .js con JSX (los
// nombres que Next espera en app/), que acá no se pueden importar: se miran en
// el texto del archivo, como hace fundamentosDeDiseno.test.js con el layout.

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import SinDatos from "../components/SinDatos.jsx";
import { FOCO } from "../components/piel.js";

const leer = (ruta) => readFileSync(new URL(`../${ruta}`, import.meta.url), "utf8");
const sinComentarios = (texto) => texto.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
/** Las clases del elemento que contiene ese texto, tal como están escritas en el archivo. */
const clasesDe = (fuente, texto) => new RegExp(`className=(?:"([^"]*)"|\\{\`([^\`]*)\`\\})[^>]*>\\s*${texto}\\s*<`).exec(fuente)?.slice(1).find(Boolean) ?? "";

describe("la página que no existe (404)", () => {
  const fuente = sinComentarios(leer("app/not-found.js"));

  it("dice qué pasó y ofrece un camino de vuelta a las calculadoras", () => {
    expect(fuente).toMatch(/<h1[^>]*>No encontramos esta página<\/h1>/);
    expect(fuente).toMatch(/<p[^>]*>Error 404<\/p>/);
    expect(fuente).toMatch(/<Link\s+href="\/"[\s\S]*?>\s*Ver las calculadoras\s*<\/Link>/);
  });

  it("no se indexa", () => {
    expect(fuente).toMatch(/export const metadata = \{ title: "Página no encontrada", robots: \{ index: false \} \};/);
  });

  it("lleva la piel del sitio: sin mayúsculas chiquitas, el botón en píldora de 48 px y el foco a la vista", () => {
    expect(clasesDe(fuente, "Error 404")).toBe("text-[15px] font-semibold text-tinta-suave");
    expect(fuente).not.toMatch(/uppercase|tracking-wide/);
    const boton = clasesDe(fuente, "Ver las calculadoras");
    expect(boton).toContain("rounded-full");
    expect(boton).toContain("h-12");
    expect(boton).toContain("bg-principal");
    expect(boton).toContain("${FOCO}");
  });
});

describe("no pudimos traer los datos (SinDatos)", () => {
  const h = renderToStaticMarkup(SinDatos({ titulo: "No pudimos traer los acuerdos", destino: "/acuerdos/camioneros-cct-40-89" }));

  it("dice qué no se pudo traer y ofrece recargar en la misma dirección", () => {
    expect(h).toMatch(/<h1[^>]*>No pudimos traer los acuerdos<\/h1>/);
    expect(h).toMatch(/<a [^>]*href="\/acuerdos\/camioneros-cct-40-89"[^>]*>Recargar<\/a>/);
  });

  it("no se indexa ni se siguen sus links: una página sin datos no es la página", () => {
    expect(h).toContain('<meta name="robots" content="noindex, nofollow"/>');
  });

  it("el botón es el mismo de la página que no existe", () => {
    const deSinDatos = /class="([^"]*)"[^>]*>Recargar</.exec(h)?.[1];
    const deNoEncontrada = clasesDe(sinComentarios(leer("app/not-found.js")), "Ver las calculadoras").replace("${FOCO}", FOCO);
    expect(deSinDatos).toBeTruthy();
    expect(deSinDatos).toBe(deNoEncontrada);
  });
});

describe("la silueta mientras carga la calculadora", () => {
  const fuente = sinComentarios(leer("app/calcular/[convenioId]/loading.js"));
  const calculadora = sinComentarios(leer("components/calculadora/CalculadoraConvenio.jsx"));

  it("avisa que está cargando a quien no ve la pantalla", () => {
    expect(fuente).toMatch(/aria-busy="true"/);
    expect(fuente).toContain('<span className="sr-only">Cargando la calculadora…</span>');
  });

  it("tiene el ancho y las dos columnas de la calculadora: al llegar la de verdad nada cambia de lugar", () => {
    // Las mismas clases, copiadas de la calculadora: si allá cambian, este test avisa.
    for (const clase of ["max-w-[1536px]", "lg:grid-cols-[minmax(0,3fr)_minmax(0,5fr)]", "xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"]) {
      expect(calculadora, `la calculadora ya no usa ${clase}`).toContain(clase);
      expect(fuente).toContain(clase);
    }
    expect(fuente.match(/rounded-tarjeta\b/g)).toHaveLength(2);
    // Las tres píldoras del convenio.
    expect(fuente.match(/"h-11 [^"]*rounded-full[^"]*"/g)).toHaveLength(3);
  });

  it("no late si la persona pidió menos movimiento", () => {
    expect(fuente).toContain("animate-pulse");
    expect(fuente).toContain("motion-reduce:animate-none");
  });
});
