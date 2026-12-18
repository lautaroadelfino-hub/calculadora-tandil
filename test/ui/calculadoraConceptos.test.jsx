// @vitest-environment jsdom
//
// El bloque "Viáticos y otras remuneraciones" de la calculadora, con los
// conceptos de Camioneros que faltaban (18/12/2026). El dueño aprobó el
// dibujo sobre un boceto: un renglón por concepto, con su nombre, una
// aclaración corta y la cantidad; al tildar "Chofer de larga distancia"
// cambian los renglones, y lo que casi nadie cobra va en "Otros conceptos".
//
// Los datos son los de la carpeta docs/acuerdos/camioneros-2026-12-conceptos:
// el convenio con las reglas nuevas y, en cada escala publicada, el valor del
// ítem 5.1.15 que suma la carga. Las cuentas se prueban contra el motor en
// test/camionerosConceptos.test.js; acá, lo que la persona ve y toca.

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";

const CAMIONEROS = "camioneros-cct-40-89";

// El módulo que habla con Firestore se reemplaza entero: nada sale a la red.
vi.mock("@/lib/firestoreRest", async () => {
  const id = "camioneros-cct-40-89";
  const convenio = (await import("../../docs/acuerdos/camioneros-2026-12-conceptos/convenio.json")).default;
  const carga = (await import("../../docs/acuerdos/camioneros-2026-12-conceptos/carga.json")).default;
  const publicadas = (await import("../fixtures/camioneros-cct-40-89.escalas.json")).default;
  const documentos = {
    "parametros_contribuciones/2026-07": (await import("../../data/contribuciones.seed.json")).default,
    "parametros_ganancias/2026-07": (await import("../../data/ganancias.seed.json")).default,
    [`convenios/${id}`]: convenio,
  };
  // Cada escala, como queda después de la carga: con el valor nuevo.
  const escalas = {};
  for (const [periodo, escala] of Object.entries(publicadas)) {
    escalas[periodo] = { ...escala, valores_del_periodo: { ...escala.valores_del_periodo, ...(carga.escalas[periodo]?.valores_del_periodo || {}) } };
    documentos[`convenios/${id}/escalas/${periodo}`] = escalas[periodo];
  }
  return {
    leerDocumento: vi.fn(async (ruta) => documentos[ruta] ?? null),
    listarColeccion: vi.fn(async (ruta) =>
      ruta === `convenios/${id}/escalas` ? Object.entries(escalas).map(([periodo, e]) => ({ id: periodo, mes_vigencia: e.mes_vigencia })) : []
    ),
    listarIds: vi.fn(async (ruta) => (ruta.startsWith("parametros_") ? ["2026-07"] : [])),
  };
});

vi.mock("@/lib/calificaciones", async (importOriginal) => ({
  ...(await importOriginal()),
  enviarCalificacion: vi.fn(async () => {}),
}));

import CalculadoraConvenio from "../../components/calculadora/CalculadoraConvenio.jsx";
import { cargarDatosDeCalculadora } from "../../lib/datosCalculadora.js";

const SIN_PAUSA = { alEscribir: 20, alElegir: 10 };

afterEach(cleanup);
beforeEach(() => {
  window.localStorage.clear();
  window.history.replaceState(null, "", "/calcular/prueba");
});

const botonCalcular = () => screen.getByRole("button", { name: "Calcular liquidación" });
const filasDelTrabajador = () =>
  Array.from(screen.getByRole("table", { name: "Haberes y descuentos del trabajador" }).querySelectorAll("tbody tr")).map((tr) => tr.cells[0].textContent);
const fila = (empieza) => filasDelTrabajador().find((c) => c.startsWith(empieza));
const reciboAlDia = () =>
  vi.waitFor(
    () => {
      expect(document.querySelector("[data-recibo]")).toBeTruthy();
      expect(document.querySelector("[data-recibo] .opacity-50")).toBeNull();
    },
    { timeout: 4000 }
  );
/** Abre la calculadora de Camioneros en diciembre de 2026, con lo que traiga el link. */
async function abrir(busqueda = "") {
  const inicial = await cargarDatosDeCalculadora(CAMIONEROS, busqueda, undefined, "2026-12");
  render(<CalculadoraConvenio convenioId={CAMIONEROS} inicial={inicial} pausas={SIN_PAUSA} />);
  expect(screen.getByLabelText("Período a liquidar").value).toBe("2026-12");
  return inicial;
}

const bloque = () => screen.getByRole("heading", { name: "Viáticos y otras remuneraciones" }).parentElement;
const otros = () => bloque().querySelector("details");
const casilla = () => document.getElementById("larga_distancia");
const campo = (id) => document.getElementById(id);
/** Los renglones que están a la vista, de arriba hacia abajo: sin los de "Otros conceptos". */
const aLaVista = () => Array.from(bloque().querySelectorAll("input")).filter((i) => !otros().contains(i)).map((i) => i.id);
const plegados = () => Array.from(otros().querySelectorAll("input")).map((i) => i.id);
/** Cómo se anuncia un campo: su nombre y, abajo, la aclaración. */
const etiquetaDe = (id) => {
  // La casilla va adentro de su etiqueta, con el texto al lado; la cantidad, a la derecha de la suya.
  const etiqueta = campo(id).closest("label")?.querySelector(":scope > span") || document.querySelector(`label[for="${id}"]`);
  return Array.from(etiqueta.childNodes).map((n) => n.textContent).filter(Boolean);
};

const CORTA = ["larga_distancia", "dias_trabajados", "pernoctes"];
const LARGA = ["larga_distancia", "km_recorridos", "dias_permanencia", "dias_control_descarga", "cruces_frontera", "viajes_automoviles"];
const OTROS = ["viajes_asfalto", "pozos", "dias_servicio_eventual", "bitrenes"];

describe("el bloque de Camioneros, en corta distancia", () => {
  it("trae la casilla de larga distancia, la comida con el viático especial y la pernoctada", async () => {
    await abrir();
    expect(aLaVista()).toEqual(CORTA);
    expect(campo("dias_trabajados").value).toBe("22");
    expect(campo("pernoctes").value).toBe("0");
    // De larga distancia no hay nada: ni los km ni lo del capítulo 4.2.
    for (const id of LARGA.slice(1)) expect(campo(id), id).toBeNull();
  });

  it("cada renglón dice qué es y, abajo, cómo se cuenta", async () => {
    await abrir();
    expect(etiquetaDe("larga_distancia")).toEqual(["Chofer de larga distancia", "Más de 100 km. Cobra por kilómetro, sin comida ni viático especial."]);
    expect(etiquetaDe("dias_trabajados")).toEqual(["Comida y viático especial", "Por día efectivamente trabajado."]);
    expect(etiquetaDe("pernoctes")).toEqual(["Pernoctada", "Por noche fuera de su residencia."]);
  });

  it("la grilla del puesto se queda con la categoría, las horas, la antigüedad y las casillas de rama", async () => {
    await abrir();
    const grilla = campo("categoria").closest("div.grid");
    for (const id of [...CORTA, ...OTROS]) expect(grilla.contains(campo(id)), id).toBe(false);
    for (const id of ["carga_horaria", "antiguedad_años", "combustibles", "mudanzas", "mudanzas_reparto_frio"]) expect(grilla.contains(campo(id)), id).toBe(true);
  });

  it("sin tocar nada el recibo lleva la comida y el viático especial de 22 días, como hasta ahora", async () => {
    await abrir();
    fireEvent.click(botonCalcular());
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    expect(fila("Comida (ítem 4.1.12)")).toContain("(22 días)");
    expect(fila("Viático especial (ítem 4.1.13)")).toContain("(22 días)");
    expect(fila("Pernoctada")).toBeUndefined();
  });
});

describe("el bloque de Camioneros, con larga distancia tildada", () => {
  it("cambian los renglones: se van la comida y la pernoctada, y aparecen los km y lo del capítulo 4.2", async () => {
    await abrir();
    fireEvent.click(casilla());
    expect(aLaVista()).toEqual(LARGA);
    expect(campo("dias_trabajados")).toBeNull();
    expect(campo("pernoctes")).toBeNull();
    expect(etiquetaDe("km_recorridos")).toEqual(["Kilómetros recorridos", "Horas extra y viático por km."]);
    expect(etiquetaDe("dias_permanencia")).toEqual(["Permanencia fuera de residencia", "Por día."]);
    expect(etiquetaDe("dias_control_descarga")).toEqual(["Control de descarga o reparto", "Por día."]);
    expect(etiquetaDe("cruces_frontera")).toEqual(["Cruce de frontera", "Por cada cruce."]);
    expect(etiquetaDe("viajes_automoviles")).toEqual(["Transporte de automóviles", "Por viaje con carga."]);
  });

  it("al destildarla vuelven los de corta distancia; lo escrito en los de larga queda guardado", async () => {
    await abrir();
    fireEvent.click(casilla());
    fireEvent.change(campo("km_recorridos"), { target: { value: "8000" } });
    fireEvent.change(campo("cruces_frontera"), { target: { value: "2" } });
    fireEvent.click(casilla());
    expect(aLaVista()).toEqual(CORTA);
    fireEvent.click(casilla());
    expect(campo("km_recorridos").value).toBe("8000");
    expect(campo("cruces_frontera").value).toBe("2");
  });

  it("el recibo lleva cada concepto con su cantidad, y los jornales dicen de qué categoría son", async () => {
    await abrir();
    fireEvent.change(screen.getByLabelText("Categoría"), { target: { value: "Conductor de segunda categoría" } });
    fireEvent.click(casilla());
    fireEvent.change(campo("km_recorridos"), { target: { value: "8000" } });
    fireEvent.change(campo("dias_permanencia"), { target: { value: "3" } });
    fireEvent.change(campo("dias_control_descarga"), { target: { value: "5" } });
    fireEvent.change(campo("cruces_frontera"), { target: { value: "2" } });
    fireEvent.change(campo("viajes_automoviles"), { target: { value: "4" } });
    fireEvent.click(botonCalcular());
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    expect(fila("Horas extraordinarias por km recorrido (ítem 4.2.3)")).toContain("(8000 km)");
    expect(fila("Viático por km recorrido (ítem 4.2.4)")).toContain("(8000 km)");
    expect(fila("Permanencia fuera de residencia, remuneración (ítem 4.2.5 b)")).toContain("(3 días)");
    expect(fila("Permanencia fuera de residencia, viáticos (ítem 4.2.5 a)")).toContain("(3 días)");
    expect(fila("Control de descarga o reparto (ítem 4.2.6)")).toContain("(5 días)");
    expect(fila("Cruce de frontera (ítem 4.2.17)")).toContain("(2 veces)");
    expect(fila("Transporte de automóviles (ítem 4.2.9)")).toContain("(4 viajes)");
    expect(fila("Adicional por profesionalidad, larga distancia (10%)")).toBeTruthy();
    expect(fila("Comida")).toBeUndefined();
    expect(fila("Viático especial")).toBeUndefined();
    // El jornal del control de descarga es el del conductor de primera, y el recibo lo dice.
    expect(document.querySelector("[data-recibo]").textContent).toContain("jornal de Conductor de primera categoría: $");
  });

  it("lo cargado de corta distancia no se paga: destildar y volver a tildar no lo trae", async () => {
    await abrir();
    fireEvent.change(campo("pernoctes"), { target: { value: "4" } });
    fireEvent.click(casilla());
    fireEvent.click(botonCalcular());
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    expect(fila("Pernoctada")).toBeUndefined();
    fireEvent.click(casilla());
    await waitFor(() => expect(fila("Pernoctada (ítem 4.1.14)")).toContain("(4 días)"), { timeout: 4000 });
    await reciboAlDia();
  });
});

describe("\"Otros conceptos\"", () => {
  it("arranca plegado, con \"Ver\", y adentro está lo que casi nadie cobra", async () => {
    await abrir();
    expect(otros().open).toBe(false);
    expect(otros().querySelector("summary").textContent).toBe("Otros conceptosVer");
    expect(plegados()).toEqual(OTROS);
    expect(etiquetaDe("viajes_asfalto")).toEqual(["Calentamiento de asfalto", "Por viaje."]);
    expect(etiquetaDe("pozos")).toEqual(["Limpieza de pozos, depósitos o tanques", "Por cada uno."]);
    expect(etiquetaDe("dias_servicio_eventual")).toEqual(["Servicio eventual de larga distancia", "Caudales. Por día de labor."]);
    expect(etiquetaDe("bitrenes")).toEqual(["Adicional bitrenes", "Conductor de primera a cargo de un bitren."]);
  });

  it("abierto dice \"Ocultar\"; y no cambia con la casilla de larga distancia", async () => {
    await abrir();
    otros().open = true;
    fireEvent(otros(), new Event("toggle"));
    expect(otros().querySelector("summary").textContent).toBe("Otros conceptosOcultar");
    fireEvent.click(casilla());
    expect(otros().open).toBe(true);
    expect(plegados()).toEqual(OTROS);
  });

  it("un link con uno de esos conceptos cargado llega abierto: lo que suma plata está a la vista", async () => {
    await abrir("?periodo=2026-12&pozos=2");
    expect(otros().open).toBe(true);
    expect(campo("pozos").value).toBe("2");
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    expect(fila("Limpieza de pozos, depósitos o tanques (ítem 6.2.1)")).toContain("(2 veces)");
  });

  it("y con la casilla de bitrenes tildada, también", async () => {
    await abrir("?periodo=2026-12&bitrenes=1");
    expect(otros().open).toBe(true);
    expect(campo("bitrenes").checked).toBe(true);
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    expect(fila("Adicional bitrenes")).toBeTruthy();
  });

  it("un link sin nada de eso llega plegado", async () => {
    await abrir("?periodo=2026-12&larga_distancia=1&km_recorridos=8000&pozos=0&bitrenes=0");
    expect(otros().open).toBe(false);
  });

  it("un dato imposible adentro lo abre y lleva al campo, con el error abajo", async () => {
    await abrir();
    otros().open = true;
    fireEvent(otros(), new Event("toggle"));
    fireEvent.change(campo("pozos"), { target: { value: "999" } });
    otros().open = false;
    fireEvent(otros(), new Event("toggle"));
    expect(otros().open).toBe(false);
    fireEvent.click(botonCalcular());
    await vi.waitFor(() => expect(otros().open).toBe(true));
    await vi.waitFor(() => expect(document.activeElement).toBe(campo("pozos")));
    expect(campo("pozos").getAttribute("aria-invalid")).toBe("true");
    expect(document.getElementById("pozos-error").textContent).toBe("999 veces en un mes no es posible (máximo 200).");
    expect(campo("pozos").parentElement.contains(document.getElementById("pozos-error"))).toBe(true);
    expect(screen.queryByRole("heading", { name: "Simulación de recibo" })).toBeNull();
  });

  it("los cuatro se pagan: asfalto y pozos con jornales, el servicio eventual por día y los bitrenes por mes", async () => {
    await abrir();
    otros().open = true;
    fireEvent(otros(), new Event("toggle"));
    fireEvent.change(campo("viajes_asfalto"), { target: { value: "3" } });
    fireEvent.change(campo("pozos"), { target: { value: "2" } });
    fireEvent.change(campo("dias_servicio_eventual"), { target: { value: "6" } });
    fireEvent.click(campo("bitrenes"));
    fireEvent.click(botonCalcular());
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    expect(fila("Calentamiento de asfalto (ítem 5.5.2)")).toContain("(3 viajes)");
    expect(fila("Limpieza de pozos, depósitos o tanques (ítem 6.2.1)")).toContain("(2 veces)");
    expect(fila("Viático por servicio eventual de larga distancia (ítem 5.1.15)")).toContain("(6 días)");
    expect(fila("Adicional bitrenes")).toBeTruthy();
  });
});

describe("el link de la simulación guarda todo el bloque", () => {
  it("después de calcular, la dirección trae cada cantidad y cada casilla", async () => {
    await abrir();
    fireEvent.click(casilla());
    fireEvent.change(campo("km_recorridos"), { target: { value: "8000" } });
    fireEvent.change(campo("cruces_frontera"), { target: { value: "2" } });
    fireEvent.click(botonCalcular());
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    const q = new URLSearchParams(window.location.search);
    expect(q.get("larga_distancia")).toBe("1");
    expect(q.get("km_recorridos")).toBe("8000");
    expect(q.get("cruces_frontera")).toBe("2");
    expect(q.get("bitrenes")).toBe("0");
  });

  it("y abrirla arma el mismo recibo", async () => {
    await abrir("?periodo=2026-12&larga_distancia=1&km_recorridos=8000&cruces_frontera=2&dias_control_descarga=5");
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    expect(aLaVista()).toEqual(LARGA);
    expect(fila("Cruce de frontera (ítem 4.2.17)")).toContain("(2 veces)");
    expect(fila("Control de descarga o reparto (ítem 4.2.6)")).toContain("(5 días)");
  });
});
