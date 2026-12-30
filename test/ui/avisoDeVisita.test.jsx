// @vitest-environment jsdom
// test/ui/avisoDeVisita.test.jsx
// La parte del contador de visitas que corre en el navegador
// (lib/avisoDeVisita.js y components/AvisoDeVisita.jsx): cuándo avisa, qué
// manda y a quién no cuenta. La red está simulada. Lo que hace el servidor con
// cada aviso lo prueba test/visitas.test.js.

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, cleanup } from "@testing-library/react";
import layout from "../../app/layout.js?raw";
import { marcarSesion } from "../../lib/sesion.js";

const COMERCIO = "comercio-cct-130-75";
const CAMIONEROS = "camioneros-cct-40-89";

/** Deja correr lo que quedó pendiente (los avisos salen después de lo que se está haciendo). */
const asentar = () => new Promise((listo) => setTimeout(listo, 0));
/** Lo que se mandó, en orden. */
const mandados = () => fetch.mock.calls.map(([, opciones]) => JSON.parse(opciones.body));
const verse = (estado) => {
  vi.spyOn(document, "visibilityState", "get").mockReturnValue(estado);
  document.dispatchEvent(new Event("visibilitychange"));
};

let avisarEntrada;
let avisarCalculo;
let AvisoDeVisita;
beforeEach(async () => {
  vi.useFakeTimers({ now: new Date("2026-12-27T15:00:00Z"), toFake: ["Date"] });
  vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 204 })));
  window.localStorage.clear();
  window.history.replaceState(null, "", "/");
  // Lo que la página ya avisó queda en el módulo: cada test es una página nueva.
  vi.resetModules();
  ({ avisarEntrada, avisarCalculo } = await import("../../lib/avisoDeVisita.js"));
  ({ default: AvisoDeVisita } = await import("../../components/AvisoDeVisita.jsx"));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("qué manda", () => {
  it("al entrar, un aviso vacío a la ruta del sitio, que sale aunque la persona se vaya", async () => {
    avisarEntrada();
    await asentar();
    expect(fetch).toHaveBeenCalledTimes(1);
    const [ruta, opciones] = fetch.mock.calls[0];
    expect(ruta).toBe("/api/visitas");
    expect(opciones).toMatchObject({ method: "POST", body: "{}", keepalive: true });
  });

  it("al ver un recibo, sólo el convenio: ni el sueldo ni la categoría", async () => {
    window.history.replaceState(null, "", "/calcular/comercio-cct-130-75?categoria=Vendedor+B");
    avisarCalculo(COMERCIO);
    await asentar();
    expect(mandados()).toEqual([{ convenio: COMERCIO }]);
  });

  it("una vez por día cada cosa, aunque recalcule veinte veces", async () => {
    for (let i = 0; i < 20; i++) {
      avisarEntrada();
      avisarCalculo(COMERCIO);
    }
    avisarCalculo(CAMIONEROS);
    await asentar();
    expect(mandados()).toEqual([{}, { convenio: COMERCIO }, { convenio: CAMIONEROS }]);
  });

  it("con la misma página abierta al día siguiente, avisa de nuevo; el día cambia a la medianoche argentina", async () => {
    avisarEntrada();
    vi.setSystemTime(new Date("2026-12-28T02:59:00Z")); // 23:59 del 27
    avisarEntrada();
    await asentar();
    expect(fetch).toHaveBeenCalledTimes(1);
    vi.setSystemTime(new Date("2026-12-28T03:01:00Z")); // 0:01 del 28
    avisarEntrada();
    await asentar();
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});

describe("de a uno", () => {
  it("el segundo aviso espera al primero: tiene que llevar la cookie que dejó", async () => {
    let contestar;
    fetch.mockImplementationOnce(() => new Promise((listo) => { contestar = listo; }));
    avisarEntrada();
    avisarCalculo(COMERCIO);
    await asentar();
    expect(mandados()).toEqual([{}]);
    contestar(new Response(null, { status: 204 }));
    await asentar();
    expect(mandados()).toEqual([{}, { convenio: COMERCIO }]);
  });

  it("entre pestañas también, si el navegador sabe hacerlo", async () => {
    const request = vi.fn((_nombre, hacer) => hacer());
    vi.stubGlobal("navigator", { cookieEnabled: true, locks: { request } });
    avisarEntrada();
    await asentar();
    expect(request).toHaveBeenCalledWith("liquidar:visitas", expect.any(Function));
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("si un aviso se pierde no lo repite, ni frena al que sigue", async () => {
    fetch.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    avisarEntrada();
    avisarEntrada();
    avisarCalculo(COMERCIO);
    await asentar();
    expect(mandados()).toEqual([{}, { convenio: COMERCIO }]);
  });
});

describe("a quién no cuenta", () => {
  const nadie = async () => {
    avisarEntrada();
    avisarCalculo(COMERCIO);
    await asentar();
    expect(fetch).not.toHaveBeenCalled();
  };

  it("a quien está en el panel o en el acceso", async () => {
    for (const ruta of ["/admin", "/login"]) {
      window.history.replaceState(null, "", ruta);
      await nadie();
    }
  });

  it("al dueño, que mira su sitio con la sesión del panel abierta", async () => {
    marcarSesion();
    await nadie();
  });

  it("a un navegador manejado por un programa, ni a uno que no guarda cookies", async () => {
    vi.stubGlobal("navigator", { cookieEnabled: true, webdriver: true });
    await nadie();
    vi.stubGlobal("navigator", { cookieEnabled: false });
    await nadie();
  });
});

describe("en las páginas", () => {
  it("va en el layout, que es el de todas", () => {
    expect(layout).toContain("<AvisoDeVisita />");
  });

  it("no dibuja nada y avisa al abrir la página", async () => {
    const { container } = render(<AvisoDeVisita />);
    await asentar();
    expect(container.innerHTML).toBe("");
    expect(mandados()).toEqual([{}]);
  });

  it("una página que todavía nadie ve no cuenta hasta que se la mira", async () => {
    verse("hidden");
    render(<AvisoDeVisita />);
    await asentar();
    expect(fetch).not.toHaveBeenCalled();
    verse("visible");
    await asentar();
    expect(mandados()).toEqual([{}]);
  });

  it("una pestaña que quedó abierta de ayer cuenta hoy, cuando la persona vuelve", async () => {
    render(<AvisoDeVisita />);
    verse("hidden");
    vi.setSystemTime(new Date("2026-12-28T12:00:00Z"));
    await asentar();
    expect(fetch).toHaveBeenCalledTimes(1);
    verse("visible");
    await asentar();
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});
