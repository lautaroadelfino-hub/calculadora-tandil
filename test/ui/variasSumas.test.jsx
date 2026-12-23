// @vitest-environment jsdom
//
// Un mes con varias sumas no remunerativas sin incidencia, como se ve
// (22/12/2026). El acuerdo de Gastronómicos del 16/12/2026 paga cuatro con el
// sueldo de diciembre y dice con qué nombre va cada una en el recibo.

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup, within } from "@testing-library/react";
import { campoDeNombre, campoDeSuma } from "../../lib/sumasSinIncidencia.js";

const SUMAS = vi.hoisted(() => [
  ["Acuerdo complementario 2026, suma no remunerativa I, cuota diciembre/26", 54300],
  ["Acuerdo complementario 2026, suma no remunerativa I, cuota retroactiva octubre", 54300],
  ["Acuerdo complementario 2026, suma no remunerativa II, cuota diciembre/26", 41400],
  ["Acuerdo complementario 2026, suma no remunerativa II, primer pago cuota retroactiva octubre", 20700],
]);
const A1 = "Escala A|Nivel 1 (Peón - Lavacopas)";
const B1 = "Escala B|Nivel 1 (Peón - Lavacopas)";

/** La escala de diciembre con las primeras `cuantas` sumas, para dos categorías. */
function diciembreCon(cuantas) {
  const sumas = SUMAS.slice(0, cuantas);
  const importes = (factor) => Object.fromEntries(sumas.map(([, importe], i) => [campoDeSuma(i + 1), importe * factor]));
  return {
    mes_vigencia: "Diciembre 2026",
    ...Object.fromEntries(sumas.map(([nombre], i) => [campoDeNombre(i + 1), nombre])),
    categorias: {
      [A1]: { basico: 1160584, no_remunerativo: 0, ...importes(1) },
      [B1]: { basico: 1121490, no_remunerativo: 0, ...importes(0.5) },
    },
  };
}

const escalaDelMes = vi.hoisted(() => ({ actual: null }));

// El módulo que habla con Firestore se reemplaza entero: nada sale a la red.
vi.mock("@/lib/firestoreRest", async () => {
  const documentos = {
    "parametros_contribuciones/2026-07": (await import("../../data/contribuciones.seed.json")).default,
    "parametros_ganancias/2026-07": (await import("../../data/ganancias.seed.json")).default,
    "convenios/gastronomicos-cct-389-04": (await import("../fixtures/gastronomicos-cct-389-04.convenio.json")).default,
  };
  const DICIEMBRE = "convenios/gastronomicos-cct-389-04/escalas/2026-12";
  return {
    leerDocumento: vi.fn(async (ruta) => (ruta === DICIEMBRE ? escalaDelMes.actual : documentos[ruta] ?? null)),
    listarColeccion: vi.fn(async (ruta) => (ruta.endsWith("/escalas") ? [{ id: "2026-12", mes_vigencia: "Diciembre 2026" }] : [])),
    listarIds: vi.fn(async (ruta) => (ruta.startsWith("parametros_") ? ["2026-07"] : [])),
  };
});

vi.mock("@/lib/calificaciones", async (importOriginal) => ({
  ...(await importOriginal()),
  enviarCalificacion: vi.fn(async () => {}),
}));

import CalculadoraConvenio from "../../components/calculadora/CalculadoraConvenio.jsx";
import EscalaDeAcuerdo from "../../components/EscalaDeAcuerdo.jsx";
import { cargarDatosDeCalculadora } from "../../lib/datosCalculadora.js";
import { vistaDeEscalas } from "../../lib/escalasDeAcuerdo.js";

const ID = "gastronomicos-cct-389-04";
const LINK = "?periodo=2026-12&zona=Escala+A&categoria=Nivel+1+%28Pe%C3%B3n+-+Lavacopas%29";

afterEach(cleanup);
beforeEach(() => { window.localStorage.clear(); });

async function recibo(escala) {
  escalaDelMes.actual = escala;
  window.history.replaceState(null, "", `/calcular/${ID}${LINK}`);
  render(<CalculadoraConvenio convenioId={ID} inicial={await cargarDatosDeCalculadora(ID, LINK)} pausas={{ alEscribir: 20, alElegir: 10 }} />);
  await screen.findByRole("heading", { name: "Simulación de recibo" });
  fireEvent.click(screen.getByText("Cómo se hizo esta cuenta"));
  const filas = Array.from(screen.getByRole("table", { name: "Haberes y descuentos del trabajador" }).querySelectorAll("tbody tr"));
  return filas.map((tr) => Array.from(tr.cells).map((c) => c.textContent.trim()));
}

describe("la calculadora", () => {
  it("cada suma va en su renglón, con el nombre del acuerdo y en su orden", async () => {
    const filas = (await recibo(diciembreCon(4))).filter(([concepto]) => concepto.startsWith("Acuerdo complementario"));
    // Al nombre le sigue, en la misma celda, "no rem. · sin incidencia".
    expect(filas.map(([concepto]) => concepto.split("no rem. · sin incidencia")[0])).toEqual(SUMAS.map(([nombre]) => nombre));
    ["$ 54.300,00", "$ 54.300,00", "$ 41.400,00", "$ 20.700,00"].forEach((importe, i) => expect(filas[i].join(" | ")).toContain(importe));
  });

  it("el detalle de la cuenta no repite los cuatro nombres", async () => {
    await recibo(diciembreCon(4));
    expect(screen.getByText(/^Sin incidencia \(las sumas no remunerativas de la escala\): no generan antigüedad ni adicionales/)).toBeTruthy();
  });

  it("con una sola, el detalle dice cuál es", async () => {
    await recibo(diciembreCon(1));
    expect(screen.getByText(/^Sin incidencia \(Acuerdo complementario 2026, suma no remunerativa I, cuota diciembre\/26\)/)).toBeTruthy();
  });
});

describe("la escala en la página del acuerdo", () => {
  const mostrar = (escala) => {
    const vista = vistaDeEscalas({ convenio: null, periodos: ["2026-12"], escalas: { "2026-12": escala }, hoy: "2026-12" });
    render(<EscalaDeAcuerdo vista={vista} convenio={{ nombre: "Gastronómicos" }} convenioId={ID} />);
  };

  it("con varias, la tabla es el total del mes y lo dice", () => {
    mostrar(diciembreCon(4));
    expect(screen.getByRole("heading", { name: "Total no remunerativo por categoría" })).toBeTruthy();
    const tabla = screen.getByRole("table", { name: "Total no remunerativo por categoría de Gastronómicos, diciembre de 2026, en pesos" });
    expect(within(tabla).getAllByRole("cell").map((c) => c.textContent)).toEqual(["170.700", "85.350"]);
    expect(screen.getByText("Las sumas no remunerativas cambian según la categoría.")).toBeTruthy();
  });

  it("con una, sigue siendo la suma no remunerativa", () => {
    mostrar(diciembreCon(1));
    expect(screen.getByRole("heading", { name: "Suma no remunerativa por categoría" })).toBeTruthy();
    expect(screen.queryByText(/Total no remunerativo/)).toBeNull();
  });
});
