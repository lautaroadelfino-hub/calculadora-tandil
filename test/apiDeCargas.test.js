// test/apiDeCargas.test.js
// La API de cargas (lib/apiDeCargas.js) escribe en la base de un sitio
// público: se prueba que sin la clave no haga nada, que el ensayo no escriba,
// y que aplicar escriba exactamente lo que se ensayó, con su respaldo. La
// carga de prueba es la de verdad: docs/acuerdos/camioneros-2026-09-18 sobre
// los fixtures de producción.

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { atenderCarga, canonico, claveCorrecta, huellaDe, ARCHIVOS_POR_CARGA, LARGO_MINIMO_DE_CLAVE, TOPE_DEL_CUERPO } from "../lib/apiDeCargas.js";
import { planDePublicaciones } from "../lib/cargaDePublicaciones.js";
import { planDeCarga } from "../lib/cargaDeMes.js";
import { CAMPOS_DEL_CONVENIO_AL_PUBLICAR } from "../lib/publicarEscala.js";
import camioneros from "./fixtures/camioneros-cct-40-89.convenio.json";
import escalasCamioneros from "./fixtures/camioneros-cct-40-89.escalas.json";
import semilla from "../data/contribuciones.seed.json";

const CLAVE = "k".repeat(48);
const AHORA = new Date("2026-12-14T21:30:05.123Z");
const carpeta = new URL("../docs/acuerdos/camioneros-2026-09-18/", import.meta.url);
const cargaCompleta = JSON.parse(readFileSync(new URL("carga.json", carpeta), "utf8"));
// El mes solo, sin el acuerdo ni la novedad: lo que la API publicaba hasta el
// 15/12/2026. Lo que acompaña a la escala se prueba abajo, con la carga completa.
const { acuerdos: _acuerdos, novedades: _novedades, ...manifiesto } = cargaCompleta;
const csv = Object.fromEntries(Object.values(manifiesto.escalas).map((e) => [e.csv, readFileSync(new URL(e.csv, carpeta), "utf8")]));

// La base de mentira: como estaba producción el día antes de cargar
// diciembre, con las escalas hasta noviembre. Los fixtures se recapturan
// después de cada carga y hoy ya traen diciembre: acá se saca, para que el
// test no cambie cada vez que se publica un mes.
const convenioHastaNoviembre = { ...camioneros, ultimo_periodo: "2026-11", ultimo_periodo_nombre: "Noviembre 2026" };
const escalasHastaNoviembre = Object.fromEntries(Object.entries(escalasCamioneros).filter(([periodo]) => periodo <= "2026-11"));
const estadoVivo = () => ({
  convenio: structuredClone(convenioHastaNoviembre),
  escalasVivas: Object.fromEntries(Object.entries(structuredClone(escalasHastaNoviembre)).map(([id, e]) => [id, { id, ...e }])),
  contribucionesVivas: { "2026-11": { id: "2026-11", ...structuredClone(semilla), vigencia: "Noviembre 2026" } },
});

function armar({ estado = estadoVivo(), conEscritura = true, falla = null, conStorage = true, fallaAlSubir = null, conAviso = false, fallaAlAvisar = null } = {}) {
  const escrituras = [];
  const lecturas = [];
  const subidas = [];
  const orden = [];
  const base = {
    leer: async (m) => { lecturas.push(m); return estado; },
    escribir: conEscritura ? async (carga) => { if (falla) throw new Error(falla); orden.push("escribir"); escrituras.push(carga); } : null,
    subir: conEscritura && conStorage ? async (archivo) => {
      if (fallaAlSubir) throw new Error(fallaAlSubir);
      orden.push("subir");
      subidas.push(archivo);
      return { url: `https://firebasestorage.googleapis.com/v0/b/balde/o/${encodeURIComponent(archivo.ruta)}?alt=media&token=ficha` };
    } : null,
    comprobar: conEscritura ? async () => { if (falla) throw new Error(falla); return { uid: "uid-de-la-cuenta-de-cargas" }; } : null,
    // El aviso al hub de Google de que cambió el feed de las novedades (lib/feedDeNovedades.js).
    avisarFeed: conAviso ? async () => { orden.push("avisar"); if (fallaAlAvisar) throw new Error(fallaAlAvisar); } : undefined,
  };
  // Con `archivos` el cuerpo llega como lo arma la ruta de un formulario: el texto y los bytes de cada archivo.
  const pedir = (cuerpo, { clave = CLAVE, entorno = { clave: CLAVE }, crudo, archivos } = {}) => {
    let leido = 0;
    const texto = () => (crudo !== undefined ? crudo : JSON.stringify(cuerpo));
    const promesa = atenderCarga({
      autorizacion: clave == null ? null : `Bearer ${clave}`,
      leerCuerpo: async () => { leido++; return archivos ? { texto: texto(), archivos } : texto(); },
      entorno,
      base,
      ahora: AHORA,
    });
    return promesa.then((r) => ({ ...r, leido }));
  };
  return { pedir, escrituras, lecturas, subidas, orden, estado };
}

describe("API de cargas: quién puede llamarla", () => {
  it("sin clave configurada en el sitio, no existe: 503 y no lee ni el cuerpo ni la base", async () => {
    const { pedir, lecturas } = armar();
    for (const entorno of [{}, { clave: "" }, { clave: "corta" }, { clave: "x".repeat(LARGO_MINIMO_DE_CLAVE - 1) }]) {
      const r = await pedir({ manifiesto, csv }, { entorno, clave: entorno.clave || "cualquiera" });
      expect(r.status).toBe(503);
      expect(r.cuerpo.error).toContain(entorno.clave ? `CARGAS_CLAVE tiene ${entorno.clave.length} caracteres y hacen falta 32 o más` : "falta CARGAS_CLAVE");
      expect(r.leido).toBe(0);
    }
    expect(lecturas).toEqual([]);
  });

  it("sin la clave, o con otra, 401 y no lee ni el cuerpo ni la base", async () => {
    const { pedir, lecturas, escrituras } = armar();
    for (const clave of [null, "", "otra-clave-cualquiera-de-mas-de-32-caracteres", CLAVE + "x", CLAVE.slice(1)]) {
      const r = await pedir({ manifiesto, csv, aplicar: true }, { clave });
      expect(r.status, String(clave)).toBe(401);
      expect(r.leido).toBe(0);
    }
    expect(lecturas).toEqual([]);
    expect(escrituras).toEqual([]);
  });

  it("la cabecera tiene que ser Bearer y la clave, entera", async () => {
    const { escrituras } = armar();
    const con = (autorizacion) => atenderCarga({ autorizacion, leerCuerpo: async () => "{}", entorno: { clave: CLAVE }, base: { leer: async () => estadoVivo(), escribir: null } });
    expect((await con(CLAVE)).status).toBe(401);
    expect((await con(`Basic ${CLAVE}`)).status).toBe(401);
    expect((await con(`Bearer ${CLAVE} otra`)).status).toBe(401);
    expect((await con(`bearer ${CLAVE}`)).status).toBe(400); // pasó la clave; el cuerpo no trae manifiesto
    expect(escrituras).toEqual([]);
  });

  it("claveCorrecta sólo acepta la misma clave", async () => {
    expect(await claveCorrecta(CLAVE, CLAVE)).toBe(true);
    expect(await claveCorrecta(CLAVE, CLAVE + " ")).toBe(false);
    expect(await claveCorrecta("", "")).toBe(false);
    expect(await claveCorrecta(undefined, CLAVE)).toBe(false);
  });
});

describe("API de cargas: el pedido", () => {
  it("rechaza lo que no entiende sin tocar la base", async () => {
    const { pedir, lecturas } = armar();
    expect((await pedir(null, { crudo: "esto no es json" })).status).toBe(400);
    expect((await pedir(null, { crudo: "[]" })).status).toBe(400);
    expect((await pedir({ csv })).status).toBe(400);
    expect((await pedir({ manifiesto, csv: ["a"] })).status).toBe(400);
    expect((await pedir({ manifiesto, csv: { "../otro.csv": "x" } })).status).toBe(400);
    expect((await pedir({ manifiesto, csv: { "a.csv": 3 } })).status).toBe(400);
    expect((await pedir(null, { crudo: null })).status).toBe(413);
    expect((await pedir(null, { crudo: "x".repeat(TOPE_DEL_CUERPO + 1) })).status).toBe(413);
    expect(lecturas).toEqual([]);
  });

  it("un convenio que no es un id no llega a ser la ruta de un documento", async () => {
    const { pedir, lecturas } = armar();
    for (const convenio of ["../parametros_ganancias", "camioneros/escalas", "Camioneros", "", "a".repeat(61)]) {
      const r = await pedir({ manifiesto: { ...manifiesto, convenio }, csv });
      expect(r.status, convenio).toBe(400);
    }
    expect(lecturas).toEqual([]);
  });

  it("si la carga tiene errores, 422 con los mismos errores del plan y sin huella", async () => {
    const { pedir, escrituras } = armar();
    const roto = { ...csv, "camioneros-2026-12.csv": "categoria,basico,no_remunerativo\nConductor de primera categoría,no-es-un-numero,0\n" };
    const r = await pedir({ manifiesto, csv: roto, aplicar: true, huella: "x" });
    expect(r.status).toBe(422);
    expect(r.cuerpo.errores.length).toBeGreaterThan(0);
    expect(r.cuerpo.errores).toEqual(planDeCarga({ manifiesto, csv: roto, ...estadoVivo() }).errores);
    expect(r.cuerpo.huella).toBeUndefined();
    expect(escrituras).toEqual([]);
  });

  it("si la base no contesta, 502 y nada escrito", async () => {
    const r = await atenderCarga({
      autorizacion: `Bearer ${CLAVE}`,
      leerCuerpo: async () => JSON.stringify({ manifiesto, csv }),
      entorno: { clave: CLAVE },
      base: { leer: async () => { throw new Error("No se pudo leer la base de datos (HTTP 503)."); }, escribir: async () => { throw new Error("no debería"); } },
    });
    expect(r.status).toBe(502);
    expect(r.cuerpo.error).toContain("HTTP 503");
  });
});

describe("API de cargas: el ensayo", () => {
  it("devuelve el plan de cargarMes.mjs, con su huella, y no escribe", async () => {
    const { pedir, escrituras, lecturas } = armar();
    const r = await pedir({ manifiesto, csv });
    expect(r.status).toBe(200);
    expect(r.cuerpo.modo).toBe("ensayo");
    const plan = planDeCarga({ manifiesto, csv, ...estadoVivo() });
    expect(r.cuerpo.escritos).toEqual(plan.escritos.map((e) => ({ ruta: e.ruta, reemplaza: e.reemplaza, titulo: e.titulo })));
    expect(r.cuerpo.escritos.map((e) => [e.ruta, e.reemplaza])).toEqual([
      ["convenios/camioneros-cct-40-89/escalas/2026-10", true],
      ["convenios/camioneros-cct-40-89/escalas/2026-11", true],
      ["convenios/camioneros-cct-40-89/escalas/2026-12", false],
      ["convenios/camioneros-cct-40-89", true],
    ]);
    expect(r.cuerpo.avisos).toEqual(plan.avisos);
    expect(r.cuerpo.borra).toEqual([]);
    expect(r.cuerpo.huella).toMatch(/^[0-9a-f]{64}$/);
    expect(lecturas).toEqual([manifiesto]);
    expect(escrituras).toEqual([]);
  });

  it("aplicar con cualquier valor que no sea true también es un ensayo", async () => {
    const { pedir, escrituras } = armar();
    for (const aplicar of [false, "true", 1, "si", null]) {
      expect((await pedir({ manifiesto, csv, aplicar })).cuerpo.modo).toBe("ensayo");
    }
    expect(escrituras).toEqual([]);
  });

  it("la huella es la misma para la misma carga y cambia si cambia un centavo, o la base", async () => {
    const uno = (await armar().pedir({ manifiesto, csv })).cuerpo.huella;
    expect((await armar().pedir({ csv, manifiesto: JSON.parse(JSON.stringify(manifiesto)) })).cuerpo.huella).toBe(uno);

    const otroCsv = { ...csv, "camioneros-2026-12.csv": csv["camioneros-2026-12.csv"].replace("1163618.64", "1163618.65") };
    expect((await armar().pedir({ manifiesto, csv: otroCsv })).cuerpo.huella).not.toBe(uno);

    const otraBase = estadoVivo();
    otraBase.escalasVivas["2026-11"].categorias["Peón"].basico += 0.01;
    expect((await armar({ estado: otraBase }).pedir({ manifiesto, csv })).cuerpo.huella).not.toBe(uno);
  });

  it("canonico no depende del orden de las claves", () => {
    expect(canonico({ b: 1, a: [{ d: 2, c: null }] })).toBe(canonico({ a: [{ c: null, d: 2 }], b: 1 }));
    expect(canonico({ a: undefined, b: 1 })).toBe('{"b":1}');
  });
});

describe("API de cargas: aplicar", () => {
  it("sin huella, o con la de otro plan, no escribe", async () => {
    const { pedir, escrituras } = armar();
    expect((await pedir({ manifiesto, csv, aplicar: true })).status).toBe(400);
    const r = await pedir({ manifiesto, csv, aplicar: true, huella: "0".repeat(64) });
    expect(r.status).toBe(409);
    expect(r.cuerpo.error).toContain("No se escribió nada");
    expect(escrituras).toEqual([]);
  });

  it("si la base cambió entre el ensayo y aplicar, la huella ya no sirve", async () => {
    const { huella } = (await armar().pedir({ manifiesto, csv })).cuerpo;
    const cambiada = estadoVivo();
    cambiada.convenio.ultimo_periodo_nombre = "Otro nombre";
    const { pedir, escrituras } = armar({ estado: cambiada });
    expect((await pedir({ manifiesto, csv, aplicar: true, huella })).status).toBe(409);
    expect(escrituras).toEqual([]);
  });

  it("con la huella del ensayo escribe el plan entero y el respaldo, en una sola operación", async () => {
    const { pedir, escrituras } = armar();
    const { huella } = (await pedir({ manifiesto, csv })).cuerpo;
    const r = await pedir({ manifiesto, csv, aplicar: true, huella });
    expect(r.status).toBe(200);
    expect(r.cuerpo.modo).toBe("aplicado");
    expect(r.cuerpo.carga).toBe(`20261214T213005Z-${huella.slice(0, 8)}`);
    expect(escrituras).toHaveLength(1);

    const [{ escritos, respaldo }] = escrituras;
    const plan = planDeCarga({ manifiesto, csv, ...estadoVivo() });
    expect(escritos).toEqual(plan.escritos);
    // Del convenio, sólo los tres campos: nada de sus reglas.
    const delConvenio = escritos.find((e) => e.ruta === "convenios/camioneros-cct-40-89");
    expect(delConvenio.mascara).toEqual(CAMPOS_DEL_CONVENIO_AL_PUBLICAR);
    expect(Object.keys(delConvenio.campos).sort()).toEqual([...CAMPOS_DEL_CONVENIO_AL_PUBLICAR].sort());

    expect(respaldo.ruta).toBe(`cargas/${r.cuerpo.carga}`);
    expect(respaldo.campos.creadoEl).toEqual(AHORA);
    expect(respaldo.campos.convenio).toBe("camioneros-cct-40-89");
    expect(respaldo.campos.huella).toBe(huella);
    const antes = JSON.parse(respaldo.campos.antes);
    expect(Object.keys(antes)).toEqual(escritos.map((e) => e.ruta));
    expect(antes["convenios/camioneros-cct-40-89/escalas/2026-12"]).toBeNull(); // no existía
    expect(antes["convenios/camioneros-cct-40-89/escalas/2026-11"]).toEqual(escalasHastaNoviembre["2026-11"]);
    expect(antes["convenios/camioneros-cct-40-89"]).toEqual(Object.fromEntries(CAMPOS_DEL_CONVENIO_AL_PUBLICAR.map((c) => [c, convenioHastaNoviembre[c]])));
    expect(antes["convenios/camioneros-cct-40-89"].ultimo_periodo).toBe("2026-11");
  });

  it("si el sitio no tiene la cuenta de cargas, ensaya pero no aplica", async () => {
    const { pedir } = armar({ conEscritura: false });
    const ensayo = await pedir({ manifiesto, csv });
    expect(ensayo.status).toBe(200);
    expect((await pedir({ manifiesto, csv, aplicar: true, huella: ensayo.cuerpo.huella })).status).toBe(503);
  });

  it("si Firestore rechaza la escritura, 502 y lo dice", async () => {
    const { pedir, escrituras } = armar({ falla: "Firestore no aceptó la carga (HTTP 403)." });
    const { huella } = (await pedir({ manifiesto, csv })).cuerpo;
    const r = await pedir({ manifiesto, csv, aplicar: true, huella });
    expect(r.status).toBe(502);
    expect(r.cuerpo.error).toContain("No se escribió nada");
    expect(r.cuerpo.error).toContain("HTTP 403");
    expect(escrituras).toEqual([]);
  });

  it("una carga que borra categorías pide confirmación aparte", async () => {
    const sinPeon = { ...csv, "camioneros-2026-11.csv": csv["camioneros-2026-11.csv"].split("\n").filter((l) => !l.startsWith("Peón,")).join("\n") };
    const soloNoviembre = { ...manifiesto, escalas: { "2026-11": manifiesto.escalas["2026-11"] } };
    const { pedir, escrituras } = armar();
    const ensayo = await pedir({ manifiesto: soloNoviembre, csv: sinPeon });
    expect(ensayo.status).toBe(200);
    expect(ensayo.cuerpo.borra).toEqual([{ periodo: "2026-11", categorias: ["Peón"] }]);

    const sinAceptar = await pedir({ manifiesto: soloNoviembre, csv: sinPeon, aplicar: true, huella: ensayo.cuerpo.huella });
    expect(sinAceptar.status).toBe(409);
    expect(sinAceptar.cuerpo.error).toContain("aceptar_borrados");
    expect(escrituras).toEqual([]);

    const aceptando = await pedir({ manifiesto: soloNoviembre, csv: sinPeon, aplicar: true, huella: ensayo.cuerpo.huella, aceptar_borrados: true });
    expect(aceptando.status).toBe(200);
    expect(escrituras).toHaveLength(1);
  });

  it("sumarle un valor a las escalas ya publicadas no borra nada: escribe sólo ese campo y respalda la escala como estaba", async () => {
    const soloValores = {
      convenio: "camioneros-cct-40-89",
      escalas: {
        "2026-10": { valores_del_periodo: { servicio_eventual_larga_distancia: 29310.46 } },
        "2026-11": { valores_del_periodo: { servicio_eventual_larga_distancia: 29808.74 } },
      },
    };
    // Las escalas como estaban antes de esa carga (18/12/2026): el fixture ya trae el valor.
    const sinElValor = Object.fromEntries(Object.entries(escalasHastaNoviembre).map(([periodo, escala]) => {
      const { servicio_eventual_larga_distancia: _yaCargado, ...otros } = escala.valores_del_periodo;
      return [periodo, { ...escala, valores_del_periodo: otros }];
    }));
    const estado = { ...estadoVivo(), escalasVivas: Object.fromEntries(Object.entries(structuredClone(sinElValor)).map(([id, e]) => [id, { id, ...e }])) };
    const { pedir, escrituras } = armar({ estado });
    const ensayo = await pedir({ manifiesto: soloValores });
    expect(ensayo.status).toBe(200);
    expect(ensayo.cuerpo.borra).toEqual([]); // las 43 categorías siguen ahí aunque el escrito no las traiga
    expect(ensayo.cuerpo.escritos.map((e) => e.ruta)).toEqual([
      "convenios/camioneros-cct-40-89/escalas/2026-10",
      "convenios/camioneros-cct-40-89/escalas/2026-11",
    ]);
    expect(ensayo.cuerpo.escritos[1].titulo).toContain('suma el valor "servicio_eventual_larga_distancia" (29.808,74)');
    expect(escrituras).toEqual([]);

    const r = await pedir({ manifiesto: soloValores, aplicar: true, huella: ensayo.cuerpo.huella });
    expect(r.status).toBe(200);
    expect(r.cuerpo.modo).toBe("aplicado");
    const [{ escritos, respaldo }] = escrituras;
    for (const e of escritos) {
      expect(e.mascara).toEqual(["valores_del_periodo"]);
      expect(Object.keys(e.campos)).toEqual(["valores_del_periodo"]);
    }
    expect(escritos[1].campos.valores_del_periodo).toEqual({ ...sinElValor["2026-11"].valores_del_periodo, servicio_eventual_larga_distancia: 29808.74 });
    // El convenio no se toca: ni sus categorías ni su último período.
    expect(escritos.some((e) => e.ruta === "convenios/camioneros-cct-40-89")).toBe(false);
    expect(JSON.parse(respaldo.campos.antes)).toEqual({
      "convenios/camioneros-cct-40-89/escalas/2026-10": sinElValor["2026-10"],
      "convenios/camioneros-cct-40-89/escalas/2026-11": sinElValor["2026-11"],
    });

    // Otra vez lo mismo, con el valor ya puesto: nada que escribir.
    const yaCargado = estadoVivo();
    for (const [periodo, entrada] of Object.entries(soloValores.escalas)) Object.assign(yaCargado.escalasVivas[periodo].valores_del_periodo, entrada.valores_del_periodo);
    const segunda = armar({ estado: yaCargado });
    const otroEnsayo = await segunda.pedir({ manifiesto: soloValores });
    expect(otroEnsayo.cuerpo.escritos).toEqual([]);
    const sinCambios = await segunda.pedir({ manifiesto: soloValores, aplicar: true, huella: otroEnsayo.cuerpo.huella });
    expect(sinCambios.cuerpo.modo).toBe("sin_cambios");
    expect(segunda.escrituras).toEqual([]);
  });

  it("las contribuciones de un mes también entran, con su respaldo", async () => {
    const soloContribuciones = { contribuciones: { "2026-12": { ffep: 2050, bases_art9: { minima: 150000, maxima: 4900000 } } } };
    const { pedir, escrituras } = armar();
    const ensayo = await pedir({ manifiesto: soloContribuciones });
    expect(ensayo.status).toBe(200);
    expect(ensayo.cuerpo.escritos.map((e) => [e.ruta, e.reemplaza])).toEqual([["parametros_contribuciones/2026-12", false]]);
    const r = await pedir({ manifiesto: soloContribuciones, aplicar: true, huella: ensayo.cuerpo.huella });
    expect(r.status).toBe(200);
    expect(JSON.parse(escrituras[0].respaldo.campos.antes)).toEqual({ "parametros_contribuciones/2026-12": null });
    expect(escrituras[0].respaldo.campos.convenio).toBeNull();
  });
});

describe("API de cargas: la huella", () => {
  it("huellaDe mira lo que se escribe, la máscara y lo que había", async () => {
    const base = { escritos: [{ ruta: "a/b", campos: { x: 1 }, titulo: "no cuenta" }], antes: { "a/b": null } };
    const h = await huellaDe(base);
    expect(await huellaDe({ ...base, escritos: [{ ...base.escritos[0], titulo: "otro título" }] })).toBe(h);
    expect(await huellaDe({ ...base, escritos: [{ ...base.escritos[0], campos: { x: 2 } }] })).not.toBe(h);
    expect(await huellaDe({ ...base, escritos: [{ ...base.escritos[0], mascara: ["x"] }] })).not.toBe(h);
    expect(await huellaDe({ ...base, antes: { "a/b": { x: 0 } } })).not.toBe(h);
  });
});

// ---------------------------------------------------------------------------
// Lo que acompaña a la escala: el acuerdo, con su archivo, y la novedad.
// La carga es la de verdad, con el PDF de diciembre de la carpeta.
// ---------------------------------------------------------------------------

const PDF = "camioneros-escala-2026-12.pdf";
const pdf = new Uint8Array(readFileSync(new URL(PDF, carpeta)));
const adjuntos = () => ({ [PDF]: { bytes: pdf } });
const { escalas: _escalas, ...soloPublicaciones } = cargaCompleta;
const RUTA_DEL_ACUERDO = "acuerdos/camioneros-cct-40-89--escala-salarial-diciembre-2026";
const RUTA_DE_LA_NOVEDAD = "novedades/camioneros-escala-2026-12";
const RUTA_DEL_PDF = "acuerdos/camioneros-cct-40-89/2026-12-01-escala_salarial_diciembre_2026.pdf";
const acuerdoDeNoviembre = {
  id: "Epb2fUfgNUXYb0hUIgVe", convenioId: "camioneros-cct-40-89", fecha: "2026-11-01", titulo: "Escala salarial noviembre 2026", tipo: "escala",
  vigencia: "noviembre 2026", slug: "escala-salarial-noviembre-2026", published: true, creadoEl: "2026-11-26T16:49:00.318Z",
  archivoUrl: "https://firebasestorage.googleapis.com/v0/b/balde/o/nov.pdf?alt=media&token=t", archivoNombre: "camioneros-escala-2026-11.pdf",
  archivoTipo: "application/pdf", archivoRuta: "acuerdos/camioneros-cct-40-89/2026-11-01-escala_salarial_noviembre_2026.pdf", fuenteUrl: "https://www.camioneros-ba.org.ar/noviembre",
};
const conPublicaciones = () => ({ ...estadoVivo(), acuerdosVivos: [structuredClone(acuerdoDeNoviembre)], novedadesVivas: [] });

describe("API de cargas: acuerdos y novedades", () => {
  it("el ensayo dice qué documentos crea y qué archivo sube, y no sube ni escribe nada", async () => {
    const { pedir, escrituras, subidas } = armar({ estado: conPublicaciones() });
    const r = await pedir({ manifiesto: soloPublicaciones }, { archivos: adjuntos() });
    expect(r.status).toBe(200);
    expect(r.cuerpo.modo).toBe("ensayo");
    expect(r.cuerpo.escritos.map((e) => [e.ruta, e.reemplaza])).toEqual([[RUTA_DEL_ACUERDO, false], [RUTA_DE_LA_NOVEDAD, false]]);
    expect(r.cuerpo.sube).toEqual([{
      archivo: PDF,
      ruta: RUTA_DEL_PDF,
      bytes: pdf.length,
      // El SHA-256 del archivo de la carpeta, calculado por otro camino.
      sha256: createHash("sha256").update(pdf).digest("hex"),
    }]);
    expect(r.cuerpo.sin_cambios).toEqual([]);
    expect(r.cuerpo.borra).toEqual([]);
    expect(subidas).toEqual([]);
    expect(escrituras).toEqual([]);
  });

  it("la carga completa trae el mes, el acuerdo y la novedad en un solo plan", async () => {
    const { pedir } = armar({ estado: conPublicaciones() });
    const r = await pedir({ manifiesto: cargaCompleta, csv }, { archivos: adjuntos() });
    expect(r.status).toBe(200);
    expect(r.cuerpo.escritos.map((e) => e.ruta)).toEqual([
      "convenios/camioneros-cct-40-89/escalas/2026-10",
      "convenios/camioneros-cct-40-89/escalas/2026-11",
      "convenios/camioneros-cct-40-89/escalas/2026-12",
      "convenios/camioneros-cct-40-89",
      RUTA_DEL_ACUERDO,
      RUTA_DE_LA_NOVEDAD,
    ]);
  });

  it("al aplicar sube primero el archivo y escribe el acuerdo con su dirección y la hora, todo con respaldo", async () => {
    const { pedir, escrituras, subidas, orden } = armar({ estado: conPublicaciones() });
    const { huella } = (await pedir({ manifiesto: soloPublicaciones }, { archivos: adjuntos() })).cuerpo;
    const r = await pedir({ manifiesto: soloPublicaciones, aplicar: true, huella }, { archivos: adjuntos() });
    expect(r.status).toBe(200);
    expect(r.cuerpo.modo).toBe("aplicado");
    expect(orden).toEqual(["subir", "escribir"]);

    expect(subidas).toHaveLength(1);
    expect(subidas[0].ruta).toBe(RUTA_DEL_PDF);
    expect(subidas[0].tipo).toBe("application/pdf");
    expect(subidas[0].bytes).toBe(pdf); // los mismos bytes que llegaron

    const [{ escritos, respaldo }] = escrituras;
    const [acuerdo, novedad] = escritos;
    const plan = planDePublicaciones({ manifiesto: soloPublicaciones, archivos: { [PDF]: { tamano: pdf.length, sha256: r.cuerpo.sube[0].sha256, inicio: Array.from(pdf.subarray(0, 8)) } }, ...conPublicaciones() });
    expect(acuerdo.campos).toEqual({
      ...plan.escritos[0].campos,
      archivoUrl: `https://firebasestorage.googleapis.com/v0/b/balde/o/${encodeURIComponent(RUTA_DEL_PDF)}?alt=media&token=ficha`,
      creadoEl: AHORA.toISOString(),
    });
    // Lo que el plan guarda para sí (qué subir, qué campo lleva la hora) no viaja a la base.
    expect(acuerdo.sube).toBeUndefined();
    expect(acuerdo.sello).toBeUndefined();
    expect(acuerdo.mascara).toBeUndefined();
    expect(novedad).toEqual(plan.escritos[1]);

    expect(JSON.parse(respaldo.campos.antes)).toEqual({ [RUTA_DEL_ACUERDO]: null, [RUTA_DE_LA_NOVEDAD]: null });
    expect(respaldo.campos.sube).toEqual(r.cuerpo.sube);
  });

  it("con una novedad en la carga, después de escribir le avisa al hub de Google que cambió el feed; el ensayo no avisa (21/12/2026)", async () => {
    const { pedir, orden } = armar({ estado: conPublicaciones(), conAviso: true });
    const { huella } = (await pedir({ manifiesto: soloPublicaciones }, { archivos: adjuntos() })).cuerpo;
    expect(orden).toEqual([]);
    const r = await pedir({ manifiesto: soloPublicaciones, aplicar: true, huella }, { archivos: adjuntos() });
    expect(r.status).toBe(200);
    expect(orden).toEqual(["subir", "escribir", "avisar"]);
  });

  it("si el hub no toma el aviso, la carga queda aplicada igual y la respuesta no cambia", async () => {
    const { pedir, orden } = armar({ estado: conPublicaciones(), conAviso: true, fallaAlAvisar: "el hub no contesta" });
    const { huella } = (await pedir({ manifiesto: soloPublicaciones }, { archivos: adjuntos() })).cuerpo;
    const r = await pedir({ manifiesto: soloPublicaciones, aplicar: true, huella }, { archivos: adjuntos() });
    expect(r.status).toBe(200);
    expect(r.cuerpo.modo).toBe("aplicado");
    expect(r.cuerpo.error).toBeUndefined();
    expect(orden).toEqual(["subir", "escribir", "avisar"]);
  });

  it("una carga sin novedades no avisa: el feed no cambió", async () => {
    const { pedir, orden } = armar({ conAviso: true });
    const { huella } = (await pedir({ manifiesto, csv })).cuerpo;
    const r = await pedir({ manifiesto, csv, aplicar: true, huella });
    expect(r.status).toBe(200);
    expect(r.cuerpo.modo).toBe("aplicado");
    expect(orden).toEqual(["escribir"]);
  });

  it("un acuerdo que ya estaba se cambia con máscara: lo demás del documento queda, y el respaldo guarda cómo era", async () => {
    const deNoviembre = { convenio: "camioneros-cct-40-89", acuerdos: { "escala-salarial-noviembre-2026": { titulo: "Escala salarial noviembre 2026", tipo: "escala", fecha: "2026-11-01", vigencia: "noviembre 2026", fuente_url: "https://www.fedcam.org.ar/noviembre" } } };
    const { pedir, escrituras, subidas } = armar({ estado: conPublicaciones() });
    const { huella } = (await pedir({ manifiesto: deNoviembre })).cuerpo;
    expect((await pedir({ manifiesto: deNoviembre, aplicar: true, huella })).status).toBe(200);
    expect(subidas).toEqual([]);
    const [{ escritos: [acuerdo], respaldo }] = escrituras;
    expect(acuerdo.ruta).toBe("acuerdos/Epb2fUfgNUXYb0hUIgVe");
    expect(acuerdo.campos.fuenteUrl).toBe("https://www.fedcam.org.ar/noviembre");
    expect(acuerdo.campos.actualizadoEl).toBe(AHORA.toISOString());
    expect(acuerdo.mascara).toEqual(Object.keys(acuerdo.campos));
    expect(acuerdo.mascara).not.toContain("archivoUrl");
    expect(acuerdo.mascara).not.toContain("creadoEl");
    const { id: _id, ...comoEra } = acuerdoDeNoviembre;
    expect(JSON.parse(respaldo.campos.antes)).toEqual({ "acuerdos/Epb2fUfgNUXYb0hUIgVe": comoEra });
  });

  it("si lo de la carga ya está publicado tal cual, no escribe ni deja respaldo", async () => {
    const primera = armar({ estado: conPublicaciones() });
    const { huella } = (await primera.pedir({ manifiesto: soloPublicaciones }, { archivos: adjuntos() })).cuerpo;
    await primera.pedir({ manifiesto: soloPublicaciones, aplicar: true, huella }, { archivos: adjuntos() });
    const [acuerdo, novedad] = primera.escrituras[0].escritos;

    const publicado = conPublicaciones();
    publicado.acuerdosVivos.push({ id: acuerdo.ruta.split("/")[1], ...acuerdo.campos });
    publicado.novedadesVivas.push({ id: novedad.ruta.split("/")[1], ...novedad.campos });
    const { pedir, escrituras, subidas } = armar({ estado: publicado });
    const ensayo = await pedir({ manifiesto: soloPublicaciones }, { archivos: adjuntos() });
    expect(ensayo.cuerpo.escritos).toEqual([]);
    expect(ensayo.cuerpo.sube).toEqual([]);
    expect(ensayo.cuerpo.sin_cambios).toHaveLength(2);
    const r = await pedir({ manifiesto: soloPublicaciones, aplicar: true, huella: ensayo.cuerpo.huella }, { archivos: adjuntos() });
    expect(r.status).toBe(200);
    expect(r.cuerpo.modo).toBe("sin_cambios");
    expect(subidas).toEqual([]);
    expect(escrituras).toEqual([]);
  });

  it("la huella cambia si cambia un byte del archivo: no se sube otro que el que se ensayó", async () => {
    const { pedir, subidas, escrituras } = armar({ estado: conPublicaciones() });
    const { huella } = (await pedir({ manifiesto: soloPublicaciones }, { archivos: adjuntos() })).cuerpo;
    const otro = pdf.slice();
    otro[otro.length - 1] ^= 1;
    const r = await pedir({ manifiesto: soloPublicaciones, aplicar: true, huella }, { archivos: { [PDF]: { bytes: otro } } });
    expect(r.status).toBe(409);
    expect(subidas).toEqual([]);
    expect(escrituras).toEqual([]);
  });

  it("si Storage rechaza el archivo, no se escribe nada en la base", async () => {
    const { pedir, escrituras } = armar({ estado: conPublicaciones(), fallaAlSubir: "Storage no aceptó el archivo (HTTP 403)." });
    const { huella } = (await pedir({ manifiesto: soloPublicaciones }, { archivos: adjuntos() })).cuerpo;
    const r = await pedir({ manifiesto: soloPublicaciones, aplicar: true, huella }, { archivos: adjuntos() });
    expect(r.status).toBe(502);
    expect(r.cuerpo.error).toContain("No se escribió nada");
    expect(r.cuerpo.error).toContain(PDF);
    expect(r.cuerpo.error).toContain("HTTP 403");
    expect(escrituras).toEqual([]);
  });

  it("sin dónde guardar archivos, ensaya pero no aplica; una carga sin archivos sí", async () => {
    const { pedir, escrituras } = armar({ estado: conPublicaciones(), conStorage: false });
    const { huella } = (await pedir({ manifiesto: soloPublicaciones }, { archivos: adjuntos() })).cuerpo;
    const r = await pedir({ manifiesto: soloPublicaciones, aplicar: true, huella }, { archivos: adjuntos() });
    expect(r.status).toBe(503);
    expect(r.cuerpo.error).toContain("NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET");
    expect(escrituras).toEqual([]);

    const sinArchivo = { novedades: { "aviso-general": { fecha: "2026-12-20", titulo: "Un aviso", tag: "aviso", general: true } } };
    const ensayo = await pedir({ manifiesto: sinArchivo });
    expect((await pedir({ manifiesto: sinArchivo, aplicar: true, huella: ensayo.cuerpo.huella })).status).toBe(200);
    expect(escrituras[0].escritos[0].ruta).toBe("novedades/aviso-general");
    expect(escrituras[0].respaldo.campos.convenio).toBeNull();
  });

  it("los errores del acuerdo frenan también el mes: no sale una escala sin su acuerdo", async () => {
    const { pedir, escrituras } = armar({ estado: conPublicaciones() });
    const r = await pedir({ manifiesto: cargaCompleta, csv, aplicar: true, huella: "x" }); // sin el PDF
    expect(r.status).toBe(422);
    expect(r.cuerpo.errores).toEqual([`Acuerdo escala-salarial-diciembre-2026: falta el archivo "${PDF}".`]);
    expect(escrituras).toEqual([]);
  });

  it("un archivo que nadie nombra, uno con carpetas en el nombre o demasiados: no pasan", async () => {
    const { pedir, lecturas, escrituras } = armar({ estado: conPublicaciones() });
    const suelto = await pedir({ manifiesto, csv }, { archivos: adjuntos() });
    expect(suelto.status).toBe(422);
    expect(suelto.cuerpo.errores).toEqual([`Llegó el archivo "${PDF}" y ningún acuerdo del carga.json lo nombra.`]);

    const antes = lecturas.length;
    expect((await pedir({ manifiesto: soloPublicaciones }, { archivos: { "../otro.pdf": { bytes: pdf } } })).status).toBe(400);
    expect((await pedir({ manifiesto: soloPublicaciones }, { archivos: { [PDF]: { bytes: "no son bytes" } } })).status).toBe(400);
    const muchos = Object.fromEntries(Array.from({ length: ARCHIVOS_POR_CARGA + 1 }, (_, i) => [`a${i}.pdf`, { bytes: pdf }]));
    expect((await pedir({ manifiesto: soloPublicaciones }, { archivos: muchos })).status).toBe(413);
    expect(lecturas.length).toBe(antes);
    expect(escrituras).toEqual([]);
  });

  it("un convenio que no existe no deja publicar su acuerdo", async () => {
    const sinConvenio = { ...conPublicaciones(), convenio: null };
    const r = await armar({ estado: sinConvenio }).pedir({ manifiesto: soloPublicaciones }, { archivos: adjuntos() });
    expect(r.status).toBe(422);
    expect(r.cuerpo.errores).toEqual(['El convenio "camioneros-cct-40-89" no existe en la base.']);
  });
});

// La nota de una novedad (lib/notas.js, 21/12/2026). La carga de prueba es la
// primera de verdad que trajo una: docs/acuerdos/sicoss-48-2026-12, sobre las
// dos tarjetas como estaban en producción ese día.
describe("API de cargas: la nota de una novedad", () => {
  const sicoss = JSON.parse(readFileSync(new URL("../docs/acuerdos/sicoss-48-2026-12/carga.json", import.meta.url), "utf8"));
  const ID = "sicoss-48-fal-2026-12";
  const AGRO = "sicoss-48-fal-agro-2026-12";
  const tarjeta = (id, url) => {
    const e = sicoss.novedades[id];
    return { id, date: e.fecha, title: e.titulo, detalle: e.detalle, url, tag: "release", published: true, convenioId: null };
  };
  const enProduccion = (cambios = {}) => ({
    convenio: null,
    escalasVivas: {},
    contribucionesVivas: {},
    acuerdosVivos: [],
    // La de SICOSS llevaba a la resolución; la del agro, a ningún lado.
    novedadesVivas: [tarjeta(ID, "https://www.argentina.gob.ar/normativa/nacional/norma-430768/actualizacion"), tarjeta(AGRO, null)],
    conveniosVivos: [{ id: "camioneros-cct-40-89", activo: true }, { id: "comercio-cct-130-75", activo: true }, { id: "gastronomicos-cct-389-04", activo: true }],
    ...cambios,
  });

  it("el ensayo: la tarjeta de SICOSS se reemplaza por la que lleva a su nota, y la del agro queda como está", async () => {
    const { pedir, escrituras } = armar({ estado: enProduccion() });
    const r = await pedir({ manifiesto: sicoss });
    expect(r.status).toBe(200);
    expect(r.cuerpo.modo).toBe("ensayo");
    expect(r.cuerpo.escritos).toEqual([
      { ruta: `novedades/${ID}`, reemplaza: true, titulo: 'novedad "Salió la versión 48 de SICOSS, que calcula el FAL" (2026-12-21, general, con nota)' },
    ]);
    expect(r.cuerpo.sin_cambios).toEqual(['novedad "Las contribuciones del agro con el FAL" (2026-12-21, general)']);
    expect(r.cuerpo.avisos).toEqual([]);
    expect(r.cuerpo.sube).toEqual([]);
    expect(r.cuerpo.borra).toEqual([]);
    expect(escrituras).toEqual([]);
  });

  it("dice de qué novedades leyó la nota: quien manda la carga sabe así que esta API las conoce", async () => {
    // La API de antes del 21/12/2026 pasaba el campo `nota` por alto: habría
    // dejado la tarjeta sin nota y sin botón. scripts/cargarMes.mjs no aplica
    // una carga con nota si la respuesta no la nombra acá.
    const { pedir } = armar({ estado: enProduccion() });
    expect((await pedir({ manifiesto: sicoss })).cuerpo.notas).toEqual([ID]);
    // Sin notas, la respuesta es la de siempre: no lleva la lista.
    const { nota: _nota, ...sinNota } = sicoss.novedades[ID];
    const r = await pedir({ manifiesto: { novedades: { [ID]: { ...sinNota, url: "https://www.argentina.gob.ar/normativa/nacional/norma-430768/actualizacion" } } } });
    expect(r.status).toBe(200);
    expect("notas" in r.cuerpo).toBe(false);
  });

  it("al aplicar escribe la novedad entera, con la nota como está en el carga.json, y el respaldo guarda la tarjeta de antes", async () => {
    const { pedir, escrituras, subidas } = armar({ estado: enProduccion() });
    const { huella } = (await pedir({ manifiesto: sicoss })).cuerpo;
    const r = await pedir({ manifiesto: sicoss, aplicar: true, huella });
    expect(r.status).toBe(200);
    expect(r.cuerpo.modo).toBe("aplicado");
    expect(subidas).toEqual([]);
    const [{ escritos, respaldo }] = escrituras;
    expect(escritos).toHaveLength(1);
    const [novedad] = escritos;
    expect(novedad.ruta).toBe(`novedades/${ID}`);
    // Sin máscara: la novedad se guarda entera.
    expect(novedad.mascara).toBeUndefined();
    const entrada = sicoss.novedades[ID];
    expect(novedad.campos).toEqual({
      date: "2026-12-21",
      title: entrada.titulo,
      detalle: entrada.detalle,
      url: `/novedades/nota/${ID}`,
      tag: "release",
      published: true,
      convenioId: null,
      nota: entrada.nota,
    });
    const { id: _id, ...comoEra } = tarjeta(ID, "https://www.argentina.gob.ar/normativa/nacional/norma-430768/actualizacion");
    expect(JSON.parse(respaldo.campos.antes)).toEqual({ [`novedades/${ID}`]: comoEra });
    expect(respaldo.campos.convenio).toBeNull();
  });

  it("repetida sobre lo que dejó, no escribe nada", async () => {
    const primera = armar({ estado: enProduccion() });
    const { huella } = (await primera.pedir({ manifiesto: sicoss })).cuerpo;
    await primera.pedir({ manifiesto: sicoss, aplicar: true, huella });
    const [novedad] = primera.escrituras[0].escritos;
    const despues = enProduccion({ novedadesVivas: [{ id: ID, ...structuredClone(novedad.campos) }, tarjeta(AGRO, null)] });
    const { pedir, escrituras } = armar({ estado: despues });
    const ensayo = await pedir({ manifiesto: sicoss });
    expect(ensayo.cuerpo.escritos).toEqual([]);
    expect(ensayo.cuerpo.sin_cambios).toHaveLength(2);
    expect((await pedir({ manifiesto: sicoss, aplicar: true, huella: ensayo.cuerpo.huella })).cuerpo.modo).toBe("sin_cambios");
    expect(escrituras).toEqual([]);
  });

  it("la nota se revisa contra los convenios de la base: no lleva a una calculadora que no está publicada", async () => {
    const sinGastronomicos = enProduccion({ conveniosVivos: [{ id: "camioneros-cct-40-89", activo: true }, { id: "comercio-cct-130-75", activo: true }, { id: "gastronomicos-cct-389-04", activo: false }] });
    const { pedir, escrituras } = armar({ estado: sinGastronomicos });
    const r = await pedir({ manifiesto: sicoss, aplicar: true, huella: "x" });
    expect(r.status).toBe(422);
    expect(r.cuerpo.errores).toEqual([`Novedad ${ID}: "calcular" nombra gastronomicos-cct-389-04, y ese convenio no tiene la calculadora publicada.`]);
    expect(escrituras).toEqual([]);
  });

  it("una nota mal escrita frena la carga entera: tampoco sale la otra novedad", async () => {
    const rota = structuredClone(sicoss);
    rota.novedades[ID].nota.cuerpo.push({ foto: "una.png" });
    rota.novedades[AGRO].detalle = "Otro texto.";
    const { pedir, escrituras } = armar({ estado: enProduccion() });
    const r = await pedir({ manifiesto: rota });
    expect(r.status).toBe(422);
    expect(r.cuerpo.errores).toEqual([`Novedad ${ID}: el bloque ${rota.novedades[ID].nota.cuerpo.length} de la nota tiene que llevar una sola de estas claves: parrafo, subtitulo, lista, tabla.`]);
    expect(escrituras).toEqual([]);
  });
});

describe("API de cargas: comprobar", () => {
  it("con la clave, dice el UID de la cuenta de cargas y si puede subir archivos, sin leer ni escribir", async () => {
    const { pedir, lecturas, escrituras } = armar();
    const r = await pedir({ comprobar: true });
    expect(r.status).toBe(200);
    expect(r.cuerpo).toEqual({ modo: "comprobacion", cuenta: { uid: "uid-de-la-cuenta-de-cargas" }, archivos: true });
    expect((await armar({ conStorage: false }).pedir({ comprobar: true })).cuerpo.archivos).toBe(false);
    expect(lecturas).toEqual([]);
    expect(escrituras).toEqual([]);
  });

  it("sin la clave no dice nada", async () => {
    expect((await armar().pedir({ comprobar: true }, { clave: "otra-clave-cualquiera-de-mas-de-32-caracteres" })).status).toBe(401);
  });

  it("si el sitio no tiene la cuenta, o la cuenta no inicia sesión, lo dice", async () => {
    expect((await armar({ conEscritura: false }).pedir({ comprobar: true })).status).toBe(503);
    const r = await armar({ falla: "no se pudo iniciar sesión con la cuenta de cargas." }).pedir({ comprobar: true });
    expect(r.status).toBe(502);
    expect(r.cuerpo.error).toContain("no se pudo iniciar sesión");
  });

  it("comprobar con cualquier valor que no sea true es un pedido común", async () => {
    expect((await armar().pedir({ comprobar: "true" })).status).toBe(400);
  });
});
