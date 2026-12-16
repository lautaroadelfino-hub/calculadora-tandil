// test/linksSinPrecarga.test.js
// Los links del sitio no precargan su destino (components/Link.jsx,
// 16/12/2026): el adaptador con el que Cloudflare arma el sitio responde 404
// a la precarga de Next 16, y cada link a la vista dejaba un error en la
// consola y una llamada de más al worker.
//
// Acá se mira que nadie se saltee el Link del sitio y que el Link del sitio
// apague la precarga diga lo que diga quien lo usa. Va en Node porque lee
// archivos. Que en Cloudflare no quede ningún 404 se mira en el navegador,
// contra el sitio armado con el adaptador.

import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import LinkDeNext from "next/link";
import Link from "../components/Link.jsx";

const RAIZ = new URL("../", import.meta.url);
const leer = (ruta) => readFileSync(new URL(ruta, RAIZ), "utf8");
const sinComentarios = (texto) => texto.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

/** Todo el código del sitio: las páginas, los componentes y las librerías, con el panel. */
function archivosDelSitio() {
  const lista = [];
  const andar = (carpeta) => {
    for (const nombre of readdirSync(new URL(carpeta, RAIZ))) {
      const ruta = `${carpeta}/${nombre}`;
      if (statSync(new URL(ruta, RAIZ)).isDirectory()) andar(ruta);
      else if (/\.(jsx?|mjs)$/.test(nombre)) lista.push(ruta);
    }
  };
  for (const carpeta of ["app", "components", "lib"]) andar(carpeta);
  return lista;
}

const EL_LINK_DEL_SITIO = "components/Link.jsx";
const fuentes = archivosDelSitio().map((ruta) => ({ ruta, fuente: sinComentarios(leer(ruta)) }));
const losQue = (patron) => fuentes.filter(({ fuente }) => patron.test(fuente)).map(({ ruta }) => ruta);

describe("los links del sitio no precargan", () => {
  it("la búsqueda encuentra lo que tiene que encontrar", () => {
    // Si un día no encuentra nada, los tests de abajo pasarían sin mirar nada.
    const conLink = losQue(/from "@\/components\/Link"/);
    expect(conLink).toContain("components/Header.jsx");
    expect(conLink).toContain("components/Portada.jsx");
    expect(conLink).toContain("app/not-found.js");
    expect(conLink.length).toBeGreaterThanOrEqual(10);
  });

  it("sólo el Link del sitio importa el de Next", () => {
    expect(losQue(/["']next\/link["']/)).toEqual([EL_LINK_DEL_SITIO]);
  });

  it("nadie precarga a mano", () => {
    // `router.prefetch()` hace el mismo pedido que el adaptador no encuentra.
    expect(losQue(/\.prefetch\(/)).toEqual([]);
    // Y `prefetch` como propiedad sólo se escribe en el Link del sitio.
    expect(losQue(/\bprefetch=/)).toEqual([EL_LINK_DEL_SITIO]);
  });

  it("apaga la precarga, diga lo que diga quien lo usa", () => {
    const pedido = Link({ href: "/acuerdos", className: "una-clase", prefetch: true, children: "Acuerdos" });
    expect(pedido.type).toBe(LinkDeNext);
    expect(pedido.props).toEqual({ href: "/acuerdos", className: "una-clase", prefetch: false, children: "Acuerdos" });
  });

  it("sigue siendo un <a> con su dirección, sus clases y lo que le pasen", () => {
    const h = renderToStaticMarkup(createElement(Link, { href: "/novedades", className: "una-clase", "aria-current": "page" }, "Novedades"));
    expect(h).toMatch(/^<a [^>]*>Novedades<\/a>$/);
    expect(h).toContain('href="/novedades"');
    expect(h).toContain('class="una-clase"');
    expect(h).toContain('aria-current="page"');
    expect(h).not.toContain("prefetch");
  });
});
