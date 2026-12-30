// test/visitas.test.js
// El contador de visitas (lib/visitas.js): a quién suma, a quién no, y que los
// totales del panel sean personas distintas.

import { describe, it, expect, vi, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import {
  COLECCION,
  COOKIE,
  DIAS_DE_LA_COOKIE,
  TOPE_DEL_AVISO,
  atenderVisita,
  cookieDe,
  esRobot,
  marcasDe,
  resumenDeVisitas,
  sumasDeVisita,
} from "../lib/visitas.js";
import { lunesArgentino } from "../lib/calificaciones.js";

const COMERCIO = "comercio-cct-130-75";
const CAMIONEROS = "camioneros-cct-40-89";
const GASTRONOMICOS = "gastronomicos-cct-389-04";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1";

/** Las sumas como texto: "entraron.dia". */
const textos = (sumas) => sumas.map((ruta) => ruta.join("."));
const los3 = (grupo) => ["dia", "semana", "mes"].map((plazo) => `${grupo}.${plazo}`);
/** Lo que el navegador devuelve la próxima vez: el valor de la cookie, sin sus atributos. */
const valorDe = (cookie) => cookie.slice(`${COOKIE}=`.length, cookie.indexOf(";"));
/** Las once de la mañana de ese día en la Argentina. */
const alas11 = (dia) => new Date(`${dia}T11:00:00-03:00`);

afterEach(() => vi.restoreAllMocks());

describe("la cookie", () => {
  it("lleva fechas y nada más: la de dos personas que hicieron lo mismo es la misma", () => {
    const marcas = new Map([["entro", "2026-12-27"], [COMERCIO, "2026-12-26"]]);
    expect(cookieDe(marcas)).toBe(
      "visitas=entro:2026-12-27|comercio-cct-130-75:2026-12-26; Path=/api/visitas; Max-Age=3456000; HttpOnly; Secure; SameSite=Lax",
    );
  });

  it("dura más que un mes: si no, alguien que vuelve a fin de mes contaría dos veces", () => {
    expect(DIAS_DE_LA_COOKIE).toBeGreaterThan(31);
  });

  it("se lee como se escribió", () => {
    const marcas = new Map([["entro", "2026-12-27"], [COMERCIO, "2026-12-26"]]);
    expect(marcasDe(valorDe(cookieDe(marcas)), "2026-12-27")).toEqual(marcas);
  });

  it("lo que esté mal escrito, sea imposible o de un día que no llegó no se cree", () => {
    const hoy = "2026-12-27";
    expect(marcasDe(undefined, hoy).size).toBe(0);
    expect(marcasDe("cualquier cosa", hoy).size).toBe(0);
    expect(marcasDe("entro:2026-12-28", hoy).size).toBe(0);
    expect(marcasDe("entro:2026-02-31|entro:2026-00-10|entro:27/12/2026", hoy).size).toBe(0);
    expect([...marcasDe(`<b>:2026-12-01|${COMERCIO}:2026-12-01|entro`, hoy)]).toEqual([[COMERCIO, "2026-12-01"]]);
  });
});

describe("a quién suma", () => {
  const marcas = (objeto = {}) => new Map(Object.entries(objeto));

  it("la primera vez cuenta en el día, en la semana y en el mes; la segunda del día, en nada", () => {
    expect(textos(sumasDeVisita(marcas(), "2026-12-22"))).toEqual(los3("entraron"));
    expect(sumasDeVisita(marcas({ entro: "2026-12-22" }), "2026-12-22")).toEqual([]);
  });

  it("al día siguiente cuenta sólo en el día; el lunes, también en la semana; el 1.º, también en el mes", () => {
    // El 22/12/2026 es martes y el 28, lunes. El 1/1/2027 cae viernes, en la semana del 28.
    expect(textos(sumasDeVisita(marcas({ entro: "2026-12-22" }), "2026-12-23"))).toEqual(["entraron.dia"]);
    expect(textos(sumasDeVisita(marcas({ entro: "2026-12-27" }), "2026-12-28"))).toEqual(["entraron.dia", "entraron.semana"]);
    expect(textos(sumasDeVisita(marcas({ entro: "2026-12-28" }), "2027-01-01"))).toEqual(["entraron.dia", "entraron.mes"]);
    expect(textos(sumasDeVisita(marcas({ entro: "2026-12-25" }), "2027-01-04"))).toEqual(los3("entraron"));
  });

  it("quien ve un recibo también entró: si no estaba contado, va en el mismo aviso", () => {
    expect(textos(sumasDeVisita(marcas(), "2026-12-22", COMERCIO))).toEqual([...los3("entraron"), ...los3("calcularon"), ...los3(`convenios.${COMERCIO}`)]);
    expect(textos(sumasDeVisita(marcas({ entro: "2026-12-22" }), "2026-12-22", COMERCIO))).toEqual([...los3("calcularon"), ...los3(`convenios.${COMERCIO}`)]);
  });

  it("el segundo recibo del día no suma; el de otro convenio suma sólo en ese convenio", () => {
    const yaCalculo = { entro: "2026-12-22", [COMERCIO]: "2026-12-22" };
    expect(sumasDeVisita(marcas(yaCalculo), "2026-12-22", COMERCIO)).toEqual([]);
    expect(textos(sumasDeVisita(marcas(yaCalculo), "2026-12-22", CAMIONEROS))).toEqual(los3(`convenios.${CAMIONEROS}`));
  });

  it("haber entrado no es haber calculado", () => {
    // Entró todos los días y no calculó nunca: su primer recibo cuenta en los tres plazos.
    expect(textos(sumasDeVisita(marcas({ entro: "2026-12-22" }), "2026-12-23", COMERCIO))).toEqual([
      "entraron.dia", ...los3("calcularon"), ...los3(`convenios.${COMERCIO}`),
    ]);
  });
});

describe("los robots", () => {
  it("se los reconoce por el nombre", () => {
    for (const ua of [
      "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Googlebot/2.1; +http://www.google.com/bot.html) Chrome/142.0.0.0 Safari/537.36",
      "Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Mobile Safari/537.36 (compatible; Google-InspectionTool/1.0;)",
      "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm) Chrome/142.0.0.0 Safari/537.36",
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/142.0.0.0 Safari/537.36",
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36 Chrome-Lighthouse",
      "",
      null,
    ]) expect(esRobot(ua), String(ua)).toBe(true);
  });

  it("una persona no es un robot, ni aunque su celular sea un Cubot", () => {
    for (const ua of [
      IPHONE,
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36",
      "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Mobile Safari/537.36",
      "Mozilla/5.0 (Linux; Android 13; CUBOT P80) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
      "Mozilla/5.0 (Linux; Android 14; SM-A146M; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/142.0.0.0 Mobile Safari/537.36 Instagram 400.0.0.0",
    ]) expect(esRobot(ua), ua).toBe(false);
  });
});

describe("cada aviso", () => {
  /** Un aviso que se cuenta, con lo que cada test quiera cambiar. */
  const pedido = (cambios = {}) => ({
    origen: "https://liquidar.ar",
    navegador: IPHONE,
    cookie: undefined,
    leerAviso: vi.fn(async () => "{}"),
    existeConvenio: vi.fn(async (id) => id === COMERCIO),
    sumar: vi.fn(async () => {}),
    ahora: alas11("2026-12-22"),
    ...cambios,
  });
  const vioUnRecibo = (id) => async () => JSON.stringify({ convenio: id });

  it("alguien que entra: suma y deja la cookie", async () => {
    const p = pedido();
    expect(await atenderVisita(p)).toEqual({ status: 204, cookie: cookieDe(new Map([["entro", "2026-12-22"]])) });
    expect(p.sumar).toHaveBeenCalledTimes(1);
    expect(p.sumar).toHaveBeenCalledWith("2026-12-22", [["entraron", "dia"], ["entraron", "semana"], ["entraron", "mes"]]);
    expect(p.existeConvenio).not.toHaveBeenCalled();
  });

  it("alguien que ve un recibo: la cookie recuerda el convenio y conserva lo anterior", async () => {
    const p = pedido({ leerAviso: vioUnRecibo(COMERCIO), cookie: `entro:2026-12-22|${CAMIONEROS}:2026-12-10` });
    const { status, cookie } = await atenderVisita(p);
    expect(status).toBe(204);
    expect(valorDe(cookie)).toBe(`entro:2026-12-22|${CAMIONEROS}:2026-12-10|${COMERCIO}:2026-12-22`);
    // Ya había calculado este mes (Camioneros, el 10): no es la primera vez del mes.
    expect(textos(p.sumar.mock.calls[0][1])).toEqual(["calcularon.dia", "calcularon.semana", ...los3(`convenios.${COMERCIO}`)]);
  });

  it("a quien ya se contó no se escribe nada ni se le cambia la cookie", async () => {
    const p = pedido({ leerAviso: vioUnRecibo(COMERCIO), cookie: `entro:2026-12-22|${COMERCIO}:2026-12-22` });
    expect(await atenderVisita(p)).toEqual({ status: 204, cookie: null });
    expect(p.sumar).not.toHaveBeenCalled();
    expect(p.existeConvenio).not.toHaveBeenCalled();
  });

  it("el día es el de la Argentina: a las 22 del 22 en Tandil ya es 23 en Londres", async () => {
    const p = pedido({ ahora: new Date("2026-12-23T01:00:00Z") });
    await atenderVisita(p);
    expect(p.sumar.mock.calls[0][0]).toBe("2026-12-22");
  });

  it("no cuenta en la PC ni en una vista previa, ni desde otro sitio, ni a un robot", async () => {
    // Sin la cuenta de cargas no hay con qué sumar: sólo está en la Production de Cloudflare.
    expect(await atenderVisita(pedido({ sumar: null }))).toEqual({ status: 204, cookie: null });
    for (const origen of ["https://calculadora-tandil.pages.dev", "http://localhost:3000", "https://liquidar.ar.ejemplo.com", "null", null]) {
      const p = pedido({ origen });
      expect(await atenderVisita(p), String(origen)).toEqual({ status: 204, cookie: null });
      expect(p.sumar).not.toHaveBeenCalled();
    }
    const robot = pedido({ navegador: "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" });
    expect(await atenderVisita(robot)).toEqual({ status: 204, cookie: null });
    expect(robot.sumar).not.toHaveBeenCalled();
    // A ninguno se le lee el pedido.
    expect(robot.leerAviso).not.toHaveBeenCalled();
    // Con www también es el sitio.
    const conWww = pedido({ origen: "https://www.liquidar.ar" });
    await atenderVisita(conWww);
    expect(conWww.sumar).toHaveBeenCalledTimes(1);
  });

  it("un aviso que no se entiende, o de un convenio que no está publicado, no suma", async () => {
    const malos = ["", "hola", "null", '{"convenio":7}', '{"convenio":"Comercio CCT"}', '{"convenio":"a.b"}', `{}${" ".repeat(TOPE_DEL_AVISO)}`, null];
    for (const texto of [...malos, '{"convenio":"un-convenio-inventado"}']) {
      const p = pedido({ leerAviso: async () => texto });
      expect(await atenderVisita(p), String(texto)).toEqual({ status: 400, cookie: null });
      expect(p.sumar).not.toHaveBeenCalled();
    }
  });

  it("si no se pudo guardar no deja la cookie, así el próximo aviso lo vuelve a intentar", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const p = pedido({ sumar: async () => { throw new Error("Firestore no aceptó la suma (HTTP 403): Missing or insufficient permissions."); } });
    expect(await atenderVisita(p)).toEqual({ status: 503, cookie: null });
    expect(error).toHaveBeenCalledWith("[visitas] No se pudo sumar: Firestore no aceptó la suma (HTTP 403): Missing or insufficient permissions.");
    const sinBase = pedido({ leerAviso: vioUnRecibo(COMERCIO), existeConvenio: async () => { throw new Error("No se pudo leer la base de datos (HTTP 500)."); } });
    expect(await atenderVisita(sinBase)).toEqual({ status: 503, cookie: null });
    expect(sinBase.sumar).not.toHaveBeenCalled();
  });
});

describe("lo que muestra el panel", () => {
  /** Una base de mentira que suma como Firestore. */
  function baseDeMentira() {
    const docs = new Map();
    const sumar = async (dia, sumas) => {
      if (!docs.has(dia)) docs.set(dia, { dia });
      for (const ruta of sumas) {
        let nivel = docs.get(dia);
        for (const parte of ruta.slice(0, -1)) nivel = nivel[parte] ??= {};
        nivel[ruta.at(-1)] = (nivel[ruta.at(-1)] ?? 0) + 1;
      }
    };
    return { sumar, documentos: () => [...docs.values()] };
  }

  it("son personas distintas: cien personas durante diez semanas, contra la cuenta hecha a mano", async () => {
    // Un azar que da siempre lo mismo (mulberry32).
    let semilla = 20261227;
    const azar = () => {
      semilla = (semilla + 0x6d2b79f5) | 0;
      let t = Math.imul(semilla ^ (semilla >>> 15), 1 | semilla);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const dias = Array.from({ length: 70 }, (_, i) => new Date(Date.UTC(2026, 10, 10 + i)).toISOString().slice(0, 10));
    const periodos = { dia: (d) => d, semana: (d) => lunesArgentino(alas11(d)), mes: (d) => d.slice(0, 7) };
    const base = baseDeMentira();
    // La cuenta a mano: quiénes hubo en cada período, por nombre.
    const quienes = { entraron: {}, calcularon: {}, [COMERCIO]: {}, [CAMIONEROS]: {}, [GASTRONOMICOS]: {} };
    const anotar = (grupo, dia, persona) => {
      for (const [plazo, de] of Object.entries(periodos)) ((quienes[grupo][plazo] ??= {})[de(dia)] ??= new Set()).add(persona);
    };

    const navegadores = Array.from({ length: 100 }, () => ({ cookie: undefined, puestaEl: null, frecuencia: azar() ** 3 }));
    let avisos = 0;
    for (const [n, dia] of dias.entries()) {
      for (const [persona, navegador] of navegadores.entries()) {
        if (azar() > navegador.frecuencia) continue;
        // El navegador la borra cuando vence.
        if (navegador.puestaEl !== null && n - navegador.puestaEl >= DIAS_DE_LA_COOKIE) navegador.cookie = undefined;
        const visita = [{}, ...Array.from({ length: Math.floor(azar() * 5) }, () => ({ convenio: [COMERCIO, CAMIONEROS, GASTRONOMICOS][Math.floor(azar() ** 2 * 3)] }))];
        // A veces el primer aviso se pierde y el recibo llega solo.
        if (visita.length > 1 && azar() < 0.2) visita.shift();
        for (const aviso of visita) {
          avisos++;
          const { status, cookie } = await atenderVisita({
            origen: "https://liquidar.ar", navegador: IPHONE, cookie: navegador.cookie, leerAviso: async () => JSON.stringify(aviso),
            existeConvenio: async () => true, sumar: base.sumar, ahora: alas11(dia),
          });
          expect(status).toBe(204);
          if (cookie) [navegador.cookie, navegador.puestaEl] = [valorDe(cookie), n];
          anotar("entraron", dia, persona);
          if (aviso.convenio) {
            anotar("calcularon", dia, persona);
            anotar(aviso.convenio, dia, persona);
          }
        }
      }
    }
    expect(avisos).toBeGreaterThan(2000);

    const resumen = resumenDeVisitas(base.documentos(), dias.at(-1));
    for (const plazo of Object.keys(periodos)) {
      const claves = [...new Set(dias.map(periodos[plazo]))].reverse();
      const hubo = (grupo, clave) => quienes[grupo][plazo]?.[clave]?.size ?? 0;
      expect(resumen[plazo].map((f) => f.clave)).toEqual(claves);
      expect(resumen[plazo].map((f) => [f.entraron, f.calcularon])).toEqual(claves.map((c) => [hubo("entraron", c), hubo("calcularon", c)]));
      for (const id of [COMERCIO, CAMIONEROS, GASTRONOMICOS]) {
        expect(resumen[plazo].map((f) => f.convenios[id] ?? 0)).toEqual(claves.map((c) => hubo(id, c)));
      }
    }
  });

  it("lo más nuevo primero, con los días sin nadie en cero y lo que está en curso marcado", () => {
    const documentos = [
      { dia: "2026-12-30", entraron: { dia: 4, semana: 3, mes: 1 }, calcularon: { dia: 2, semana: 2, mes: 1 }, convenios: { [COMERCIO]: { dia: 2, semana: 2, mes: 1 } } },
      { dia: "2027-01-02", entraron: { dia: 5, semana: 4, mes: 5 } },
    ];
    const { desde, dia, semana, mes } = resumenDeVisitas(documentos, "2027-01-04");
    expect(desde).toBe("2026-12-30");
    expect(dia.map((f) => [f.clave, f.entraron, f.calcularon, f.enCurso])).toEqual([
      ["2027-01-04", 0, 0, true], ["2027-01-03", 0, 0, false], ["2027-01-02", 5, 0, false],
      ["2027-01-01", 0, 0, false], ["2026-12-31", 0, 0, false], ["2026-12-30", 4, 2, false],
    ]);
    // La semana del 28/12 cruza el año: sus dos días van juntos.
    expect(semana.map((f) => [f.clave, f.entraron, f.enCurso])).toEqual([["2027-01-04", 0, true], ["2026-12-28", 7, false]]);
    expect(mes.map((f) => [f.clave, f.entraron, f.convenios])).toEqual([["2027-01", 5, {}], ["2026-12", 1, { [COMERCIO]: 1 }]]);
  });

  it("antes de la primera visita hay un día, una semana y un mes en cero", () => {
    const { desde, ...filas } = resumenDeVisitas([], "2026-12-27");
    expect(desde).toBeNull();
    expect(Object.values(filas).map((f) => f.map((x) => [x.clave, x.entraron, x.enCurso]))).toEqual([
      [["2026-12-27", 0, true]], [["2026-12-21", 0, true]], [["2026-12", 0, true]],
    ]);
  });
});

describe("las reglas de Firestore", () => {
  it("escribe sólo la cuenta de cargas y lee sólo el administrador", () => {
    const reglas = readFileSync(new URL("../firestore.rules", import.meta.url), "utf8");
    const [, bloque] = reglas.match(new RegExp(`match /${COLECCION}/\\{dia\\} \\{([^}]*)\\}`));
    expect(bloque.match(/allow [^;]*;/g)).toEqual(["allow read: if esAdmin();", "allow create, update: if esCargas();"]);
  });
});
