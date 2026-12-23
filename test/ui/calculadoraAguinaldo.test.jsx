// @vitest-environment jsdom
//
// El aguinaldo en la pantalla, en los convenios que no son Comercio (lo de
// Comercio está en calculadoraConvenio.test.jsx). El dueño, el 15/12/2026:
// "en la ley no dice, pero normalmente la gente paga SAC por los no
// remunerativos". Donde el convenio no lo declara, lo decide la persona con
// una casilla que viene tildada; con ella va el mejor no remunerativo del
// semestre (16/12/2026: "¿y mejor sueldo no rem?"). Y el recibo del aguinaldo
// solo no arrastra lo que es del sueldo.

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";

// El módulo que habla con Firestore se reemplaza entero: nada sale a la red.
vi.mock("@/lib/firestoreRest", async () => {
  const documentos = {
    "parametros_contribuciones/2026-07": (await import("../../data/contribuciones.seed.json")).default,
    "parametros_ganancias/2026-07": (await import("../../data/ganancias.seed.json")).default,
  };
  const escalasDe = {};
  for (const id of ["gastronomicos-cct-389-04", "camioneros-cct-40-89"]) {
    documentos[`convenios/${id}`] = (await import(`../fixtures/${id}.convenio.json`)).default;
    escalasDe[id] = (await import(`../fixtures/${id}.escalas.json`)).default;
    for (const [periodo, escala] of Object.entries(escalasDe[id])) documentos[`convenios/${id}/escalas/${periodo}`] = escala;
  }
  // Junio 2026 sale de la foto congelada, con una suma con incidencia: en
  // Gastronómicos las de julio en adelante van sin incidencia desde el 22/12/2026.
  documentos["convenios/gastronomicos-cct-389-04/escalas/2026-06"] = (await import("../fixtures/patron/gastronomicos-cct-389-04.escalas.json")).default["2026-06"];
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

const GASTRONOMICOS = "gastronomicos-cct-389-04";
const CAMIONEROS = "camioneros-cct-40-89";
const SIN_PAUSA = { alEscribir: 20, alElegir: 10 };
const CASILLA_NR = "Sumar SAC por lo no remunerativo";
const MEJOR_NR = /Mejor no remunerativo del semestre/;

afterEach(cleanup);
beforeEach(() => {
  window.localStorage.clear();
  window.history.replaceState(null, "", "/calcular/prueba");
});

const botonCalcular = () => screen.getByRole("button", { name: "Calcular liquidación" });
const filasDelTrabajador = () =>
  Array.from(screen.getByRole("table", { name: "Haberes y descuentos del trabajador" }).querySelectorAll("tbody tr"))
    .map((tr) => tr.cells[0].textContent.trim()).filter(Boolean);
const llevaSacNR = () => filasDelTrabajador().some((c) => c.startsWith("SAC No Remunerativo"));
const filaSacNR = () =>
  Array.from(screen.getByRole("table", { name: "Haberes y descuentos del trabajador" }).querySelectorAll("tbody tr"))
    .find((tr) => tr.cells[0].textContent.startsWith("SAC No Remunerativo"));
const reciboAlDia = () =>
  vi.waitFor(
    () => {
      expect(document.querySelector("[data-recibo]")).toBeTruthy();
      expect(document.querySelector("[data-recibo] .opacity-50")).toBeNull();
    },
    { timeout: 4000 }
  );
async function abrir(id, periodo, busqueda = "") {
  if (busqueda) window.history.replaceState(null, "", `/calcular/${id}${busqueda}`);
  const inicial = await cargarDatosDeCalculadora(id, busqueda);
  render(<CalculadoraConvenio convenioId={id} inicial={inicial} pausas={SIN_PAUSA} />);
  if (!busqueda) fireEvent.change(screen.getByLabelText("Período a liquidar"), { target: { value: periodo } });
  return inicial;
}
async function calcular() {
  fireEvent.click(botonCalcular());
  await screen.findByRole("heading", { name: "Simulación de recibo" });
  await reciboAlDia();
}

describe("el SAC de las sumas no remunerativas, donde el convenio no lo dice", () => {
  // Junio 2026: la escala de Gastronómicos trae una suma con incidencia.
  it("sin el SAC no se pregunta; al tildarlo la casilla viene tildada y el aguinaldo de esas sumas va", async () => {
    await abrir(GASTRONOMICOS, "2026-06");
    expect(screen.queryByLabelText(CASILLA_NR)).toBeNull();
    expect(screen.queryByLabelText(MEJOR_NR)).toBeNull();
    fireEvent.click(screen.getByLabelText("Incluir SAC (medio aguinaldo)"));
    expect(screen.getByLabelText(CASILLA_NR).checked).toBe(true);
    expect(screen.getByLabelText(MEJOR_NR).value).toBe("");
    await calcular();
    expect(llevaSacNR()).toBe(true);
    // El detalle dice que va por la casilla y no se lo cuelga al convenio.
    fireEvent.click(screen.getByText("Cómo se hizo esta cuenta"));
    expect(screen.getByText(/Su aguinaldo \(\$[\d.,]+\) va porque lo tildaste\./)).toBeTruthy();
    expect(screen.queryByText(/En este convenio también cuentan para el aguinaldo/)).toBeNull();
  });

  it("al destildarla el recibo se rehace sin ese aguinaldo, y el link lo recuerda", async () => {
    await abrir(GASTRONOMICOS, "2026-06");
    fireEvent.click(screen.getByLabelText("Incluir SAC (medio aguinaldo)"));
    await calcular();
    expect(llevaSacNR()).toBe(true);
    fireEvent.click(screen.getByLabelText(CASILLA_NR));
    await vi.waitFor(() => expect(llevaSacNR()).toBe(false), { timeout: 4000 });
    await reciboAlDia();
    // La casilla sigue a la vista, destildada: se puede volver atrás. El campo
    // del mejor no remunerativo se va con ella.
    expect(screen.getByLabelText(CASILLA_NR).checked).toBe(false);
    expect(screen.queryByLabelText(MEJOR_NR)).toBeNull();
    expect(window.location.search).toContain("sac_sobre_no_remunerativo=0");
    fireEvent.click(screen.getByText("Cómo se hizo esta cuenta"));
    expect(screen.queryByText(/va porque lo tildaste/)).toBeNull();
  });

  it("un link con la casilla destildada abre sin ese aguinaldo", async () => {
    await abrir(GASTRONOMICOS, "2026-06", "?periodo=2026-06&zona=Escala+A&categoria=Nivel+1+%28Pe%C3%B3n+-+Lavacopas%29&incluir_sac=1&sac_sobre_no_remunerativo=0");
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    await reciboAlDia();
    expect(filasDelTrabajador().some((c) => c.startsWith("SAC (medio aguinaldo)"))).toBe(true);
    expect(llevaSacNR()).toBe(false);
    expect(screen.getByLabelText(CASILLA_NR).checked).toBe(false);
    expect(screen.queryByLabelText(MEJOR_NR)).toBeNull();
  });
});

describe("el mejor no remunerativo del semestre", () => {
  // Diciembre 2026: las cuatro sumas de Gastronómicos van sin incidencia.
  it("donde las sumas van sin incidencia no hay aguinaldo de ellas hasta que se carga el mejor del semestre", async () => {
    await abrir(GASTRONOMICOS, "2026-12");
    fireEvent.click(screen.getByLabelText("Incluir SAC (medio aguinaldo)"));
    await calcular();
    expect(filasDelTrabajador().filter((c) => c.startsWith("Acuerdo complementario 2026"))).toHaveLength(4);
    expect(llevaSacNR()).toBe(false);
    fireEvent.change(screen.getByLabelText(MEJOR_NR), { target: { value: "87.000" } });
    await vi.waitFor(() => expect(llevaSacNR()).toBe(true), { timeout: 4000 });
    await reciboAlDia();
    const fila = filaSacNR();
    expect(fila.cells[1].textContent).toBe("50%");
    expect(fila.cells[2].textContent).toContain("$ 87.000,00");
    expect(fila.cells[2].textContent).toContain("el mejor no remunerativo del semestre");
    expect(fila.cells[3].textContent).toBe("$ 43.500,00");
    expect(window.location.search).toContain("sac_mejor_no_remunerativo=87.000");
    // El detalle habla de las sumas sin incidencia y no de sumas de la escala
    // con incidencia: este mes no las tiene.
    fireEvent.click(screen.getByText("Cómo se hizo esta cuenta"));
    expect(screen.getByText(/^Sin incidencia \(/)).toBeTruthy();
    expect(screen.queryByText(/Las sumas no remunerativas de la escala/)).toBeNull();

    // Destildar la casilla lo saca, aunque el número siga cargado.
    fireEvent.click(screen.getByLabelText(CASILLA_NR));
    await vi.waitFor(() => expect(llevaSacNR()).toBe(false), { timeout: 4000 });
    expect(screen.queryByLabelText(MEJOR_NR)).toBeNull();
    // Y al volver a tildarla, el número está y el aguinaldo vuelve.
    fireEvent.click(screen.getByLabelText(CASILLA_NR));
    expect(screen.getByLabelText(MEJOR_NR).value).toBe("87.000");
    await vi.waitFor(() => expect(llevaSacNR()).toBe(true), { timeout: 4000 });
  });

  it("va entre el mejor sueldo y los días, y un link lo trae cargado", async () => {
    await abrir(GASTRONOMICOS, "2026-12", "?periodo=2026-12&zona=Escala+A&categoria=Nivel+1+%28Pe%C3%B3n+-+Lavacopas%29&incluir_sac=1&sac_mejor_no_remunerativo=87000");
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    await reciboAlDia();
    const sueldo = screen.getByLabelText(/Mejor sueldo bruto del semestre/);
    const casilla = screen.getByLabelText(CASILLA_NR);
    const mejorNR = screen.getByLabelText(MEJOR_NR);
    const dias = screen.getByLabelText(/Días trabajados en el semestre/);
    expect(mejorNR.value).toBe("87000");
    const sigue = (a, b) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(sigue(sueldo, casilla) && sigue(casilla, mejorNR) && sigue(mejorNR, dias)).toBe(true);
    expect(filaSacNR().cells[3].textContent).toBe("$ 43.500,00");
  });

  it("un número que no es número se marca en ese campo y no hay recibo", async () => {
    await abrir(GASTRONOMICOS, "2026-12");
    fireEvent.click(screen.getByLabelText("Incluir SAC (medio aguinaldo)"));
    fireEvent.change(screen.getByLabelText(MEJOR_NR), { target: { value: "mucho" } });
    fireEvent.click(botonCalcular());
    await vi.waitFor(() => expect(screen.getByLabelText(MEJOR_NR).getAttribute("aria-invalid")).toBe("true"));
    expect(screen.queryByRole("heading", { name: "Simulación de recibo" })).toBeNull();
  });
});

describe("los días del semestre, a la vista", () => {
  it("el campo dice que son corridos y cuántos tiene el semestre del período", async () => {
    await abrir(GASTRONOMICOS, "2026-12");
    fireEvent.click(screen.getByLabelText("Incluir SAC (medio aguinaldo)"));
    expect(screen.getByText("Corridos, de 184.")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Período a liquidar"), { target: { value: "2026-06" } });
    expect(screen.getByText("Corridos, de 181.")).toBeTruthy();
  });
});

describe("Camioneros: el recibo del aguinaldo solo", () => {
  it("lleva sólo el SAC, y el detalle no nombra los viáticos, que van con el sueldo", async () => {
    await abrir(CAMIONEROS, "2026-12");
    fireEvent.click(screen.getByLabelText("Incluir SAC (medio aguinaldo)"));
    await calcular();
    // Con el sueldo, los viáticos y la comida están y el detalle los explica.
    fireEvent.click(screen.getByText("Cómo se hizo esta cuenta"));
    expect(screen.getByText(/^Sin incidencia \(/)).toBeTruthy();
    // Esas sumas no pagan aguinaldo solas, aunque la casilla esté tildada.
    expect(screen.getByLabelText(CASILLA_NR).checked).toBe(true);
    expect(llevaSacNR()).toBe(false);

    fireEvent.click(screen.getByLabelText("Liquidar sólo el SAC"));
    await vi.waitFor(() => expect(filasDelTrabajador().some((c) => /^Sueldo Básico/.test(c))).toBe(false), { timeout: 4000 });
    await reciboAlDia();
    const haberes = filasDelTrabajador();
    expect(haberes[0]).toMatch(/^SAC \(medio aguinaldo\)/);
    expect(haberes.some((c) => /Comida|Viático/i.test(c))).toBe(false);
    expect(screen.queryByText(/^Sin incidencia \(/)).toBeNull();
    expect(screen.getByText("Las sumas fijas del mes van con el sueldo.")).toBeTruthy();
  });
});
