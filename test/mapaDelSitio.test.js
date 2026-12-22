// test/mapaDelSitio.test.js
// Qué URLs lista el sitemap y con qué fecha. Antes todas decían "ahora".
// Desde el 27/11/2026: una página de novedades entra sólo si tiene alguna
// publicada, una fecha futura se cambia por el primer día del mes (no por
// "ahora", que se movía en cada pedido) y la página de un acuerdo que pasó a
// mostrar su escala lleva la fecha de ese cambio.
// Desde el 21/12/2026: cada nota publicada (lib/notas.js) tiene su página en
// el mapa. El dueño pidió las notas "para que aparezca en Google cuando la
// gente lo busque", y el mapa es por donde Google se entera de que existen.
// Desde el 21/12/2026 la página de cada convenio muestra la escala que rige:
// lleva la fecha de ese cambio y, después, el primer día de cada mes nuevo.
// Desde el 22/12/2026 la página de novedades de un convenio muestra también
// las generales (lo pidió el dueño): su fecha es la de la más nueva que
// muestra, y por lo menos la de ese día; sigue entrando sólo si el convenio
// tiene alguna propia. Y la fecha de una lista de novedades ya no retrocede
// ni se pierde por una fechada por adelantado o mal escrita.

import { describe, it, expect } from "vitest";
import { armarMapaDelSitio, ESCALAS_EN_LA_PAGINA_DESDE, ESCALA_VIGENTE_DESDE, GENERALES_EN_CADA_CONVENIO_DESDE } from "../lib/mapaDelSitio.js";

const convenios = [
  { id: "comercio-cct-130-75", activo: true, ultimo_periodo: "2026-09" },
  { id: "camioneros-cct-40-89", activo: true, ultimo_periodo: "2026-09" },
  { id: "uocra-cct-76-75", activo: false },
  { id: "vacio-cct-1-1", activo: false },
];
const acuerdos = [
  { id: "a1", convenioId: "camioneros-cct-40-89", fecha: "2026-08-03", titulo: "Escala salarial agosto 2026", published: true, creadoEl: "2026-10-10T20:00:00.000Z" },
  { id: "a2", convenioId: "camioneros-cct-40-89", fecha: "2026-09-01", titulo: "Escala salarial septiembre 2026", published: true, creadoEl: "2026-10-10T20:05:00.000Z", actualizadoEl: "2026-10-11T09:00:00.000Z" },
  { id: "a3", convenioId: "camioneros-cct-40-89", fecha: "2026-09-15", titulo: "Borrador", published: false },
  { id: "a4", convenioId: "uocra-cct-76-75", fecha: "2026-07-01", titulo: "Escala UOCRA julio 2026", published: true },
];
const novedades = [
  { id: "n1", date: "2026-09-13", published: true },
  { id: "n2", date: "2026-09-20", convenioId: "comercio-cct-130-75", published: true },
];

describe("armarMapaDelSitio", () => {
  const mapa = armarMapaDelSitio({ convenios, acuerdos, novedades });
  const urls = mapa.map((e) => e.url);
  const de = (ruta) => mapa.find((e) => e.url === `https://liquidar.ar${ruta}`);

  it("lista las fijas, las páginas de cada convenio activo y una por acuerdo publicado, en orden", () => {
    expect(urls).toEqual([
      "https://liquidar.ar",
      "https://liquidar.ar/novedades",
      "https://liquidar.ar/acuerdos",
      "https://liquidar.ar/calcular/camioneros-cct-40-89",
      "https://liquidar.ar/acuerdos/camioneros-cct-40-89",
      "https://liquidar.ar/acuerdos/camioneros-cct-40-89/escala-salarial-septiembre-2026",
      "https://liquidar.ar/acuerdos/camioneros-cct-40-89/escala-salarial-agosto-2026",
      "https://liquidar.ar/calcular/comercio-cct-130-75",
      "https://liquidar.ar/acuerdos/comercio-cct-130-75",
      "https://liquidar.ar/novedades/comercio-cct-130-75",
      "https://liquidar.ar/acuerdos/uocra-cct-76-75",
      "https://liquidar.ar/acuerdos/uocra-cct-76-75/escala-uocra-julio-2026",
    ]);
  });

  it("un convenio inactivo entra sólo si tiene acuerdos, y sin calculadora ni novedades", () => {
    expect(urls.some((u) => u.includes("vacio"))).toBe(false);
    expect(urls.some((u) => u.includes("/calcular/uocra"))).toBe(false);
    expect(urls.some((u) => u.includes("/novedades/uocra"))).toBe(false);
  });

  it("las fechas de cambio son reales", () => {
    expect(de("/calcular/camioneros-cct-40-89").lastModified).toEqual(new Date("2026-09-01T00:00:00Z"));
    expect(de("/acuerdos/camioneros-cct-40-89/escala-salarial-agosto-2026").lastModified).toEqual(new Date("2026-10-10T20:00:00.000Z"));
    // Editado después de creado: manda la edición.
    expect(de("/acuerdos/camioneros-cct-40-89/escala-salarial-septiembre-2026").lastModified).toEqual(new Date("2026-10-11T09:00:00.000Z"));
    // Sin creadoEl: la fecha del acuerdo.
    expect(de("/acuerdos/uocra-cct-76-75/escala-uocra-julio-2026").lastModified).toEqual(new Date("2026-07-01T00:00:00Z"));
    // La lista del convenio y la general toman la más nueva.
    expect(de("/acuerdos/camioneros-cct-40-89").lastModified).toEqual(new Date("2026-10-11T09:00:00.000Z"));
    expect(de("/acuerdos").lastModified).toEqual(new Date("2026-10-11T09:00:00.000Z"));
    expect(de("").lastModified).toEqual(new Date("2026-10-11T09:00:00.000Z"));
    // Novedades: en la general, la más nueva de todas. La de un convenio
    // llevaba la más nueva de las suyas (20/9) hasta el 22/12/2026: desde ese
    // día muestra también las generales (acá n1) y lleva por lo menos esa
    // fecha, que es cuando cambió.
    expect(de("/novedades/comercio-cct-130-75").lastModified).toEqual(new Date(`${GENERALES_EN_CADA_CONVENIO_DESDE}T00:00:00Z`));
    expect(de("/novedades").lastModified).toEqual(new Date("2026-09-20T00:00:00Z"));
  });

  it("una página de novedades entra sólo si tiene alguna publicada; la de un convenio, sólo si tiene alguna propia", () => {
    // Camioneros no tiene ninguna propia: su página muestra sólo las
    // generales (acá, n1), lleva noindex y no va al mapa. Sería un recorte
    // de /novedades.
    expect(de("/novedades/camioneros-cct-40-89")).toBeUndefined();
    const sinPublicar = armarMapaDelSitio({ convenios, acuerdos, novedades: novedades.map((n) => ({ ...n, published: false })) });
    expect(sinPublicar.some((e) => e.url.includes("/novedades"))).toBe(false);
    // Con una sola novedad de un convenio entran su página y la general.
    const una = armarMapaDelSitio({ convenios, acuerdos, novedades: [{ id: "n9", date: "2026-11-26", convenioId: "camioneros-cct-40-89", published: true }] });
    expect(una.filter((e) => e.url.includes("/novedades")).map((e) => e.url)).toEqual([
      "https://liquidar.ar/novedades",
      "https://liquidar.ar/novedades/camioneros-cct-40-89",
    ]);
  });

  it("la página de novedades de un convenio lleva la fecha de la más nueva que muestra, sea suya o general", () => {
    // Fechas de 2027, posteriores al día en que las generales entraron a la página.
    const hoy = new Date("2027-03-01T12:00:00Z");
    const propia = { id: "p1", date: "2027-01-10", convenioId: "comercio-cct-130-75", published: true };
    const pagina = (lista) => armarMapaDelSitio({ convenios, acuerdos, novedades: lista, hoy }).find((e) => e.url === "https://liquidar.ar/novedades/comercio-cct-130-75");
    // Una general más nueva que la del convenio mueve la fecha de su página.
    expect(pagina([propia, { id: "g1", date: "2027-01-15", published: true }]).lastModified).toEqual(new Date("2027-01-15T00:00:00Z"));
    // Una general más vieja, un borrador y una de otro convenio no la mueven.
    const queNoMueven = [
      { id: "g2", date: "2027-01-05", published: true },
      { id: "g3", date: "2027-02-01", published: false },
      { id: "c1", date: "2027-02-02", convenioId: "camioneros-cct-40-89", published: true },
    ];
    expect(pagina([propia, ...queNoMueven]).lastModified).toEqual(new Date("2027-01-10T00:00:00Z"));
  });

  it("la página de novedades de un convenio que muestra generales lleva por lo menos el día en que empezó a mostrarlas", () => {
    // La fecha de las novedades no se movió ese día: sin esto Google no
    // tendría por qué volver a leer una página que ya había leído.
    const desde = new Date(`${GENERALES_EN_CADA_CONVENIO_DESDE}T00:00:00Z`);
    const hoy = new Date("2026-12-23T12:00:00Z");
    const pagina = (lista) => armarMapaDelSitio({ convenios, acuerdos, novedades: lista, hoy }).find((e) => e.url === "https://liquidar.ar/novedades/comercio-cct-130-75");
    // n2 (Comercio) es del 20/9 y n1 (general), del 13/9: las dos, de antes.
    expect(pagina(novedades).lastModified).toEqual(desde);
    // Sin ninguna general publicada la página no cambió: lleva la fecha de la suya.
    expect(pagina([novedades[1]]).lastModified).toEqual(new Date("2026-09-20T00:00:00Z"));
    expect(pagina([novedades[1], { ...novedades[0], published: false }]).lastModified).toEqual(new Date("2026-09-20T00:00:00Z"));
    // /novedades ya las mostraba: no lleva esa fecha.
    expect(de("/novedades").lastModified).toEqual(new Date("2026-09-20T00:00:00Z"));
  });

  it("una novedad fechada por adelantado o con la fecha mal escrita no hace retroceder ni deja sin fecha a las páginas de novedades", () => {
    // Antes se miraba sólo la primera de la lista. Una de febrero cargada en
    // enero valía el primer día de enero, más vieja que la del 21; y una con
    // la fecha mal escrita, que queda primera en el orden de texto, no valía nada.
    const hoy = new Date("2027-01-28T12:00:00Z");
    const lista = [
      { id: "p1", date: "2027-01-10", convenioId: "comercio-cct-130-75", published: true },
      { id: "g1", date: "2027-01-21", published: true },
    ];
    const fechas = (extra) => {
      const m = armarMapaDelSitio({ convenios, acuerdos: [], novedades: [...lista, ...extra], hoy });
      return ["", "/novedades", "/novedades/comercio-cct-130-75"].map((ruta) => m.find((e) => e.url === `https://liquidar.ar${ruta}`).lastModified);
    };
    const del21 = new Date("2027-01-21T00:00:00Z");
    expect(fechas([])).toEqual([del21, del21, del21]);
    expect(fechas([{ id: "g2", date: "2027-02-10", published: true }])).toEqual([del21, del21, del21]);
    expect(fechas([{ id: "g3", date: "22/12/2026", published: true }])).toEqual([del21, del21, del21]);
    // Y si la adelantada es la única del mes, vale el primer día del mes, como una escala.
    const sola = armarMapaDelSitio({ convenios, acuerdos: [], novedades: [{ id: "g4", date: "2027-02-10", published: true }], hoy });
    expect(sola.find((e) => e.url === "https://liquidar.ar/novedades").lastModified).toEqual(new Date("2027-01-01T00:00:00Z"));
  });

  it("ninguna fecha de cambio pasa de hoy ni se mueve de un pedido al otro: una escala publicada por adelantado lleva el primer día del mes", () => {
    const hoy = new Date("2026-10-22T12:00:00Z");
    const adelantado = [
      { id: "comercio-cct-130-75", activo: true, ultimo_periodo: "2026-11" },
      { id: "camioneros-cct-40-89", activo: true, ultimo_periodo: "2026-09" },
    ];
    const futuro = armarMapaDelSitio({ convenios: adelantado, acuerdos, novedades, hoy });
    const en = (ruta) => futuro.find((e) => e.url === `https://liquidar.ar${ruta}`);
    expect(en("/calcular/comercio-cct-130-75").lastModified).toEqual(new Date("2026-10-01T00:00:00Z"));
    expect(en("/calcular/camioneros-cct-40-89").lastModified).toEqual(new Date("2026-09-01T00:00:00Z"));
    expect(futuro.every((e) => !e.lastModified || e.lastModified <= hoy)).toBe(true);
    // Un segundo después, la misma fecha: hasta el 27/11/2026 salía "ahora" y cambiaba en cada lectura.
    const despues = armarMapaDelSitio({ convenios: adelantado, acuerdos, novedades, hoy: new Date(hoy.getTime() + 1000) });
    expect(despues.find((e) => e.url.endsWith("/calcular/comercio-cct-130-75")).lastModified).toEqual(en("/calcular/comercio-cct-130-75").lastModified);
    // Cuando llega el mes de la escala, la fecha es la suya.
    const enNoviembre = armarMapaDelSitio({ convenios: adelantado, acuerdos, novedades, hoy: new Date("2026-11-03T12:00:00Z") });
    expect(enNoviembre.find((e) => e.url.endsWith("/calcular/comercio-cct-130-75")).lastModified).toEqual(new Date("2026-11-01T00:00:00Z"));
  });

  it("la página de un acuerdo que muestra su escala, o lleva a la que la muestra, tiene por lo menos la fecha de ese cambio", () => {
    const desde = new Date(`${ESCALAS_EN_LA_PAGINA_DESDE}T00:00:00Z`);
    const conTipo = [
      { id: "e9", convenioId: "camioneros-cct-40-89", fecha: "2026-09-01", titulo: "Escala salarial septiembre 2026", tipo: "escala", vigencia: "septiembre 2026", published: true, creadoEl: "2026-10-10T20:05:00.000Z" },
      { id: "e8", convenioId: "camioneros-cct-40-89", fecha: "2026-08-01", titulo: "Escala salarial agosto 2026", tipo: "escala", vigencia: "agosto 2026", published: true, creadoEl: "2026-10-10T20:00:00.000Z" },
      { id: "ac", convenioId: "camioneros-cct-40-89", fecha: "2026-09-18", titulo: "Acuerdo de septiembre", tipo: "acuerdo", vigencia: "septiembre 2026 a febrero 2027", published: true, creadoEl: "2026-10-29T22:00:00.000Z" },
      { id: "ho", convenioId: "camioneros-cct-40-89", fecha: "2026-10-06", titulo: "Homologación", tipo: "homologacion", published: true, creadoEl: "2026-10-29T22:10:00.000Z" },
      { id: "nu", convenioId: "camioneros-cct-40-89", fecha: "2026-11-01", titulo: "Escala salarial noviembre 2026", tipo: "escala", vigencia: "noviembre 2026", published: true, creadoEl: "2026-12-02T10:00:00.000Z" },
    ];
    const hoy = new Date("2026-12-05T12:00:00Z");
    const m = armarMapaDelSitio({ convenios, acuerdos: conTipo, novedades, hoy, periodosCargados: { "camioneros-cct-40-89": ["2026-09", "2026-11"] } });
    const en = (slug) => m.find((e) => e.url.endsWith(`/acuerdos/camioneros-cct-40-89/${slug}`)).lastModified;
    // Septiembre está cargado: la página muestra la tabla.
    expect(en("escala-salarial-septiembre-2026")).toEqual(desde);
    // El acuerdo no muestra tablas, pero lleva a las escalas de septiembre y noviembre.
    expect(en("acuerdo-de-septiembre")).toEqual(desde);
    // Agosto no está en la base y la homologación no fija importes: quedan con su fecha.
    expect(en("escala-salarial-agosto-2026")).toEqual(new Date("2026-10-10T20:00:00.000Z"));
    expect(en("homologacion")).toEqual(new Date("2026-10-29T22:10:00.000Z"));
    // Un acuerdo cargado después de ese día lleva su propia fecha, que es más nueva.
    expect(en("escala-salarial-noviembre-2026")).toEqual(new Date("2026-12-02T10:00:00.000Z"));
    // Sin saber qué meses están cargados, nadie lleva la fecha del cambio.
    const sinMeses = armarMapaDelSitio({ convenios, acuerdos: conTipo, novedades, hoy });
    expect(sinMeses.find((e) => e.url.endsWith("/escala-salarial-septiembre-2026")).lastModified).toEqual(new Date("2026-10-10T20:05:00.000Z"));
  });

  it("prioridades entre 0 y 1 y URLs absolutas", () => {
    for (const e of mapa) {
      expect(e.url).toMatch(/^https:\/\/liquidar\.ar/);
      expect(e.priority).toBeGreaterThanOrEqual(0);
      expect(e.priority).toBeLessThanOrEqual(1);
    }
  });

  it("sin datos salen las fijas igual", () => {
    expect(armarMapaDelSitio({}).map((e) => e.url)).toEqual(["https://liquidar.ar", "https://liquidar.ar/acuerdos"]);
    expect(armarMapaDelSitio({}).every((e) => !("lastModified" in e))).toBe(true);
  });
});

describe("las notas en el mapa", () => {
  const conNotas = [
    { id: "sicoss-48-fal-2026-12", date: "2026-12-21", published: true, nota: { copete: "Un copete." } },
    { id: "corregida-2026-11", date: "2026-11-03", convenioId: "comercio-cct-130-75", published: true, nota: { copete: "Otro copete.", actualizada: "2026-11-20" } },
    { id: "sin-nota-2026-12", date: "2026-12-15", published: true },
    { id: "borrador-2026-12", date: "2026-12-22", published: false, nota: { copete: "Todavía no salió." } },
    // Cargada a mano en el panel: su id no sirve de dirección, así que no tiene página.
    { id: "e8LPsYuWS9mfZolTDTGj", date: "2026-12-01", published: true, nota: { copete: "Un copete." } },
    { id: "sin-fecha-2026-12", date: "diciembre", published: true, nota: { copete: "Un copete." } },
    { id: "copete-vacio-2026-12", date: "2026-12-02", published: true, nota: { copete: " " } },
  ];
  const hoy = new Date("2026-12-23T12:00:00Z");
  const mapa = armarMapaDelSitio({ convenios, acuerdos, novedades: conNotas, hoy });
  const deNotas = mapa.filter((e) => e.url.includes("/novedades/nota/"));

  it("cada nota publicada tiene su página, detrás de /novedades y de la más nueva a la más vieja", () => {
    expect(deNotas.map((e) => e.url)).toEqual([
      "https://liquidar.ar/novedades/nota/sicoss-48-fal-2026-12",
      "https://liquidar.ar/novedades/nota/corregida-2026-11",
    ]);
    const urls = mapa.map((e) => e.url);
    expect(urls.slice(0, 4)).toEqual(["https://liquidar.ar", "https://liquidar.ar/novedades", deNotas[0].url, deNotas[1].url]);
    expect(urls[4]).toBe("https://liquidar.ar/acuerdos");
  });

  it("lleva el día en que salió o, si se corrigió, el de la corrección", () => {
    expect(deNotas[0].lastModified).toEqual(new Date("2026-12-21T00:00:00Z"));
    expect(deNotas[1].lastModified).toEqual(new Date("2026-11-20T00:00:00Z"));
    // Una corrección mal escrita no cuenta: queda el día en que salió.
    const mal = armarMapaDelSitio({ novedades: [{ ...conNotas[0], nota: { copete: "Un copete.", actualizada: "ayer" } }], hoy });
    expect(mal.find((e) => e.url.includes("/novedades/nota/")).lastModified).toEqual(new Date("2026-12-21T00:00:00Z"));
  });

  it("una nota no cambia todas las semanas, y pesa más que la lista de novedades", () => {
    for (const e of deNotas) {
      expect(e.changeFrequency).toBe("yearly");
      expect(e.priority).toBe(0.7);
    }
    expect(mapa.find((e) => e.url === "https://liquidar.ar/novedades").priority).toBeLessThan(0.7);
  });

  it("no suma página lo que no la tiene: una novedad sin nota, un borrador, un id que no es una dirección, una sin fecha", () => {
    const urls = mapa.map((e) => e.url).join("\n");
    for (const id of ["sin-nota-2026-12", "borrador-2026-12", "e8LPsYuWS9mfZolTDTGj", "sin-fecha-2026-12", "copete-vacio-2026-12"]) expect(urls).not.toContain(id);
  });

  it("una nota fechada por adelantado no lleva una fecha de cambio futura", () => {
    const antes = armarMapaDelSitio({ novedades: conNotas, hoy: new Date("2026-12-10T12:00:00Z") });
    const nota = antes.find((e) => e.url.endsWith("/novedades/nota/sicoss-48-fal-2026-12"));
    expect(nota.lastModified).toEqual(new Date("2026-12-01T00:00:00Z"));
  });
});

describe("la escala que rige, en la página del convenio (21/12/2026)", () => {
  const desde = new Date(`${ESCALA_VIGENTE_DESDE}T00:00:00Z`);
  const meses = { "camioneros-cct-40-89": ["2026-10", "2026-11", "2026-12"] };
  const armar = (hoy, periodosCargados = meses, conv = convenios) => armarMapaDelSitio({ convenios: conv, acuerdos, novedades, hoy: new Date(hoy), periodosCargados });
  const en = (mapa, ruta) => mapa.find((e) => e.url === `https://liquidar.ar${ruta}`);

  it("la página del convenio y su calculadora llevan por lo menos el día del cambio; la del convenio pesa como la calculadora", () => {
    const m = armar("2026-12-22T12:00:00Z");
    expect(en(m, "/acuerdos/camioneros-cct-40-89").lastModified).toEqual(desde);
    expect(en(m, "/calcular/camioneros-cct-40-89").lastModified).toEqual(desde);
    expect(en(m, "/acuerdos/camioneros-cct-40-89").priority).toBe(0.8);
    // Comercio no tiene meses cargados en este mapa: queda como estaba.
    expect(en(m, "/calcular/comercio-cct-130-75").lastModified).toEqual(new Date("2026-09-01T00:00:00Z"));
  });

  it("después se mueve sola: el primer día de cada mes que tiene escala", () => {
    const enero = { "camioneros-cct-40-89": [...meses["camioneros-cct-40-89"], "2027-01"] };
    expect(en(armar("2027-01-05T12:00:00Z", enero), "/acuerdos/camioneros-cct-40-89").lastModified).toEqual(new Date("2027-01-01T00:00:00Z"));
    // Sin enero cargado sigue rigiendo diciembre: la página no cambió.
    expect(en(armar("2027-01-05T12:00:00Z"), "/acuerdos/camioneros-cct-40-89").lastModified).toEqual(desde);
  });

  it("un mes publicado por adelantado no le saca la fecha del cambio a la calculadora", () => {
    const adelantado = [{ id: "camioneros-cct-40-89", activo: true, ultimo_periodo: "2027-01" }];
    const m = armar("2026-12-28T12:00:00Z", { "camioneros-cct-40-89": [...meses["camioneros-cct-40-89"], "2027-01"] }, adelantado);
    expect(en(m, "/calcular/camioneros-cct-40-89").lastModified).toEqual(desde);
    expect(en(m, "/acuerdos/camioneros-cct-40-89").lastModified).toEqual(desde);
  });

  it("ninguna fecha pasa de hoy, tampoco la del cambio", () => {
    const m = armar("2026-12-10T12:00:00Z");
    expect(en(m, "/acuerdos/camioneros-cct-40-89").lastModified).toEqual(new Date("2026-12-01T00:00:00Z"));
    expect(m.every((e) => !e.lastModified || e.lastModified <= new Date("2026-12-10T12:00:00Z"))).toBe(true);
  });
});
