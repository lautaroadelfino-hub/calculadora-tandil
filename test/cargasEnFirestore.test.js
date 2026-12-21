// test/cargasEnFirestore.test.js
// La cuenta de cargas (lib/cargasEnFirestore.js) habla con tres servicios de
// Google. Acá se revisa qué les pide, con una red de mentira: que la subida
// vaya a donde la lee el panel, que la dirección de descarga tenga la forma
// de las que ya están guardadas, y que todo lo de una carga viaje en una sola
// escritura. Y qué lee de la base para armar el plan: desde el 21/12/2026,
// con una nota (lib/notas.js), también qué convenios tienen calculadora.

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const BALDE = "liquidar-f01ab.firebasestorage.app";
const RUTA = "acuerdos/camioneros-cct-40-89/2026-12-01-escala_salarial_diciembre_2026.pdf";
let cuentaDeCargas;
let urlDeDescarga;
let leerEstadoDeCarga;
let pedidos;

const contestar = (cuerpo, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { "Content-Type": "application/json" } });

beforeEach(async () => {
  vi.stubEnv("NEXT_PUBLIC_FIREBASE_PROJECT_ID", "liquidar-f01ab");
  vi.resetModules();
  ({ cuentaDeCargas, urlDeDescarga, leerEstadoDeCarga } = await import("../lib/cargasEnFirestore.js"));
  pedidos = [];
  vi.stubGlobal("fetch", vi.fn(async (url, opciones) => {
    pedidos.push({ url: String(url), ...opciones });
    if (String(url).includes("signInWithPassword")) return contestar({ idToken: "ficha-de-sesion", localId: "uid-de-cargas" });
    if (String(url).includes("firebasestorage")) return contestar({ name: RUTA, bucket: BALDE, downloadTokens: "11111111-2222-3333-4444-555555555555" });
    return contestar({ writeResults: [] });
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

const DATOS = { apiKey: "clave-publica", email: "cargas@liquidar.ar", password: "secreta", bucket: BALDE };

describe("la cuenta de cargas", () => {
  it("sin sus datos no hay cuenta; sin balde no sube archivos", () => {
    expect(cuentaDeCargas()).toBeNull();
    expect(cuentaDeCargas({ ...DATOS, password: "" })).toBeNull();
    expect(cuentaDeCargas({ ...DATOS, email: undefined })).toBeNull();
    const sinBalde = cuentaDeCargas({ ...DATOS, bucket: undefined });
    expect(sinBalde.subir).toBeNull();
    expect(typeof sinBalde.escribir).toBe("function");
  });

  it("comprobar inicia sesión y devuelve el UID", async () => {
    expect(await cuentaDeCargas(DATOS).comprobar()).toEqual({ uid: "uid-de-cargas" });
    expect(pedidos).toHaveLength(1);
    expect(pedidos[0].url).toBe("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=clave-publica");
    expect(JSON.parse(pedidos[0].body)).toEqual({ email: "cargas@liquidar.ar", password: "secreta", returnSecureToken: true });
  });

  it("sube el archivo a su ruta con la sesión y devuelve la dirección de descarga que guarda el panel", async () => {
    const bytes = new Uint8Array([0x25, 0x50, 0x44, 0x46]);
    const { url } = await cuentaDeCargas(DATOS).subir({ ruta: RUTA, tipo: "application/pdf", bytes });
    const subida = pedidos[1];
    expect(subida.url).toBe(`https://firebasestorage.googleapis.com/v0/b/${BALDE}/o?uploadType=media&name=${encodeURIComponent(RUTA)}`);
    expect(subida.method).toBe("POST");
    expect(subida.headers).toEqual({ "Content-Type": "application/pdf", Authorization: "Firebase ficha-de-sesion" });
    expect(subida.body).toBe(bytes);
    // La forma de las que ya están en la base (acuerdos/…%2F…?alt=media&token=…).
    expect(url).toBe(`https://firebasestorage.googleapis.com/v0/b/${BALDE}/o/acuerdos%2Fcamioneros-cct-40-89%2F2026-12-01-escala_salarial_diciembre_2026.pdf?alt=media&token=11111111-2222-3333-4444-555555555555`);
  });

  it("la dirección sirve aunque Storage no devuelva la ficha: la lectura es pública", () => {
    expect(urlDeDescarga(BALDE, RUTA, "")).toBe(`https://firebasestorage.googleapis.com/v0/b/${BALDE}/o/${encodeURIComponent(RUTA)}?alt=media`);
  });

  it("subir y escribir en el mismo pedido usan una sola sesión, y la carga viaja en una sola escritura", async () => {
    const cuenta = cuentaDeCargas(DATOS);
    await cuenta.subir({ ruta: RUTA, tipo: "application/pdf", bytes: new Uint8Array(1) });
    await cuenta.escribir({
      escritos: [
        { ruta: "acuerdos/Epb2fUfgNUXYb0hUIgVe", campos: { vigencia: "noviembre 2026", actualizadoEl: "2026-12-15T00:00:00.000Z" }, mascara: ["vigencia", "actualizadoEl"] },
        { ruta: "novedades/camioneros-escala-2026-12", campos: { title: "Un título", url: null, published: true } },
      ],
      respaldo: { ruta: "cargas/20261215T000000Z-abcdef12", campos: { huella: "abc" } },
    });
    expect(pedidos.filter((p) => p.url.includes("signInWithPassword"))).toHaveLength(1);
    const escritura = pedidos.at(-1);
    expect(escritura.url).toBe("https://firestore.googleapis.com/v1/projects/liquidar-f01ab/databases/(default)/documents:commit");
    expect(escritura.headers.Authorization).toBe("Bearer ficha-de-sesion");
    const { writes } = JSON.parse(escritura.body);
    expect(writes).toHaveLength(3);
    expect(writes[0].update.name).toBe("projects/liquidar-f01ab/databases/(default)/documents/acuerdos/Epb2fUfgNUXYb0hUIgVe");
    expect(writes[0].updateMask).toEqual({ fieldPaths: ["vigencia", "actualizadoEl"] });
    expect(writes[1].updateMask).toBeUndefined();
    expect(writes[1].update.fields).toEqual({ title: { stringValue: "Un título" }, url: { nullValue: null }, published: { booleanValue: true } });
    // El respaldo no pisa otro.
    expect(writes[2].currentDocument).toEqual({ exists: false });
  });

  it("si Storage o Firestore dicen que no, lo dice con el número y sin detalles internos", async () => {
    fetch.mockImplementation(async (url) => (String(url).includes("signInWithPassword") ? contestar({ idToken: "f", localId: "u" }) : contestar({ error: { message: "Permission denied." } }, 403)));
    const cuenta = cuentaDeCargas(DATOS);
    const callar = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(cuenta.subir({ ruta: RUTA, tipo: "application/pdf", bytes: new Uint8Array(1) })).rejects.toThrow("Storage no aceptó el archivo (HTTP 403).");
    await expect(cuenta.escribir({ escritos: [], respaldo: { ruta: "cargas/x", campos: {} } })).rejects.toThrow("Firestore no aceptó la carga (HTTP 403).");
    callar.mockRestore();
  });

  it("si la cuenta no inicia sesión, no sube ni escribe", async () => {
    fetch.mockImplementation(async () => contestar({ error: { message: "INVALID_LOGIN_CREDENTIALS" } }, 400));
    const callar = vi.spyOn(console, "error").mockImplementation(() => {});
    const cuenta = cuentaDeCargas(DATOS);
    await expect(cuenta.comprobar()).rejects.toThrow("no se pudo iniciar sesión con la cuenta de cargas.");
    await expect(cuenta.subir({ ruta: RUTA, tipo: "application/pdf", bytes: new Uint8Array(1) })).rejects.toThrow("no se pudo iniciar sesión");
    // Un solo pedido: el de la sesión. A Storage no llegó nada.
    expect(fetch).toHaveBeenCalledTimes(1);
    callar.mockRestore();
  });
});

describe("lo que lee de la base para armar el plan", () => {
  const DOCUMENTOS = "projects/liquidar-f01ab/databases/(default)/documents";
  const CONVENIOS = [
    { name: `${DOCUMENTOS}/convenios/camioneros-cct-40-89`, fields: { activo: { booleanValue: true } } },
    { name: `${DOCUMENTOS}/convenios/uocra-cct-76-75`, fields: { activo: { booleanValue: false } } },
  ];
  // Lo que se pidió, sin la dirección de Firestore ni los parámetros: "novedades", "convenios/x/escalas"…
  const leido = () => pedidos.map((p) => decodeURIComponent(new URL(p.url).pathname.split("/documents/")[1] || ""));
  const conNota = { novedades: { "una-nota-2026-12": { fecha: "2026-12-21", titulo: "Un título", general: true, nota: { copete: "Un copete.", cuerpo: [{ parrafo: "Un párrafo." }] } } } };

  beforeEach(() => {
    fetch.mockImplementation(async (url, opciones) => {
      pedidos.push({ url: String(url), ...opciones });
      return contestar(new URL(String(url)).pathname.endsWith("/documents/convenios") ? { documents: CONVENIOS } : {});
    });
  });

  it("con una nota, pide también qué convenios tienen la calculadora publicada: sólo ese campo, y sin caché", async () => {
    const estado = await leerEstadoDeCarga(conNota);
    expect(estado.conveniosVivos).toEqual([{ id: "camioneros-cct-40-89", activo: true }, { id: "uocra-cct-76-75", activo: false }]);
    expect(leido().sort()).toEqual(["acuerdos", "convenios", "novedades", "parametros_contribuciones"]);
    const pedido = pedidos.find((p) => new URL(p.url).pathname.endsWith("/documents/convenios"));
    expect(new URL(pedido.url).searchParams.getAll("mask.fieldPaths")).toEqual(["activo"]);
    // El plan se arma sobre lo que hay en ese instante, no sobre la copia de un minuto.
    expect(pedidos.every((p) => p.next.revalidate === 0)).toBe(true);
  });

  it("sin notas no la pide: una carga de acuerdos o de novedades comunes no depende de esa lectura", async () => {
    const estado = await leerEstadoDeCarga({ convenio: "camioneros-cct-40-89", novedades: { "camioneros-escala-2026-12": { fecha: "2026-12-15", titulo: "Escala de diciembre" } } });
    expect(estado.conveniosVivos).toBeNull();
    expect(leido().sort()).toEqual(["acuerdos", "convenios/camioneros-cct-40-89", "convenios/camioneros-cct-40-89/escalas", "novedades", "parametros_contribuciones"]);
  });

  it("una carga del mes sola no lee acuerdos, novedades ni la lista de convenios", async () => {
    const estado = await leerEstadoDeCarga({ convenio: "camioneros-cct-40-89", escalas: { "2026-12": { csv: "2026-12.csv" } } });
    expect(estado.conveniosVivos).toBeNull();
    expect(estado.acuerdosVivos).toEqual([]);
    expect(estado.novedadesVivas).toEqual([]);
    expect(leido().sort()).toEqual(["convenios/camioneros-cct-40-89", "convenios/camioneros-cct-40-89/escalas", "parametros_contribuciones"]);
  });
});
