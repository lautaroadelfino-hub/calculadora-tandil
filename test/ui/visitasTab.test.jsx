// @vitest-environment jsdom
// test/ui/visitasTab.test.jsx
// La pestaña Visitas de /admin, dibujada de verdad (jsdom), con una base
// simulada. Que las cuentas sean de personas distintas lo prueba
// test/visitas.test.js; acá, que lleguen bien a la pantalla: lo que está en
// curso, por día, por semana y por mes, por convenio, y qué dice si todavía no
// hay nada o si faltan las reglas.

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent, within } from "@testing-library/react";

const base = vi.hoisted(() => ({ documentos: [], falla: null }));
vi.mock("firebase/firestore", () => ({
  collection: vi.fn((_db, nombre) => ({ nombre })),
  getDocs: vi.fn(async (ref) => {
    if (base.falla) throw base.falla;
    return { docs: (ref.nombre === "visitas" ? base.documentos : []).map((d) => ({ id: d.dia, data: () => d })) };
  }),
}));
vi.mock("@/lib/firebase", () => ({ db: {} }));

import VisitasTab from "../../components/admin/VisitasTab.jsx";

const COMERCIO = "comercio-cct-130-75";
const CAMIONEROS = "camioneros-cct-40-89";
const convenios = [
  { id: CAMIONEROS, nombre: "Camioneros", activo: true },
  { id: COMERCIO, nombre: "Empleados de Comercio", activo: true },
  { id: "uocra-cct-76-75", nombre: "UOCRA", activo: false },
];
const los3 = (dia, semana, mes) => ({ dia, semana, mes });

// El 27/12/2026 es domingo: la semana en curso empezó el 21.
const DOCUMENTOS = [
  { dia: "2026-12-18", entraron: los3(40, 30, 1200), calcularon: los3(10, 8, 300), convenios: { [COMERCIO]: los3(10, 8, 300) } },
  { dia: "2026-12-26", entraron: los3(30, 25, 20), calcularon: los3(12, 10, 9), convenios: { [COMERCIO]: los3(9, 8, 7), [CAMIONEROS]: los3(4, 3, 3) } },
  { dia: "2026-12-27", entraron: los3(20, 11, 5), calcularon: los3(5, 2, 1), convenios: { [CAMIONEROS]: los3(5, 2, 1) } },
];

/** Una tabla como filas de texto. */
const tabla = (nombre) => within(screen.getByRole("table", { name: nombre })).getAllByRole("row").map((fila) => [...fila.children].map((celda) => celda.textContent));
const tocar = (nombre) => fireEvent.click(screen.getByRole("button", { name: nombre }));

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-27T18:00:00Z"), toFake: ["Date"] });
  base.documentos = DOCUMENTOS;
  base.falla = null;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("la pestaña Visitas", () => {
  it("arriba, lo que va de hoy, de la semana y del mes", async () => {
    render(<VisitasTab convenios={convenios} />);
    const de = async (titulo) => (await screen.findByRole("heading", { name: titulo })).parentElement.textContent;
    expect(await de("Hoy")).toBe("HoyEntraron20Calcularon525%");
    expect(await de("Esta semana")).toBe("Esta semanaEntraron36Calcularon1233%");
    // Los miles van con punto.
    expect(await de("Este mes")).toBe("Este mesEntraron1.225Calcularon31025%");
    expect(screen.getByText("Se cuenta desde el 18/12/26.")).toBeTruthy();
  });

  it("por día, lo más nuevo arriba y también los días en que no entró nadie", async () => {
    render(<VisitasTab convenios={convenios} />);
    await screen.findByText("Todo el sitio");
    const filas = tabla("Todo el sitio");
    expect(filas[0]).toEqual(["", "", "Entraron", "Calcularon"]);
    expect(filas.slice(1, 4)).toEqual([["dom 27/12(en curso)", "", "20", "5"], ["sáb 26/12", "", "30", "12"], ["vie 25/12", "", "0", "0"]]);
    expect(filas).toHaveLength(1 + 10);
  });

  it("por semana y por mes", async () => {
    render(<VisitasTab convenios={convenios} />);
    await screen.findByText("Todo el sitio");
    tocar("Por semana");
    expect(tabla("Todo el sitio").slice(1)).toEqual([["Semana del 21/12(en curso)", "", "36", "12"], ["Semana del 14/12", "", "30", "8"]]);
    expect(screen.getByRole("button", { name: "Por semana" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Por día" }).getAttribute("aria-pressed")).toBe("false");
    tocar("Por mes");
    expect(tabla("Todo el sitio").slice(1)).toEqual([["Diciembre 2026(en curso)", "", "1.225", "310"]]);
  });

  it("los que calcularon, por convenio, en los mismos períodos", async () => {
    render(<VisitasTab convenios={convenios} />);
    await screen.findByText("Todo el sitio");
    tocar("Por semana");
    // Uno que todavía no se publicó no aparece, salvo que tenga algo contado.
    expect(tabla("Calcularon, por convenio")).toEqual([
      ["", "Camioneros", "Empleados de Comercio"],
      ["Semana del 21/12(en curso)", "5", "8"],
      ["Semana del 14/12", "0", "8"],
    ]);
  });

  it("un convenio que se dejó de publicar conserva lo que se contó", async () => {
    base.documentos = [{ dia: "2026-12-27", entraron: los3(1, 1, 1), calcularon: los3(1, 1, 1), convenios: { "uocra-cct-76-75": los3(1, 1, 1) } }];
    render(<VisitasTab convenios={convenios} />);
    await screen.findByText("Todo el sitio");
    expect(tabla("Calcularon, por convenio")[0]).toEqual(["", "Camioneros", "Empleados de Comercio", "UOCRA"]);
  });

  it("antes de la primera visita lo dice, sin tablas en cero", async () => {
    base.documentos = [];
    render(<VisitasTab convenios={convenios} />);
    expect(await screen.findByText("Todavía no se contó ninguna visita.")).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("si faltan las reglas dice qué hay que pegar, y 'Actualizar' vuelve a leer", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    base.falla = Object.assign(new Error("Missing or insufficient permissions."), { code: "permission-denied" });
    render(<VisitasTab convenios={convenios} />);
    expect((await screen.findByRole("alert")).textContent).toBe('No se pudieron leer las visitas: falta pegar en la consola de Firebase el bloque de "visitas" de firestore.rules.');
    base.falla = null;
    tocar("Actualizar");
    await screen.findByText("Todo el sitio");
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
