// @vitest-environment jsdom
// test/ui/portada.test.jsx
// La portada (components/Portada.jsx), dibujada en un DOM con convenios de
// prueba. Es el directorio del sitio: una sola grilla en orden alfabético, con
// buscador cuando hay muchos, sin grupos por sector (rediseño "Portada D",
// decidido por el dueño el 27 y 28/11/2026).
//
// jsdom no tiene layout ni hojas de estilo: acá se prueba qué hay en la
// página y qué pasa al escribir o apretar. Cómo se ve (el escenario verde, las
// tarjetas que lo pisan, los anchos) se mira con capturas a 1440 y 390 px.

import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, within, fireEvent, cleanup, act } from "@testing-library/react";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...resto }) => (
    <a href={href} {...resto}>
      {children}
    </a>
  ),
}));

// Hoy no hay ninguna herramienta disponible, así que la sección "Otras
// herramientas" no se dibuja. Para probar que aparece cuando haya una, la
// lista se puede cambiar desde cada test.
const registro = vi.hoisted(() => ({ herramientas: [] }));
vi.mock("@/lib/herramientas", async (importOriginal) => ({
  ...(await importOriginal()),
  herramientasDisponibles: () => registro.herramientas,
}));

import Portada from "../../components/Portada.jsx";
import { UMBRAL_BUSCADOR, UMBRAL_COMPACTA } from "../../lib/directorio.js";
import { SECTORES } from "../../lib/herramientas.js";

afterEach(() => {
  cleanup();
  registro.herramientas = [];
});
beforeEach(() => {
  window.history.replaceState(null, "", "/");
});

// Los tres convenios que hay hoy en producción, en el orden en que NO tienen que salir.
const HOY = [
  { id: "gastronomicos-cct-389-04", nombre: "Gastronómicos (UTHGRA)", cct: "389/04", sector: "gastronomico", ultimo_periodo_nombre: "Noviembre 2026" },
  { id: "comercio-cct-130-75", nombre: "Empleados de Comercio", cct: "130/75", sector: "privado", ultimo_periodo_nombre: "Diciembre 2026" },
  { id: "camioneros-cct-40-89", nombre: "Camioneros", cct: "40/89", sector: "transporte", ultimo_periodo_nombre: "Noviembre 2026" },
];
const ACUERDOS_DE_HOY = {
  "gastronomicos-cct-389-04": "2026-07-24",
  "comercio-cct-130-75": "2026-11-03",
  "camioneros-cct-40-89": "2026-11-01",
};

// Catorce convenios de varios rubros, como en la maqueta "con 14 convenios".
const NOMBRES = [
  ["Aceiteros", "420/05", "privado"],
  ["Bancarios", "18/75", "privado"],
  ["Camioneros", "40/89", "transporte"],
  ["Construcción (UOCRA)", "76/75", "construccion"],
  ["Empleados de Comercio", "130/75", "privado"],
  ["Encargados de edificios", "589/10", "privado"],
  ["Gastronómicos (UTHGRA)", "389/04", "gastronomico"],
  ["Metalúrgicos (UOM)", "260/75", "privado"],
  ["Peones rurales (UATRE)", "Ley 26.727", "rural"],
  // Ningún nombre repite el rótulo de un sector ("Casas particulares"): así
  // el test de abajo puede buscar esos rótulos en la página.
  ["Personal de casas particulares", "Ley 26.844", "domestico"],
  ["Sanidad", "122/75", "privado"],
  ["Seguridad privada", "507/07", "privado"],
  ["Textiles", "500/07", "privado"],
  ["Transporte de pasajeros (UTA)", "460/73", "transporte"],
];
/** Los primeros n convenios de la lista de catorce, desordenados a propósito. */
function convenios(n) {
  return NOMBRES.slice(0, n)
    .map(([nombre, cct, sector], i) => ({ id: `convenio-${i}`, nombre, cct, sector, ultimo_periodo_nombre: "Noviembre 2026" }))
    .reverse();
}

const tarjetas = () => screen.queryAllByRole("article");
const nombresEnPantalla = () => screen.queryAllByRole("heading", { level: 3 }).map((h) => h.textContent);

// jsdom no aplica estilos, así que el tamaño de las tarjetas se mira en lo que
// de verdad lo decide: las clases de cada tarjeta, las columnas de la grilla y
// cuánto pisan las tarjetas el escenario (212 px las grandes, 150 las
// compactas). Si una de las tres no acompaña a las otras, la portada se ve mal.
const clases = (elemento) => elemento.className.split(/\s+/);
const grilla = () => screen.getByRole("region", { name: "Elegí tu convenio" });
const marco = () => screen.getByRole("main").parentElement;
function tamaño() {
  const deTarjetas = tarjetas().map((t) => (clases(t).includes("rounded-tarjeta-compacta") ? "compacta" : clases(t).includes("rounded-tarjeta") ? "grande" : "?"));
  const deGrilla = clases(grilla()).includes("grid-cols-[repeat(auto-fill,minmax(min(250px,100%),1fr))]")
    ? "compacta"
    : clases(grilla()).includes("grid-cols-[repeat(auto-fit,minmax(min(300px,100%),1fr))]")
    ? "grande"
    : "?";
  const deMarco = clases(marco()).includes("grid-rows-[auto_auto_150px_auto]")
    ? "compacta"
    : clases(marco()).includes("grid-rows-[auto_auto_212px_auto]")
    ? "grande"
    : "?";
  return [...new Set([...deTarjetas, deGrilla, deMarco])].join("+");
}
const buscador = () => screen.queryByRole("searchbox");
const estado = () => document.querySelector("[aria-live='polite']").textContent;
const escribir = (texto) => fireEvent.change(buscador(), { target: { value: texto } });

describe("con los tres convenios de hoy", () => {
  it("no hay buscador y hay tres tarjetas en orden alfabético", () => {
    render(<Portada convenios={HOY} ultimosAcuerdos={ACUERDOS_DE_HOY} />);
    expect(buscador()).toBeNull();
    expect(tarjetas()).toHaveLength(3);
    expect(nombresEnPantalla()).toEqual(["Camioneros", "Empleados de Comercio", "Gastronómicos (UTHGRA)"]);
  });

  it("los títulos son los de siempre: no se agregó ni se quitó texto", () => {
    render(<Portada convenios={HOY} ultimosAcuerdos={ACUERDOS_DE_HOY} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Simulá tu recibo de sueldo");
    expect(screen.getByRole("heading", { level: 2 }).textContent).toBe("Elegí tu convenio");
    expect(screen.getByRole("button", { name: "Reportar error / sugerencia" })).toBeTruthy();
    expect(screen.getByText(/© \d{4} LiquidAR\.ar\./)).toBeTruthy();
    expect(screen.getByText(/^Versión v\d+\.\d+\.\d+$/)).toBeTruthy();
    // Sin búsqueda no se anuncia nada.
    expect(estado()).toBe("");
  });

  it("cada tarjeta tiene sus tres links, y los del pie dicen de qué convenio son", () => {
    render(<Portada convenios={HOY} ultimosAcuerdos={ACUERDOS_DE_HOY} />);
    for (const convenio of HOY) {
      const tarjeta = screen.getByRole("heading", { level: 3, name: convenio.nombre }).closest("article");
      const links = within(tarjeta).getAllByRole("link");
      expect(links).toHaveLength(3);
      // El cuerpo de la tarjeta lleva a la calculadora.
      expect(links[0].getAttribute("href")).toBe(`/calcular/${convenio.id}`);
      expect(links[0].textContent).toContain("Calcular");
      const acuerdos = within(tarjeta).getByRole("link", { name: `Acuerdos de ${convenio.nombre}` });
      expect(acuerdos.getAttribute("href")).toBe(`/acuerdos/${convenio.id}`);
      expect(acuerdos.textContent).toBe("Acuerdos");
      const novedades = within(tarjeta).getByRole("link", { name: `Novedades de ${convenio.nombre}` });
      expect(novedades.getAttribute("href")).toBe(`/novedades/${convenio.id}`);
      expect(novedades.textContent).toBe("Novedades");
      // Ningún link adentro de otro: un <a> dentro de un <a> es HTML inválido.
      for (const link of links) expect(link.querySelector("a")).toBeNull();
    }
  });

  it("cada tarjeta dice el CCT, hasta cuándo llegan las escalas y la fecha del último acuerdo", () => {
    render(<Portada convenios={HOY} ultimosAcuerdos={ACUERDOS_DE_HOY} />);
    const comercio = screen.getByRole("heading", { level: 3, name: "Empleados de Comercio" }).closest("article");
    expect(within(comercio).getByText("CCT 130/75")).toBeTruthy();
    expect(within(comercio).getByText("Escalas hasta").nextElementSibling.textContent).toBe("Diciembre 2026");
    expect(within(comercio).getByText("Último acuerdo").nextElementSibling.textContent).toBe("03/11/26");
  });

  it("las tarjetas van grandes: ellas, sus columnas y lo que pisan del escenario", () => {
    render(<Portada convenios={HOY} />);
    expect(tamaño()).toBe("grande");
  });

  it("no hay dibujos: ni imágenes ni íconos (la lupa llega con el buscador)", () => {
    const { container } = render(<Portada convenios={HOY} ultimosAcuerdos={ACUERDOS_DE_HOY} />);
    expect(container.querySelectorAll("img, svg, picture, canvas")).toHaveLength(0);
  });
});

describe("si el dato no está, no aparece", () => {
  it("un convenio sin ultimo_periodo_nombre no dibuja el renglón \"Escalas hasta\"", () => {
    const sinEscalas = [{ id: "nuevo", nombre: "Convenio nuevo", cct: "1/26" }];
    render(<Portada convenios={sinEscalas} ultimosAcuerdos={{ nuevo: "2026-10-01" }} />);
    expect(screen.queryByText("Escalas hasta")).toBeNull();
    // El otro renglón sigue: cada dato se decide por separado.
    expect(screen.getByText("Último acuerdo").nextElementSibling.textContent).toBe("01/10/26");
  });

  it("un convenio sin acuerdos publicados no dibuja el renglón \"Último acuerdo\"", () => {
    render(<Portada convenios={HOY} ultimosAcuerdos={{ "comercio-cct-130-75": "2026-11-03" }} />);
    expect(screen.getAllByText("Escalas hasta")).toHaveLength(3);
    expect(screen.getAllByText("Último acuerdo")).toHaveLength(1);
  });

  it("un convenio sin número de CCT no dibuja el chip", () => {
    render(<Portada convenios={[{ id: "x", nombre: "Sin número" }]} />);
    expect(screen.queryByText(/^CCT/)).toBeNull();
    expect(nombresEnPantalla()).toEqual(["Sin número"]);
  });
});

describe("con muchos convenios", () => {
  it(`con ${UMBRAL_BUSCADOR} aparece el buscador, con su etiqueta para lectores de pantalla`, () => {
    render(<Portada convenios={convenios(UMBRAL_BUSCADOR)} />);
    expect(buscador()).toBeTruthy();
    expect(screen.getByLabelText("Buscar convenio por nombre, número de CCT o sector")).toBe(buscador());
    expect(buscador().getAttribute("placeholder")).toBe("Buscar: camioneros, comercio, 40/89...");
  });

  it(`con ${UMBRAL_BUSCADOR - 1} todavía no hay buscador`, () => {
    render(<Portada convenios={convenios(UMBRAL_BUSCADOR - 1)} />);
    expect(buscador()).toBeNull();
  });

  it(`las tarjetas son compactas desde ${UMBRAL_COMPACTA} convenios`, () => {
    const { unmount } = render(<Portada convenios={convenios(UMBRAL_COMPACTA - 1)} />);
    expect(tamaño()).toBe("grande");
    unmount();
    render(<Portada convenios={convenios(UMBRAL_COMPACTA)} />);
    expect(tamaño()).toBe("compacta");
  });

  it("en la tarjeta compacta, \"Acuerdos\" y \"Novedades\" se ven de 40 px pero se tocan en 44", () => {
    render(<Portada convenios={convenios(UMBRAL_COMPACTA)} />);
    for (const link of within(tarjetas()[0]).getAllByRole("link").slice(1)) {
      expect(clases(link)).toContain("h-10");
      // El borde invisible que completa la zona que se toca: 2 px arriba y 2 abajo.
      expect(clases(link)).toEqual(expect.arrayContaining(["relative", "after:absolute", "after:inset-x-0", "after:-inset-y-[2px]", "after:content-['']"]));
    }
  });

  it("con 14 de varios sectores no aparece ningún encabezado de sector: es una sola grilla alfabética", () => {
    render(<Portada convenios={convenios(14)} />);
    expect(tarjetas()).toHaveLength(14);
    expect(nombresEnPantalla()).toEqual(NOMBRES.map(([nombre]) => nombre));
    // Una sola grilla, con todas las tarjetas adentro, una al lado de la otra.
    expect(screen.getAllByRole("region")).toHaveLength(1);
    expect(within(grilla()).getAllByRole("article")).toHaveLength(14);
    for (const tarjeta of tarjetas()) expect(tarjeta.parentElement).toBe(grilla());
    // Ningún rótulo de sector, ni como encabezado ni como texto suelto.
    for (const sector of SECTORES) expect(screen.queryByText(sector.label)).toBeNull();
    // Los únicos encabezados son el título, "Elegí tu convenio" y un nombre por convenio.
    expect(screen.getAllByRole("heading")).toHaveLength(2 + 14);
  });

  it("el único ícono de la portada es la lupa del buscador", () => {
    const { container } = render(<Portada convenios={convenios(14)} />);
    const dibujos = container.querySelectorAll("img, svg, picture, canvas");
    expect(dibujos).toHaveLength(1);
    expect(dibujos[0].parentElement.contains(buscador())).toBe(true);
    expect(dibujos[0].getAttribute("aria-hidden")).toBe("true");
  });
});

describe("el buscador", () => {
  it("escribir filtra y anuncia cuántos coinciden", () => {
    render(<Portada convenios={convenios(14)} />);
    escribir("camioneros");
    expect(nombresEnPantalla()).toEqual(["Camioneros"]);
    expect(estado()).toBe("1 de 14 convenios coinciden con tu búsqueda.");
    escribir("uta");
    expect(nombresEnPantalla()).toEqual(["Transporte de pasajeros (UTA)"]);
    escribir("75");
    expect(estado()).toBe("5 de 14 convenios coinciden con tu búsqueda.");
  });

  it("encuentra por rubro aunque el rubro no se imprima, y \"privado\" ya no trae nada", () => {
    render(<Portada convenios={convenios(14)} />);
    escribir("transporte");
    expect(nombresEnPantalla()).toEqual(["Camioneros", "Transporte de pasajeros (UTA)"]);
    expect(estado()).toBe("2 de 14 convenios coinciden con tu búsqueda.");
    escribir("privado");
    expect(nombresEnPantalla()).toEqual([]);
  });

  it("al borrar lo escrito vuelven todos y no se anuncia nada", () => {
    render(<Portada convenios={convenios(14)} />);
    escribir("sanidad");
    expect(tarjetas()).toHaveLength(1);
    escribir("");
    expect(tarjetas()).toHaveLength(14);
    expect(estado()).toBe("");
  });

  it("la grilla no cambia de tamaño mientras se busca: sigue compacta aunque quede una sola tarjeta", () => {
    render(<Portada convenios={convenios(14)} />);
    escribir("sanidad");
    expect(tarjetas()).toHaveLength(1);
    expect(tamaño()).toBe("compacta");
  });

  it("sin resultados aparecen \"Ver los M convenios\" y \"Pedir este convenio\"", () => {
    render(<Portada convenios={convenios(14)} />);
    escribir("petroleros");
    expect(tarjetas()).toHaveLength(0);
    expect(estado()).toBe("0 de 14 convenios coinciden con tu búsqueda.");
    expect(screen.getByText("petroleros").closest("p").textContent).toBe("No encontramos ningún convenio para petroleros.");
    expect(screen.getByRole("button", { name: "Ver los 14 convenios" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Pedir este convenio" })).toBeTruthy();
  });

  it("\"Ver los M convenios\" borra la búsqueda y vuelven todas las tarjetas", () => {
    render(<Portada convenios={convenios(14)} />);
    escribir("petroleros");
    fireEvent.click(screen.getByRole("button", { name: "Ver los 14 convenios" }));
    expect(buscador().value).toBe("");
    expect(tarjetas()).toHaveLength(14);
  });

  it("\"Pedir este convenio\" abre el reporte, y lo buscado viaja con él", () => {
    render(<Portada convenios={convenios(14)} />);
    escribir("petroleros");
    fireEvent.click(screen.getByRole("button", { name: "Pedir este convenio" }));
    const modal = screen.getByRole("dialog", { name: "Reportar error / sugerencia" });
    expect(within(modal).getByText("Convenio").nextElementSibling.textContent).toBe("petroleros");
  });
});

describe("cuando no hay nada que mostrar", () => {
  it("con `fallo` avisa que no se pudieron cargar los convenios, y no dice que no hay ninguno", () => {
    render(<Portada convenios={[]} fallo />);
    expect(screen.getByText("No pudimos cargar los convenios. Revisá tu conexión y volvé a cargar la página.")).toBeTruthy();
    expect(estado()).toBe("No pudimos cargar el listado.");
    expect(screen.queryByText("Todavía no hay convenios publicados.")).toBeNull();
    expect(tarjetas()).toHaveLength(0);
    // Reportar sigue a mano: es justo cuando algo anda mal.
    expect(screen.getByRole("button", { name: "Reportar error / sugerencia" })).toBeTruthy();
  });

  it("sin convenios publicados lo dice, que no es lo mismo que un error", () => {
    render(<Portada convenios={[]} />);
    expect(screen.getByText("Todavía no hay convenios publicados.")).toBeTruthy();
    expect(screen.queryByText(/No pudimos cargar/)).toBeNull();
    expect(estado()).toBe("");
  });
});

describe("el marco de la portada", () => {
  it("lleva su propia barra, la del escenario, afuera del contenido principal", () => {
    render(<Portada convenios={HOY} />);
    const barra = screen.getByRole("banner");
    expect(barra.dataset.variante).toBe("escenario");
    expect(within(barra).getByRole("link", { name: "LiquidAR, inicio" }).getAttribute("href")).toBe("/");
    expect(screen.getByRole("main").contains(barra)).toBe(false);
  });

  it("\"Saltar al contenido\" tiene adónde ir: un solo <main id=\"contenido\">, con el título, el buscador y las tarjetas", () => {
    render(<Portada convenios={convenios(14)} />);
    expect(document.querySelectorAll("#contenido")).toHaveLength(1);
    const principal = screen.getByRole("main");
    expect(principal.id).toBe("contenido");
    expect(principal.contains(screen.getByRole("heading", { level: 1 }))).toBe(true);
    expect(principal.contains(buscador())).toBe(true);
    expect(within(principal).getAllByRole("article")).toHaveLength(14);
  });

  it("el escenario es un dibujo: no lo lee un lector de pantalla", () => {
    const { container } = render(<Portada convenios={HOY} />);
    // El único bloque escondido de la página (el isotipo de la barra es un <span>).
    const escondidos = container.querySelectorAll("div[aria-hidden='true']");
    expect(escondidos).toHaveLength(1);
    const escenario = escondidos[0];
    expect(clases(escenario)).toContain("bg-menta");
    expect(escenario.textContent).toBe("");
    // Va en la misma grilla que la barra y el contenido, y no adentro de ninguno.
    expect(escenario.parentElement).toBe(marco());
    expect(screen.getByRole("main").contains(escenario)).toBe(false);
    expect(screen.getByRole("banner").contains(escenario)).toBe(false);
  });

  it("el pie lleva a los acuerdos y a las novedades", () => {
    render(<Portada convenios={HOY} />);
    const pie = screen.getByRole("contentinfo");
    expect(within(pie).getByRole("link", { name: "Acuerdos y escalas" }).getAttribute("href")).toBe("/acuerdos");
    expect(within(pie).getByRole("link", { name: "Novedades" }).getAttribute("href")).toBe("/novedades");
  });
});

describe("lo que la portada conserva", () => {
  it("\"Reportar error / sugerencia\" abre el reporte", () => {
    render(<Portada convenios={HOY} />);
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Reportar error / sugerencia" }));
    expect(screen.getByRole("dialog", { name: "Reportar error / sugerencia" })).toBeTruthy();
  });

  it("a quien llega desde /empleador le explica dónde quedó el panel", async () => {
    window.history.replaceState(null, "", "/?desde=empleador");
    await act(async () => {
      render(<Portada convenios={HOY} />);
    });
    const aviso = screen.getByRole("status");
    expect(aviso.textContent).toBe("El panel del empleador ahora está dentro de cada calculadora. Elegí el convenio y calculá.");
  });

  it("sin ?desde=empleador ese aviso no aparece", async () => {
    await act(async () => {
      render(<Portada convenios={HOY} />);
    });
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("\"Otras herramientas\" no se dibuja mientras no haya ninguna: no queda un título huérfano", () => {
    render(<Portada convenios={HOY} />);
    expect(screen.queryByText("Otras herramientas")).toBeNull();
  });

  it("cuando haya una herramienta disponible, aparece con su tarjeta", () => {
    registro.herramientas = [
      { id: "aguinaldo", nombre: "Calculadora de aguinaldo", descripcion: "El medio aguinaldo del semestre.", href: "/aguinaldo", accion: "Calcular", disponible: true },
    ];
    render(<Portada convenios={HOY} />);
    const seccion = screen.getByRole("region", { name: "Otras herramientas" });
    const tarjeta = within(seccion).getByRole("link");
    expect(tarjeta.getAttribute("href")).toBe("/aguinaldo");
    expect(within(tarjeta).getByRole("heading", { level: 3 }).textContent).toBe("Calculadora de aguinaldo");
    expect(tarjeta.textContent).toContain("El medio aguinaldo del semestre.");
    expect(tarjeta.textContent).toContain("Calcular");
    // Las tarjetas de convenio no se mezclan con las de herramientas.
    expect(within(screen.getByRole("region", { name: "Elegí tu convenio" })).getAllByRole("article")).toHaveLength(3);
  });
});
