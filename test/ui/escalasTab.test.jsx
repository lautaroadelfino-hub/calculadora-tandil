// @vitest-environment jsdom
//
// La pestaña "Escalas paritarias" de /admin, dibujada de verdad, con Firestore
// simulado. Lo que se protege: abrir un mes publicado y volver a guardarlo no
// puede perder ninguna de sus sumas sin incidencia ni su nombre (22/12/2026,
// cuando un mes pasó a poder traer varias), y al subir un CSV con varias
// aparece un campo de nombre por cada una.

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import comercio from "../fixtures/comercio-cct-130-75.convenio.json";
import escalasComercio from "../fixtures/comercio-cct-130-75.escalas.json";

const base = vi.hoisted(() => ({ escalas: {}, escritos: [] }));

vi.mock("firebase/firestore", () => ({
  doc: vi.fn((_db, ...ruta) => ({ ruta: ruta.join("/") })),
  collection: vi.fn(() => ({})),
  getDoc: vi.fn(async ({ ruta }) => {
    const escala = base.escalas[ruta.split("/").pop()];
    return { exists: () => Boolean(escala), data: () => escala };
  }),
  getDocs: vi.fn(async () => ({ forEach: (hacer) => Object.entries(base.escalas).forEach(([id, e]) => hacer({ id, data: () => e })) })),
  writeBatch: vi.fn(() => ({ set: ({ ruta }, datos) => { base.escritos.push({ ruta, datos }); }, commit: async () => {} })),
}));
vi.mock("@/lib/firebase", () => ({ db: {} }));

import EscalasTab from "../../components/admin/EscalasTab.jsx";

const S = "no_remunerativo_sin_incidencia";
const NOMBRES = ["Suma I, cuota diciembre/26", "Suma I, cuota retroactiva octubre", "Suma II, cuota diciembre/26", "Suma II, primer pago cuota retroactiva octubre"];
/** La escala de septiembre de Comercio con cuatro sumas sin incidencia, como las que trae diciembre en Gastronómicos. */
const conCuatroSumas = () => ({
  mes_vigencia: "Diciembre 2026",
  nombre_sin_incidencia: NOMBRES[0], nombre_sin_incidencia_2: NOMBRES[1], nombre_sin_incidencia_3: NOMBRES[2], nombre_sin_incidencia_4: NOMBRES[3],
  categorias: Object.fromEntries(
    Object.entries(escalasComercio["2026-09"].categorias).map(([clave, importes], i) => [
      clave, { ...importes, [S]: 54300 + i, [`${S}_2`]: 54300 + i, [`${S}_3`]: 41400 + i, [`${S}_4`]: 20700 + i },
    ])
  ),
});
const nombresEnPantalla = () => screen.getAllByLabelText(/^Nombre de la suma sin incidencia/).map((campo) => campo.value);

beforeEach(() => {
  base.escalas = {};
  base.escritos = [];
  window.alert = vi.fn();
  window.confirm = vi.fn(() => true);
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function abrir(periodo) {
  render(<EscalasTab convenios={[JSON.parse(JSON.stringify(comercio))]} />);
  fireEvent.change(screen.getByPlaceholderText("ej: 2026-08"), { target: { value: periodo } });
  fireEvent.click(screen.getByRole("button", { name: "Buscar" }));
}

describe("las sumas sin incidencia en Escalas paritarias", () => {
  it("abrir un mes con cuatro y volver a publicarlo deja la escala tal cual", async () => {
    base.escalas["2026-12"] = conCuatroSumas();
    abrir("2026-12");
    await waitFor(() => expect(nombresEnPantalla()).toEqual(NOMBRES));
    // La vista previa muestra las cuatro, cada una con su número.
    expect(screen.getAllByText("Sin incid. 4")).toHaveLength(21);

    fireEvent.click(screen.getByRole("button", { name: "Guardar y Publicar en Base de Datos" }));
    await waitFor(() => expect(base.escritos).toHaveLength(2));
    expect(base.escritos[0].ruta).toBe("convenios/comercio-cct-130-75/escalas/2026-12");
    expect(base.escritos[0].datos).toEqual(conCuatroSumas());
  });

  it("un mes nuevo arranca con las del anterior, importes y nombres", async () => {
    base.escalas["2026-12"] = conCuatroSumas();
    abrir("2027-01");
    await waitFor(() => expect(nombresEnPantalla()).toEqual(NOMBRES));
    fireEvent.click(screen.getByRole("button", { name: "Guardar y Publicar en Base de Datos" }));
    await waitFor(() => expect(base.escritos).toHaveLength(2));
    expect(base.escritos[0].datos).toEqual({ ...conCuatroSumas(), mes_vigencia: "Enero 2027" });
  });

  it("al subir un CSV con dos sumas aparecen dos nombres para completar, y se publican", async () => {
    base.escalas["2026-09"] = escalasComercio["2026-09"];
    abrir("2026-09");
    await waitFor(() => expect(window.alert).toHaveBeenCalled());
    expect(nombresEnPantalla()).toEqual([""]);

    const filas = Object.entries(escalasComercio["2026-09"].categorias).map(([clave, { basico }]) => [clave, basico, 120000, 1000, 500].join(","));
    const archivo = new File([`categoria,basico,no_remunerativo,${S},${S}_2\n${filas.join("\n")}`], "septiembre.csv", { type: "text/csv" });
    fireEvent.change(document.querySelector('input[type="file"]'), { target: { files: [archivo] } });
    await waitFor(() => expect(nombresEnPantalla()).toEqual(["", ""]));

    fireEvent.change(screen.getByLabelText("Nombre de la suma sin incidencia 2"), { target: { value: "Suma II" } });
    fireEvent.change(screen.getByLabelText("Nombre de la suma sin incidencia 1"), { target: { value: "Suma I" } });
    expect(nombresEnPantalla()).toEqual(["Suma I", "Suma II"]);
    fireEvent.click(screen.getByRole("button", { name: "Guardar y Publicar en Base de Datos" }));
    await waitFor(() => expect(base.escritos).toHaveLength(2));
    const { datos } = base.escritos[0];
    expect([datos.nombre_sin_incidencia, datos.nombre_sin_incidencia_2]).toEqual(["Suma I", "Suma II"]);
    expect(Object.values(datos.categorias).every((c) => c[S] === 1000 && c[`${S}_2`] === 500)).toBe(true);
  });
});
