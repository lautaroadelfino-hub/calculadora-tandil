// @vitest-environment jsdom
// test/ui/mensajesTab.test.jsx
// La pestaña Mensajes de /admin, dibujada de verdad (jsdom): los reportes de
// "Reportar error / sugerencia" y los comentarios de las calificaciones en una
// sola lista (el dueño, 3/12/2026: "todo llega a /admin"). Las cuentas las
// prueba test/reportes.test.js; acá, que lleguen a la pantalla: el orden, lo
// nuevo, los de prueba, el mail y la página del reporte, borrar, y que si las
// reglas todavía no dejan leer los reportes se vean igual las calificaciones.
// Firestore no se toca: está simulado.

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, cleanup, fireEvent, within } from "@testing-library/react";

const { DATOS, fallas, hace } = vi.hoisted(() => {
  const hace = (horas) => new Date(Date.now() - horas * 3600_000);
  return {
    hace,
    fallas: {},
    DATOS: {
      reportes: [
        {
          id: "r1",
          descripcion: "No me cierra el SAC",
          email: "alguien@ejemplo.com",
          pagina: "https://liquidar.ar/calcular/comercio-cct-130-75?categoria=Vendedor+B",
          contexto: "Convenio: Empleados de Comercio (CCT 130/75)\nPeríodo: 2026-11",
          creadoEl: { toDate: () => hace(1) },
        },
        { id: "r2", descripcion: "Prueba desde la PC", pagina: "http://localhost:3001/", entorno: "prueba", creadoEl: { toDate: () => hace(2) } },
        { id: "r3", descripcion: "Un link raro", pagina: "https://otro-sitio.com/x", creadoEl: { toDate: () => hace(30) } },
      ],
      calificaciones: [
        {
          id: "c1", estrellas: 2, convenioId: "comercio-cct-130-75", periodo: "2026-11", categoria: "Vendedor B", motivos: ["numero_no_cierra"],
          comentario: "El presentismo da mal", creadoEl: { toDate: () => hace(5) }, actualizadoEl: { toDate: () => hace(0.5) },
        },
        // Sin comentario: son estrellas, quedan en la pestaña Calificaciones.
        { id: "c2", estrellas: 5, convenioId: "comercio-cct-130-75", periodo: "2026-11", creadoEl: { toDate: () => hace(3) } },
      ],
    },
  };
});

vi.mock("firebase/firestore", () => ({
  collection: vi.fn((_db, nombre) => ({ nombre })),
  doc: vi.fn((_db, coleccion, id) => ({ coleccion, id })),
  query: vi.fn((ref) => ref),
  orderBy: vi.fn(),
  limit: vi.fn(),
  getDocs: vi.fn(async (ref) => {
    if (fallas[ref.nombre]) throw fallas[ref.nombre];
    return { docs: (DATOS[ref.nombre] || []).map((d) => ({ id: d.id, data: () => d })) };
  }),
  deleteDoc: vi.fn(async () => {}),
}));
vi.mock("@/lib/firebase", () => ({ db: {} }));

import { deleteDoc } from "firebase/firestore";
import MensajesTab, { CLAVE_VISTOS } from "../../components/admin/MensajesTab.jsx";

const convenios = [{ id: "comercio-cct-130-75", nombre: "Comercio" }];
const items = () => screen.getAllByRole("listitem");
const textos = () => items().map((li) => li.querySelector("p").textContent);

beforeEach(() => {
  window.localStorage.clear();
  for (const k of Object.keys(fallas)) delete fallas[k];
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  deleteDoc.mockClear();
});

describe("la pestaña Mensajes", () => {
  it("junta los reportes y los comentarios de las calificaciones, lo más nuevo arriba, sin los de prueba", async () => {
    render(<MensajesTab convenios={convenios} />);
    await screen.findByText("Mensajes de la gente");
    expect(textos()).toEqual(["El presentismo da mal", "No me cierra el SAC", "Un link raro"]);
    const [cal, rep] = items();
    expect(within(cal).getByText("Calificación")).toBeTruthy();
    expect(within(cal).getByLabelText("2 estrellas")).toBeTruthy();
    expect(cal.textContent).toContain("Comercio 2026-11 · Vendedor B · Qué falló: El número no me cierra");
    expect(within(rep).getByText("Reporte")).toBeTruthy();
    expect(screen.getByText(/^3 mensajes/)).toBeTruthy();
  });

  it("los de prueba se ven sólo si se pide, marcados", async () => {
    render(<MensajesTab convenios={convenios} />);
    await screen.findByText("Mensajes de la gente");
    fireEvent.click(screen.getByLabelText("Mostrar los de prueba (1)"));
    expect(textos()).toEqual(["El presentismo da mal", "No me cierra el SAC", "Prueba desde la PC", "Un link raro"]);
    expect(within(items()[2]).getByText("prueba")).toBeTruthy();
  });

  it("el reporte trae el mail para contestar, los datos del cálculo y el link a la página, sólo si es de liquidar.ar", async () => {
    render(<MensajesTab convenios={convenios} />);
    await screen.findByText("Mensajes de la gente");
    const [, r1, r3] = items();
    expect(within(r1).getByRole("link", { name: "alguien@ejemplo.com" }).getAttribute("href")).toBe("mailto:alguien@ejemplo.com");
    const link = within(r1).getByRole("link", { name: "Abrir la página del reporte" });
    expect(link.getAttribute("href")).toBe("https://liquidar.ar/calcular/comercio-cct-130-75?categoria=Vendedor+B");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toContain("noopener");
    expect(within(r1).getByText("Datos del cálculo").closest("details").textContent).toContain("Período: 2026-11");
    // Una página de otro sitio se muestra, pero no se abre con un clic.
    expect(within(r3).queryByRole("link")).toBeNull();
    expect(r3.textContent).toContain("Página: https://otro-sitio.com/x");
  });

  it("marca lo que llegó después de la última vez, y desde ahora lo cuenta como visto", async () => {
    window.localStorage.setItem(CLAVE_VISTOS, hace(10).toISOString());
    render(<MensajesTab convenios={convenios} />);
    await screen.findByText("Mensajes de la gente");
    expect(items().map((li) => Boolean(within(li).queryByText("nuevo")))).toEqual([true, true, false]);
    expect(screen.getByText("3 mensajes, 2 nuevos.")).toBeTruthy();
    const guardado = new Date(window.localStorage.getItem(CLAVE_VISTOS));
    expect(Date.now() - guardado.getTime()).toBeLessThan(60_000);
  });

  it("borra de la colección que corresponde, después de preguntar", async () => {
    const confirmar = vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<MensajesTab convenios={convenios} />);
    await screen.findByText("Mensajes de la gente");

    fireEvent.click(within(items()[1]).getByRole("button", { name: "Borrar" }));
    await vi.waitFor(() => expect(textos()).toEqual(["El presentismo da mal", "Un link raro"]));
    expect(deleteDoc).toHaveBeenLastCalledWith({ coleccion: "reportes", id: "r1" });
    expect(confirmar.mock.calls[0][0]).toMatch(/^¿Borrar este reporte/);

    fireEvent.click(within(items()[0]).getByRole("button", { name: "Borrar" }));
    await vi.waitFor(() => expect(textos()).toEqual(["Un link raro"]));
    expect(deleteDoc).toHaveBeenLastCalledWith({ coleccion: "calificaciones", id: "c1" });
    expect(confirmar.mock.calls[1][0]).toContain("Se borra entera, con las estrellas.");
  });

  it("si no se confirma, no borra nada", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(false);
    render(<MensajesTab convenios={convenios} />);
    await screen.findByText("Mensajes de la gente");
    fireEvent.click(within(items()[0]).getByRole("button", { name: "Borrar" }));
    expect(deleteDoc).not.toHaveBeenCalled();
    expect(items()).toHaveLength(3);
  });

  it("si las reglas todavía no dejan leer los reportes, lo dice y muestra igual las calificaciones", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    fallas.reportes = Object.assign(new Error("Missing or insufficient permissions."), { code: "permission-denied" });
    render(<MensajesTab convenios={convenios} />);
    expect((await screen.findByRole("alert")).textContent).toBe(
      'No se pudieron leer los reportes: falta pegar en la consola de Firebase el bloque de "reportes" de firestore.rules.'
    );
    expect(textos()).toEqual(["El presentismo da mal"]);
  });

  it("sin nada para mostrar, lo dice", async () => {
    fallas.reportes = new Error("x");
    fallas.calificaciones = new Error("y");
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(<MensajesTab convenios={convenios} />);
    expect(await screen.findByText("No hay mensajes.")).toBeTruthy();
  });
});
