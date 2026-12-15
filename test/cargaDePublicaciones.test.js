// test/cargaDePublicaciones.test.js
// El plan de los acuerdos y las novedades de una carga
// (lib/cargaDePublicaciones.js): que los documentos salgan con la forma que
// les da el panel, que repetir una carga no duplique ni cambie nada, y que lo
// que se publicaría roto (un archivo que no es lo que dice, un botón a una
// página que no existe) se frene antes.

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { planDePublicaciones, tienePublicaciones, archivosPedidos, idDeAcuerdo, empiezaComo } from "../lib/cargaDePublicaciones.js";
import { acuerdoPorSlug, TAMANO_MAXIMO_BYTES } from "../lib/acuerdosPublicados.js";
import { novedadesPublicadas } from "../lib/novedadesPublicadas.js";
import { textoDelBoton } from "../components/ListaNovedades.jsx";

const CONVENIO = "camioneros-cct-40-89";
const carpeta = new URL("../docs/acuerdos/camioneros-2026-09-18/", import.meta.url);
const manifiesto = JSON.parse(readFileSync(new URL("carga.json", carpeta), "utf8"));
const PDF = "camioneros-escala-2026-12.pdf";
const pdf = readFileSync(new URL(PDF, carpeta));
const SHA = "a".repeat(64);
const archivos = () => ({ [PDF]: { tamano: pdf.length, sha256: SHA, inicio: Array.from(pdf.subarray(0, 8)) } });

// Como están en producción: noviembre lo cargó el panel (id al azar, con slug);
// septiembre es anterior al campo slug.
const acuerdosVivos = () => [
  {
    id: "Epb2fUfgNUXYb0hUIgVe", convenioId: CONVENIO, fecha: "2026-11-01", titulo: "Escala salarial noviembre 2026", tipo: "escala",
    vigencia: "noviembre 2026", slug: "escala-salarial-noviembre-2026", published: true, creadoEl: "2026-11-26T16:49:00.318Z",
    archivoUrl: "https://firebasestorage.googleapis.com/v0/b/x/o/nov.pdf?alt=media&token=t", archivoNombre: "camioneros-escala-2026-11.pdf",
    archivoTipo: "application/pdf", archivoRuta: `acuerdos/${CONVENIO}/2026-11-01-escala_salarial_noviembre_2026.pdf`,
    fuenteUrl: "https://www.camioneros-ba.org.ar/noviembre",
  },
  {
    id: "QkZ808fyvFiLKrTiuvZG", convenioId: CONVENIO, fecha: "2026-09-01", titulo: "Escala salarial septiembre 2026", tipo: "escala",
    vigencia: null, published: true, creadoEl: "2026-09-02T12:00:00.000Z",
    archivoUrl: "https://firebasestorage.googleapis.com/v0/b/x/o/sep.pdf?alt=media&token=t", archivoNombre: "sep.pdf",
    archivoTipo: "application/pdf", archivoRuta: `acuerdos/${CONVENIO}/2026-09-01-escala_salarial_septiembre_2026.pdf`, fuenteUrl: null,
  },
];
const novedadesVivas = () => [
  { id: "e8LPsYuWS9mfZolTDTGj", date: "2026-11-26", title: "Escala de noviembre 2026: los básicos suben 1,7 %", detalle: "…", url: `/acuerdos/${CONVENIO}/escala-salarial-noviembre-2026`, tag: "release", published: true, convenioId: CONVENIO },
];
const planear = (cambios = {}) => planDePublicaciones({
  manifiesto, archivos: archivos(), convenio: { nombre: "Camioneros" }, acuerdosVivos: acuerdosVivos(), novedadesVivas: novedadesVivas(), ...cambios,
});
const con = (parte, clave, cambios) => ({ ...manifiesto, [parte]: { [clave]: { ...Object.values(manifiesto[parte])[0], ...cambios } } });
const soloNovedad = (cambios, base = manifiesto) => ({ ...base, novedades: { "una-novedad": { fecha: "2026-12-15", titulo: "Un título", ...cambios } } });

describe("la carga de diciembre de Camioneros: el acuerdo y su novedad", () => {
  const plan = planear();
  const [acuerdo, novedad] = plan.escritos;

  it("crea las dos cosas, sin errores ni avisos", () => {
    expect(plan.errores).toEqual([]);
    expect(plan.avisos).toEqual([]);
    expect(plan.sinCambios).toEqual([]);
    expect(plan.escritos.map((e) => [e.ruta, e.reemplaza])).toEqual([
      [`acuerdos/${CONVENIO}--escala-salarial-diciembre-2026`, false],
      ["novedades/camioneros-escala-2026-12", false],
    ]);
  });

  it("el acuerdo lleva los campos que guarda el panel, más la huella del archivo", () => {
    expect(acuerdo.campos).toEqual({
      convenioId: CONVENIO,
      fecha: "2026-12-01",
      titulo: "Escala salarial diciembre 2026",
      tipo: "escala",
      vigencia: "diciembre 2026",
      archivoUrl: null, // la pone la subida
      archivoNombre: PDF,
      archivoTipo: "application/pdf",
      archivoRuta: `acuerdos/${CONVENIO}/2026-12-01-escala_salarial_diciembre_2026.pdf`,
      archivoSha256: SHA,
      fuenteUrl: "https://www.fedcam.org.ar/index.php/gremiales/planillas-de-sueldos/planillas-de-sueldos/535-planilla-de-sueldos-diciembre-2026",
      slug: "escala-salarial-diciembre-2026",
      published: true,
    });
    expect(acuerdo.mascara).toBeUndefined();
    expect(acuerdo.sello).toBe("creadoEl");
    expect(acuerdo.sube).toEqual({ nombre: PDF, tipo: "application/pdf", ruta: acuerdo.campos.archivoRuta, tamano: pdf.length, sha256: SHA });
    expect(acuerdo.titulo).toContain(PDF);
  });

  it("el archivo queda donde lo deja el panel: la misma forma que el de noviembre", () => {
    expect(acuerdo.campos.archivoRuta.replace("2026-12-01", "2026-11-01").replace("diciembre", "noviembre")).toBe(acuerdosVivos()[0].archivoRuta);
  });

  it("la novedad lleva los campos que guarda el panel y su botón va a la página del acuerdo", () => {
    expect(novedad.campos).toEqual({
      date: "2026-12-15",
      title: "Escala de diciembre 2026: los básicos suben 1,6 %",
      detalle: "Suben 1,6 % los 43 básicos y los viáticos respecto de noviembre, sin suma no remunerativa. El básico del conductor de primera categoría queda en $ 1.163.618,64.",
      url: `/acuerdos/${CONVENIO}/escala-salarial-diciembre-2026`,
      tag: "release",
      published: true,
      convenioId: CONVENIO,
    });
    expect(textoDelBoton(novedad.campos.url)).toBe("Ver la escala");
    expect(novedad.mascara).toBeUndefined();
    expect(novedad.sello).toBeUndefined();
    expect(novedad.sube).toBeUndefined();
  });

  it("una vez escritos, el sitio los muestra: la página del acuerdo existe y la novedad sale primera", () => {
    const acuerdos = [...acuerdosVivos(), { id: acuerdo.ruta.split("/")[1], ...acuerdo.campos, archivoUrl: "https://x/dic.pdf", creadoEl: "2026-12-15T00:00:00.000Z" }];
    expect(acuerdoPorSlug(acuerdos, CONVENIO, "escala-salarial-diciembre-2026").titulo).toBe("Escala salarial diciembre 2026");
    const novedades = novedadesPublicadas([...novedadesVivas(), { id: "camioneros-escala-2026-12", ...novedad.campos }], 20, { convenioId: CONVENIO });
    expect(novedades[0].title).toBe(novedad.campos.title);
  });

  it("repetir la carga cuando ya está publicada no escribe nada", () => {
    const publicado = {
      acuerdosVivos: [...acuerdosVivos(), { id: idDeAcuerdo(CONVENIO, "escala-salarial-diciembre-2026"), ...acuerdo.campos, archivoUrl: "https://x/dic.pdf", creadoEl: "2026-12-15T18:00:00.000Z" }],
      novedadesVivas: [...novedadesVivas(), { id: "camioneros-escala-2026-12", ...novedad.campos }],
    };
    const otraVez = planear(publicado);
    expect(otraVez.errores).toEqual([]);
    expect(otraVez.escritos).toEqual([]);
    expect(otraVez.sinCambios).toHaveLength(2);
  });
});

describe("acuerdos: uno que ya existe se actualiza, no se duplica", () => {
  const noviembre = (cambios = {}) => ({
    ...manifiesto,
    novedades: {},
    acuerdos: { "escala-salarial-noviembre-2026": { titulo: "Escala salarial noviembre 2026", tipo: "escala", fecha: "2026-11-01", vigencia: "noviembre 2026", fuente_url: "https://www.camioneros-ba.org.ar/noviembre", ...cambios } },
  });

  it("igual a lo publicado, sin archivo en la carga: nada que hacer", () => {
    const plan = planear({ manifiesto: noviembre(), archivos: {} });
    expect(plan.errores).toEqual([]);
    expect(plan.escritos).toEqual([]);
    expect(plan.sinCambios).toEqual(['acuerdo "Escala salarial noviembre 2026" (escala, 2026-11-01)']);
  });

  it("si cambia un dato, escribe sobre el documento del panel sólo los campos de la carga", () => {
    const plan = planear({ manifiesto: noviembre({ vigencia: "noviembre y diciembre 2026" }), archivos: {} });
    const [e] = plan.escritos;
    expect(e.ruta).toBe("acuerdos/Epb2fUfgNUXYb0hUIgVe");
    expect(e.reemplaza).toBe(true);
    expect(e.sello).toBe("actualizadoEl");
    expect(e.sube).toBeUndefined();
    expect(e.mascara).toEqual(Object.keys(e.campos));
    // Ni el archivo ni la fecha de creación se tocan.
    expect(e.mascara.filter((c) => c.startsWith("archivo") || c === "creadoEl")).toEqual([]);
    expect(e.campos.vigencia).toBe("noviembre y diciembre 2026");
    expect(e.titulo).toContain("cambia vigencia");
  });

  it("un archivo distinto del que está se sube al lado, sin pisar el publicado; el mismo no se sube", () => {
    const conArchivo = noviembre({ archivo: PDF });
    const lugarDelPanel = acuerdosVivos()[0].archivoRuta;
    // El de noviembre lo subió el panel: no se sabe si es el mismo, así que se sube, pero a otro nombre.
    const primero = planear({ manifiesto: conArchivo });
    expect(primero.escritos[0].sube.ruta).toBe(lugarDelPanel.replace(".pdf", "-aaaaaaaa.pdf"));
    expect(primero.escritos[0].campos.archivoRuta).toBe(primero.escritos[0].sube.ruta);
    expect(primero.escritos[0].mascara).toEqual(expect.arrayContaining(["archivoNombre", "archivoTipo", "archivoRuta", "archivoSha256"]));
    expect(primero.avisos.join(" ")).toContain(`el anterior (${lugarDelPanel}) queda en Storage`);

    // Publicado eso, repetir la carga no hace nada, aunque el archivo no esté donde lo pondría el panel.
    const yaSubido = acuerdosVivos();
    Object.assign(yaSubido[0], primero.escritos[0].campos, { archivoUrl: "https://x/nov-2.pdf" });
    expect(planear({ manifiesto: conArchivo, acuerdosVivos: yaSubido }).escritos).toEqual([]);
    // Y otro archivo más tampoco pisa a ninguno de los dos.
    const otro = { [PDF]: { ...archivos()[PDF], sha256: "b".repeat(64) } };
    const tercero = planear({ manifiesto: conArchivo, acuerdosVivos: yaSubido, archivos: otro }).escritos[0].sube;
    expect(tercero.sha256).toBe("b".repeat(64));
    expect(tercero.ruta).not.toBe(yaSubido[0].archivoRuta);
  });

  it("ningún archivo va al lugar de uno que otro acuerdo publicado enlaza", () => {
    const todas = (cambios) => planear({ ...cambios }).escritos.filter((e) => e.sube).map((e) => e.sube.ruta);
    const lugar = `acuerdos/${CONVENIO}/2026-12-01-escala_salarial_diciembre_2026.pdf`;
    expect(todas({})).toEqual([lugar]); // libre: va donde lo pondría el panel
    const ocupado = [...acuerdosVivos(), { ...acuerdosVivos()[1], id: "otro", slug: "otra-pagina", archivoRuta: lugar }];
    expect(todas({ acuerdosVivos: ocupado })).toEqual([lugar.replace(".pdf", "-aaaaaaaa.pdf")]);
  });

  it("si cambia el título pero el archivo es el mismo, ni el archivo ni la dirección de la página se mueven", () => {
    const yaSubido = acuerdosVivos();
    Object.assign(yaSubido[0], { archivoSha256: SHA });
    const [e] = planear({ manifiesto: noviembre({ titulo: "Escala de noviembre", archivo: PDF }), acuerdosVivos: yaSubido }).escritos;
    expect(e.sube).toBeUndefined();
    expect(e.mascara.filter((c) => c.startsWith("archivo"))).toEqual([]);
    expect(e.campos.titulo).toBe("Escala de noviembre");
    expect(e.campos.slug).toBe("escala-salarial-noviembre-2026");
  });

  it("encuentra por el título un acuerdo anterior al campo slug, y le deja el tramo escrito", () => {
    const septiembre = { ...manifiesto, novedades: {}, acuerdos: { "escala-salarial-septiembre-2026": { titulo: "Escala salarial septiembre 2026", tipo: "escala", fecha: "2026-09-01", vigencia: "septiembre 2026" } } };
    const [e] = planear({ manifiesto: septiembre, archivos: {} }).escritos;
    expect(e.ruta).toBe("acuerdos/QkZ808fyvFiLKrTiuvZG");
    expect(e.campos.slug).toBe("escala-salarial-septiembre-2026");
  });

  it("dos acuerdos del convenio con el mismo tramo: no elige uno", () => {
    const repetidos = [...acuerdosVivos(), { ...acuerdosVivos()[0], id: "otro" }];
    expect(planear({ manifiesto: noviembre(), archivos: {}, acuerdosVivos: repetidos }).errores.join(" ")).toContain("Epb2fUfgNUXYb0hUIgVe, otro");
  });

  it("el mismo tramo en otro convenio es otro acuerdo", () => {
    const deOtro = acuerdosVivos().map((a) => ({ ...a, convenioId: "comercio-cct-130-75" }));
    expect(planear({ manifiesto: noviembre(), archivos: {}, acuerdosVivos: deOtro }).escritos[0].ruta).toBe(`acuerdos/${CONVENIO}--escala-salarial-noviembre-2026`);
  });
});

describe("acuerdos: lo que no se publica", () => {
  const errores = (cambios, extra = {}) => planear({ manifiesto: con("acuerdos", "escala-salarial-diciembre-2026", cambios), ...extra }).errores.join(" | ");

  it("las mismas faltas que marca el panel", () => {
    expect(errores({ fecha: "2026-13-01" })).toContain("AAAA-MM-DD");
    expect(errores({ titulo: " " })).toContain("título");
    expect(errores({ tipo: "paritaria" })).toContain("escala, acuerdo, homologacion, otro");
    expect(errores({ fuente_url: "fedcam.org.ar" })).toContain("http://");
    expect(planear({ manifiesto: con("acuerdos", "escala-salarial-diciembre-2026", { archivo: undefined, fuente_url: undefined }), archivos: {} }).errores.join(" ")).toContain("Subí el archivo o pegá el link a la fuente");
  });

  it("la clave tiene que servir de dirección", () => {
    for (const clave of ["Escala Diciembre", "escala_diciembre", "../otra", "a".repeat(121)]) {
      const plan = planear({ manifiesto: { ...manifiesto, novedades: {}, acuerdos: { [clave]: manifiesto.acuerdos["escala-salarial-diciembre-2026"] } } });
      expect(plan.errores.join(" "), clave).toContain("último tramo");
      expect(plan.escritos).toEqual([]);
    }
  });

  it("el archivo: que esté, que sea del formato que dice su nombre, que no esté vacío ni pese más de 10 MB", () => {
    expect(errores({}, { archivos: {} })).toContain(`falta el archivo "${PDF}"`);
    const pagina = Array.from(new TextEncoder().encode("<!DOCTYP"));
    expect(errores({}, { archivos: { [PDF]: { ...archivos()[PDF], inicio: pagina } } })).toContain("no es un PDF");
    expect(errores({}, { archivos: { [PDF]: { tamano: 0, sha256: SHA, inicio: [] } } })).toContain("está vacío");
    expect(errores({}, { archivos: { [PDF]: { ...archivos()[PDF], tamano: TAMANO_MAXIMO_BYTES + 1 } } })).toContain("10 MB");
    expect(errores({ archivo: "escala.exe" }, { archivos: { "escala.exe": archivos()[PDF] } })).toContain("PDF, JPG, PNG, DOC o DOCX");
  });

  it("la falta de un acuerdo se dice una vez: la novedad que lo enlaza no la repite", () => {
    expect(planear({ archivos: {} }).errores).toEqual([`Acuerdo escala-salarial-diciembre-2026: falta el archivo "${PDF}".`]);
  });

  it("un archivo que llega y nadie nombra no se sube por las dudas", () => {
    const plan = planear({ archivos: { ...archivos(), "otro.pdf": archivos()[PDF] } });
    expect(plan.errores).toEqual(['Llegó el archivo "otro.pdf" y ningún acuerdo del carga.json lo nombra.']);
    expect(plan.escritos).toEqual([]);
  });

  it("hace falta el convenio, y que exista", () => {
    expect(planear({ manifiesto: { ...manifiesto, convenio: undefined } }).errores).toEqual(['El carga.json no dice el "convenio" de los acuerdos y las novedades.']);
    expect(planear({ convenio: null }).errores).toEqual([`El convenio "${CONVENIO}" no existe en la base.`]);
  });

  it("empiezaComo reconoce cada formato por sus primeros bytes", () => {
    expect(empiezaComo([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31], "application/pdf")).toBe(true);
    expect(empiezaComo([0xff, 0xd8, 0xff, 0xe0], "image/jpeg")).toBe(true);
    expect(empiezaComo([0xff, 0xd8, 0xff, 0xe0], "application/pdf")).toBe(false);
    expect(empiezaComo([0x50, 0x4b, 0x03, 0x04], "application/vnd.openxmlformats-officedocument.wordprocessingml.document")).toBe(true);
    expect(empiezaComo([], "image/png")).toBe(false);
    expect(empiezaComo([0x25, 0x50, 0x44, 0x46, 0x2d], "text/html")).toBe(false);
  });
});

describe("novedades", () => {
  it("la misma clave es la misma novedad: se reemplaza si cambió y no se toca si no", () => {
    const campos = planear().escritos[1].campos;
    const yaEsta = [...novedadesVivas(), { id: "camioneros-escala-2026-12", ...campos, detalle: "Otro texto." }];
    const plan = planear({ novedadesVivas: yaEsta });
    expect(plan.escritos.map((e) => [e.ruta, e.reemplaza])).toContainEqual(["novedades/camioneros-escala-2026-12", true]);
    expect(plan.avisos).toEqual([]);
  });

  it("avisa si ya hay otra con el mismo título en el convenio (la que se cargó a mano)", () => {
    const aMano = [...novedadesVivas(), { id: "AbCdEf123", date: "2026-12-14", title: manifiesto.novedades["camioneros-escala-2026-12"].titulo, convenioId: CONVENIO, published: true }];
    const plan = planear({ novedadesVivas: aMano });
    expect(plan.errores).toEqual([]);
    expect(plan.avisos.join(" ")).toContain("AbCdEf123");
  });

  it("general: sin convenio, y no hace falta que el carga.json lo diga", () => {
    const plan = planear({ manifiesto: { novedades: { "aviso-de-mantenimiento": { fecha: "2026-12-20", titulo: "El sitio va a estar en mantenimiento", tag: "aviso", general: true } } }, archivos: {}, convenio: null });
    expect(plan.errores).toEqual([]);
    expect(plan.escritos[0].campos).toEqual({ date: "2026-12-20", title: "El sitio va a estar en mantenimiento", detalle: null, url: null, tag: "aviso", published: true, convenioId: null });
  });

  it("borrador con publicada: false", () => {
    const plan = planear({ manifiesto: soloNovedad({ publicada: false }) });
    expect(plan.escritos.at(-1).campos.published).toBe(false);
    expect(plan.escritos.at(-1).titulo).toContain("borrador");
  });

  it("lo que no se publica: fecha, título, tag, clave y links mal escritos", () => {
    const errores = (cambios, clave) => {
      const m = soloNovedad(cambios);
      if (clave) m.novedades = { [clave]: m.novedades["una-novedad"] };
      return planear({ manifiesto: m }).errores.join(" | ");
    };
    expect(errores({ fecha: "15/12/2026" })).toContain("AAAA-MM-DD");
    expect(errores({ titulo: "" })).toContain("falta el título");
    expect(errores({ tag: "acuerdo" })).toContain("release o aviso");
    expect(errores({}, "Una Novedad")).toContain("id del documento");
    expect(errores({}, "ab")).toContain("id del documento");
    expect(errores({ url: "acuerdos/camioneros" })).toContain("tiene que empezar con /");
    expect(errores({ url: "//otro.sitio/x" })).toContain("tiene que empezar con /");
    expect(errores({ url: "javascript:alert(1)" })).toContain("tiene que empezar con /");
    expect(errores({ url: "/acuerdos", acuerdo: "escala-salarial-diciembre-2026" })).toContain("va uno solo");
  });

  it("un botón no lleva a un acuerdo que no existe ni a uno en borrador", () => {
    const a = (url, base) => planear({ manifiesto: soloNovedad({ url }, base) });
    expect(a(`/acuerdos/${CONVENIO}/escala-salarial-enero-2027`).errores.join(" ")).toContain("no está publicado ni viene en esta carga");
    expect(a(`/acuerdos/${CONVENIO}/escala-salarial-noviembre-2026`).errores).toEqual([]); // ya está publicado
    expect(a(`/acuerdos/${CONVENIO}/escala-salarial-diciembre-2026`).errores).toEqual([]); // viene en esta carga
    expect(a(`/acuerdos/${CONVENIO}`).errores).toEqual([]); // la lista del convenio
    expect(a("https://www.fedcam.org.ar/planilla").errores).toEqual([]);
    const enBorrador = con("acuerdos", "escala-salarial-diciembre-2026", { publicado: false });
    expect(a(`/acuerdos/${CONVENIO}/escala-salarial-diciembre-2026`, enBorrador).errores.join(" ")).toContain("no está publicado");
  });

  it("si una parte tiene errores, no se escribe ninguna", () => {
    const plan = planear({ manifiesto: { ...manifiesto, novedades: { ...manifiesto.novedades, "otra-novedad": { fecha: "mal", titulo: "x" } } } });
    expect(plan.errores).toHaveLength(1);
    expect(plan.escritos).toEqual([]);
    expect(plan.sinCambios).toEqual([]);
  });
});

describe("lo que la API mira del carga.json", () => {
  it("tienePublicaciones y archivosPedidos ignoran las claves de notas", () => {
    expect(tienePublicaciones(manifiesto)).toBe(true);
    expect(tienePublicaciones({ convenio: CONVENIO, escalas: manifiesto.escalas })).toBe(false);
    expect(tienePublicaciones({ acuerdos: { _nota: "nada todavía" }, novedades: {} })).toBe(false);
    expect(archivosPedidos(manifiesto)).toEqual([PDF]);
    expect(archivosPedidos({ acuerdos: { a: { archivo: "x.pdf" }, b: { archivo: "x.pdf" }, c: {}, _nota: { archivo: "no.pdf" } } })).toEqual(["x.pdf"]);
  });
});
