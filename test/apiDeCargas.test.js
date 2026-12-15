// test/apiDeCargas.test.js
// La API de cargas (lib/apiDeCargas.js) escribe en la base de un sitio
// público: se prueba que sin la clave no haga nada, que el ensayo no escriba,
// y que aplicar escriba exactamente lo que se ensayó, con su respaldo. La
// carga de prueba es la de verdad: docs/acuerdos/camioneros-2026-09-18 sobre
// los fixtures de producción.

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { atenderCarga, canonico, claveCorrecta, huellaDe, LARGO_MINIMO_DE_CLAVE, TOPE_DEL_CUERPO } from "../lib/apiDeCargas.js";
import { planDeCarga } from "../lib/cargaDeMes.js";
import { CAMPOS_DEL_CONVENIO_AL_PUBLICAR } from "../lib/publicarEscala.js";
import camioneros from "./fixtures/camioneros-cct-40-89.convenio.json";
import escalasCamioneros from "./fixtures/camioneros-cct-40-89.escalas.json";
import semilla from "../data/contribuciones.seed.json";

const CLAVE = "k".repeat(48);
const AHORA = new Date("2026-12-14T21:30:05.123Z");
const carpeta = new URL("../docs/acuerdos/camioneros-2026-09-18/", import.meta.url);
const manifiesto = JSON.parse(readFileSync(new URL("carga.json", carpeta), "utf8"));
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

function armar({ estado = estadoVivo(), conEscritura = true, falla = null } = {}) {
  const escrituras = [];
  const lecturas = [];
  const base = {
    leer: async (m) => { lecturas.push(m); return estado; },
    escribir: conEscritura ? async (carga) => { if (falla) throw new Error(falla); escrituras.push(carga); } : null,
  };
  const pedir = (cuerpo, { clave = CLAVE, entorno = { clave: CLAVE }, crudo } = {}) => {
    let leido = 0;
    const promesa = atenderCarga({
      autorizacion: clave == null ? null : `Bearer ${clave}`,
      leerCuerpo: async () => { leido++; return crudo !== undefined ? crudo : JSON.stringify(cuerpo); },
      entorno,
      base,
      ahora: AHORA,
    });
    return promesa.then((r) => ({ ...r, leido }));
  };
  return { pedir, escrituras, lecturas, estado };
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
