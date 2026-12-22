// @vitest-environment jsdom
// test/feedDeNovedades.test.js
// El feed de las novedades (/novedades/feed.xml) y el aviso al hub de Google
// (lib/feedDeNovedades.js), desde el 21/12/2026. Se prueba que el XML sea un
// Atom que se puede leer, que nombre las mismas novedades que /novedades y que
// cada una lleve a una página de este sitio; que el aviso salga cada vez que
// se escribe una novedad, sin frenar nunca la escritura; y que robots.txt y
// las páginas de novedades lo anuncien. Va con jsdom por el DOMParser: es el
// que dice si el XML está bien formado.

import { describe, it, expect, vi, afterEach } from "vitest";

vi.mock("../lib/firebase.js", () => ({ db: {} }));
vi.mock("firebase/firestore", () => ({
  collection: vi.fn(() => "coleccion"),
  doc: vi.fn(() => "documento"),
  getDocs: vi.fn(),
  addDoc: vi.fn(async () => ({ id: "nueva" })),
  setDoc: vi.fn(async () => {}),
  deleteDoc: vi.fn(async () => {}),
}));

import {
  armarFeed,
  avisarQueCambioElFeed,
  enlaceDeNovedad,
  escaparXml,
  HUB_DE_GOOGLE,
  RUTA_DEL_FEED,
  URL_DEL_FEED,
} from "../lib/feedDeNovedades.js";
import { EN_LA_TAPA, TITULO_DE_NOVEDADES, DESCRIPCION_DE_NOVEDADES } from "../lib/novedadesPublicadas.js";
import { metadataDePagina, metadataDeNota, metadataDeNovedadesDeConvenio } from "../lib/metadataConvenio.js";
import { crearNovedad, guardarNovedad, borrarNovedad, importarHistorialD1, HISTORIAL_D1 } from "../lib/novedades.js";
import { GET } from "../app/novedades/feed.xml/route.js";
import robots from "../app/robots.js";
import { metadata as metadataDeNovedades } from "../app/novedades/page.jsx";
import { camposARest } from "../lib/firestoreValores.js";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const ATOM = "http://www.w3.org/2005/Atom";
const leer = (xml) => {
  const d = new DOMParser().parseFromString(xml, "application/xml");
  expect(d.getElementsByTagName("parsererror")).toHaveLength(0);
  return d;
};
const hijos = (nodo, nombre) => Array.from(nodo.children).filter((c) => c.localName === nombre);
const texto = (nodo, nombre) => hijos(nodo, nombre)[0]?.textContent;
const enlace = (nodo, rel) => hijos(nodo, "link").find((l) => l.getAttribute("rel") === rel)?.getAttribute("href");

// Como están en Firestore el 21/12/2026 (lo que importa de cada una).
const NOVEDADES = [
  { id: "camioneros-escala-2026-12", date: "2026-12-15", title: "Camioneros: escala de diciembre de 2026", detalle: "El básico de la primera categoría es $ 1.163.618,64.", url: "/acuerdos/camioneros-cct-40-89/escala-salarial-diciembre-2026", tag: "release", published: true, convenioId: "camioneros-cct-40-89" },
  { id: "sicoss-48-fal-2026-12", date: "2026-12-21", title: "SICOSS 48 y el FAL", detalle: "Qué cambia.", url: "/novedades/nota/sicoss-48-fal-2026-12", tag: "release", published: true, nota: { copete: "El copete.", actualizada: "2026-12-28" } },
  { id: "fal-2026-12", date: "2026-12-15", title: "El FAL", detalle: "Sin botón.", url: null, tag: "release", published: true },
  { id: "ryYNLHppeCpwJUcQR8eM", date: "2026-11-27", title: "Los acuerdos, con su escala", detalle: "Lleva al índice.", url: "/acuerdos", tag: "release", published: true },
  { id: "RvG08b5jhUi39z8QBSAT", date: "2026-11-26", title: "Gastronómicos: aviso", detalle: "Un aviso.", url: "/acuerdos/gastronomicos-cct-389-04/acuerdo-salarial-uthgra-fehgra-2026", tag: "aviso", published: true, convenioId: "gastronomicos-cct-389-04" },
  { id: "afuera", date: "2026-11-20", title: "La fuente", detalle: "De otro sitio.", url: "https://www.boletinoficial.gob.ar/x", tag: "release", published: true },
  { id: "borrador", date: "2026-12-20", title: "No publicada", detalle: "x", url: null, published: false },
];
const NOMBRES = { "camioneros-cct-40-89": "Camioneros", "gastronomicos-cct-389-04": "Gastronómicos (UTHGRA)" };

describe("el feed (armarFeed)", () => {
  it("es un Atom bien formado, con el título y la descripción de /novedades, el hub de Google y su propia dirección", () => {
    const feed = leer(armarFeed({ novedades: NOVEDADES, nombresDeConvenio: NOMBRES })).documentElement;
    expect(feed.localName).toBe("feed");
    expect(feed.namespaceURI).toBe(ATOM);
    expect(feed.getAttribute("xml:lang")).toBe("es-AR");
    expect(texto(feed, "title")).toBe(TITULO_DE_NOVEDADES);
    expect(texto(feed, "subtitle")).toBe(DESCRIPCION_DE_NOVEDADES);
    expect(texto(feed, "id")).toBe("https://liquidar.ar/novedades");
    expect(enlace(feed, "self")).toBe(URL_DEL_FEED);
    expect(URL_DEL_FEED).toBe("https://liquidar.ar/novedades/feed.xml");
    expect(enlace(feed, "hub")).toBe(HUB_DE_GOOGLE);
    expect(enlace(feed, "alternate")).toBe("https://liquidar.ar/novedades");
    expect(texto(hijos(feed, "author")[0], "name")).toBe("LiquidAR");
    // La fecha del feed es la del último cambio: la corrección de la nota.
    expect(texto(feed, "updated")).toBe("2026-12-28T00:00:00-03:00");
  });

  it("lleva las publicadas, de la más nueva a la más vieja, como /novedades", () => {
    const entradas = hijos(leer(armarFeed({ novedades: NOVEDADES, nombresDeConvenio: NOMBRES })).documentElement, "entry");
    expect(entradas.map((e) => texto(e, "id"))).toEqual([
      "https://liquidar.ar/novedades#novedad-sicoss-48-fal-2026-12",
      "https://liquidar.ar/novedades#novedad-camioneros-escala-2026-12",
      "https://liquidar.ar/novedades#novedad-fal-2026-12",
      "https://liquidar.ar/novedades#novedad-ryYNLHppeCpwJUcQR8eM",
      "https://liquidar.ar/novedades#novedad-RvG08b5jhUi39z8QBSAT",
      "https://liquidar.ar/novedades#novedad-afuera",
    ]);
  });

  it("como mucho EN_LA_TAPA, las mismas que entran en /novedades: el ancla de cada una existe", () => {
    const muchas = Array.from({ length: EN_LA_TAPA + 5 }, (_, i) => ({ id: `n${i}`, date: `2026-10-${String(i + 1).padStart(2, "0")}`, title: `Novedad ${i}`, published: true }));
    const entradas = hijos(leer(armarFeed({ novedades: muchas })).documentElement, "entry");
    expect(entradas).toHaveLength(EN_LA_TAPA);
    expect(texto(entradas[0], "title")).toBe(`Novedad ${EN_LA_TAPA + 4}`);
  });

  it("cada una lleva adonde lleva su botón; sin botón, o a otro sitio, a su tarjeta en /novedades", () => {
    const porId = Object.fromEntries(
      hijos(leer(armarFeed({ novedades: NOVEDADES, nombresDeConvenio: NOMBRES })).documentElement, "entry").map((e) => [texto(e, "id").split("#novedad-")[1], enlace(e, "alternate")]),
    );
    expect(porId).toEqual({
      "camioneros-escala-2026-12": "https://liquidar.ar/acuerdos/camioneros-cct-40-89/escala-salarial-diciembre-2026",
      "sicoss-48-fal-2026-12": "https://liquidar.ar/novedades/nota/sicoss-48-fal-2026-12",
      "fal-2026-12": "https://liquidar.ar/novedades#novedad-fal-2026-12",
      // Al índice de los acuerdos no lleva botón: tampoco en el feed.
      ryYNLHppeCpwJUcQR8eM: "https://liquidar.ar/novedades#novedad-ryYNLHppeCpwJUcQR8eM",
      RvG08b5jhUi39z8QBSAT: "https://liquidar.ar/acuerdos/gastronomicos-cct-389-04/acuerdo-salarial-uthgra-fehgra-2026",
      // Google no acepta en un sitemap páginas de otro sitio.
      afuera: "https://liquidar.ar/novedades#novedad-afuera",
    });
    expect(enlaceDeNovedad({ id: "x", url: "//otro.sitio/pagina" })).toBe("https://liquidar.ar/novedades#novedad-x");
    expect(enlaceDeNovedad({ id: "x", url: "/calcular/comercio-cct-130-75" })).toBe("https://liquidar.ar/calcular/comercio-cct-130-75");
    expect(enlaceDeNovedad({ id: "x", url: "/novedades/comercio-cct-130-75" })).toBe("https://liquidar.ar/novedades#novedad-x");
  });

  it("las fechas van a la medianoche de la Argentina; la de una nota corregida es la de la corrección", () => {
    const entradas = hijos(leer(armarFeed({ novedades: NOVEDADES })).documentElement, "entry");
    const nota = entradas.find((e) => texto(e, "id").endsWith("sicoss-48-fal-2026-12"));
    expect(texto(nota, "published")).toBe("2026-12-21T00:00:00-03:00");
    expect(texto(nota, "updated")).toBe("2026-12-28T00:00:00-03:00");
    const escala = entradas.find((e) => texto(e, "id").endsWith("camioneros-escala-2026-12"));
    expect(texto(escala, "published")).toBe("2026-12-15T00:00:00-03:00");
    expect(texto(escala, "updated")).toBe("2026-12-15T00:00:00-03:00");
    // Una corrección anterior a la fecha, o mal escrita, no cuenta.
    for (const actualizada of ["2026-12-01", "28/12/2026"]) {
      const [e] = hijos(leer(armarFeed({ novedades: [{ ...NOVEDADES[1], nota: { copete: "c", actualizada } }] })).documentElement, "entry");
      expect(texto(e, "updated")).toBe("2026-12-21T00:00:00-03:00");
    }
  });

  it("el resumen es el detalle de la tarjeta; sin detalle, el copete de la nota; si no, no lleva", () => {
    const [conDetalle, conCopete, sinNada] = hijos(
      leer(armarFeed({ novedades: [
        { id: "a", date: "2026-12-03", title: "A", detalle: "  El detalle.  ", published: true },
        { id: "b", date: "2026-12-02", title: "B", nota: { copete: "El copete." }, published: true },
        { id: "c", date: "2026-12-01", title: "C", published: true },
      ] })).documentElement,
      "entry",
    );
    expect(texto(conDetalle, "summary")).toBe("El detalle.");
    expect(texto(conCopete, "summary")).toBe("El copete.");
    expect(hijos(sinNada, "summary")).toHaveLength(0);
  });

  it("la categoría es la del chip de la tarjeta: el convenio, o \"Todos los convenios\"", () => {
    const categorias = hijos(leer(armarFeed({ novedades: NOVEDADES, nombresDeConvenio: NOMBRES })).documentElement, "entry")
      .map((e) => hijos(e, "category")[0])
      .map((c) => [c.getAttribute("term"), c.getAttribute("label")]);
    expect(categorias).toEqual([
      ["general", "Todos los convenios"],
      ["camioneros-cct-40-89", "Camioneros"],
      ["general", "Todos los convenios"],
      ["general", "Todos los convenios"],
      ["gastronomicos-cct-389-04", "Gastronómicos (UTHGRA)"],
      ["general", "Todos los convenios"],
    ]);
    // Sin el nombre del convenio, su id.
    const [sinNombre] = hijos(leer(armarFeed({ novedades: [NOVEDADES[0]] })).documentElement, "entry");
    expect(hijos(sinNombre, "category")[0].getAttribute("label")).toBe("camioneros-cct-40-89");
  });

  it("el texto se escapa: un título con &, < y comillas se lee igual, y un carácter de control no rompe el XML", () => {
    const raro = 'Básico & adicionales <2026> "nuevo" de O\'Higgins' + String.fromCharCode(7);
    const [e] = hijos(leer(armarFeed({ novedades: [{ id: "x", date: "2026-12-01", title: raro, detalle: "a < b & c", published: true }] })).documentElement, "entry");
    expect(texto(e, "title")).toBe(raro.slice(0, -1));
    expect(texto(e, "summary")).toBe("a < b & c");
    expect(escaparXml(`<a href="x">&'`)).toBe("&lt;a href=&quot;x&quot;&gt;&amp;&apos;");
  });

  it("una novedad sin fecha válida o sin título no entra (el feed no puede llevar una fecha mal escrita)", () => {
    const entradas = hijos(leer(armarFeed({ novedades: [
      { id: "sin-fecha", date: "", title: "Sin fecha", published: true },
      { id: "mala", date: "2026-13-01", title: "Mes 13", published: true },
      { id: "sin-titulo", date: "2026-12-01", title: "  ", published: true },
      { id: "bien", date: "2026-12-01", title: "Bien", published: true },
    ] })).documentElement, "entry");
    expect(entradas.map((e) => texto(e, "title"))).toEqual(["Bien"]);
  });

  it("sin novedades sale igual, vacío, con la hora en que se armó", () => {
    const feed = leer(armarFeed({ novedades: [], ahora: new Date("2026-12-21T22:00:00.123Z") })).documentElement;
    expect(hijos(feed, "entry")).toHaveLength(0);
    expect(texto(feed, "updated")).toBe("2026-12-21T22:00:00Z");
  });
});

/** Firestore por REST, como en test/sitemap.test.js; guarda las opciones de cada pedido. */
function firestoreSimulado({ novedades = NOVEDADES, falla = false } = {}) {
  return vi.fn(async (url) => {
    const ruta = String(url).split("/documents/")[1] || "";
    const ok = (json) => ({ ok: true, status: 200, json: async () => json });
    const documento = (coleccion, { id, ...campos }) => ({ name: `projects/p/databases/(default)/documents/${coleccion}/${id}`, fields: camposARest(campos) });
    if (ruta.startsWith("novedades?")) {
      if (falla) return { ok: false, status: 503, json: async () => ({}) };
      return ok({ documents: novedades.map((n) => documento("novedades", n)) });
    }
    if (ruta.startsWith("convenios?")) return ok({ documents: Object.entries(NOMBRES).map(([id, nombre]) => documento("convenios", { id, nombre })) });
    return { ok: false, status: 404, json: async () => ({}) };
  });
}

describe("GET /novedades/feed.xml", () => {
  it("contesta el feed como Atom, con las novedades de Firestore leídas sin caché", async () => {
    const base = firestoreSimulado();
    vi.stubGlobal("fetch", base);
    const r = await GET();
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("application/atom+xml; charset=utf-8");
    expect(r.headers.get("cache-control")).toBe("public, max-age=0, must-revalidate");
    const feed = leer(await r.text()).documentElement;
    expect(hijos(feed, "entry")).toHaveLength(6);
    expect(hijos(feed, "entry").map((e) => hijos(e, "category")[0].getAttribute("label"))).toContain("Gastronómicos (UTHGRA)");
    // El hub lo vuelve a leer apenas se le avisa: con la caché de 60 s podía encontrar el de antes.
    const [, opciones] = base.mock.calls.find(([url]) => String(url).includes("/documents/novedades?"));
    expect(opciones.next).toEqual({ revalidate: 0 });
    // De la nota, sólo el copete y la corrección.
    const [url] = base.mock.calls.find(([u]) => String(u).includes("/documents/novedades?"));
    expect(new URL(url).searchParams.getAll("mask.fieldPaths")).toEqual(expect.arrayContaining(["nota.copete", "nota.actualizada", "title", "detalle", "url"]));
  });

  it("si Firestore no contesta, 503 y no un feed vacío", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", firestoreSimulado({ falla: true }));
    const r = await GET();
    expect(r.status).toBe(503);
    expect(r.headers.get("retry-after")).toBe("300");
    expect(await r.text()).not.toContain("<feed");
  });
});

describe("el aviso al hub de Google (WebSub)", () => {
  const cuerpoDe = (opciones) => Object.fromEntries(new URLSearchParams(opciones.body));

  it("desde el servidor manda hub.mode=publish con la dirección del feed y espera la respuesta, con tope", async () => {
    const pedir = vi.fn(async () => ({ ok: true, status: 204 }));
    expect(await avisarQueCambioElFeed({ pedir, enElNavegador: false })).toBe(true);
    expect(pedir).toHaveBeenCalledTimes(1);
    const [destino, opciones] = pedir.mock.calls[0];
    expect(destino).toBe(HUB_DE_GOOGLE);
    expect(opciones.method).toBe("POST");
    expect(cuerpoDe(opciones)).toEqual({ "hub.mode": "publish", "hub.url": "https://liquidar.ar/novedades/feed.xml" });
    expect(opciones.signal).toBeInstanceOf(AbortSignal);
    expect(opciones.mode).toBeUndefined();
  });

  it("desde el navegador va sin CORS y con keepalive: el hub no deja leer la respuesta, y la página puede recargarse", async () => {
    const pedir = vi.fn(async () => ({ ok: false, status: 0, type: "opaque" }));
    expect(await avisarQueCambioElFeed({ pedir, enElNavegador: true })).toBe(true);
    const [, opciones] = pedir.mock.calls[0];
    expect(opciones).toMatchObject({ method: "POST", mode: "no-cors", keepalive: true });
    expect(cuerpoDe(opciones)["hub.url"]).toBe(URL_DEL_FEED);
  });

  it("nunca tira error: si el hub contesta mal o no contesta, devuelve false", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await avisarQueCambioElFeed({ pedir: async () => ({ ok: false, status: 500 }), enElNavegador: false })).toBe(false);
    expect(await avisarQueCambioElFeed({ pedir: async () => { throw new Error("sin red"); }, enElNavegador: false })).toBe(false);
    expect(await avisarQueCambioElFeed({ pedir: async () => { throw new Error("sin red"); }, enElNavegador: true })).toBe(false);
  });

  it("el panel avisa después de crear, cambiar o borrar una novedad, y una sola vez al importar el historial", async () => {
    const pedidos = vi.fn(async () => ({ ok: false, status: 0, type: "opaque" }));
    vi.stubGlobal("fetch", pedidos);
    const alHub = () => pedidos.mock.calls.filter(([url]) => url === HUB_DE_GOOGLE).length;

    await crearNovedad({ date: "2026-12-21", title: "Nueva" });
    expect(alHub()).toBe(1);
    await guardarNovedad("x", { published: false });
    expect(alHub()).toBe(2);
    await borrarNovedad("x");
    expect(alHub()).toBe(3);
    expect(await importarHistorialD1()).toBe(HISTORIAL_D1.length);
    expect(alHub()).toBe(4);
    // El panel corre en el navegador: sin CORS.
    expect(pedidos.mock.calls.every(([, opciones]) => opciones.mode === "no-cors")).toBe(true);
  });

  it("si el aviso falla, la novedad se guarda igual y el panel no ve ningún error", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("sin red"); }));
    await expect(crearNovedad({ date: "2026-12-21", title: "Nueva" })).resolves.toBe("nueva");
    await expect(guardarNovedad("x", { published: true })).resolves.toBeUndefined();
  });
});

describe("dónde se anuncia el feed", () => {
  it("robots.txt lo nombra como un segundo mapa, después del sitemap", () => {
    expect(robots().sitemap).toEqual(["https://liquidar.ar/sitemap.xml", "https://liquidar.ar/novedades/feed.xml"]);
  });

  it("las páginas de novedades y las notas lo llevan en el <head>; las demás, no", () => {
    const tipos = { "application/atom+xml": [{ url: RUTA_DEL_FEED, title: TITULO_DE_NOVEDADES }] };
    expect(metadataDeNovedades.alternates.types).toEqual(tipos);
    expect(metadataDeNovedadesDeConvenio({ nombre: "Camioneros", cct: "40/89" }, "camioneros-cct-40-89").alternates.types).toEqual(tipos);
    expect(metadataDeNota({ id: "sicoss-48-fal-2026-12", titulo: "T", copete: "C", fecha: "2026-12-21" }).alternates.types).toEqual(tipos);
    expect(metadataDePagina({ title: "Acuerdos", canonical: "/acuerdos" }).alternates.types).toBeUndefined();
  });
});
