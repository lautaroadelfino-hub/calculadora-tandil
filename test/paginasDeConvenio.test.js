// test/paginasDeConvenio.test.js
// Las páginas de acuerdos y de novedades por convenio, y el índice de acuerdos.
// Firestore se simula con la forma de su API REST (como en sitemap.test.js);
// las páginas son componentes de servidor asincrónicos: se ejecutan, y el
// árbol que devuelven se pasa a HTML con react-dom/server para mirar el texto.
//
// Lo que se protege: el 404 real de un convenio inexistente (notFound() lanza
// y tiene que llegar hasta Next, no quedar atrapado en un try), la lista
// ordenada y sólo con lo publicado, los links de descarga y la pantalla de
// "sin datos" cuando Firestore no responde.

import { describe, it, expect, vi, afterEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import PaginaAcuerdos, { generateMetadata as metadataDeLaLista } from "../app/acuerdos/[convenioId]/page.jsx";
import PaginaAcuerdo, { generateMetadata as metadataDelAcuerdo } from "../app/acuerdos/[convenioId]/[slug]/page.jsx";
import IndiceAcuerdos from "../app/acuerdos/page.jsx";
import PaginaNovedades from "../app/novedades/[convenioId]/page.jsx";
import NovedadesGenerales, { metadata as metadataDeNovedades } from "../app/novedades/page.jsx";
import { camposARest } from "../lib/firestoreValores.js";

afterEach(() => vi.unstubAllGlobals());

const str = (v) => ({ stringValue: v });
const bool = (v) => ({ booleanValue: v });
const docRest = (coleccion, id, campos) => ({
  name: `projects/p/databases/(default)/documents/${coleccion}/${id}`,
  fields: Object.fromEntries(Object.entries(campos).map(([k, v]) => [k, typeof v === "boolean" ? bool(v) : str(v)])),
});

const CONVENIOS = {
  "camioneros-cct-40-89": { nombre: "Camioneros", cct: "40/89", activo: true },
  "uocra-cct-76-75": { nombre: "UOCRA", cct: "76/75", activo: false },
};

const ACUERDOS = [
  docRest("acuerdos", "a1", { convenioId: "camioneros-cct-40-89", fecha: "2026-08-03", titulo: "Escala salarial agosto 2026", tipo: "escala", archivoUrl: "https://storage/a1.pdf", archivoTipo: "application/pdf", published: true }),
  docRest("acuerdos", "a2", { convenioId: "camioneros-cct-40-89", fecha: "2026-05-30", titulo: "Acta acuerdo mayo 2026", tipo: "acuerdo", fuenteUrl: "https://sindicato.org/acta", published: true }),
  docRest("acuerdos", "a3", { convenioId: "camioneros-cct-40-89", fecha: "2026-09-01", titulo: "Borrador que no se ve", tipo: "escala", published: false }),
  docRest("acuerdos", "a4", { convenioId: "uocra-cct-76-75", fecha: "2026-07-01", titulo: "Escala UOCRA julio 2026", tipo: "escala", archivoUrl: "https://storage/a4.jpg", archivoTipo: "image/jpeg", published: true }),
];

const NOVEDADES = [
  docRest("novedades", "n1", { date: "2026-09-13", title: "Novedad general del sitio", tag: "release", published: true }),
  docRest("novedades", "n2", { date: "2026-08-03", title: "Camioneros: nueva escala cargada", tag: "aviso", convenioId: "camioneros-cct-40-89", published: true }),
];

// Dos meses de escala de Camioneros, con centavos: agosto es julio más 10 %.
const ESCALAS = {
  "camioneros-cct-40-89": {
    "2026-07": { mes_vigencia: "Julio 2026", categorias: { "Conductor de primera categoría": { basico: 1000000, no_remunerativo: 0 }, Peón: { basico: 900000.5, no_remunerativo: 0 } } },
    "2026-08": { mes_vigencia: "Agosto 2026", categorias: { "Conductor de primera categoría": { basico: 1100000, no_remunerativo: 0 }, Peón: { basico: 990000.55, no_remunerativo: 0 } } },
  },
};

/**
 * Un fetch que contesta como la API REST de Firestore según la URL pedida.
 * `escalas` es { convenioId: { "AAAA-MM": documento } }: sin él, ningún
 * convenio tiene escalas cargadas y las páginas de acuerdos salen sin tabla.
 */
function firestoreSimulado({ acuerdos = ACUERDOS, novedades = NOVEDADES, escalas = {} } = {}) {
  return vi.fn(async (url) => {
    const ruta = String(url).split("/documents/")[1] || "";
    const ok = (json) => ({ ok: true, status: 200, json: async () => json });
    const deEscalas = /^convenios\/([^/?]+)\/escalas(?:\/([^/?]+))?(?:\?|$)/.exec(ruta);
    if (deEscalas) {
      const id = decodeURIComponent(deEscalas[1]);
      const periodo = deEscalas[2] ? decodeURIComponent(deEscalas[2]) : null;
      const suyas = escalas[id] || {};
      const nombre = (p) => `projects/p/databases/(default)/documents/convenios/${id}/escalas/${p}`;
      if (!periodo) return ok({ documents: Object.keys(suyas).map((p) => ({ name: nombre(p) })) });
      return suyas[periodo] ? ok({ name: nombre(periodo), fields: camposARest(suyas[periodo]) }) : { ok: false, status: 404, json: async () => ({}) };
    }
    if (ruta.startsWith("convenios/")) {
      const id = decodeURIComponent(ruta.slice("convenios/".length).split("?")[0]);
      const c = CONVENIOS[id];
      return c ? ok(docRest("convenios", id, c)) : { ok: false, status: 404, json: async () => ({}) };
    }
    if (ruta.startsWith("convenios?")) return ok({ documents: Object.entries(CONVENIOS).map(([id, c]) => docRest("convenios", id, c)) });
    if (ruta.startsWith("acuerdos?")) return ok({ documents: acuerdos });
    if (ruta.startsWith("novedades?")) return ok({ documents: novedades });
    return { ok: false, status: 404, json: async () => ({}) };
  });
}

const params = (convenioId) => ({ params: Promise.resolve({ convenioId }) });
const html = async (promesa) => renderToStaticMarkup(await promesa);

describe("/acuerdos/<convenio>", () => {
  it("lista los acuerdos publicados del convenio, del más nuevo al más viejo, con descarga y fuente", async () => {
    vi.stubGlobal("fetch", firestoreSimulado());
    const h = await html(PaginaAcuerdos(params("camioneros-cct-40-89")));
    expect(h).toContain("Camioneros");
    expect(h).toContain("CCT 40/89");
    expect(h.indexOf("Escala salarial agosto 2026")).toBeLessThan(h.indexOf("Acta acuerdo mayo 2026"));
    expect(h).not.toContain("Borrador que no se ve");
    expect(h).not.toContain("Escala UOCRA");
    expect(h).toContain('href="https://storage/a1.pdf"');
    expect(h).toContain("Descargar PDF");
    expect(h).toContain('href="https://sindicato.org/acta"');
    // Las otras dos páginas del convenio.
    expect(h).toContain('href="/calcular/camioneros-cct-40-89"');
    expect(h).toContain('href="/novedades/camioneros-cct-40-89"');
  });

  it("un convenio inactivo tiene su página, sin link a la calculadora", async () => {
    vi.stubGlobal("fetch", firestoreSimulado());
    const h = await html(PaginaAcuerdos(params("uocra-cct-76-75")));
    expect(h).toContain("Escala UOCRA julio 2026");
    expect(h).toContain("Descargar JPG");
    expect(h).toContain("Calculadora en preparación");
    expect(h).not.toContain('href="/calcular/uocra-cct-76-75"');
  });

  it("un convenio que no existe es un 404 de verdad", async () => {
    vi.stubGlobal("fetch", firestoreSimulado());
    await expect(PaginaAcuerdos(params("no-existe"))).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/);
    await expect(PaginaAcuerdos(params(".."))).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/);
  });

  it("si Firestore no responde, ofrece recargar y no se indexa", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("sin red"); }));
    const silencio = vi.spyOn(console, "error").mockImplementation(() => {});
    const h = await html(PaginaAcuerdos(params("camioneros-cct-40-89")));
    expect(h).toContain("No pudimos traer los acuerdos");
    expect(h).toContain("noindex");
    expect(h).toContain('href="/acuerdos/camioneros-cct-40-89"');
    silencio.mockRestore();
  });
});

describe("/acuerdos", () => {
  it("un bloque por convenio con acuerdos, en orden alfabético, con link a la página del convenio", async () => {
    vi.stubGlobal("fetch", firestoreSimulado());
    const h = await html(IndiceAcuerdos());
    expect(h.indexOf("Camioneros")).toBeLessThan(h.indexOf("UOCRA"));
    expect(h).toContain('href="/acuerdos/camioneros-cct-40-89"');
    expect(h).toContain('href="/acuerdos/uocra-cct-76-75"');
    expect(h).not.toContain("Borrador que no se ve");
  });
});

describe("/novedades/<convenio>", () => {
  it("muestra las novedades de ese convenio y las generales, de la más nueva a la más vieja, con el tag en castellano", async () => {
    // El dueño (22/12/2026) pidió sumar las generales: en "Novedades de
    // Camioneros" no estaban ni el FAL ni la versión de SICOSS. Hasta ese día
    // la página mostraba sólo las del convenio.
    const conOtroConvenio = [
      ...NOVEDADES,
      docRest("novedades", "n5", { date: "2026-09-20", title: "UOCRA: novedad de otro convenio", tag: "release", convenioId: "uocra-cct-76-75", published: true }),
      docRest("novedades", "n6", { date: "2026-09-25", title: "Borrador general que no se ve", tag: "release", published: false }),
      docRest("novedades", "n7", { date: "2026-10-01", title: "Camioneros: la más nueva", tag: "release", convenioId: "camioneros-cct-40-89", published: true }),
      docRest("novedades", "n8", { date: "2026-10-02", title: "Camioneros: borrador que no se ve", tag: "release", convenioId: "camioneros-cct-40-89", published: false }),
    ];
    vi.stubGlobal("fetch", firestoreSimulado({ novedades: conOtroConvenio }));
    const h = await html(PaginaNovedades(params("camioneros-cct-40-89")));
    // Mezcladas por fecha, no las generales arriba: la de Camioneros del
    // 1/10, la general del 13/9 y la de Camioneros del 3/8.
    const lugares = ["Camioneros: la más nueva", "Novedad general del sitio", "Camioneros: nueva escala cargada"].map((t) => h.indexOf(`>${t}</h2>`));
    expect(lugares.every((i) => i > 0)).toBe(true);
    expect(lugares).toEqual([...lugares].sort((a, b) => a - b));
    expect(h.split("<li ").length - 1).toBe(3);
    expect(h).not.toContain("UOCRA: novedad de otro convenio");
    expect(h).not.toContain("Borrador general que no se ve");
    expect(h).not.toContain("Camioneros: borrador que no se ve");
    expect(h).toContain("Aviso");
    expect(h).toMatch(/<h1[^>]*>Novedades de Camioneros<\/h1>/);
    // Con alguna propia, la página se indexa y no dice que no hay.
    expect(h).not.toContain("noindex");
    expect(h).not.toContain("Todavía no hay novedades");
  });

  it("un convenio que no existe es un 404 de verdad", async () => {
    vi.stubGlobal("fetch", firestoreSimulado());
    await expect(PaginaNovedades(params("no-existe"))).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/);
  });

  it("muestra el detalle debajo del título, y el botón lleva a su página", async () => {
    const conDetalle = [
      docRest("novedades", "n3", {
        date: "2026-11-26",
        title: "Escala de noviembre 2026: los básicos suben 1,7 %",
        detalle: "Suben 1,7 % los 43 básicos y los viáticos respecto de octubre, sin suma no remunerativa.",
        url: "/acuerdos/camioneros-cct-40-89/escala-salarial-noviembre-2026",
        tag: "release",
        convenioId: "camioneros-cct-40-89",
        published: true,
      }),
    ];
    const fetchSimulado = firestoreSimulado({ novedades: conDetalle });
    vi.stubGlobal("fetch", fetchSimulado);
    const h = await html(PaginaNovedades(params("camioneros-cct-40-89")));
    // El espacio antes del % sale como uno que no se corta: el número y su signo van juntos.
    expect(h).toContain("Escala de noviembre 2026: los básicos suben 1,7\u00a0%");
    expect(h).toContain("Suben 1,7\u00a0% los 43 básicos y los viáticos respecto de octubre, sin suma no remunerativa.");
    expect(h).toContain('href="/acuerdos/camioneros-cct-40-89/escala-salarial-noviembre-2026"');
    expect(h).toContain(">Ver la escala</a>");
    expect(h).not.toContain("noindex");
    // El detalle hay que pedirlo: la lectura lleva máscara de campos.
    const pedido = fetchSimulado.mock.calls.map(([u]) => String(u)).find((u) => u.includes("/novedades?"));
    expect(pedido).toContain("mask.fieldPaths=detalle");
  });

  it("lleva arriba las píldoras de los convenios, con «Todas» para volver, y no repite el convenio en cada tarjeta", async () => {
    // El dueño (30/11/2026): "cuando hago clic en algún convenio nada me facilita volver atrás".
    vi.stubGlobal("fetch", firestoreSimulado());
    const h = await html(PaginaNovedades(params("camioneros-cct-40-89")));
    const pildoras = h.slice(h.indexOf('aria-label="Novedades por convenio"'), h.indexOf("</nav>"));
    expect(pildoras).toMatch(/<a [^>]*href="\/novedades"[^>]*>Todas<\/a>/);
    expect(pildoras).toMatch(/<a [^>]*aria-current="page"[^>]*>Camioneros<\/a>/);
    expect(pildoras).not.toContain("UOCRA");
    // Las del convenio van sin chip; la general lleva el suyo, que es lo que la distingue.
    expect(h).not.toContain(">Camioneros</span>");
    expect(h.match(/>Todos los convenios<\/span>/g)).toHaveLength(1);
    // Ya no lleva el encabezado del convenio ni el link chico al pie.
    expect(h).not.toContain("Las novedades de todos los convenios");
    expect(h).not.toContain('aria-label="Páginas del convenio"');
    expect(h).toContain("max-w-[1536px]");
  });

  it("sin novedades propias muestra las generales y no se indexa", async () => {
    // Con las generales solas la página es un recorte de /novedades: no se
    // indexa ni va al mapa del sitio (test/mapaDelSitio.test.js). Un borrador
    // del convenio no cuenta como propia. Y no dice que no hay novedades:
    // esa frase queda para la página sin ninguna tarjeta.
    const borrador = docRest("novedades", "n8", { date: "2026-10-02", title: "Camioneros: borrador que no se ve", tag: "release", convenioId: "camioneros-cct-40-89", published: false });
    vi.stubGlobal("fetch", firestoreSimulado({ novedades: [NOVEDADES[0], borrador] }));
    const h = await html(PaginaNovedades(params("camioneros-cct-40-89")));
    expect(h).toContain('<meta name="robots" content="noindex, follow"/>');
    expect(h).toContain("Novedad general del sitio");
    expect(h).toMatch(/>Todos los convenios<\/span>/);
    expect(h.split("<li ").length - 1).toBe(1);
    expect(h).not.toContain("Camioneros: borrador que no se ve");
    expect(h).not.toContain("Todavía no hay novedades");
  });

  it("con la misma fecha, la del convenio va antes que la general", async () => {
    // La base las devuelve por id, y acá la general llega primero.
    const delMismoDia = [
      docRest("novedades", "a-general", { date: "2026-08-03", title: "General del mismo día", tag: "release", published: true }),
      NOVEDADES[1],
    ];
    vi.stubGlobal("fetch", firestoreSimulado({ novedades: delMismoDia }));
    const h = await html(PaginaNovedades(params("camioneros-cct-40-89")));
    expect(h.indexOf(">Camioneros: nueva escala cargada</h2>")).toBeGreaterThan(0);
    expect(h.indexOf(">Camioneros: nueva escala cargada</h2>")).toBeLessThan(h.indexOf(">General del mismo día</h2>"));
  });

  it("entran las 50 más nuevas del convenio y las 20 más nuevas de las generales, cada clase con su tope", async () => {
    // Si compartieran el tope, las generales le sacarían lugar a las del
    // convenio, que cuando salen de /novedades no se ven en ningún otro lado.
    const dia = (i) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
    const muchas = [
      ...Array.from({ length: 51 }, (_, i) => docRest("novedades", `p${i}`, { date: dia(i), title: `Propia número ${i}.`, convenioId: "camioneros-cct-40-89", published: true })),
      ...Array.from({ length: 21 }, (_, i) => docRest("novedades", `g${i}`, { date: dia(60 + i), title: `General número ${i}.`, published: true })),
    ];
    vi.stubGlobal("fetch", firestoreSimulado({ novedades: muchas }));
    const h = await html(PaginaNovedades(params("camioneros-cct-40-89")));
    expect(h.split("<li ").length - 1).toBe(70);
    expect(h.match(/>Todos los convenios<\/span>/g)).toHaveLength(20);
    // La más vieja de cada clase quedó afuera; la que le sigue, adentro.
    expect(h).not.toContain(">Propia número 0.</h2>");
    expect(h).toContain(">Propia número 1.</h2>");
    expect(h).not.toContain(">General número 0.</h2>");
    expect(h).toContain(">General número 1.</h2>");
  });

  it("sin ninguna novedad publicada lo dice, no se indexa y no arma la grilla", async () => {
    vi.stubGlobal("fetch", firestoreSimulado({ novedades: [] }));
    const h = await html(PaginaNovedades(params("camioneros-cct-40-89")));
    expect(h).toContain("Todavía no hay novedades de este convenio.");
    expect(h).toContain('<meta name="robots" content="noindex, follow"/>');
    expect(h).not.toContain("<ul");
  });
});

describe("/acuerdos/<convenio>/<slug>: la página de un acuerdo", () => {
  const params2 = (convenioId, slug) => ({ params: Promise.resolve({ convenioId, slug }) });

  it("muestra el acuerdo con su descarga, la fuente, el anterior y el siguiente, y el paso a la calculadora", async () => {
    vi.stubGlobal("fetch", firestoreSimulado());
    const h = await html(PaginaAcuerdo(params2("camioneros-cct-40-89", "acta-acuerdo-mayo-2026")));
    expect(h).toMatch(/<h1[^>]*>Acta acuerdo mayo 2026<\/h1>/);
    expect(h).toContain("Acuerdo paritario de Camioneros (CCT 40/89) del");
    expect(h).toContain('href="https://sindicato.org/acta"');
    expect(h).toContain('href="/calcular/camioneros-cct-40-89"');
    // El siguiente (más nuevo) es la escala de agosto; no hay anterior.
    expect(h).toContain('href="/acuerdos/camioneros-cct-40-89/escala-salarial-agosto-2026"');
    // Datos estructurados: migas y documento.
    expect(h).toContain('"@type":"BreadcrumbList"');
    expect(h).toContain('"@type":"DigitalDocument"');
    expect(h).toContain('"datePublished":"2026-05-30"');
  });

  it("la metadata lleva el título del acuerdo, el convenio y el canonical con el slug", async () => {
    vi.stubGlobal("fetch", firestoreSimulado());
    const m = await metadataDelAcuerdo(params2("camioneros-cct-40-89", "escala-salarial-agosto-2026"));
    expect(m.title).toEqual({ absolute: "Escala salarial Camioneros agosto 2026 (CCT 40/89)" });
    expect(m.alternates.canonical).toBe("/acuerdos/camioneros-cct-40-89/escala-salarial-agosto-2026");
    expect(m.openGraph.url).toBe(m.alternates.canonical);
    expect((await metadataDelAcuerdo(params2("camioneros-cct-40-89", "no-existe"))).title).toBe("Acuerdos y escalas");
  });

  it("404 real con slug inexistente, mal formado, despublicado o de otro convenio", async () => {
    vi.stubGlobal("fetch", firestoreSimulado());
    for (const [c, s] of [["camioneros-cct-40-89", "no-existe"], ["camioneros-cct-40-89", "Escala-Salarial-Agosto-2026"], ["camioneros-cct-40-89", ".."], ["camioneros-cct-40-89", "borrador-que-no-se-ve"], ["uocra-cct-76-75", "escala-salarial-agosto-2026"], ["no-existe", "x"]]) {
      await expect(PaginaAcuerdo(params2(c, s))).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/);
    }
  });

  it("si Firestore no responde, ofrece recargar y no se indexa", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("sin red"); }));
    const silencio = vi.spyOn(console, "error").mockImplementation(() => {});
    const h = await html(PaginaAcuerdo(params2("camioneros-cct-40-89", "escala-salarial-agosto-2026")));
    expect(h).toContain("No pudimos traer el acuerdo");
    expect(h).toContain("noindex");
    silencio.mockRestore();
  });

  it("una escala con su mes cargado muestra los básicos de cada categoría y cuánto cambiaron", async () => {
    vi.stubGlobal("fetch", firestoreSimulado({ escalas: ESCALAS }));
    const h = await html(PaginaAcuerdo(params2("camioneros-cct-40-89", "escala-salarial-agosto-2026")));
    expect(h).toMatch(/<h2[^>]*>Básicos de agosto de 2026<\/h2>/);
    expect(h).toMatch(/Los básicos suben 10\s% respecto de julio de 2026\./);
    // Una tabla de verdad: encabezado de fila por categoría y el importe con centavos.
    expect(h).toMatch(/<th scope="row"[^>]*>Conductor de primera categoría<\/th>/);
    expect(h).toContain("1.100.000,00");
    expect(h).toContain("990.000,55");
    expect(h).toContain("<caption");
    // Julio se leyó para comparar, pero no es de esta página.
    expect(h).not.toContain("1.000.000,00");
    expect(h).toContain("vale el documento");
  });

  it("con la escala a la vista, la descripción para Google dice que está entera, de qué mes y cuántas categorías tiene", async () => {
    // El convenio de prueba no tiene formulario: no hay categoría de referencia
    // y falta la oración del básico (test/textoConvenio.test.js).
    vi.stubGlobal("fetch", firestoreSimulado({ escalas: ESCALAS }));
    const m = await metadataDelAcuerdo(params2("camioneros-cct-40-89", "escala-salarial-agosto-2026"));
    expect(m.title).toEqual({ absolute: "Escala salarial Camioneros agosto 2026 (CCT 40/89)" });
    expect(m.description).toBe("La escala completa de Camioneros (CCT 40/89) de agosto de 2026, con sus 2 categorías, y el documento para descargar.");
  });

  it("un acuerdo muestra los meses que son suyos y lleva a la escala de los demás", async () => {
    const acuerdos = [
      ACUERDOS[0],
      docRest("acuerdos", "a5", { convenioId: "camioneros-cct-40-89", fecha: "2026-07-20", titulo: "Acuerdo de julio 2026", tipo: "acuerdo", vigencia: "julio a septiembre 2026", fuenteUrl: "https://sindicato.org/julio", published: true }),
    ];
    vi.stubGlobal("fetch", firestoreSimulado({ acuerdos, escalas: ESCALAS }));
    const h = await html(PaginaAcuerdo(params2("camioneros-cct-40-89", "acuerdo-de-julio-2026")));
    // Julio no tiene escala propia: va acá. Agosto tiene la suya: se enlaza.
    expect(h).toMatch(/<h2[^>]*>Básicos de julio de 2026<\/h2>/);
    expect(h).toContain("1.000.000,00");
    expect(h).not.toContain("1.100.000,00");
    expect(h).toContain("Los básicos de agosto de 2026 están en:");
    expect(h).toContain('href="/acuerdos/camioneros-cct-40-89/escala-salarial-agosto-2026"');
  });

  it("un acuerdo cuyos meses tienen todos su propia escala sólo dice dónde están", async () => {
    const acuerdos = [
      ACUERDOS[0],
      docRest("acuerdos", "a6", { convenioId: "camioneros-cct-40-89", fecha: "2026-08-10", titulo: "Acuerdo de agosto 2026", tipo: "acuerdo", vigencia: "agosto 2026", fuenteUrl: "https://sindicato.org/agosto", published: true }),
    ];
    vi.stubGlobal("fetch", firestoreSimulado({ acuerdos, escalas: ESCALAS }));
    const h = await html(PaginaAcuerdo(params2("camioneros-cct-40-89", "acuerdo-de-agosto-2026")));
    expect(h).toMatch(/<h2[^>]*>Dónde están los básicos<\/h2>/);
    expect(h).toContain('href="/acuerdos/camioneros-cct-40-89/escala-salarial-agosto-2026"');
    expect(h).not.toContain("<table");
  });

  it("sin escalas en la base, la página es la de siempre: el documento y nada más", async () => {
    vi.stubGlobal("fetch", firestoreSimulado());
    const h = await html(PaginaAcuerdo(params2("camioneros-cct-40-89", "escala-salarial-agosto-2026")));
    expect(h).toContain("Descargar PDF");
    expect(h).not.toContain("<table");
    expect(h).not.toContain("Básicos de");
  });

  it("si las escalas no se pueden leer, el acuerdo sale igual, sin la tabla", async () => {
    const base = firestoreSimulado({ escalas: ESCALAS });
    vi.stubGlobal("fetch", vi.fn(async (url) => (String(url).includes("/escalas") ? { ok: false, status: 500, json: async () => ({}) } : base(url))));
    const silencio = vi.spyOn(console, "error").mockImplementation(() => {});
    const h = await html(PaginaAcuerdo(params2("camioneros-cct-40-89", "escala-salarial-agosto-2026")));
    expect(h).toMatch(/<h1[^>]*>Escala salarial agosto 2026<\/h1>/);
    expect(h).toContain("Descargar PDF");
    expect(h).not.toContain("<table");
    expect(h).not.toContain("noindex");
    expect(silencio).toHaveBeenCalled();
    silencio.mockRestore();
  });

  it("la lista del convenio y el índice enlazan a la página de cada acuerdo", async () => {
    vi.stubGlobal("fetch", firestoreSimulado());
    const lista = await html(PaginaAcuerdos(params("camioneros-cct-40-89")));
    expect(lista).toContain('href="/acuerdos/camioneros-cct-40-89/escala-salarial-agosto-2026"');
    const indice = await html(IndiceAcuerdos());
    expect(indice).toContain('href="/acuerdos/camioneros-cct-40-89/escala-salarial-agosto-2026"');
    // El ícono de descarga sigue yendo al archivo, como link hermano.
    expect(indice).toContain('href="https://storage/a1.pdf"');
  });
});

describe("/novedades (todas)", () => {
  it("se arma en el servidor con todas las publicadas y el chip del convenio", async () => {
    vi.stubGlobal("fetch", firestoreSimulado());
    const h = await html(NovedadesGenerales());
    expect(h).toContain("Novedad general del sitio");
    expect(h).toContain("Camioneros: nueva escala cargada");
    expect(h).toContain('href="/novedades/camioneros-cct-40-89"');
    expect(h).not.toContain("animate-pulse");
  });

  it("el título, las píldoras con «Todas» marcada y las tarjetas de la más nueva a la más vieja, a todo el ancho", async () => {
    vi.stubGlobal("fetch", firestoreSimulado());
    const h = await html(NovedadesGenerales());
    expect(h).toMatch(/<h1[^>]*>Novedades<\/h1>/);
    // Las píldoras: "Todas" marcada, y sólo los convenios que tienen alguna novedad.
    const pildoras = h.slice(h.indexOf('aria-label="Novedades por convenio"'), h.indexOf("</nav>"));
    expect(pildoras).toMatch(/<a [^>]*aria-current="page"[^>]*>Todas<\/a>/);
    expect(pildoras).toMatch(/<a [^>]*href="\/novedades\/camioneros-cct-40-89"[^>]*>Camioneros<\/a>/);
    expect(pildoras).not.toContain("UOCRA");
    // La más nueva (la general, del 13/9) va primera, con el chip de las que son para todos.
    expect(h.indexOf("Novedad general del sitio")).toBeLessThan(h.indexOf("Camioneros: nueva escala cargada"));
    expect(h).toContain(">Todos los convenios</span>");
    // El dueño (30/11/2026): la de antes "no aprovecha todo el espacio de la pantalla, queda todo en el medio".
    expect(h).toContain("max-w-[1536px]");
    expect(h).not.toContain("max-w-5xl");
  });

  it("tiene canonical propio (antes heredaba el de la portada)", () => {
    expect(metadataDeNovedades.alternates.canonical).toBe("/novedades");
    expect(metadataDeNovedades.openGraph.url).toBe("/novedades");
  });

  it("si Firestore no responde, ofrece recargar", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("sin red"); }));
    const silencio = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await html(NovedadesGenerales())).toContain("No pudimos traer las novedades");
    silencio.mockRestore();
  });

  it("con novedades se indexa; sin ninguna publicada lo dice y no se indexa", async () => {
    vi.stubGlobal("fetch", firestoreSimulado());
    expect(await html(NovedadesGenerales())).not.toContain("noindex");
    vi.stubGlobal("fetch", firestoreSimulado({ novedades: [] }));
    const vacia = await html(NovedadesGenerales());
    expect(vacia).toContain("Todavía no hay novedades publicadas.");
    expect(vacia).toContain('<meta name="robots" content="noindex, follow"/>');
  });
});

describe("los acuerdos, con la piel del rediseño (1/12/2026)", () => {
  const params2 = (convenioId, slug) => ({ params: Promise.resolve({ convenioId, slug }) });

  it("las tres páginas van al ancho de la barra de arriba, no en una columna en el medio", async () => {
    // Como la calculadora y las novedades: el encabezado del convenio no salta de lugar al pasar de una a otra.
    vi.stubGlobal("fetch", firestoreSimulado({ escalas: ESCALAS }));
    const paginas = [
      await html(IndiceAcuerdos()),
      await html(PaginaAcuerdos(params("camioneros-cct-40-89"))),
      await html(PaginaAcuerdo(params2("camioneros-cct-40-89", "escala-salarial-agosto-2026"))),
    ];
    for (const h of paginas) {
      expect(h).toContain("max-w-[1536px]");
      expect(h).not.toContain("max-w-5xl");
    }
  });

  it("ningún link lleva una flecha escrita; «anterior» y «siguiente» se dicen con palabras a quien no ve la punta", async () => {
    vi.stubGlobal("fetch", firestoreSimulado());
    const indice = await html(IndiceAcuerdos());
    expect(indice).not.toMatch(/[→←]/);
    expect(indice).toContain(">Ver los 2 acuerdos</a>");
    expect(indice).toContain(">Ver el acuerdo</a>");
    // De mayo, el más viejo, se pasa a agosto; de agosto se vuelve a mayo.
    const mayo = await html(PaginaAcuerdo(params2("camioneros-cct-40-89", "acta-acuerdo-mayo-2026")));
    expect(mayo).not.toMatch(/[→←]/);
    expect(mayo).toMatch(/<a [^>]*href="\/acuerdos\/camioneros-cct-40-89\/escala-salarial-agosto-2026"[^>]*><span><span class="sr-only">Siguiente: <\/span>Escala salarial agosto 2026<\/span><svg[^>]*aria-hidden="true"/);
    expect(mayo).not.toContain("Anterior: ");
    expect(mayo).toContain(">Calcular el sueldo con esta escala</a>");
    const agosto = await html(PaginaAcuerdo(params2("camioneros-cct-40-89", "escala-salarial-agosto-2026")));
    expect(agosto).toMatch(/<\/svg><span><span class="sr-only">Anterior: <\/span>Acta acuerdo mayo 2026<\/span><\/a>/);
    expect(agosto).not.toContain("Siguiente: ");
  });

  it("el índice: las tarjetas no llevan el color del sector y la descarga es un botón de 44 px que dice qué baja", async () => {
    vi.stubGlobal("fetch", firestoreSimulado());
    const indice = await html(IndiceAcuerdos());
    // Un solo color de marca, como en la portada.
    expect(indice).not.toMatch(/(?:border|text)-(?:sky|amber|lime|orange|violet|teal)-\d/);
    const boton = /<a [^>]*aria-label="Descargar PDF: Escala salarial agosto 2026"[^>]*>/.exec(indice)?.[0] ?? "";
    expect(boton).toContain('href="https://storage/a1.pdf"');
    expect(boton).toContain("h-11 w-11");
    // El CCT va en un chip, al lado del nombre.
    expect(indice).toMatch(/<span class="[^"]*bg-hoja[^"]*">CCT 40\/89<\/span>/);
  });

  it("la lista de un convenio: tarjetas iguales en una grilla, con el tipo en un chip de un solo color", async () => {
    vi.stubGlobal("fetch", firestoreSimulado());
    const lista = await html(PaginaAcuerdos(params("camioneros-cct-40-89")));
    expect(lista).toContain("grid-cols-[repeat(auto-fill,minmax(min(300px,100%),1fr))]");
    expect(lista).toMatch(/<span class="[^"]*bg-hoja[^"]*">Escala salarial<\/span>/);
    expect(lista).toMatch(/<span class="[^"]*bg-hoja[^"]*">Acuerdo paritario<\/span>/);
    // Antes cada tipo tenía su color (esmeralda, celeste, violeta).
    expect(lista).not.toMatch(/bg-(?:emerald|sky|violet|slate)-\d/);
    expect(lista).toMatch(/<time date[tT]ime="2026-08-03"/);
    // Cada título es un h2, debajo del h1 del convenio, y lleva a la página del acuerdo.
    expect(lista).toMatch(/<h2[^>]*><a [^>]*href="\/acuerdos\/camioneros-cct-40-89\/escala-salarial-agosto-2026"[^>]*>Escala salarial agosto 2026<\/a><\/h2>/);
  });

  it("la tabla de una escala nombra los colores por su función: de noche cambian solos", async () => {
    vi.stubGlobal("fetch", firestoreSimulado({ escalas: ESCALAS }));
    const h = await html(PaginaAcuerdo(params2("camioneros-cct-40-89", "escala-salarial-agosto-2026")));
    const tabla = h.slice(h.indexOf("<table"), h.indexOf("</table>"));
    expect(tabla.length).toBeGreaterThan(500);
    expect(tabla).not.toMatch(/(?:slate|emerald|gray)-\d/);
    expect(tabla).not.toContain("bg-white");
    expect(tabla).toContain("bg-papel");
    expect(tabla).toContain("text-tinta");
  });
});

describe("/acuerdos/<convenio> con la escala que rige (21/12/2026)", () => {
  // La página no mostraba ni un importe y en Google estaba en segunda. Ahora
  // empieza por los básicos del mes que rige y los de antes, y los acuerdos
  // siguen abajo. Las escalas de prueba son julio y agosto de 2026: desde
  // agosto, rige agosto.

  it("arriba, los básicos del mes que rige y del anterior, con la tabla de la página de un acuerdo", async () => {
    vi.stubGlobal("fetch", firestoreSimulado({ escalas: ESCALAS }));
    const h = await html(PaginaAcuerdos(params("camioneros-cct-40-89")));
    expect(h).toMatch(/<h1[^>]*>Escala salarial y acuerdos de Camioneros<\/h1>/);
    expect(h).toMatch(/<h2[^>]*>Básicos de julio a agosto de 2026<\/h2>/);
    expect(h).toMatch(/<th scope="row"[^>]*>Conductor de primera categoría<\/th>/);
    expect(h).toContain("1.000.000,00");
    expect(h).toContain("1.100.000,00");
    // La escala va antes que los acuerdos.
    expect(h.indexOf("<table")).toBeLessThan(h.indexOf("Escala salarial agosto 2026"));
  });

  it("en el celular, la grilla de la escala no se estira más que la pantalla: la tabla que no entra se desliza", async () => {
    // Sin una columna que se pueda achicar, la tarjeta tomaba el ancho de la
    // tabla y la página, que recorta lo que se sale, escondía el último mes.
    // Es la misma grilla de la página de un acuerdo de varios meses.
    vi.stubGlobal("fetch", firestoreSimulado({ escalas: ESCALAS }));
    const h = await html(PaginaAcuerdos(params("camioneros-cct-40-89")));
    const grillas = h.match(/class="[^"]*lg:grid-cols-\[minmax\(0,3fr\)_minmax\(0,2fr\)\][^"]*"/g) || [];
    expect(grillas.length).toBe(1);
    expect(grillas[0].split(/[\s"]/)).toContain("grid-cols-1");
  });

  it("al lado del título de la escala, un botón lleva a los acuerdos; ellos siguen con su descarga, con un h3 debajo de su h2", async () => {
    vi.stubGlobal("fetch", firestoreSimulado({ escalas: ESCALAS }));
    const h = await html(PaginaAcuerdos(params("camioneros-cct-40-89")));
    expect(h).toMatch(/<a href="#acuerdos" class="[^"]*rounded-full[^"]*">Ver los 2 acuerdos<\/a>/);
    expect(h).toMatch(/<h2 id="acuerdos" class="[^"]*scroll-mt-\[calc\(var\(--h-header\)\+1rem\)\][^"]*">Acuerdos y escalas<\/h2>/);
    expect(h).toMatch(/<h3[^>]*><a [^>]*href="\/acuerdos\/camioneros-cct-40-89\/escala-salarial-agosto-2026"[^>]*>Escala salarial agosto 2026<\/a><\/h3>/);
    expect(h).not.toMatch(/<h2[^>]*><a [^>]*href="\/acuerdos\/camioneros-cct-40-89\//);
    expect(h).toContain('href="https://storage/a1.pdf"');
    expect(h).not.toMatch(/[→←]/);
  });

  it("lleva las migas de pan para Google", async () => {
    vi.stubGlobal("fetch", firestoreSimulado({ escalas: ESCALAS }));
    const h = await html(PaginaAcuerdos(params("camioneros-cct-40-89")));
    expect(h).toContain('"@type":"BreadcrumbList"');
    expect(h).toContain('"item":"https://liquidar.ar/acuerdos/camioneros-cct-40-89"');
  });

  it("sin escalas cargadas, la página de antes: el convenio arriba y los acuerdos", async () => {
    vi.stubGlobal("fetch", firestoreSimulado());
    const h = await html(PaginaAcuerdos(params("camioneros-cct-40-89")));
    expect(h).not.toContain("<table");
    expect(h).not.toContain('href="#acuerdos"');
    expect(h).not.toContain("Escala salarial y acuerdos de");
    expect(h).toContain("Escala salarial agosto 2026");
  });

  it("si las escalas no se pueden leer, los acuerdos salen igual, sin la tabla, y se indexa", async () => {
    const base = firestoreSimulado({ escalas: ESCALAS });
    vi.stubGlobal("fetch", vi.fn(async (url) => (String(url).includes("/escalas") ? { ok: false, status: 500, json: async () => ({}) } : base(url))));
    const silencio = vi.spyOn(console, "error").mockImplementation(() => {});
    const h = await html(PaginaAcuerdos(params("camioneros-cct-40-89")));
    expect(h).toContain("Escala salarial agosto 2026");
    expect(h).toContain("Descargar PDF");
    expect(h).not.toContain("<table");
    expect(h).not.toContain("noindex");
    silencio.mockRestore();
  });

  it("el título para Google nombra la escala, el convenio y el mes que rige; sin escala, el de antes", async () => {
    vi.stubGlobal("fetch", firestoreSimulado({ escalas: ESCALAS }));
    const m = await metadataDeLaLista(params("camioneros-cct-40-89"));
    expect(m.title).toEqual({ absolute: "Escala salarial Camioneros agosto 2026 y acuerdos (CCT 40/89)" });
    expect(m.alternates.canonical).toBe("/acuerdos/camioneros-cct-40-89");
    vi.stubGlobal("fetch", firestoreSimulado());
    expect((await metadataDeLaLista(params("camioneros-cct-40-89"))).title).toEqual({ absolute: "Acuerdos y escalas de Camioneros (CCT 40/89)" });
    expect((await metadataDeLaLista(params("no-existe"))).title).toBe("Acuerdos y escalas");
  });
});
