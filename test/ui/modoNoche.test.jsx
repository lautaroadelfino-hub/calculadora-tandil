// @vitest-environment jsdom
// test/ui/modoNoche.test.jsx
// El modo noche, del lado del navegador (dueño, 29/11/2026): qué queda
// guardado (lib/tema.js), el guion que lo aplica antes del primer pintado, el
// interruptor (components/InterruptorDeNoche.jsx), dónde va en la barra
// (components/Header.jsx) y quién lo cuida al cambiar de página
// (components/Marco.jsx).
//
// Los colores de noche y sus contrastes están en test/modoNoche.test.js, que
// corre en Node porque lee la hoja de estilos. Acá jsdom no carga CSS: de la
// forma sólo se puede mirar que las clases estén escritas.

import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, within, fireEvent, cleanup, act } from "@testing-library/react";

const ruta = vi.hoisted(() => ({ actual: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => ruta.actual }));
// `prefetch` no pasa al <a>: el Link de Next tampoco lo escribe, y el del
// sitio (components/Link.jsx) lo manda siempre.
vi.mock("next/link", () => ({
  default: ({ href, children, prefetch, ...resto }) => (
    <a href={href} {...resto}>
      {children}
    </a>
  ),
}));

import {
  CLAVE_DEL_TEMA,
  COLOR_DEL_NAVEGADOR,
  GUION_DEL_TEMA,
  META_DE_NOCHE,
  alCambiarElTema,
  aplicarTema,
  conFundido,
  estaDeNoche,
  guardarTema,
  sinModoNoche,
  temaElegido,
} from "../../lib/tema.js";
import InterruptorDeNoche from "../../components/InterruptorDeNoche.jsx";
import Header from "../../components/Header.jsx";
import Marco from "../../components/Marco.jsx";
import { LINKS_NAVEGACION } from "../../lib/herramientas.js";

const raiz = () => document.documentElement;
const tema = () => raiz().getAttribute("data-tema");
// El navegador usa el primer <meta name="theme-color"> que encuentra.
const metasDelColor = () => [...document.querySelectorAll('meta[name="theme-color"]')];
const colorDelNavegador = () => metasDelColor()[0]?.getAttribute("content");
const clases = (elemento) => (elemento.getAttribute("class") || "").split(/\s+/);
const interruptor = () => screen.getByRole("switch", { name: "Modo noche" });
/** Como si el navegador estuviera en esa página (el guion lee location.pathname). */
const irA = (pathname) => window.history.replaceState(null, "", pathname);
/** El guion del <head>, corrido como lo corre el navegador: suelto, sin módulos. */
const correrElGuion = () => new Function(GUION_DEL_TEMA)();

beforeEach(() => {
  // La página arranca como la manda el servidor: de día y con su meta.
  window.localStorage.clear();
  raiz().removeAttribute("data-tema");
  document.head.innerHTML = '<meta name="theme-color" content="#FFFFFF">';
  guardarTema("dia");
  window.localStorage.clear();
  irA("/");
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  ruta.actual = "/";
});

describe("lo que eligió la persona queda en su navegador", () => {
  it("sin nada guardado, el sitio se ve de día", () => {
    expect(temaElegido()).toBe("dia");
  });

  it("lo elegido se guarda con el nombre del sitio y se vuelve a leer", () => {
    expect(CLAVE_DEL_TEMA).toBe("liquidar:tema");
    guardarTema("noche");
    expect(window.localStorage.getItem(CLAVE_DEL_TEMA)).toBe("noche");
    expect(temaElegido()).toBe("noche");
    // Apagarlo también se guarda: es una elección, no la falta de una.
    guardarTema("dia");
    expect(window.localStorage.getItem(CLAVE_DEL_TEMA)).toBe("dia");
    expect(temaElegido()).toBe("dia");
  });

  it("un valor que no es ninguno de los dos cuenta como de día", () => {
    window.localStorage.setItem(CLAVE_DEL_TEMA, "oscuro");
    expect(temaElegido()).toBe("dia");
    guardarTema("cualquier cosa");
    expect(window.localStorage.getItem(CLAVE_DEL_TEMA)).toBe("dia");
  });

  it("si el navegador no deja guardar, no se rompe: la elección dura mientras la página está abierta", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("almacenamiento bloqueado");
    });
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("almacenamiento bloqueado");
    });
    expect(temaElegido()).toBe("dia");
    expect(() => guardarTema("noche")).not.toThrow();
    expect(temaElegido()).toBe("noche");
    guardarTema("dia");
    expect(temaElegido()).toBe("dia");
  });

  it("si el navegador lee pero no deja guardar (almacenamiento lleno), lo elegido vale igual mientras la página está abierta", () => {
    const guardar = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("almacenamiento lleno");
    });
    guardarTema("noche");
    expect(window.localStorage.getItem(CLAVE_DEL_TEMA)).toBeNull();
    expect(temaElegido()).toBe("noche");
    // Cuando vuelve a poder guardar, manda lo guardado.
    guardar.mockRestore();
    guardarTema("dia");
    expect(window.localStorage.getItem(CLAVE_DEL_TEMA)).toBe("dia");
    expect(temaElegido()).toBe("dia");
  });

  it("si se borran los datos del sitio, vuelve a ser de día: lo guardado es lo que manda", () => {
    guardarTema("noche");
    expect(temaElegido()).toBe("noche");
    window.localStorage.clear();
    expect(temaElegido()).toBe("dia");
  });
});

describe("aplicar el tema", () => {
  it("de noche el <html> lleva data-tema=\"noche\" y la barra del navegador toma el color del fondo oscuro", () => {
    expect(aplicarTema("noche", "/")).toBe(true);
    expect(tema()).toBe("noche");
    expect(estaDeNoche()).toBe(true);
    expect(colorDelNavegador()).toBe(COLOR_DEL_NAVEGADOR.noche);
  });

  it("de día no queda ni el atributo ni nada agregado: es la página tal como la manda el servidor", () => {
    const comoLaMandaElServidor = document.head.innerHTML;
    aplicarTema("noche", "/");
    expect(aplicarTema("dia", "/")).toBe(false);
    expect(raiz().hasAttribute("data-tema")).toBe(false);
    expect(estaDeNoche()).toBe(false);
    expect(colorDelNavegador()).toBe(COLOR_DEL_NAVEGADOR.dia);
    expect(document.head.innerHTML).toBe(comoLaMandaElServidor);
  });

  it("el color de noche va en un meta propio, primero en el <head>: el del servidor es de React y no se toca", () => {
    const delServidor = metasDelColor()[0];
    aplicarTema("noche", "/");
    const [primero, segundo, ...resto] = metasDelColor();
    expect(primero.id).toBe(META_DE_NOCHE);
    expect(primero).toBe(document.head.firstChild);
    expect(segundo).toBe(delServidor);
    expect(delServidor.getAttribute("content")).toBe("#FFFFFF");
    expect(resto).toHaveLength(0);

    // Al navegar React vuelve a escribir el suyo, o lo saca y pone otro: el de noche sigue mandando.
    delServidor.remove();
    document.head.insertAdjacentHTML("beforeend", '<meta name="theme-color" content="#FFFFFF">');
    expect(colorDelNavegador()).toBe(COLOR_DEL_NAVEGADOR.noche);
  });

  it("aplicarlo de nuevo no lo duplica, y si algo quedó adelante lo vuelve a poner primero", () => {
    aplicarTema("noche", "/");
    aplicarTema("noche", "/acuerdos");
    expect(document.querySelectorAll(`#${META_DE_NOCHE}`)).toHaveLength(1);

    document.head.insertAdjacentHTML("afterbegin", '<meta name="theme-color" content="#FFFFFF">');
    expect(colorDelNavegador()).toBe("#FFFFFF");
    aplicarTema("noche", "/novedades");
    expect(colorDelNavegador()).toBe(COLOR_DEL_NAVEGADOR.noche);
    expect(document.querySelectorAll(`#${META_DE_NOCHE}`)).toHaveLength(1);
  });

  it("el panel de administración se ve siempre de día, aunque esté elegida la noche", () => {
    for (const pagina of ["/admin", "/admin/", "/admin/escalas"]) {
      expect(sinModoNoche(pagina), pagina).toBe(true);
      aplicarTema("noche", "/");
      expect(aplicarTema("noche", pagina), pagina).toBe(false);
      expect(raiz().hasAttribute("data-tema"), pagina).toBe(false);
    }
    // Sólo el panel: una página que empiece parecido no cuenta, y el ingreso tampoco.
    for (const pagina of ["/", "/administracion", "/login", "/calcular/comercio-cct-130-75", "/acuerdos", undefined, ""]) {
      expect(sinModoNoche(pagina), String(pagina)).toBe(false);
    }
  });

  it("sin decirle la página, usa la del navegador", () => {
    irA("/admin");
    expect(aplicarTema("noche")).toBe(false);
    irA("/novedades");
    expect(aplicarTema("noche")).toBe(true);
  });

  it("avisa a quien escucha sólo cuando de verdad cambia, y deja de avisar al que se va", () => {
    const oyente = vi.fn();
    const dejarDeEscuchar = alCambiarElTema(oyente);
    aplicarTema("dia", "/");
    expect(oyente).not.toHaveBeenCalled();
    aplicarTema("noche", "/");
    aplicarTema("noche", "/acuerdos");
    expect(oyente).toHaveBeenCalledTimes(1);
    aplicarTema("noche", "/admin");
    expect(oyente).toHaveBeenCalledTimes(2);
    dejarDeEscuchar();
    aplicarTema("noche", "/");
    expect(oyente).toHaveBeenCalledTimes(2);
  });

  it("si la página no trae el meta del servidor, igual cambia el tema y el color del navegador", () => {
    document.head.innerHTML = "";
    expect(() => aplicarTema("noche", "/")).not.toThrow();
    expect(tema()).toBe("noche");
    expect(colorDelNavegador()).toBe(COLOR_DEL_NAVEGADOR.noche);
    aplicarTema("dia", "/");
    expect(metasDelColor()).toHaveLength(0);
  });
});

describe("el fundido al cambiar de tema", () => {
  // jsdom no tiene fundidos: se le presta uno que hace el cambio en el acto, como hace el navegador un cuadro después.
  const prestarFundido = (implementacion) => {
    const fundido = vi.fn(implementacion);
    document.startViewTransition = fundido;
    return fundido;
  };
  const conMenosMovimiento = (si) => {
    window.matchMedia = vi.fn((consulta) => ({ matches: si && consulta.includes("prefers-reduced-motion: reduce"), media: consulta }));
  };

  afterEach(() => {
    delete document.startViewTransition;
    delete window.matchMedia;
  });

  it("donde el navegador no sabe hacerlo, el cambio se hace en el acto", () => {
    expect(document.startViewTransition).toBeUndefined();
    const cambio = vi.fn();
    conFundido(cambio);
    expect(cambio).toHaveBeenCalledTimes(1);
  });

  it("donde sabe, el cambio se le entrega al fundido del navegador, una sola vez", () => {
    conMenosMovimiento(false);
    const fundido = prestarFundido((hacer) => {
      hacer();
      return { ready: Promise.resolve(), finished: Promise.resolve(), updateCallbackDone: Promise.resolve() };
    });
    const cambio = vi.fn();
    conFundido(cambio);
    expect(fundido).toHaveBeenCalledTimes(1);
    expect(cambio).toHaveBeenCalledTimes(1);
  });

  it("con animaciones reducidas no hay fundido", () => {
    conMenosMovimiento(true);
    const fundido = prestarFundido();
    const cambio = vi.fn();
    conFundido(cambio);
    expect(fundido).not.toHaveBeenCalled();
    expect(cambio).toHaveBeenCalledTimes(1);
  });

  it("si el fundido falla al empezar, el cambio se hace igual y una sola vez", () => {
    conMenosMovimiento(false);
    prestarFundido(() => {
      throw new Error("no se pudo");
    });
    const cambio = vi.fn();
    expect(() => conFundido(cambio)).not.toThrow();
    expect(cambio).toHaveBeenCalledTimes(1);

    // Y si alcanzó a hacer el cambio antes de fallar, no se repite.
    prestarFundido((hacer) => {
      hacer();
      throw new Error("falló después");
    });
    const otro = vi.fn();
    conFundido(otro);
    expect(otro).toHaveBeenCalledTimes(1);
  });

  it("si el navegador cancela el fundido, no queda un error suelto", async () => {
    conMenosMovimiento(false);
    const cancelado = () => Promise.reject(new DOMException("Transition was skipped", "AbortError"));
    prestarFundido((hacer) => {
      hacer();
      return { ready: cancelado(), finished: cancelado(), updateCallbackDone: Promise.resolve() };
    });
    const sueltos = [];
    const anotar = (e) => sueltos.push(e);
    process.on("unhandledRejection", anotar);
    conFundido(() => {});
    await new Promise((listo) => setTimeout(listo, 20));
    process.off("unhandledRejection", anotar);
    expect(sueltos).toEqual([]);
  });

  it("el interruptor cambia con fundido, y con animaciones reducidas sin él", () => {
    conMenosMovimiento(false);
    const fundido = prestarFundido((hacer) => {
      hacer();
      return {};
    });
    render(<InterruptorDeNoche />);
    fireEvent.click(interruptor());
    expect(fundido).toHaveBeenCalledTimes(1);
    expect(tema()).toBe("noche");
    expect(window.localStorage.getItem(CLAVE_DEL_TEMA)).toBe("noche");

    conMenosMovimiento(true);
    fireEvent.click(interruptor());
    expect(fundido).toHaveBeenCalledTimes(1);
    expect(raiz().hasAttribute("data-tema")).toBe(false);
  });

  it("lo elegido se guarda antes de que empiece el fundido: si la página se cierra en el medio, no se pierde", () => {
    conMenosMovimiento(false);
    let guardadoAlEmpezar = null;
    prestarFundido(() => {
      guardadoAlEmpezar = window.localStorage.getItem(CLAVE_DEL_TEMA);
      return {};
    });
    render(<InterruptorDeNoche />);
    fireEvent.click(interruptor());
    expect(guardadoAlEmpezar).toBe("noche");
  });
});

describe("el guion del <head>, que corre antes del primer pintado", () => {
  const PAGINAS = ["/", "/calcular/comercio-cct-130-75", "/acuerdos/camioneros-cct-40-89", "/login", "/admin", "/admin/escalas", "/administracion"];

  it.each(PAGINAS)("con la noche elegida deja %s igual que aplicarTema", (pagina) => {
    window.localStorage.setItem(CLAVE_DEL_TEMA, "noche");
    irA(pagina);
    correrElGuion();
    const conElGuion = { tema: tema(), color: colorDelNavegador(), cabeza: document.head.innerHTML };

    raiz().removeAttribute("data-tema");
    document.head.innerHTML = '<meta name="theme-color" content="#FFFFFF">';
    aplicarTema(temaElegido(), pagina);
    // El mismo atributo y el mismo <head>, meta por meta.
    expect(conElGuion).toEqual({ tema: tema(), color: colorDelNavegador(), cabeza: document.head.innerHTML });
    // Y no es que los dos no hagan nada: de noche en todas, menos en el panel.
    const enElPanel = pagina === "/admin" || pagina === "/admin/escalas";
    expect(conElGuion.tema).toBe(enElPanel ? null : "noche");
    expect(conElGuion.color).toBe(enElPanel ? COLOR_DEL_NAVEGADOR.dia : COLOR_DEL_NAVEGADOR.noche);
  });

  it("lo que deja el guion lo reconoce después aplicarTema: no queda un meta de más al apagar la noche", () => {
    window.localStorage.setItem(CLAVE_DEL_TEMA, "noche");
    correrElGuion();
    aplicarTema("noche", "/");
    expect(document.querySelectorAll(`#${META_DE_NOCHE}`)).toHaveLength(1);
    aplicarTema("dia", "/");
    expect(document.head.innerHTML).toBe('<meta name="theme-color" content="#FFFFFF">');
  });

  it.each([null, "dia", "oscuro"])("con %s guardado no toca nada: la página queda de día", (guardado) => {
    if (guardado) window.localStorage.setItem(CLAVE_DEL_TEMA, guardado);
    correrElGuion();
    expect(raiz().hasAttribute("data-tema")).toBe(false);
    expect(colorDelNavegador()).toBe("#FFFFFF");
  });

  it("si el navegador no deja leer lo guardado, no tira ningún error y la página queda de día", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("almacenamiento bloqueado");
    });
    expect(correrElGuion).not.toThrow();
    expect(raiz().hasAttribute("data-tema")).toBe(false);
  });

  it("no depende de que el meta del servidor ya esté leído (el guion puede ir antes en el <head>)", () => {
    window.localStorage.setItem(CLAVE_DEL_TEMA, "noche");
    document.head.innerHTML = "";
    expect(correrElGuion).not.toThrow();
    expect(tema()).toBe("noche");
    expect(colorDelNavegador()).toBe(COLOR_DEL_NAVEGADOR.noche);
    // Cuando después llega el del servidor, queda detrás.
    document.head.insertAdjacentHTML("beforeend", '<meta name="theme-color" content="#FFFFFF">');
    expect(colorDelNavegador()).toBe(COLOR_DEL_NAVEGADOR.noche);
  });

  it("es una sola expresión, sin nada que cierre la etiqueta en la que va", () => {
    expect(GUION_DEL_TEMA).not.toMatch(/<\/?script|<!--/i);
    expect(GUION_DEL_TEMA).not.toMatch(/\bimport\b|\brequire\b/);
    expect(GUION_DEL_TEMA.split("\n")).toHaveLength(1);
  });
});

describe("el interruptor", () => {
  it("para un lector de pantalla es un interruptor que se llama \"Modo noche\" y arranca apagado", () => {
    render(<InterruptorDeNoche />);
    const boton = interruptor();
    expect(boton.tagName).toBe("BUTTON");
    // `type="button"`: adentro de un formulario no lo manda.
    expect(boton.getAttribute("type")).toBe("button");
    expect(boton.getAttribute("aria-checked")).toBe("false");
    expect(boton.textContent).toBe("");
  });

  it("al tocarlo prende la noche, lo dice y lo deja guardado; al tocarlo de nuevo, la apaga", () => {
    render(<InterruptorDeNoche />);
    fireEvent.click(interruptor());
    expect(tema()).toBe("noche");
    expect(interruptor().getAttribute("aria-checked")).toBe("true");
    expect(window.localStorage.getItem(CLAVE_DEL_TEMA)).toBe("noche");
    expect(colorDelNavegador()).toBe(COLOR_DEL_NAVEGADOR.noche);

    fireEvent.click(interruptor());
    expect(raiz().hasAttribute("data-tema")).toBe(false);
    expect(interruptor().getAttribute("aria-checked")).toBe("false");
    expect(window.localStorage.getItem(CLAVE_DEL_TEMA)).toBe("dia");
    expect(colorDelNavegador()).toBe(COLOR_DEL_NAVEGADOR.dia);
  });

  it("si la página ya cargó de noche (lo puso el guion), aparece prendido", () => {
    window.localStorage.setItem(CLAVE_DEL_TEMA, "noche");
    correrElGuion();
    render(<InterruptorDeNoche />);
    expect(interruptor().getAttribute("aria-checked")).toBe("true");
  });

  it("sigue al tema aunque lo cambie otro: dos interruptores en la página dicen lo mismo", () => {
    render(
      <>
        <InterruptorDeNoche />
        <InterruptorDeNoche />
      </>
    );
    const [uno, otro] = screen.getAllByRole("switch");
    fireEvent.click(uno);
    expect(otro.getAttribute("aria-checked")).toBe("true");
    act(() => {
      aplicarTema("dia", "/");
    });
    expect(uno.getAttribute("aria-checked")).toBe("false");
    expect(otro.getAttribute("aria-checked")).toBe("false");
  });

  it("cómo se ve no depende de React: la perilla y el dibujo salen del atributo del <html> (clases noche:)", () => {
    render(<InterruptorDeNoche />);
    const perilla = interruptor().querySelector("[data-perilla]");
    // De día a la izquierda; de noche se corre lo que le deja la pista en cada tamaño.
    expect(clases(perilla)).toEqual(expect.arrayContaining(["noche:translate-x-4", "min-[520px]:noche:translate-x-6"]));
    // El sol se va de noche y la luna sólo se ve de noche.
    expect(clases(perilla.querySelector('[data-dibujo="sol"]'))).toContain("noche:hidden");
    expect(clases(perilla.querySelector('[data-dibujo="luna"]'))).toEqual(expect.arrayContaining(["hidden", "noche:block"]));
    // Ninguna clase se decide con el estado: prendido y apagado llevan las mismas.
    const apagado = interruptor().outerHTML.replace(/aria-checked="[a-z]+"/, "");
    fireEvent.click(interruptor());
    expect(interruptor().outerHTML.replace(/aria-checked="[a-z]+"/, "")).toBe(apagado);
  });

  it("el sol y la luna son su único dibujo y un lector no los lee", () => {
    render(<InterruptorDeNoche />);
    const dibujos = interruptor().querySelectorAll("svg");
    expect([...dibujos].map((d) => d.getAttribute("data-dibujo"))).toEqual(["sol", "luna"]);
    for (const dibujo of dibujos) expect(dibujo.closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it("se toca en 44 px de alto en los dos tamaños, aunque se vea de 24 y de 28", () => {
    render(<InterruptorDeNoche />);
    const pista = clases(interruptor());
    // El `after` se cuenta desde adentro del borde (1,5 px arriba y 1,5 abajo).
    // Chico: 24 px (h-6) menos el borde, 21, más 11,5 arriba y 11,5 abajo.
    // Desde 520 px: 28 (h-7) menos el borde, 25, más 9,5 y 9,5. Con 10 y 8 medía 42 (3/12/2026).
    expect(pista).toEqual(expect.arrayContaining(["h-6", "w-10", "border-[1.5px]", "after:absolute", "after:-inset-y-[11.5px]", "after:content-['']"]));
    expect(pista).toEqual(expect.arrayContaining(["min-[520px]:h-7", "min-[520px]:w-[52px]", "min-[520px]:after:-inset-y-[9.5px]"]));
  });

  it("el foco se ve, y con animaciones reducidas la perilla no se desliza", () => {
    render(<InterruptorDeNoche />);
    expect(clases(interruptor())).toEqual(expect.arrayContaining(["focus-visible:outline-[3px]", "focus-visible:outline-principal", "motion-reduce:transition-none"]));
    expect(clases(interruptor().querySelector("[data-perilla]"))).toContain("motion-reduce:transition-none");
  });
});

describe("el interruptor, en la barra de arriba", () => {
  const CON_UNO_DE_MAS = [...LINKS_NAVEGACION, { href: "/aguinaldo", texto: "Aguinaldo" }];
  /** ¿`a` está antes que `b` en el HTML (que es el orden del Tab)? */
  const antes = (a, b) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

  it.each(["barra", "escenario"])("en la variante %s hay uno solo, adentro de la barra y después de los links", (variante) => {
    render(<Header variante={variante} />);
    expect(screen.getAllByRole("switch")).toHaveLength(1);
    const barra = screen.getByRole("banner");
    expect(barra.contains(interruptor())).toBe(true);
    const links = within(screen.getByRole("navigation", { name: "Principal" })).getAllByRole("link");
    expect(antes(links.at(-1), interruptor())).toBe(true);
    // No va adentro de la navegación: no es un link a una página.
    expect(screen.getByRole("navigation", { name: "Principal" }).contains(interruptor())).toBe(false);
  });

  it.each(["barra", "escenario"])("con el menú del celular (%s), va antes del botón del menú", (variante) => {
    render(<Header variante={variante} links={CON_UNO_DE_MAS} />);
    expect(screen.getAllByRole("switch")).toHaveLength(1);
    expect(antes(interruptor(), screen.getByRole("button", { name: /menú/ }))).toBe(true);
    // Con el menú hay lugar de sobra: no se esconde en ningún ancho.
    expect(clases(interruptor())).not.toContain("max-[344px]:hidden");
  });

  it("en el panel de administración la barra no lo lleva: ahí no hay modo noche", () => {
    for (const pagina of ["/admin", "/admin/escalas"]) {
      ruta.actual = pagina;
      render(<Header />);
      expect(screen.queryByRole("switch"), pagina).toBeNull();
      // Y los links quedan como antes de que existiera el interruptor.
      for (const link of within(screen.getByRole("navigation", { name: "Principal" })).getAllByRole("link")) {
        expect(clases(link).some((c) => c.startsWith("min-[344px]:")), pagina).toBe(false);
      }
      // El nombre también: sin interruptor entra desde 520 px, no desde 600.
      const nombre = screen.getByRole("link", { name: "LiquidAR, inicio" }).querySelector("span:not([aria-hidden])");
      expect(clases(nombre), pagina).toEqual(expect.arrayContaining(["hidden", "min-[520px]:inline"]));
      expect(clases(nombre), pagina).not.toContain("min-[600px]:inline");
      cleanup();
    }
    ruta.actual = "/login";
    render(<Header />);
    expect(screen.getByRole("switch")).toBeTruthy();
  });

  it("en la barra pegada del celular entra al lado de los tres links desde 344 px; más angosto, no se muestra", () => {
    render(<Header />);
    expect(clases(interruptor())).toContain("max-[344px]:hidden");
    // El corte es uno solo: los links cambian de medida desde 344 px y el interruptor se esconde por debajo de 344.
    // Desde ese ancho los links se achican lo justo para hacerle lugar.
    for (const link of within(screen.getByRole("navigation", { name: "Principal" })).getAllByRole("link")) {
      expect(clases(link)).toEqual(
        expect.arrayContaining(["min-[344px]:px-[clamp(5px,calc(8vw-22.5px),12px)]", "min-[344px]:text-[clamp(12.5px,3.6vw,15px)]", "h-11", "whitespace-nowrap"])
      );
    }
    // El nombre de la marca vuelve cuando entra con todo lo demás.
    const nombre = screen.getByRole("link", { name: "LiquidAR, inicio" }).querySelector("span:not([aria-hidden])");
    expect(clases(nombre)).toEqual(expect.arrayContaining(["hidden", "min-[600px]:inline"]));
  });

  it("en la portada del celular va en el primer renglón, con la marca, y los links en el segundo", () => {
    render(<Header variante="escenario" />);
    // Sin `order` la marca queda primera. En el celular: marca, interruptor (2) y links (3).
    expect(clases(interruptor())).toEqual(expect.arrayContaining(["order-2", "ml-auto", "sm:order-3"]));
    expect(clases(screen.getByRole("navigation", { name: "Principal" }))).toEqual(
      expect.arrayContaining(["order-3", "basis-full", "sm:order-2", "sm:basis-auto", "sm:ml-auto"])
    );
    // El interruptor de la portada no se esconde nunca: en ese renglón sobra lugar.
    expect(clases(interruptor())).not.toContain("max-[344px]:hidden");
  });

  it("el isotipo queda en espejo de noche: cuadrado del color principal, letras menta de día y bosque de noche", () => {
    render(<Header />);
    const isotipo = screen.getByRole("link", { name: "LiquidAR, inicio" }).querySelector('span[aria-hidden="true"]');
    expect(isotipo.textContent).toBe("AR");
    expect(clases(isotipo)).toEqual(expect.arrayContaining(["bg-principal", "text-menta", "noche:text-bosque"]));
  });
});

describe("el marco cuida el tema al cambiar de página", () => {
  const pagina = (pathname, contenido = "contenido") => {
    ruta.actual = pathname;
    return (
      <Marco>
        <p>{contenido}</p>
      </Marco>
    );
  };

  it("al cargar una página aplica lo elegido (en desarrollo React borra el atributo que puso el guion)", () => {
    window.localStorage.setItem(CLAVE_DEL_TEMA, "noche");
    render(pagina("/acuerdos"));
    expect(tema()).toBe("noche");
    expect(interruptor().getAttribute("aria-checked")).toBe("true");
  });

  it("también en la portada, que no lleva la barra del marco", () => {
    window.localStorage.setItem(CLAVE_DEL_TEMA, "noche");
    render(pagina("/"));
    expect(tema()).toBe("noche");
  });

  it("al entrar al panel de administración la noche se apaga, y al salir vuelve: lo elegido no se pierde", () => {
    window.localStorage.setItem(CLAVE_DEL_TEMA, "noche");
    const { rerender } = render(pagina("/acuerdos"));
    expect(tema()).toBe("noche");

    rerender(pagina("/admin"));
    expect(raiz().hasAttribute("data-tema")).toBe(false);
    expect(screen.queryByRole("switch")).toBeNull();
    expect(window.localStorage.getItem(CLAVE_DEL_TEMA)).toBe("noche");

    rerender(pagina("/novedades"));
    expect(tema()).toBe("noche");
    expect(interruptor().getAttribute("aria-checked")).toBe("true");
  });

  it("si la persona lo cambia en otra pestaña, ésta la sigue", () => {
    render(pagina("/acuerdos"));
    expect(interruptor().getAttribute("aria-checked")).toBe("false");

    window.localStorage.setItem(CLAVE_DEL_TEMA, "noche");
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: CLAVE_DEL_TEMA, newValue: "noche" }));
    });
    expect(tema()).toBe("noche");
    expect(interruptor().getAttribute("aria-checked")).toBe("true");

    // Lo que se guarde con otro nombre no es asunto suyo.
    window.localStorage.setItem(CLAVE_DEL_TEMA, "dia");
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: "liquidar:sesion", newValue: "1" }));
    });
    expect(tema()).toBe("noche");
  });

  it("si se borran los datos del sitio, la pestaña vuelve a verse de día aunque la noche la haya prendido ella", () => {
    render(pagina("/acuerdos"));
    fireEvent.click(interruptor());
    expect(tema()).toBe("noche");

    // Borrar todo lo guardado del sitio les llega a las otras pestañas con `key: null`.
    window.localStorage.clear();
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: null }));
    });
    expect(raiz().hasAttribute("data-tema")).toBe(false);
    expect(interruptor().getAttribute("aria-checked")).toBe("false");
  });

  it("al volver con \"atrás\" a una página que el navegador tenía guardada, se pone al día", () => {
    render(pagina("/acuerdos"));
    // Mientras estaba guardada, la persona prendió la noche en otra página.
    window.localStorage.setItem(CLAVE_DEL_TEMA, "noche");
    act(() => {
      window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
    });
    expect(tema()).toBe("noche");
    expect(interruptor().getAttribute("aria-checked")).toBe("true");
  });

  it("una carga común no vuelve a aplicar nada: ya lo hizo al montarse", () => {
    render(pagina("/acuerdos"));
    window.localStorage.setItem(CLAVE_DEL_TEMA, "noche");
    act(() => {
      window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: false }));
    });
    expect(raiz().hasAttribute("data-tema")).toBe(false);
  });

  it("al irse deja de escuchar a las otras pestañas y a la vuelta con \"atrás\"", () => {
    const { unmount } = render(pagina("/acuerdos"));
    unmount();
    window.localStorage.setItem(CLAVE_DEL_TEMA, "noche");
    window.dispatchEvent(new StorageEvent("storage", { key: CLAVE_DEL_TEMA, newValue: "noche" }));
    expect(raiz().hasAttribute("data-tema")).toBe(false);
    window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
    expect(raiz().hasAttribute("data-tema")).toBe(false);
  });
});
