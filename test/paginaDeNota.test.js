// test/paginaDeNota.test.js
// La página de una nota (app/novedades/nota/[slug]/page.jsx), ejecutada como
// las de test/paginasDeConvenio.test.js: Firestore se simula con la forma de
// su API REST y el árbol que devuelve la página se pasa a HTML.
//
// Lo que se protege: que el HTML del servidor traiga la nota entera (es lo que
// lee Google), con cada valor de una tabla al lado del título de su columna;
// el 404 de verdad de lo que no tiene nota; y que la nota salga aunque fallen
// las dos lecturas de los recuadros.

import { describe, it, expect, vi, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import PaginaDeNota, { generateMetadata } from "../app/novedades/nota/[slug]/page.jsx";
import NovedadesGenerales from "../app/novedades/page.jsx";
import { camposARest } from "../lib/firestoreValores.js";
import { planDePublicaciones } from "../lib/cargaDePublicaciones.js";

afterEach(() => vi.unstubAllGlobals());

const manifiesto = JSON.parse(readFileSync(new URL("../docs/acuerdos/sicoss-48-2026-12/carga.json", import.meta.url), "utf8"));
const ID = "sicoss-48-fal-2026-12";
// Los documentos como los deja la API de cargas.
const DE_LA_CARGA = Object.fromEntries(planDePublicaciones({ manifiesto, convenio: null }).escritos.map((e) => [e.ruta.split("/")[1], e.campos]));
const OTRAS = {
  "fal-en-el-recibo": { date: "2026-12-15", title: "Desde diciembre el recibo muestra el FAL", url: null, tag: "release", published: true, convenioId: null },
  e8LPsYuWS9mfZolTDTGj: { date: "2026-11-26", title: "Escala de noviembre 2026: los básicos suben 1,7 %", url: "/acuerdos/camioneros-cct-40-89/escala-salarial-noviembre-2026", tag: "release", published: true, convenioId: "camioneros-cct-40-89" },
  "otra-con-nota": { date: "2026-12-18", title: "Otra novedad con nota", url: "/novedades/nota/otra-con-nota", tag: "release", published: true, convenioId: null },
  "un-borrador": { date: "2026-12-20", title: "Un borrador que no se ve", url: null, tag: "release", published: false, convenioId: null },
  "la-mas-vieja": { date: "2026-10-01", title: "La más vieja", url: null, tag: "release", published: true, convenioId: null },
};
const CONVENIOS = {
  "camioneros-cct-40-89": { nombre: "Camioneros", activo: true },
  "comercio-cct-130-75": { nombre: "Empleados de Comercio", activo: true },
  "gastronomicos-cct-389-04": { nombre: "Gastronómicos (UTHGRA)", activo: false },
};

const docRest = (coleccion, id, campos) => ({ name: `projects/p/databases/(default)/documents/${coleccion}/${id}`, fields: camposARest(campos) });

/** Un fetch que contesta como la API REST de Firestore. `falla` son las colecciones que no responden. */
function firestoreSimulado({ novedades = { ...DE_LA_CARGA, ...OTRAS }, falla = [] } = {}) {
  return vi.fn(async (url) => {
    const ruta = decodeURIComponent(String(url).split("/documents/")[1] || "");
    const ok = (json) => ({ ok: true, status: 200, json: async () => json });
    const no = (status) => ({ ok: false, status, json: async () => ({}) });
    const [coleccion, resto = ""] = ruta.split(/[/?](.*)/s);
    if (falla.includes(ruta.includes("?") ? `${coleccion}?` : coleccion)) return no(503);
    const docs = coleccion === "novedades" ? novedades : coleccion === "convenios" ? CONVENIOS : null;
    if (!docs) return no(404);
    if (ruta.startsWith(`${coleccion}?`)) return ok({ documents: Object.entries(docs).map(([id, c]) => docRest(coleccion, id, c)) });
    const id = resto.split("?")[0];
    return docs[id] ? ok(docRest(coleccion, id, docs[id])) : no(404);
  });
}

const params = (slug) => ({ params: Promise.resolve({ slug }) });
const html = async (promesa) => renderToStaticMarkup(await promesa);
const ES_404 = /NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/;
const callar = () => vi.spyOn(console, "error").mockImplementation(() => {});

describe("/novedades/nota/<id>", () => {
  it("trae la nota entera en el HTML: sección, fecha, título, copete, texto y normativa", async () => {
    vi.stubGlobal("fetch", firestoreSimulado());
    const h = await html(PaginaDeNota(params(ID)));
    expect(h).toMatch(/<span class="[^"]*rounded-full[^"]*">Todos los convenios<\/span>/);
    expect(h).not.toContain("El sitio");
    expect(h).toContain('<time dateTime="2026-12-21"');
    expect(h).toContain("21 de diciembre de 2026");
    expect(h.match(/<h1[^>]*>([^<]*)<\/h1>/)[1]).toBe("SICOSS versión 48: cómo quedan las contribuciones patronales con el FAL");
    expect(h).toContain("ARCA habilitó la versión con la que se presenta el F.931 de diciembre de 2026");
    // Los subtítulos, en orden, con un id que se puede enlazar.
    expect([...h.matchAll(/<h2 id="([^"]*)"/g)].map((m) => m[1])).toEqual([
      "cuanto-se-paga-de-fal",
      "que-pasa-con-las-demas-contribuciones",
      "las-alicuotas-desde-diciembre-de-2026",
      "empleadores-agrarios",
      "trabajadores-contratados-con-el-rifl",
      "quienes-no-pagan-fal",
      "normativa",
      "calcular-con-la-nota",
      "mas-novedades",
    ]);
    // Los porcentajes no se cortan entre el número y el signo.
    expect(h).toContain("pagan el 2,5\u00a0% y los demás empleadores del sector privado, el 1\u00a0%");
    expect(h).toContain('<a href="https://biblioteca.arca.gob.ar/dcp/LEY_C_027802_2026_02_27" target="_blank" rel="noopener noreferrer"');
    expect(h).toContain("Resolución General ARCA 5907/2026</a>");
    // Es una página para indexar.
    expect(h).not.toContain("noindex");
  });

  it("en la tabla, cada valor lleva el título de su columna: es lo que se lee al lado en el celular", async () => {
    vi.stubGlobal("fetch", firestoreSimulado());
    const h = await html(PaginaDeNota(params(ID)));
    const tabla = h.match(/<table role="table"[\s\S]*?<\/table>/)[0];
    expect(tabla).toContain('aria-labelledby="las-alicuotas-desde-diciembre-de-2026"');
    expect([...tabla.matchAll(/<th role="columnheader"[^>]*>([^<]*)</g)].map((m) => m[1])).toEqual(["Tipo de empleador", "SIPA", "Asignaciones familiares", "Fondo Nacional de Empleo", "INSSJP", "FAL", "Total"]);
    const filas = [...tabla.matchAll(/<tr role="row"[^>]*>([\s\S]*?)<\/tr>/g)].slice(1).map((m) => m[1]);
    expect(filas).toHaveLength(4);
    const celdas = [...filas[0].matchAll(/<td role="cell" data-rotulo="([^"]*)"[^>]*>([^<]*)</g)].map((m) => [m[1], m[2]]);
    expect(filas[0]).toContain(">MiPyME y entidades sin fines de lucro</th>");
    expect(celdas).toEqual([
      ["SIPA", "9,27\u00a0%"],
      ["Asignaciones familiares", "4,05\u00a0%"],
      ["Fondo Nacional de Empleo", "0,81\u00a0%"],
      ["INSSJP", "1,37\u00a0%"],
      ["FAL", "2,50\u00a0%"],
      ["Total", "18,00\u00a0%"],
    ]);
    // La columna del FAL va marcada y el total, en negrita.
    expect(filas[0]).toMatch(/data-rotulo="FAL" class="[^"]*md:bg-hoja/);
    expect(filas[0]).toMatch(/data-rotulo="Total" class="[^"]*font-bold/);
    expect(filas[0]).not.toMatch(/data-rotulo="SIPA" class="[^"]*(md:bg-hoja|font-bold)/);
    expect(h).toContain("Fuente: anexo de la Resolución General ARCA 5907/2026.");
  });

  it("la tabla del agro es de nombre y valor, con el total en negrita", async () => {
    vi.stubGlobal("fetch", firestoreSimulado());
    const h = await html(PaginaDeNota(params(ID)));
    const tabla = h.match(/<table aria-labelledby="empleadores-agrarios"[\s\S]*?<\/table>/)[0];
    const filas = [...tabla.matchAll(/<th scope="row"[^>]*>([^<]*)<\/th><td class="([^"]*)">([^<]*)</g)].map((m) => [m[1], m[3], /font-bold/.test(m[2])]);
    expect(filas).toEqual([
      ["SIPA", "9,1917\u00a0%", false],
      ["Asignaciones familiares", "4,0113\u00a0%", false],
      ["INSSJP", "1,3570\u00a0%", false],
      ["FAL", "2,50\u00a0%", false],
      ["Total", "17,06\u00a0%", true],
    ]);
  });

  it("al costado: las calculadoras de la nota que están publicadas, la primera como botón lleno", async () => {
    vi.stubGlobal("fetch", firestoreSimulado());
    const h = await html(PaginaDeNota(params(ID)));
    expect(h).toContain("Calculá con estas alícuotas");
    const botones = [...h.matchAll(/<a class="([^"]*)" href="\/calcular\/([^"]*)">([^<]*)</g)].map((m) => [m[2], m[3], /bg-principal/.test(m[1])]);
    // Gastronómicos está en la nota, pero en este Firestore no tiene la calculadora activa.
    expect(botones).toEqual([
      ["comercio-cct-130-75", "Empleados de Comercio", true],
      ["camioneros-cct-40-89", "Camioneros", false],
    ]);
  });

  it("al costado: las tres novedades más nuevas que no son ésta, cada una a su nota o a su tarjeta", async () => {
    vi.stubGlobal("fetch", firestoreSimulado());
    const h = await html(PaginaDeNota(params(ID)));
    const mas = h.slice(h.indexOf('id="mas-novedades"'));
    expect([...mas.matchAll(/<a class="[^"]*" href="([^"]*)">([^<]*)</g)].map((m) => [m[1], m[2]])).toEqual([
      ["/novedades#novedad-sicoss-48-fal-agro-2026-12", "Las contribuciones del agro con el FAL"],
      ["/novedades/nota/otra-con-nota", "Otra novedad con nota"],
      ["/novedades#novedad-fal-en-el-recibo", "Desde diciembre el recibo muestra el FAL"],
    ]);
    expect(mas).not.toContain("Un borrador que no se ve");
    expect(mas).toContain("18 dic 2026");
  });

  it("le dice a Google qué es: las migas y el artículo, con su fecha", async () => {
    vi.stubGlobal("fetch", firestoreSimulado());
    const h = await html(PaginaDeNota(params(ID)));
    const datos = [...h.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
    expect(datos.map((d) => d["@type"])).toEqual(["BreadcrumbList", "NewsArticle"]);
    expect(datos[0].itemListElement.map((i) => [i.name, i.item])).toEqual([
      ["Inicio", "https://liquidar.ar/"],
      ["Novedades", "https://liquidar.ar/novedades"],
      ["SICOSS versión 48: cómo quedan las contribuciones patronales con el FAL", `https://liquidar.ar/novedades/nota/${ID}`],
    ]);
    expect(datos[1]).toMatchObject({
      headline: "SICOSS versión 48: cómo quedan las contribuciones patronales con el FAL",
      url: `https://liquidar.ar/novedades/nota/${ID}`,
      datePublished: "2026-12-21T00:00:00-03:00",
      dateModified: "2026-12-21T00:00:00-03:00",
    });
  });

  it("el título de la pestaña, la descripción y la dirección propia", async () => {
    vi.stubGlobal("fetch", firestoreSimulado());
    const meta = await generateMetadata(params(ID));
    // Sin " — LiquidAR" atrás: Google ya pone el nombre del sitio (21/12/2026).
    expect(meta.title).toEqual({ absolute: "SICOSS versión 48: cómo quedan las contribuciones patronales con el FAL" });
    expect(meta.description).toBe(manifiesto.novedades[ID].nota.copete);
    expect(meta.alternates.canonical).toBe(`/novedades/nota/${ID}`);
    expect(meta.openGraph).toMatchObject({ type: "article", url: `/novedades/nota/${ID}`, publishedTime: "2026-12-21T00:00:00-03:00" });
    expect(meta.openGraph.modifiedTime).toBeUndefined();
  });

  it("una novedad sin nota, un borrador, una que no existe o una dirección mal escrita: 404 de verdad", async () => {
    vi.stubGlobal("fetch", firestoreSimulado({ novedades: { ...DE_LA_CARGA, ...OTRAS, "nota-en-borrador": { ...DE_LA_CARGA[ID], published: false } } }));
    await expect(PaginaDeNota(params("sicoss-48-fal-agro-2026-12"))).rejects.toThrow(ES_404);
    await expect(PaginaDeNota(params("nota-en-borrador"))).rejects.toThrow(ES_404);
    await expect(PaginaDeNota(params("no-existe"))).rejects.toThrow(ES_404);
    await expect(PaginaDeNota(params(".."))).rejects.toThrow(ES_404);
    await expect(PaginaDeNota(params("e8LPsYuWS9mfZolTDTGj"))).rejects.toThrow(ES_404);
    expect(await generateMetadata(params("no-existe"))).toEqual({ title: "Novedades" });
  });

  it("una dirección mal escrita no llega a Firestore", async () => {
    const fetch = firestoreSimulado();
    vi.stubGlobal("fetch", fetch);
    await expect(PaginaDeNota(params("../convenios/x"))).rejects.toThrow(ES_404);
    expect(fetch.mock.calls.map(([url]) => String(url)).filter((u) => u.includes("/documents/novedades/"))).toEqual([]);
  });

  it("si no se pueden leer las listas, la nota sale igual, sin los recuadros", async () => {
    vi.stubGlobal("fetch", firestoreSimulado({ falla: ["novedades?", "convenios?"] }));
    const silencio = callar();
    const h = await html(PaginaDeNota(params(ID)));
    expect(h).toContain("Quiénes no pagan FAL");
    expect(h).not.toContain("<aside");
    expect(h).not.toContain("Más novedades");
    expect(h).not.toContain("Calculá con estas alícuotas");
    silencio.mockRestore();
  });

  it("si Firestore no responde, ofrece recargar y no se indexa", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("sin red"); }));
    const silencio = callar();
    const h = await html(PaginaDeNota(params(ID)));
    expect(h).toContain("No pudimos traer la nota");
    expect(h).toContain("noindex");
    expect(h).toContain(`href="/novedades/nota/${ID}"`);
    expect(await generateMetadata(params(ID))).toEqual({ title: "Novedades" });
    silencio.mockRestore();
  });

  it("la nota de un convenio lleva su nombre en vez de \"Todos los convenios\"", async () => {
    const deCamioneros = { ...DE_LA_CARGA[ID], convenioId: "camioneros-cct-40-89" };
    vi.stubGlobal("fetch", firestoreSimulado({ novedades: { [ID]: deCamioneros } }));
    const h = await html(PaginaDeNota(params(ID)));
    expect(h).toMatch(/<span class="[^"]*rounded-full[^"]*">Camioneros<\/span>/);
    expect(h).not.toContain("Todos los convenios");
  });

  it("si la nota es de un convenio y no se pudo leer su nombre, va sin chip: no con el de todos", async () => {
    const deCamioneros = { ...DE_LA_CARGA[ID], convenioId: "camioneros-cct-40-89" };
    vi.stubGlobal("fetch", firestoreSimulado({ novedades: { [ID]: deCamioneros }, falla: ["convenios?"] }));
    const silencio = callar();
    const h = await html(PaginaDeNota(params(ID)));
    expect(h).toContain("Quiénes no pagan FAL");
    expect(h).toContain('<time dateTime="2026-12-21"');
    expect(h).not.toContain("Todos los convenios");
    expect(h).not.toContain(">Camioneros</span>");
    silencio.mockRestore();
  });
});

// Lo que se midió en el navegador el 21/12/2026, a 390, 640, 768, 1024, 1280
// y 1440 px (docs/diseno.md, "La nota de una novedad"). Acá queda escrito
// para que un cambio de clases no lo deshaga sin que nadie lo vea.
describe("la forma de la página", () => {
  const clases = (texto) => texto.split(/\s+/);
  let h;
  const pagina = async () => {
    vi.stubGlobal("fetch", firestoreSimulado());
    h = await html(PaginaDeNota(params(ID)));
  };

  it("el texto va en una columna de 760 px y los recuadros pasan al costado recién a los 1280", async () => {
    await pagina();
    expect(h).toContain('<article class="max-w-[760px]">');
    const grilla = clases(/<div class="(grid [^"]*)"><article/.exec(h)[1]);
    expect(grilla).toContain("xl:grid-cols-[minmax(0,760px)_minmax(0,1fr)]");
    // A 1024 px el costado quedaba de 128: antes de los 1280 no hay dos columnas.
    expect(grilla.filter((c) => /^(sm|md|lg):/.test(c))).toEqual([]);
    // Abajo del texto, los recuadros no pasan del ancho de la columna.
    expect(clases(/<aside class="([^"]*)"/.exec(h)[1])).toEqual(expect.arrayContaining(["max-w-[760px]", "xl:max-w-none"]));
  });

  it("la tabla con columnas es una tabla desde los 768 px; antes, cada fila es un bloque con el título de cada valor al lado", async () => {
    await pagina();
    // A 640 px la de siete columnas se salía 15 px del recuadro: el cambio no es en `sm:`.
    const tabla = /<table role="table"[\s\S]*?<\/table>/.exec(h)[0];
    expect(tabla).not.toMatch(/[\s"]sm:/);
    expect(clases(/<table role="table"[^>]*class="([^"]*)"/.exec(tabla)[1])).toEqual(expect.arrayContaining(["block", "md:table"]));
    // Los títulos de arriba no se ven en el celular: va cada uno al lado de su valor.
    expect(tabla).toContain('<thead role="rowgroup" class="hidden md:table-header-group">');
    const celda = clases(/<td role="cell" data-rotulo="SIPA" class="([^"]*)"/.exec(tabla)[1]);
    expect(celda).toEqual(expect.arrayContaining(["flex", "justify-between", "before:content-[attr(data-rotulo)]", "md:table-cell", "md:before:content-none"]));
    // Si algún día no entrara, se desliza adentro de su recuadro: la página no se ensancha.
    expect(h).toMatch(/<div class="overflow-x-auto"><table role="table"/);
  });

  it("las celdas dicen qué son aunque en el celular no se dibujen como tabla", async () => {
    await pagina();
    const tabla = /<table role="table"[\s\S]*?<\/table>/.exec(h)[0];
    expect(tabla.match(/<tr role="row"/g)).toHaveLength(5);
    expect(tabla.match(/<th role="columnheader" scope="col"/g)).toHaveLength(7);
    expect(tabla.match(/<th role="rowheader" scope="row"/g)).toHaveLength(4);
    expect(tabla.match(/<td role="cell"/g)).toHaveLength(24);
  });

  it("todo lo que se toca mide 44 px o más", async () => {
    await pagina();
    // Los links de la normativa: un renglón de 26 px más 9 de cada lado, y separados para que las zonas no se pisen.
    const normas = [...h.matchAll(/<a href="https:[^"]*" target="_blank" rel="noopener noreferrer" class="([^"]*)"/g)].map((m) => clases(m[1]));
    expect(normas).toHaveLength(3);
    for (const c of normas) expect(c).toEqual(expect.arrayContaining(["relative", "inline-block", "after:absolute", "after:-inset-y-[9px]"]));
    expect(h).toMatch(/<ul class="[^"]*space-y-\[18px\][^"]*"><li><a href="https:/);
    // En "Más novedades" se toca el renglón entero.
    const mas = h.slice(h.indexOf('id="mas-novedades"'));
    const renglones = [...mas.matchAll(/<li class="([^"]*)"><time[^>]*>[^<]*<\/time><a class="([^"]*)"/g)];
    expect(renglones).toHaveLength(3);
    for (const [, li, a] of renglones) {
      expect(clases(li)).toContain("relative");
      expect(clases(a)).toEqual(expect.arrayContaining(["after:absolute", "after:inset-0"]));
    }
    // Y los botones a las calculadoras son las píldoras del sitio.
    for (const [, c] of h.matchAll(/<a class="([^"]*)" href="\/calcular\//g)) expect(clases(c)).toEqual(expect.arrayContaining(["min-h-11", "rounded-full"]));
  });

  it("cada link muestra el foco del sitio", async () => {
    await pagina();
    const links = [...h.matchAll(/<a [^>]*class="([^"]*)"/g)].map((m) => clases(m[1]));
    expect(links.length).toBeGreaterThanOrEqual(8);
    for (const c of links) expect(c).toEqual(expect.arrayContaining(["focus-visible:outline-[3px]", "focus-visible:outline-principal"]));
  });

  it("al llegar a una parte de la nota por su dirección (#…), el subtítulo no queda debajo de la barra de arriba", async () => {
    await pagina();
    const subtitulos = [...h.matchAll(/<h2 id="[^"]*" class="([^"]*)"/g)].map((m) => clases(m[1])).filter((c) => c.includes("text-[22px]"));
    expect(subtitulos).toHaveLength(7);
    for (const c of subtitulos) expect(c).toContain("scroll-mt-[calc(var(--h-header)+1rem)]");
  });

  it("la fecha es una sola, la de la nota: no hay un \"Actualizada el…\" a la vista", async () => {
    // El día de una corrección va sólo donde lo leen los buscadores (JSON-LD, og y el mapa del sitio).
    const corregida = structuredClone(DE_LA_CARGA[ID]);
    corregida.nota.actualizada = "2026-12-28";
    vi.stubGlobal("fetch", firestoreSimulado({ novedades: { [ID]: corregida } }));
    const pag = await html(PaginaDeNota(params(ID)));
    const sinDatos = pag.replace(/<script type="application\/ld\+json">.*?<\/script>/g, "");
    expect(sinDatos).not.toMatch(/[Aa]ctualizad/);
    expect(sinDatos).not.toContain("28 de diciembre");
    expect(pag).toContain('"dateModified":"2026-12-28T00:00:00-03:00"');
    expect((await generateMetadata(params(ID))).openGraph.modifiedTime).toBe("2026-12-28T00:00:00-03:00");
  });
});

describe("la tarjeta de una novedad con nota, en /novedades", () => {
  it("lleva el botón \"Leer la nota\", a su página", async () => {
    vi.stubGlobal("fetch", firestoreSimulado());
    const h = await html(NovedadesGenerales());
    expect(h).toMatch(new RegExp(`<a href="/novedades/nota/${ID}" aria-describedby="novedad-${ID}" class="[^"]*">Leer la nota</a>`));
    // El texto de la nota no viaja en la lista: sólo el de la tarjeta.
    expect(h).not.toContain("Quiénes no pagan FAL");
    expect(h).toContain("Salió la versión 48 de SICOSS, que calcula el FAL");
  });
});
