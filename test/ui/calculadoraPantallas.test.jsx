// @vitest-environment jsdom
//
// Dos cambios de pantalla que salieron de la auditoría de las fórmulas del
// 2/12/2026, contestados por el dueño:
//
//   - Camioneros: los kilómetros van en el mismo recuadro que la casilla de
//     larga distancia y se escriben recién con la casilla tildada ("yo lo
//     pondría en el mismo recuadro... si tildás, al costadito se desbloquea
//     para escribir"). Antes eran un campo suelto: quien cargaba 5.000 km sin
//     tildar la casilla no veía ni un peso ni un aviso.
//   - Las opciones de Ganancias aparecen sólo cuando el sueldo llega a pagar
//     el impuesto ("si el monto no llega a ganancias... que no aparezca el
//     panel de ganancias").

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";

// El módulo que habla con Firestore se reemplaza entero: nada sale a la red.
vi.mock("@/lib/firestoreRest", async () => {
  const documentos = {
    "parametros_contribuciones/2026-07": (await import("../../data/contribuciones.seed.json")).default,
    "parametros_ganancias/2026-07": (await import("../../data/ganancias.seed.json")).default,
  };
  const escalasDe = {};
  for (const id of ["comercio-cct-130-75", "camioneros-cct-40-89"]) {
    documentos[`convenios/${id}`] = (await import(`../fixtures/${id}.convenio.json`)).default;
    escalasDe[id] = (await import(`../fixtures/${id}.escalas.json`)).default;
    for (const [periodo, escala] of Object.entries(escalasDe[id])) documentos[`convenios/${id}/escalas/${periodo}`] = escala;
  }
  return {
    leerDocumento: vi.fn(async (ruta) => documentos[ruta] ?? null),
    listarColeccion: vi.fn(async (ruta) => {
      const id = /^convenios\/([^/]+)\/escalas$/.exec(ruta)?.[1];
      return id && escalasDe[id] ? Object.entries(escalasDe[id]).map(([periodo, e]) => ({ id: periodo, mes_vigencia: e.mes_vigencia })) : [];
    }),
    listarIds: vi.fn(async (ruta) => (ruta.startsWith("parametros_") ? ["2026-07"] : [])),
  };
});

vi.mock("@/lib/calificaciones", async (importOriginal) => ({
  ...(await importOriginal()),
  enviarCalificacion: vi.fn(async () => {}),
}));

import CalculadoraConvenio from "../../components/calculadora/CalculadoraConvenio.jsx";
import { cargarDatosDeCalculadora } from "../../lib/datosCalculadora.js";

const COMERCIO = "comercio-cct-130-75";
const CAMIONEROS = "camioneros-cct-40-89";
const SIN_PAUSA = { alEscribir: 20, alElegir: 10 };
const KM = "Kilómetros recorridos en el mes (larga distancia)";

afterEach(cleanup);
beforeEach(() => {
  window.localStorage.clear();
  window.history.replaceState(null, "", "/calcular/prueba");
});

const botonCalcular = () => screen.getByRole("button", { name: "Calcular liquidación" });
const filasDelTrabajador = () =>
  Array.from(screen.getByRole("table", { name: "Haberes y descuentos del trabajador" }).querySelectorAll("tbody tr")).map((tr) => tr.cells[0].textContent);
const reciboAlDia = () =>
  vi.waitFor(
    () => {
      expect(document.querySelector("[data-recibo]")).toBeTruthy();
      expect(document.querySelector("[data-recibo] .opacity-50")).toBeNull();
    },
    { timeout: 4000 }
  );
async function abrir(id, periodo) {
  const inicial = await cargarDatosDeCalculadora(id);
  render(<CalculadoraConvenio convenioId={id} inicial={inicial} pausas={SIN_PAUSA} />);
  fireEvent.change(screen.getByLabelText("Período a liquidar"), { target: { value: periodo } });
  return inicial;
}

describe("Camioneros: los kilómetros van en el recuadro de larga distancia", () => {
  const casilla = () => document.getElementById("larga_distancia");

  it("hay un solo campo de km, adentro del recuadro de la casilla, y arranca bloqueado", async () => {
    await abrir(CAMIONEROS, "2026-11");
    const km = screen.getByLabelText(KM);
    expect(document.querySelectorAll("#km_recorridos").length).toBe(1);
    expect(km.disabled).toBe(true);
    // El mismo recuadro: la casilla, "Sí, aplicar", el campo y su unidad.
    const recuadro = casilla().closest("span.rounded-\\[14px\\]");
    expect(recuadro.contains(km)).toBe(true);
    expect(recuadro.textContent).toBe("Sí, aplicarkm");
    // Y la celda es la de la pregunta de larga distancia, a todo el ancho.
    const celda = recuadro.parentElement;
    expect(celda.querySelector("label").textContent).toMatch(/^¿Es chofer de larga distancia/);
    expect(celda.className).toContain("sm:col-span-2");
    // Ya no hay una celda aparte con la pregunta de los km.
    expect(screen.queryByText(KM)).toBeNull();
  });

  it("al tildar la casilla el campo se desbloquea; al destildarla se vuelve a bloquear y conserva lo escrito", async () => {
    await abrir(CAMIONEROS, "2026-11");
    fireEvent.click(casilla());
    const km = screen.getByLabelText(KM);
    expect(km.disabled).toBe(false);
    fireEvent.change(km, { target: { value: "8000" } });
    expect(km.value).toBe("8000");
    fireEvent.click(casilla());
    expect(screen.getByLabelText(KM).disabled).toBe(true);
    expect(screen.getByLabelText(KM).value).toBe("8000");
  });

  it("con la casilla tildada los km se pagan; sin ella, el recibo no los lleva", async () => {
    await abrir(CAMIONEROS, "2026-11");
    fireEvent.click(casilla());
    fireEvent.change(screen.getByLabelText(KM), { target: { value: "8000" } });
    fireEvent.click(botonCalcular());
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    expect(filasDelTrabajador().some((c) => c.startsWith("Horas extraordinarias por km recorrido (ítem 4.2.3) (8000 km)"))).toBe(true);
    expect(filasDelTrabajador().some((c) => c.startsWith("Comida"))).toBe(false);

    // Destilda: recalcula sola y vuelven la comida y el viático; de los km, nada.
    fireEvent.click(casilla());
    await waitFor(() => expect(filasDelTrabajador().some((c) => c.startsWith("Comida"))).toBe(true), { timeout: 4000 });
    await reciboAlDia();
    expect(filasDelTrabajador().some((c) => /^(Horas extraordinarias|Viático) por km/.test(c))).toBe(false);
  });

  it("un valor imposible se dice abajo del recuadro, con el campo marcado", async () => {
    await abrir(CAMIONEROS, "2026-11");
    fireEvent.click(casilla());
    fireEvent.change(screen.getByLabelText(KM), { target: { value: "999999" } });
    fireEvent.click(botonCalcular());
    const km = screen.getByLabelText(KM);
    await waitFor(() => expect(km.getAttribute("aria-invalid")).toBe("true"));
    const error = document.getElementById("km_recorridos-error");
    expect(error.textContent).toMatch(/km en un mes no es posible/);
    expect(casilla().closest("span.rounded-\\[14px\\]").parentElement.contains(error)).toBe(true);
    expect(screen.queryByRole("heading", { name: "Simulación de recibo" })).toBeNull();
  });

  it("las otras casillas de Camioneros y los días trabajados siguen como estaban", async () => {
    await abrir(CAMIONEROS, "2026-11");
    const combustibles = document.getElementById("combustibles").closest("span.rounded-\\[14px\\]");
    expect(combustibles.textContent).toBe("Sí, aplicar");
    expect(combustibles.querySelector("input[type=text]")).toBeNull();
    expect(combustibles.parentElement.className).not.toContain("sm:col-span-2");
    expect(screen.getByLabelText("Días efectivamente trabajados en el mes").disabled).toBe(false);
    expect(screen.getByLabelText("Noches que pernoctó fuera de su residencia").disabled).toBe(false);
  });
});

describe("Camioneros dice abajo de los años cómo se cuentan (ítem 6.1.5)", () => {
  // El dueño, 3/12/2026: "lo que diga la norma". El texto se carga desde /admin;
  // el corte al 31/12 se sumó ese mismo día ("de antigüedad" es suyo).
  it("la aclaración va abajo del campo, y el campo la anuncia", async () => {
    await abrir(CAMIONEROS, "2026-11");
    const años = screen.getByLabelText("Años de Antigüedad");
    const aclaracion = screen.getByText("Al 31/12 del año anterior. Más de 6 meses, un año más de antigüedad.");
    expect(aclaracion.id).toBe("antiguedad_años-ayuda");
    expect(años.getAttribute("aria-describedby")).toBe("antiguedad_años-ayuda");
    expect(años.closest("div").contains(aclaracion)).toBe(true);
  });

  it("Comercio, que cuenta los años cumplidos, no dice nada", async () => {
    await abrir(COMERCIO, "2026-09");
    expect(screen.queryByText(/31\/12/)).toBeNull();
    expect(document.getElementById("antiguedad_años-ayuda")).toBeNull();
    expect(screen.getByLabelText("Años de Antigüedad").hasAttribute("aria-describedby")).toBe(false);
  });
});

describe("Comercio: una casilla sin cantidad atada queda igual", () => {
  it("la del sindicato es sólo la casilla", async () => {
    await abrir(COMERCIO, "2026-09");
    const recuadro = document.getElementById("afiliado_sindicato").closest("span.rounded-\\[14px\\]");
    expect(recuadro.textContent).toBe("Sí, aplicar");
    expect(recuadro.querySelector("input[type=text]")).toBeNull();
  });
});

describe("las opciones de Ganancias aparecen sólo si el sueldo llega a pagar el impuesto", () => {
  const opciones = () => screen.queryByRole("heading", { name: "Ganancias" });
  async function vendedorB(horas) {
    await abrir(COMERCIO, "2026-09");
    fireEvent.change(screen.getByLabelText("Categoría"), { target: { value: "Vendedor B" } });
    fireEvent.change(screen.getByLabelText("Años de Antigüedad"), { target: { value: "5" } });
    if (horas) fireEvent.change(screen.getByLabelText("Horas Extras al 50%"), { target: { value: String(horas) } });
  }

  it("antes de calcular no están: el formulario termina en lo que paga el empleador", async () => {
    await vendedorB();
    expect(opciones()).toBeNull();
    expect(screen.queryByLabelText("Hijos a cargo")).toBeNull();
    expect(screen.queryByText("Cónyuge / conviviente a cargo")).toBeNull();
    expect(screen.getByRole("heading", { name: "Lo que paga el empleador" })).toBeTruthy();
  });

  it("con un sueldo que no llega, tampoco; y el recibo dice que el impuesto no corresponde", async () => {
    await vendedorB();
    fireEvent.click(botonCalcular());
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    expect(opciones()).toBeNull();
    expect(screen.getByText(/Impuesto a las Ganancias:\s*no corresponde este mes\./)).toBeTruthy();
    expect(screen.queryByText(/Cónyuge o hijos a cargo/)).toBeNull();
  });

  it("con un sueldo que llega, aparecen, y el recibo dice dónde: el botón lleva", async () => {
    await vendedorB(250);
    fireEvent.click(botonCalcular());
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    expect(filasDelTrabajador().some((c) => c.startsWith("Impuesto a las Ganancias"))).toBe(true);
    expect(opciones()).toBeTruthy();
    expect(screen.getByLabelText("SAC").value).toBe("doceava");
    expect(screen.getByLabelText("Hijos a cargo")).toBeTruthy();
    const dondeSeCargan = screen.getByText(/Cónyuge o hijos a cargo\? Se cargan en/);
    fireEvent.click(dondeSeCargan.querySelector("button"));
    await waitFor(() => expect(document.activeElement.id).toBe("ganancias_sac"));
  });

  it("si con los hijos el impuesto queda en cero, las opciones siguen a la vista", async () => {
    await vendedorB(250);
    fireEvent.click(botonCalcular());
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    fireEvent.change(screen.getByLabelText("Hijos a cargo"), { target: { value: "15" } });
    await waitFor(() => expect(filasDelTrabajador().some((c) => c.startsWith("Impuesto a las Ganancias"))).toBe(false), { timeout: 4000 });
    await reciboAlDia();
    expect(opciones()).toBeTruthy();
    expect(screen.getByLabelText("Hijos a cargo").value).toBe("15");
  });

  it("si el sueldo deja de llegar, se van", async () => {
    await vendedorB(250);
    fireEvent.click(botonCalcular());
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    expect(opciones()).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Horas Extras al 50%"), { target: { value: "0" } });
    await waitFor(() => expect(opciones()).toBeNull(), { timeout: 4000 });
  });
});
