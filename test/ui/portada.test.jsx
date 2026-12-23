// @vitest-environment jsdom
// test/ui/portada.test.jsx
// La portada (components/Portada.jsx), dibujada en un DOM con datos de prueba.
// Desde el 22/12/2026 muestra en una pantalla lo que tiene el sitio: simular
// el recibo, las novedades, los valores del mes para liquidar y la escala de
// cada convenio. Lo que no cambió: los convenios van todos siempre, en orden
// alfabético, sin buscador y sin grupos por sector (el dueño, 27 al
// 29/11/2026). Qué datos arma está en test/portada.test.js.
//
// jsdom no tiene layout ni hojas de estilo: acá se prueba qué hay en la
// página y qué pasa al apretar. Cómo se ve (el escenario verde, las
// tarjetas que lo pisan, los anchos) se mira con capturas a 1440 y 390 px.

import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, within, fireEvent, cleanup, act } from "@testing-library/react";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));
// `prefetch` no pasa al <a>: el Link de Next tampoco lo escribe, y el del
// sitio (components/Link.jsx) lo manda siempre.
vi.mock("next/link", () => ({
  default: ({ href, children, prefetch, ...resto }) => (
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
import { UMBRAL_COMPACTA } from "../../lib/directorio.js";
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
const ESCALAS_DE_HOY = {
  "camioneros-cct-40-89": { mes: "diciembre", basicos: "$ 1.042.379,54 a $ 2.120.983,35", cambio: "1,6 % más que en noviembre", noRemunerativo: null },
  "comercio-cct-130-75": { mes: "diciembre", basicos: "$ 1.278.222 a $ 1.351.804", cambio: null, noRemunerativo: "$ 100.000" },
};
/** Novedades de la más nueva a la más vieja, como las arma lib/portada.js. */
const novedades = (n) =>
  Array.from({ length: n }, (_, i) => ({
    id: `nov-${i}`,
    fecha: `2026-12-${String(22 - i).padStart(2, "0")}`,
    seccion: i % 2 ? "Todos los convenios" : "Camioneros",
    titulo: `Novedad número ${i}`,
    detalle: `Lo que cambió con la novedad número ${i}.`,
    boton: "Ver la escala",
    destino: `/acuerdos/camioneros/escala-${i}`,
  }));
const VALORES = { mes: "diciembre", filas: [{ nombre: "Base imponible máxima", valor: "$ 4.967.183,95" }, { nombre: "FAL para los demás", valor: "1 %" }] };
/** La portada con todo, como sale de app/page.js. */
const TODO = { convenios: HOY, ultimosAcuerdos: ACUERDOS_DE_HOY, escalas: ESCALAS_DE_HOY, novedades: novedades(8), valores: VALORES };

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
/**
 * Los primeros n convenios de la lista de catorce, desordenados a propósito.
 * Si se piden más, se completan con "Zona 01", "Zona 02"..., que van al final.
 */
function convenios(n) {
  const deMas = Array.from({ length: Math.max(0, n - NOMBRES.length) }, (_, i) => [`Zona ${String(i + 1).padStart(2, "0")}`, `${900 + i}/20`, "privado"]);
  return [...NOMBRES, ...deMas]
    .slice(0, n)
    .map(([nombre, cct, sector], i) => ({ id: `convenio-${i}`, nombre, cct, sector, ultimo_periodo_nombre: "Noviembre 2026" }))
    .reverse();
}

/** Una parte de la portada, por su título. */
const parte = (nombre) => screen.queryByRole("region", { name: nombre });
/** Las tarjetas de los convenios, en "Escalas y acuerdos". */
const tarjetas = () => (parte("Escalas y acuerdos") ? within(parte("Escalas y acuerdos")).queryAllByRole("article") : []);
const tarjetaDe = (nombre) => within(parte("Escalas y acuerdos")).getByRole("heading", { level: 3, name: nombre }).closest("article");
const nombresEnPantalla = () => tarjetas().map((t) => within(t).getByRole("heading", { level: 3 }).textContent);
/** Los renglones de "Simulá tu recibo": cada uno es un link a su calculadora. */
const calculadoras = () => within(parte("Simulá tu recibo")).queryAllByRole("link");
const nombreDelRenglon = (link) => link.querySelector("span > span").textContent;

const clases = (elemento) => elemento.className.split(/\s+/);
const marco = () => screen.getByRole("main").parentElement;
// Los dibujos de la página. El único que hay es el del interruptor del modo
// noche (el sol y la luna, en la barra): es su rótulo, no un adorno, y lo
// prueba test/ui/modoNoche.test.jsx.
const dibujos = (contenedor) =>
  [...contenedor.querySelectorAll("img, svg, picture, canvas")].filter((d) => !d.closest('[role="switch"]'));
/** Cualquier cosa en la que se pueda escribir: la portada no tiene ninguna. */
const camposParaEscribir = () => [...screen.queryAllByRole("searchbox"), ...screen.queryAllByRole("textbox"), ...screen.queryAllByRole("combobox")];

describe("lo que se ve al entrar", () => {
  it("el título dice qué hay y, abajo, para quién es", () => {
    render(<Portada {...TODO} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Sueldos, escalas y novedades por convenio");
    expect(screen.getByText("Para quien cobra el sueldo y para quien lo liquida.")).toBeTruthy();
  });

  it("las partes van en este orden: simular, las novedades, los valores del mes y las escalas", () => {
    render(<Portada {...TODO} />);
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "Simulá tu recibo",
      "Novedades",
      "Para liquidar diciembre",
      "Escalas y acuerdos",
    ]);
  });

  it("no hay buscador ni dibujos (salvo el sol y la luna del interruptor del modo noche)", () => {
    const { container } = render(<Portada {...TODO} />);
    expect(camposParaEscribir()).toHaveLength(0);
    expect(dibujos(container)).toHaveLength(0);
    expect(screen.getByRole("main").querySelectorAll("img, svg, picture, canvas")).toHaveLength(0);
  });

  it("conserva el reporte y el pie", () => {
    render(<Portada {...TODO} />);
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(["Reportar error / sugerencia"]);
    expect(screen.getByText(/© \d{4} LiquidAR\.ar\./)).toBeTruthy();
    expect(screen.getByText(/^Versión v\d+\.\d+\.\d+$/)).toBeTruthy();
  });

  it("ningún link va adentro de otro", () => {
    const { container } = render(<Portada {...TODO} />);
    for (const link of container.querySelectorAll("a")) expect(link.querySelector("a")).toBeNull();
  });
});

describe("Simulá tu recibo", () => {
  it("tiene un renglón por convenio, en orden alfabético, y el renglón entero lleva a la calculadora", () => {
    render(<Portada {...TODO} />);
    expect(calculadoras().map(nombreDelRenglon)).toEqual(["Camioneros", "Empleados de Comercio", "Gastronómicos (UTHGRA)"]);
    expect(calculadoras().map((a) => a.getAttribute("href"))).toEqual(["/calcular/camioneros-cct-40-89", "/calcular/comercio-cct-130-75", "/calcular/gastronomicos-cct-389-04"]);
    for (const link of calculadoras()) expect(link.textContent).toMatch(/CCT \d+\/\d+Calcular$/);
  });

  it(`desde ${UMBRAL_COMPACTA} convenios va a todo el ancho y en columnas`, () => {
    const { unmount } = render(<Portada {...TODO} convenios={convenios(UMBRAL_COMPACTA - 1)} />);
    expect(clases(parte("Simulá tu recibo"))).not.toContain("lg:col-span-2");
    unmount();
    render(<Portada {...TODO} convenios={convenios(UMBRAL_COMPACTA)} />);
    expect(clases(parte("Simulá tu recibo"))).toContain("lg:col-span-2");
    expect(clases(within(parte("Simulá tu recibo")).getByRole("list"))).toContain("lg:grid-cols-3");
  });
});

describe("Novedades", () => {
  it("la más nueva va entera: de qué convenio es, la fecha, el título, lo que cambió y su botón", () => {
    render(<Portada {...TODO} />);
    const principal = within(parte("Novedades")).getByRole("article");
    expect(within(principal).getByRole("heading", { level: 3 }).textContent).toBe("Novedad número 0");
    expect(principal.textContent).toContain("Camioneros");
    expect(principal.textContent).toContain("22 dic 2026");
    expect(principal.textContent).toContain("Lo que cambió con la novedad número 0.");
    expect(within(principal).getByRole("link", { name: "Ver la escala" }).getAttribute("href")).toBe("/acuerdos/camioneros/escala-0");
  });

  it("las cuatro que siguen, en un renglón cada una: el título lleva, y dice la fecha y el convenio", () => {
    render(<Portada {...TODO} />);
    const renglones = within(parte("Novedades")).getAllByRole("listitem");
    expect(renglones).toHaveLength(4);
    expect(renglones[0].textContent).toBe("21 dic 2026Novedad número 1Todos los convenios");
    const link = within(renglones[0]).getByRole("link");
    expect(link.textContent).toBe("Novedad número 1");
    expect(link.getAttribute("href")).toBe("/acuerdos/camioneros/escala-1");
    // Se toca el renglón entero.
    expect(clases(renglones[0])).toContain("relative");
    expect(clases(link)).toEqual(expect.arrayContaining(["after:absolute", "after:inset-0", "after:content-['']"]));
  });

  it("\"Ver todas\" lleva a la página de novedades", () => {
    render(<Portada {...TODO} />);
    expect(within(parte("Novedades")).getByRole("link", { name: "Ver todas" }).getAttribute("href")).toBe("/novedades");
  });

  it("con más convenios acompaña a la lista de al lado: una más por cada uno, hasta que la lista va en columnas", () => {
    const cuantas = (n) => {
      const { unmount } = render(<Portada {...TODO} convenios={convenios(n)} />);
      const total = 1 + within(parte("Novedades")).getAllByRole("listitem").length;
      unmount();
      return total;
    };
    expect([1, 3, 4, 6, UMBRAL_COMPACTA, 14].map(cuantas)).toEqual([5, 5, 6, 8, 5, 5]);
  });

  it("la que no tiene botón no lo dibuja, y la que lleva afuera del sitio abre en otra pestaña", () => {
    const [una, otra] = novedades(2);
    render(<Portada {...TODO} novedades={[{ ...una, boton: null, destino: "/novedades#novedad-nov-0" }, { ...otra, destino: "https://www.boletinoficial.gob.ar/x" }]} />);
    expect(within(within(parte("Novedades")).getByRole("article")).queryByRole("link")).toBeNull();
    const externo = within(parte("Novedades")).getByRole("link", { name: "Novedad número 1" });
    expect(externo.getAttribute("target")).toBe("_blank");
    expect(externo.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("sin ninguna novedad, el recuadro no aparece", () => {
    render(<Portada {...TODO} novedades={[]} />);
    expect(parte("Novedades")).toBeNull();
  });
});

describe("Para liquidar", () => {
  it("dice de qué mes son los valores, y pone cada número al lado de su nombre", () => {
    render(<Portada {...TODO} />);
    const valores = parte("Para liquidar diciembre");
    expect(within(valores).getAllByRole("term").map((t) => t.textContent)).toEqual(["Base imponible máxima", "FAL para los demás"]);
    expect(within(valores).getAllByRole("definition").map((d) => d.textContent)).toEqual(["$ 4.967.183,95", "1 %"]);
  });

  it("sin valores cargados, el recuadro no aparece", () => {
    render(<Portada {...TODO} valores={null} />);
    expect(screen.queryByText(/Para liquidar/)).toBeNull();
  });
});

describe("Escalas y acuerdos", () => {
  it("cada convenio tiene su tarjeta: el CCT, los básicos del mes, hasta cuándo hay escalas y el último acuerdo", () => {
    render(<Portada {...TODO} />);
    expect(nombresEnPantalla()).toEqual(["Camioneros", "Empleados de Comercio", "Gastronómicos (UTHGRA)"]);
    const camioneros = tarjetaDe("Camioneros");
    expect(within(camioneros).getByText("CCT 40/89")).toBeTruthy();
    expect(within(camioneros).getByText("Básicos de diciembre").nextElementSibling.textContent).toBe("$ 1.042.379,54 a $ 2.120.983,35");
    expect(within(camioneros).getByText("1,6 % más que en noviembre")).toBeTruthy();
    expect(within(camioneros).queryByText(/No remunerativo/)).toBeNull();
    const comercio = tarjetaDe("Empleados de Comercio");
    expect(within(comercio).getByText("No remunerativo de diciembre").nextElementSibling.textContent).toBe("$ 100.000");
    expect(within(comercio).getByText("Escalas hasta").nextElementSibling.textContent).toBe("Diciembre 2026");
    expect(within(comercio).getByText("Último acuerdo").nextElementSibling.textContent).toBe("03/11/26");
  });

  it("los dos botones dicen de qué convenio son, para quien no ve la tarjeta", () => {
    render(<Portada {...TODO} />);
    const comercio = tarjetaDe("Empleados de Comercio");
    const escala = within(comercio).getByRole("link", { name: "Ver la escala de Empleados de Comercio" });
    expect(escala.getAttribute("href")).toBe("/acuerdos/comercio-cct-130-75");
    expect(escala.textContent).toBe("Ver la escala");
    expect(within(comercio).getByRole("link", { name: "Novedades de Empleados de Comercio" }).getAttribute("href")).toBe("/novedades/comercio-cct-130-75");
    // Sin escala que mostrar, el botón no la promete.
    expect(within(tarjetaDe("Gastronómicos (UTHGRA)")).getByRole("link", { name: "Acuerdos de Gastronómicos (UTHGRA)" }).textContent).toBe("Acuerdos");
    expect(within(parte("Escalas y acuerdos")).getByRole("link", { name: "Ver todos" }).getAttribute("href")).toBe("/acuerdos");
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
  // El dueño, 29/11/2026: "sin barra de búsqueda de convenio, se muestran
  // todos siempre". Hasta ese día el buscador aparecía con 8 o más.
  it.each([8, 14, 30])("con %i no hay buscador: se muestran todos, en orden alfabético", (cuantos) => {
    render(<Portada convenios={convenios(cuantos)} />);
    expect(camposParaEscribir()).toHaveLength(0);
    expect(screen.queryByText(/buscar/i)).toBeNull();
    expect(tarjetas()).toHaveLength(cuantos);
    const nombres = nombresEnPantalla();
    expect(nombres).toEqual([...nombres].sort((a, b) => a.localeCompare(b, "es", { sensitivity: "base", numeric: true })));
    // Los mismos, y en el mismo orden, para simular.
    expect(calculadoras().map(nombreDelRenglon)).toEqual(nombres);
  });

  it("con 14 de varios sectores no aparece ningún encabezado de sector: es una sola grilla alfabética", () => {
    render(<Portada convenios={convenios(14)} />);
    expect(nombresEnPantalla()).toEqual(NOMBRES.map(([nombre]) => nombre));
    // Todas las tarjetas en la misma grilla, una al lado de la otra.
    expect(new Set(tarjetas().map((t) => t.parentElement)).size).toBe(1);
    // Ningún rótulo de sector, ni como encabezado ni como texto suelto.
    for (const sector of SECTORES) expect(screen.queryByText(sector.label)).toBeNull();
    // Los únicos encabezados: el título, el de las dos partes y un nombre por convenio.
    expect(screen.getAllByRole("heading")).toHaveLength(3 + 14);
  });

  it("con muchos tampoco hay dibujos ni íconos: la lupa se fue con el buscador", () => {
    const { container } = render(<Portada convenios={convenios(14)} />);
    expect(dibujos(container)).toHaveLength(0);
    expect(screen.getByRole("main").querySelectorAll("img, svg, picture, canvas")).toHaveLength(0);
  });

  it("los únicos botones son \"Reportar error / sugerencia\": nada de \"Ver los M convenios\" ni \"Pedir este convenio\"", () => {
    render(<Portada convenios={convenios(14)} />);
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(["Reportar error / sugerencia"]);
  });
});

describe("cuando no hay nada que mostrar", () => {
  it("con `fallo` avisa que no se pudieron cargar los convenios, y no dice que no hay ninguno", () => {
    render(<Portada fallo />);
    expect(within(parte("Simulá tu recibo")).getByText("No pudimos cargar los convenios. Revisá tu conexión y volvé a cargar la página.")).toBeTruthy();
    expect(screen.queryByText("Todavía no hay convenios publicados.")).toBeNull();
    // Ninguna parte vacía: ni títulos sin nada abajo ni "Ver todas" de lo que no se leyó.
    expect(screen.getAllByRole("region")).toHaveLength(1);
    // Reportar sigue a mano: es justo cuando algo anda mal.
    expect(screen.getByRole("button", { name: "Reportar error / sugerencia" })).toBeTruthy();
  });

  it("sin convenios publicados lo dice, que no es lo mismo que un error", () => {
    render(<Portada convenios={[]} />);
    expect(screen.getByText("Todavía no hay convenios publicados.")).toBeTruthy();
    expect(screen.queryByText(/No pudimos cargar/)).toBeNull();
    expect(parte("Escalas y acuerdos")).toBeNull();
  });

  it("si sólo se leyeron los convenios, la portada sirve igual: se simula y se llega a los acuerdos", () => {
    render(<Portada convenios={HOY} />);
    expect(calculadoras()).toHaveLength(3);
    expect(tarjetas()).toHaveLength(3);
    expect(screen.queryByText(/Básicos de/)).toBeNull();
    // La lista queda sola arriba: va a todo el ancho.
    expect(clases(parte("Simulá tu recibo"))).toContain("lg:col-span-2");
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

  it("\"Saltar al contenido\" tiene adónde ir: un solo <main id=\"contenido\">, con el título y las tarjetas", () => {
    render(<Portada convenios={convenios(14)} />);
    expect(document.querySelectorAll("#contenido")).toHaveLength(1);
    const principal = screen.getByRole("main");
    expect(principal.id).toBe("contenido");
    expect(principal.contains(screen.getByRole("heading", { level: 1 }))).toBe(true);
    expect(principal.contains(parte("Simulá tu recibo"))).toBe(true);
    expect(within(principal).getAllByRole("article")).toHaveLength(14);
  });

  it("el escenario es un dibujo: no lo lee un lector de pantalla", () => {
    const { container } = render(<Portada convenios={HOY} />);
    // El único bloque escondido de la página (el isotipo de la barra es un <span>).
    const escondidos = container.querySelectorAll("div[aria-hidden='true']");
    expect(escondidos).toHaveLength(1);
    const escenario = escondidos[0];
    expect(clases(escenario)).toContain("bg-escenario");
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
  it("\"Reportar error / sugerencia\" abre el reporte, que desde la portada no lleva ningún convenio", () => {
    render(<Portada convenios={HOY} />);
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Reportar error / sugerencia" }));
    const modal = screen.getByRole("dialog", { name: "Reportar error / sugerencia" });
    // Antes viajaba lo que la persona había escrito en el buscador.
    expect(within(modal).queryByText("Convenio")).toBeNull();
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
    expect(tarjetas()).toHaveLength(3);
  });
});
