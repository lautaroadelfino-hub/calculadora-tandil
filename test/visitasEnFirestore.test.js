// test/visitasEnFirestore.test.js
// Qué le pide a Google el contador de visitas, con una red de mentira: que
// sume (y no que escriba un total), con la sesión de la cuenta de cargas y sin
// iniciar una por visita. Y la ruta entera, del pedido del navegador a la
// respuesta (app/api/visitas/route.js).

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";

const COMMIT = "https://firestore.googleapis.com/v1/projects/liquidar-f01ab/databases/(default)/documents:commit";
const DATOS = { apiKey: "clave-publica", email: "cargas@liquidar.ar", password: "secreta" };
const COMERCIO = "comercio-cct-130-75";
const NAVEGADOR = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36";
const contestar = (cuerpo, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { "Content-Type": "application/json" } });

/** Los pedidos que salieron, y lo que contesta cada servicio (cada test lo cambia). */
let pedidos;
let contesta;
const inicios = () => pedidos.filter((p) => p.url.includes("signInWithPassword"));
const sumas = () => pedidos.filter((p) => p.url === COMMIT);

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-27T15:00:00Z"), toFake: ["Date"] });
  vi.stubEnv("NEXT_PUBLIC_FIREBASE_PROJECT_ID", "liquidar-f01ab");
  // La sesión queda guardada en el módulo: cada test arranca con uno nuevo.
  vi.resetModules();
  pedidos = [];
  contesta = {
    sesion: () => contestar({ idToken: `ficha-${inicios().length}`, localId: "uid-de-cargas" }),
    suma: () => contestar({ writeResults: [] }),
    convenio: () => contestar({ fields: { activo: { booleanValue: true } } }),
  };
  vi.stubGlobal("fetch", vi.fn(async (url, opciones) => {
    pedidos.push({ url: String(url), ...opciones });
    if (String(url).includes("signInWithPassword")) return contesta.sesion();
    return String(url) === COMMIT ? contesta.suma() : contesta.convenio();
  }));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("la escritura", () => {
  const cargar = () => import("../lib/visitasEnFirestore.js");

  it("sin los datos de la cuenta no hay con qué sumar", async () => {
    const { sumadorDeVisitas } = await cargar();
    expect(sumadorDeVisitas()).toBeNull();
    for (const falta of Object.keys(DATOS)) expect(sumadorDeVisitas({ ...DATOS, [falta]: "" })).toBeNull();
  });

  it("suma uno en cada campo del documento del día, sin pisar el resto", async () => {
    const { sumadorDeVisitas } = await cargar();
    await sumadorDeVisitas(DATOS)("2026-12-27", [["entraron", "dia"], ["calcularon", "mes"], ["convenios", COMERCIO, "semana"]]);
    expect(sumas()).toHaveLength(1);
    expect(sumas()[0].method).toBe("POST");
    expect(sumas()[0].headers.Authorization).toBe("Bearer ficha-1");
    expect(JSON.parse(sumas()[0].body)).toEqual({
      writes: [
        {
          update: { name: "projects/liquidar-f01ab/databases/(default)/documents/visitas/2026-12-27", fields: { dia: { stringValue: "2026-12-27" } } },
          // Sin la máscara, Firestore reemplazaría el documento y se perdería lo contado en el día.
          updateMask: { fieldPaths: ["dia"] },
          updateTransforms: [
            { fieldPath: "entraron.dia", increment: { integerValue: "1" } },
            { fieldPath: "calcularon.mes", increment: { integerValue: "1" } },
            { fieldPath: "convenios.`comercio-cct-130-75`.semana", increment: { integerValue: "1" } },
          ],
        },
      ],
    });
  });

  it("inicia sesión una vez y la usa casi una hora", async () => {
    const { sumadorDeVisitas } = await cargar();
    const sumar = () => sumadorDeVisitas(DATOS)("2026-12-27", [["entraron", "dia"]]);
    await sumar();
    vi.setSystemTime(new Date("2026-12-27T15:45:00Z"));
    await sumar();
    expect(inicios()).toHaveLength(1);
    // La de Firebase vence a la hora.
    vi.setSystemTime(new Date("2026-12-27T15:55:00Z"));
    await sumar();
    expect(inicios()).toHaveLength(2);
    expect(sumas().map((p) => p.headers.Authorization)).toEqual(["Bearer ficha-1", "Bearer ficha-1", "Bearer ficha-2"]);
  });

  it("si la sesión dejó de valer inicia otra, una sola vez", async () => {
    const { sumadorDeVisitas } = await cargar();
    const sumar = () => sumadorDeVisitas(DATOS)("2026-12-27", [["entraron", "dia"]]);
    contesta.suma = () => (sumas().length === 1 ? contestar({ error: { message: "Token expired." } }, 401) : contestar({}));
    await sumar();
    expect(sumas().map((p) => p.headers.Authorization)).toEqual(["Bearer ficha-1", "Bearer ficha-2"]);

    pedidos = [];
    contesta.suma = () => contestar({ error: { message: "Token expired." } }, 401);
    await expect(sumar()).rejects.toThrow("Firestore no aceptó la suma (HTTP 401): Token expired.");
    expect(sumas()).toHaveLength(2);
  });

  it("si faltan las reglas lo dice, y no lo intenta de nuevo", async () => {
    const { sumadorDeVisitas } = await cargar();
    contesta.suma = () => contestar({ error: { message: "Missing or insufficient permissions." } }, 403);
    await expect(sumadorDeVisitas(DATOS)("2026-12-27", [["entraron", "dia"]])).rejects.toThrow("Firestore no aceptó la suma (HTTP 403): Missing or insufficient permissions.");
    expect(sumas()).toHaveLength(1);
  });
});

describe("la ruta", () => {
  const avisar = async (cuerpo, cabeceras = {}) => {
    const { POST } = await import("../app/api/visitas/route.js");
    return POST(new NextRequest("https://liquidar.ar/api/visitas", {
      method: "POST",
      headers: { origin: "https://liquidar.ar", "user-agent": NAVEGADOR, "content-type": "application/json", ...cabeceras },
      body: JSON.stringify(cuerpo),
    }));
  };
  const enProduccion = () => {
    vi.stubEnv("NEXT_PUBLIC_FIREBASE_API_KEY", DATOS.apiKey);
    vi.stubEnv("CARGAS_EMAIL", DATOS.email);
    vi.stubEnv("CARGAS_PASSWORD", DATOS.password);
  };
  const campos = (pedido) => JSON.parse(pedido.body).writes[0].updateTransforms.map((t) => t.fieldPath);

  it("alguien entra y después ve un recibo: dos sumas y una cookie que las recuerda", async () => {
    enProduccion();
    const entro = await avisar({});
    expect(entro.status).toBe(204);
    expect(entro.headers.get("cache-control")).toBe("no-store");
    expect(entro.headers.get("set-cookie")).toBe("visitas=entro:2026-12-27; Path=/api/visitas; Max-Age=3456000; HttpOnly; Secure; SameSite=Lax");
    expect(campos(sumas()[0])).toEqual(["entraron.dia", "entraron.semana", "entraron.mes"]);

    const calculo = await avisar({ convenio: COMERCIO }, { cookie: "otra=1; visitas=entro:2026-12-27" });
    expect(calculo.status).toBe(204);
    expect(calculo.headers.get("set-cookie")).toMatch(/^visitas=entro:2026-12-27\|comercio-cct-130-75:2026-12-27; /);
    expect(campos(sumas()[1])).toEqual(["calcularon.dia", "calcularon.semana", "calcularon.mes", ...["dia", "semana", "mes"].map((p) => `convenios.\`${COMERCIO}\`.${p}`)]);
    // Las dos con la misma sesión.
    expect(inicios()).toHaveLength(1);

    // La tercera ya no suma nada.
    const denuevo = await avisar({ convenio: COMERCIO }, { cookie: "visitas=entro:2026-12-27|comercio-cct-130-75:2026-12-27" });
    expect([denuevo.status, denuevo.headers.get("set-cookie")]).toEqual([204, null]);
    expect(sumas()).toHaveLength(2);
  });

  it("en la PC y en una vista previa, donde no está la cuenta, contesta que sí y no hace nada", async () => {
    const r = await avisar({});
    expect([r.status, r.headers.get("set-cookie")]).toEqual([204, null]);
    expect(pedidos).toEqual([]);
  });

  it("un convenio que no existe o que todavía no se publicó no suma", async () => {
    enProduccion();
    contesta.convenio = () => contestar({}, 404);
    expect((await avisar({ convenio: "inventado" })).status).toBe(400);
    contesta.convenio = () => contestar({ fields: { activo: { booleanValue: false } } });
    expect((await avisar({ convenio: "uocra-cct-76-75" })).status).toBe(400);
    expect(sumas()).toEqual([]);
  });

  it("un pedido enorme no se lee", async () => {
    enProduccion();
    const r = await avisar({ convenio: COMERCIO }, { "content-length": "5000000" });
    expect(r.status).toBe(400);
    expect(pedidos).toEqual([]);
  });

  it("si Firestore no lo aceptó contesta 503 y no deja la cookie", async () => {
    enProduccion();
    vi.spyOn(console, "error").mockImplementation(() => {});
    contesta.suma = () => contestar({ error: { message: "Missing or insufficient permissions." } }, 403);
    const r = await avisar({});
    expect([r.status, r.headers.get("set-cookie")]).toEqual([503, null]);
  });
});
