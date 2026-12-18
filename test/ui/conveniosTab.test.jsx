// @vitest-environment jsdom
// test/ui/conveniosTab.test.jsx
// La pestaña Convenios de /admin, dibujada de verdad (jsdom), con el
// convenio de Camioneros como estuvo publicado hasta el 18/12/2026, sin los
// conceptos nuevos (test/fixtures/antes-de-los-conceptos/). Lo que se
// protege: que "Cargar reglas desde una copia" (18/12/2026) muestre lo que
// cambia antes de tocar el formulario, no guarde nada por su cuenta, y que
// al guardar quede exactamente el convenio de la carpeta
// docs/acuerdos/camioneros-2026-12-conceptos. Firestore está simulado.

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import camioneros from "../fixtures/antes-de-los-conceptos/camioneros-cct-40-89.convenio.json";
import comercio from "../fixtures/comercio-cct-130-75.convenio.json";
import nuevo from "../../docs/acuerdos/camioneros-2026-12-conceptos/convenio.json";

const base = vi.hoisted(() => ({ documentos: [], guardados: [] }));

vi.mock("firebase/firestore", () => ({
  collection: vi.fn(() => ({})),
  getDocs: vi.fn(async () => ({ forEach: (hacer) => base.documentos.forEach((d) => hacer({ id: d.id, data: () => d })) })),
  doc: vi.fn((_db, _coleccion, id) => ({ id })),
  getDoc: vi.fn(async () => ({ exists: () => false })),
  setDoc: vi.fn(async (referencia, datos) => { base.guardados.push({ id: referencia.id, datos }); }),
}));
vi.mock("@/lib/firebase", () => ({ db: {} }));

import ConveniosTab from "../../components/admin/ConveniosTab.jsx";

const ordenado = (x) => (Array.isArray(x) ? x.map(ordenado) : x && typeof x === "object" ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, ordenado(x[k])])) : x);

beforeEach(() => {
  base.documentos = [JSON.parse(JSON.stringify(camioneros)), JSON.parse(JSON.stringify(comercio))];
  base.guardados = [];
  window.alert = vi.fn();
  window.confirm = vi.fn(() => true);
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

/** Abre Camioneros en el formulario. */
async function abrirCamioneros() {
  render(<ConveniosTab />);
  const fila = (await screen.findByText("Camioneros")).closest("li");
  fireEvent.click(fila.querySelector("button"));
  await screen.findByText("Editando");
}

/** Elige un archivo en "Cargar reglas desde una copia". */
function elegirCopia(contenido, nombre = "convenio.json") {
  const texto = typeof contenido === "string" ? contenido : JSON.stringify(contenido);
  const archivo = new File([texto], nombre, { type: "application/json" });
  // jsdom no siempre trae Blob.text(): se le pone, que es lo único que la pantalla usa del archivo.
  archivo.text = async () => texto;
  fireEvent.change(screen.getByLabelText("Archivo con la copia del convenio"), { target: { files: [archivo] } });
}

describe("cargar las reglas desde una copia", () => {
  it("dice qué cambia, carga el formulario y no guarda nada", async () => {
    await abrirCamioneros();
    expect(screen.queryByDisplayValue("Control de descarga o reparto (ítem 4.2.6)")).toBeNull();
    elegirCopia(nuevo);
    await waitFor(() => expect(window.confirm).toHaveBeenCalledTimes(1));
    const aviso = window.confirm.mock.calls[0][0];
    expect(aviso).toContain('Las reglas de "convenio.json" cambian esto en Camioneros:');
    expect(aviso).toContain("• Adicionales, cambian (1): Adicional expresos, mudanzas y encomiendas (10%, ítem 5.10.4) → Adicional expresos, mudanzas y encomiendas (16%, ítem 5.10.4).");
    expect(aviso).toContain("Control de descarga o reparto (ítem 4.2.6)");
    expect(aviso).toContain("Todavía no se guarda nada");

    // El formulario tiene las reglas de la copia, con los campos nuevos.
    await screen.findByDisplayValue("Control de descarga o reparto (ítem 4.2.6)");
    expect(screen.getByLabelText("Control de descarga o reparto (ítem 4.2.6): cuántos jornales paga").value).toBe("1");
    expect(screen.getByLabelText("Control de descarga o reparto (ítem 4.2.6): de qué categoría es el jornal").value).toBe("Conductor de primera categoría");
    expect(screen.getByLabelText("Control de descarga o reparto (ítem 4.2.6): aclaración de la cantidad").value).toBe("Por día.");
    expect(screen.getByLabelText("Adicional bitrenes: aclaración de la casilla").value).toBe("Conductor de primera a cargo de un bitren.");
    expect(screen.getByLabelText("Adicional por profesionalidad, larga distancia (10%): id de la pregunta de otra regla").value).toBe("larga_distancia");
    expect(screen.getByLabelText("Adicional por profesionalidad, larga distancia (10%): con qué preguntas no va").value)
      .toBe("caudales, combustibles, logistica_correo, materiales_peligrosos, mudanzas, mudanzas_reparto_frio, residuos");
    expect(screen.getByLabelText("Adicional expresos, mudanzas y encomiendas (16%, ítem 5.10.4): con qué preguntas no va").value).toBe("mudanzas_reparto_frio");
    expect(base.guardados).toEqual([]);
  });

  it("al guardar queda el convenio de la carpeta, con las categorías y el último período que ya tenía", async () => {
    await abrirCamioneros();
    elegirCopia(nuevo);
    await screen.findByDisplayValue("Control de descarga o reparto (ítem 4.2.6)");
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));
    await waitFor(() => expect(base.guardados).toHaveLength(1));
    expect(window.confirm).toHaveBeenLastCalledWith('¿Guardar los cambios en "Camioneros"?');
    expect(base.guardados[0].id).toBe("camioneros-cct-40-89");
    expect(ordenado(base.guardados[0].datos)).toEqual(ordenado({ ...nuevo, ultimo_periodo: camioneros.ultimo_periodo, ultimo_periodo_nombre: camioneros.ultimo_periodo_nombre }));
  });

  it("si se cancela el aviso, el formulario queda como estaba", async () => {
    await abrirCamioneros();
    window.confirm = vi.fn(() => false);
    elegirCopia(nuevo);
    await waitFor(() => expect(window.confirm).toHaveBeenCalledTimes(1));
    expect(screen.queryByDisplayValue("Control de descarga o reparto (ítem 4.2.6)")).toBeNull();
    expect(screen.getByDisplayValue("Adicional expresos, mudanzas y encomiendas (10%, ítem 5.10.4)")).toBeTruthy();
    expect(window.alert).not.toHaveBeenCalled();
  });

  it("la copia de otro convenio, un archivo cualquiera o una copia que no cierra: avisa y no carga nada", async () => {
    await abrirCamioneros();
    elegirCopia(comercio);
    await waitFor(() => expect(window.alert).toHaveBeenCalledTimes(1));
    expect(window.alert).toHaveBeenLastCalledWith('No se cargó la copia: La copia es de "comercio-cct-130-75" y estás editando "camioneros-cct-40-89".');

    elegirCopia("esto no es un convenio", "notas.txt");
    await waitFor(() => expect(window.alert).toHaveBeenCalledTimes(2));
    expect(window.alert).toHaveBeenLastCalledWith("No se cargó la copia: El archivo no se pudo leer: tiene que ser la copia de un convenio (.json).");

    // Una regla que nombra una pregunta que la copia no trae: se dice ahora, no al guardar.
    const rota = JSON.parse(JSON.stringify(nuevo));
    rota.reglas_calculo.adicionales_remunerativos.mudanzas.salvo_con = ["no_existe"];
    elegirCopia(rota);
    await waitFor(() => expect(window.alert).toHaveBeenCalledTimes(3));
    expect(window.alert).toHaveBeenLastCalledWith(
      'No se cargó la copia: Adicional "Adicional expresos, mudanzas y encomiendas (16%, ítem 5.10.4)": dice que no va con "no_existe", que no es una pregunta de sí o no de este convenio.'
    );

    expect(window.confirm).not.toHaveBeenCalled();
    expect(screen.queryByDisplayValue("Control de descarga o reparto (ítem 4.2.6)")).toBeNull();
    expect(base.guardados).toEqual([]);
  });

  it("una copia con las mismas reglas no cambia nada, y lo dice", async () => {
    await abrirCamioneros();
    elegirCopia(camioneros);
    await waitFor(() => expect(window.alert).toHaveBeenCalledTimes(1));
    expect(window.alert).toHaveBeenLastCalledWith("La copia trae las mismas reglas que ya están cargadas. No hay nada que cambiar.");
    expect(window.confirm).not.toHaveBeenCalled();
  });

  it("en un convenio nuevo no hay de dónde cargar: el botón no está", async () => {
    render(<ConveniosTab />);
    await screen.findByText("Camioneros");
    fireEvent.click(screen.getByRole("button", { name: "+ Nuevo convenio" }));
    await screen.findByText("Nuevo convenio");
    expect(screen.queryByRole("button", { name: "Cargar reglas desde una copia" })).toBeNull();
    expect(screen.getByRole("button", { name: "Descargar copia de seguridad" })).toBeTruthy();
  });
});

describe("los campos del 18/12/2026 en el formulario", () => {
  it("un adicional nuevo y un concepto nuevo por unidad se pueden cargar a mano y llegan a lo que se guarda", async () => {
    await abrirCamioneros();
    // El 16 % de mudanzas no va con el 18 %, que primero hay que crear.
    fireEvent.click(screen.getAllByRole("button", { name: "+ Agregar adicional" })[0]);
    const nombres = screen.getAllByPlaceholderText("Nombre (ej: Complemento de Servicio)");
    fireEvent.change(nombres[nombres.length - 1], { target: { value: "Reparto (18%)" } });
    const porcentajes = screen.getAllByPlaceholderText("Porcentaje");
    fireEvent.change(porcentajes[porcentajes.length - 1], { target: { value: "18" } });
    fireEvent.click(screen.getAllByLabelText("Sólo corresponde a veces: preguntárselo a la persona").pop());
    const preguntas = screen.getAllByPlaceholderText("La pregunta. Ej: ¿Tuvo asistencia perfecta este mes?");
    fireEvent.change(preguntas[preguntas.length - 1], { target: { value: "¿Chofer de reparto?" } });
    fireEvent.click(screen.getAllByLabelText("Viene contestada que sí").pop());
    fireEvent.change(screen.getByLabelText("Adicional expresos, mudanzas y encomiendas (10%, ítem 5.10.4): con qué preguntas no va"), { target: { value: "reparto_18" } });

    // Un concepto en jornales, por vez, plegado.
    fireEvent.click(screen.getAllByRole("button", { name: "+ Agregar adicional" })[1]);
    const conceptos = screen.getAllByPlaceholderText("Nombre (ej: Comida - ítem 4.1.12)");
    fireEvent.change(conceptos[conceptos.length - 1], { target: { value: "Limpieza de pozos" } });
    fireEvent.change(screen.getByLabelText("Limpieza de pozos: cuántos jornales paga"), { target: { value: "2" } });
    const fila = screen.getByLabelText("Limpieza de pozos: cuántos jornales paga").closest("div.rounded-lg");
    const unidad = [...fila.querySelectorAll("select")].find((s) => [...s.options].some((o) => o.value === "vez"));
    fireEvent.change(unidad, { target: { value: "vez" } });
    const naturaleza = [...fila.querySelectorAll("select")].find((s) => [...s.options].some((o) => o.value === "remunerativo"));
    fireEvent.change(naturaleza, { target: { value: "remunerativo" } });
    fireEvent.change(fila.querySelector('input[placeholder="id de la pregunta (ej: dias_trabajados)"]'), { target: { value: "pozos" } });
    fireEvent.change(fila.querySelector('input[placeholder="La pregunta. Ej: Días trabajados en el mes"]'), { target: { value: "Limpieza de pozos, depósitos o tanques" } });
    fireEvent.change(fila.querySelector('input[placeholder="Default"]'), { target: { value: "0" } });
    fireEvent.change(screen.getByLabelText("Limpieza de pozos: aclaración de la cantidad"), { target: { value: "Por cada uno." } });
    fireEvent.click(fila.querySelectorAll('input[type="checkbox"]')[0]); // Va en "Otros conceptos"

    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));
    await waitFor(() => expect(base.guardados).toHaveLength(1));
    expect(window.alert).toHaveBeenLastCalledWith("¡Cambios guardados!");
    const { reglas_calculo: reglas, inputs_requeridos: preguntasGuardadas } = base.guardados[0].datos;
    expect(reglas.adicionales_remunerativos.reparto_18).toEqual({ label: "Reparto (18%)", porcentaje: 0.18, aplica_sobre: "basico", depende_de: "reparto_18" });
    expect(reglas.adicionales_remunerativos.mudanzas.salvo_con).toEqual(["reparto_18"]);
    expect(reglas.adicionales_por_unidad.limpieza_de_pozos).toEqual({ label: "Limpieza de pozos", jornales: 2, unidad: "vez", naturaleza: "remunerativo", cantidad_de: "pozos" });
    expect(preguntasGuardadas.slice(-2)).toEqual([
      { id: "reparto_18", tipo: "boolean", label: "¿Chofer de reparto?", default: false, origen: "adicional" },
      { id: "pozos", tipo: "number", label: "Limpieza de pozos, depósitos o tanques", default: 0, origen: "por_unidad", ayuda: "Por cada uno.", plegada: true },
    ]);
  });
});
