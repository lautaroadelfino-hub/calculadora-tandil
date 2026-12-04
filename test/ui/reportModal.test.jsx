// @vitest-environment jsdom
// test/ui/reportModal.test.jsx
// El cartel de "Reportar error / sugerencia" con la piel del rediseño (Fase 4,
// 3/12/2026). La regla de la fase: cambia la piel, no los textos ni lo que
// hace. Acá se mira eso: que dice lo mismo, que se abre, se recorre con el
// teclado, se cierra y manda lo mismo que antes, y lo que trajo la piel (los
// campos y botones del sitio, el error en rosa y en castellano).
//
// Desde el 3/12/2026 el reporte no va a Formspree: se guarda en Firestore y se
// lee en /admin (lib/reportes.js). Lo que se guarda es lo mismo que se mandaba.
// La red se reemplaza entera: nada sale de verdad.

import React, { useRef, useState } from "react";
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup, within } from "@testing-library/react";
import ReportModal from "../../components/ReportModal.jsx";

const CONTEXTO = {
  titulo: "Calculadora Empleados de Comercio",
  convenio: "Empleados de Comercio (CCT 130/75)",
  mes: "2026-09",
  categoria: "Vendedor B",
  aniosAntiguedad: 5,
  r: { neto: 1251844.95, bruto: 1394971.99 },
};

/** Como en la calculadora y la portada: un botón que lo abre y le pasa su ref. */
function ConBoton({ context = CONTEXTO, alCerrar = () => {} }) {
  const [abierto, setAbierto] = useState(false);
  const boton = useRef(null);
  return (
    <>
      <button ref={boton} type="button" onClick={() => setAbierto(true)}>
        Reportar error / sugerencia
      </button>
      <ReportModal
        open={abierto}
        onClose={() => {
          setAbierto(false);
          alCerrar();
        }}
        triggerRef={boton}
        context={context}
      />
    </>
  );
}

const abrir = async (props) => {
  render(<ConBoton {...props} />);
  fireEvent.click(screen.getByRole("button", { name: "Reportar error / sugerencia" }));
  const modal = screen.getByRole("dialog", { name: "Reportar error / sugerencia" });
  // El foco entra solo, en la descripción.
  await vi.waitFor(() => expect(document.activeElement).toBe(within(modal).getByLabelText("Descripción")));
  return modal;
};
const escribir = (modal, etiqueta, valor) => fireEvent.change(within(modal).getByLabelText(etiqueta), { target: { value: valor } });
const enviar = (modal) => fireEvent.click(within(modal).getByRole("button", { name: "Enviar reporte" }));

/** El fetch simulado: lo que el cartel manda a Firestore. */
let red;
beforeEach(() => {
  red = vi.fn();
  vi.stubGlobal("fetch", red);
  window.history.replaceState(null, "", "/calcular/comercio-cct-130-75?periodo=2026-09&categoria=Vendedor+B&afiliado_sindicato=1&hijos=2");
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.history.replaceState(null, "", "/");
});

describe("el cartel de 'Reportar error / sugerencia'", () => {
  it("cerrado no dibuja nada", () => {
    const { container } = render(<ReportModal open={false} onClose={() => {}} context={CONTEXTO} />);
    expect(container.innerHTML).toBe("");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("dice lo mismo que antes: el título, la bajada, los dos campos con sus ejemplos y los tres botones", async () => {
    const modal = await abrir();
    expect(modal.getAttribute("aria-modal")).toBe("true");
    expect(within(modal).getByRole("heading", { level: 2, name: "Reportar error / sugerencia" })).toBeTruthy();
    expect(document.getElementById(modal.getAttribute("aria-describedby")).textContent).toBe("Contanos qué no funcionó o qué te gustaría mejorar.");
    const email = within(modal).getByLabelText("Tu email (opcional)");
    expect(email.getAttribute("type")).toBe("email");
    expect(email.getAttribute("placeholder")).toBe("tu@email.com");
    expect(email.required).toBe(false);
    const descripcion = within(modal).getByLabelText("Descripción");
    expect(descripcion.tagName).toBe("TEXTAREA");
    expect(descripcion.required).toBe(true);
    expect(descripcion.getAttribute("placeholder")).toBe("Ej: la antigüedad de Vendedor B con 5 años no coincide con mi recibo.");
    expect(within(modal).getAllByRole("button").map((b) => b.getAttribute("aria-label") || b.textContent)).toEqual(["Cerrar", "Cancelar", "Enviar reporte"]);
    expect(within(modal).queryByRole("status")).toBeNull();
  });

  it("se dibuja afuera de la página, encima de la barra, y sin dejarla desplazar mientras está abierto", async () => {
    const modal = await abrir();
    expect(modal.parentElement).toBe(document.body);
    expect(modal.hasAttribute("data-flotante")).toBe(true);
    expect(document.documentElement.style.overflowY).toBe("hidden");
    fireEvent.click(within(modal).getByRole("button", { name: "Cancelar" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.documentElement.style.overflowY).toBe("");
  });

  it("con Escape se cierra y el foco vuelve al botón que lo abrió", async () => {
    const alCerrar = vi.fn();
    await abrir({ alCerrar });
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(alCerrar).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Reportar error / sugerencia" })));
  });

  it("el Tab da la vuelta adentro: del último botón a la ✕, y para atrás de la ✕ al último", async () => {
    const modal = await abrir();
    const cerrar = within(modal).getByRole("button", { name: "Cerrar" });
    const enviarReporte = within(modal).getByRole("button", { name: "Enviar reporte" });
    enviarReporte.focus();
    fireEvent.keyDown(enviarReporte, { key: "Tab" });
    expect(document.activeElement).toBe(cerrar);
    fireEvent.keyDown(cerrar, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(enviarReporte);
  });

  it("un clic en el velo lo cierra; uno adentro, no", async () => {
    const modal = await abrir();
    fireEvent.mouseDown(within(modal).getByLabelText("Descripción"));
    expect(screen.getByRole("dialog")).toBeTruthy();
    fireEvent.mouseDown(modal);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("'Datos que se envían' muestra el contexto con nombres legibles y la página sin los datos sensibles", async () => {
    const modal = await abrir();
    const datos = within(modal).getByText("Datos que se envían").closest("details");
    expect(datos.open).toBe(false);
    // Como los paneles de la calculadora: dice "Ver" cerrado y "Ocultar" abierto.
    const resumen = datos.querySelector("summary");
    expect(resumen.textContent).toBe("Datos que se envíanVer");
    datos.open = true;
    fireEvent(datos, new Event("toggle"));
    expect(resumen.textContent).toBe("Datos que se envíanOcultar");
    const filas = [...datos.querySelectorAll("dt")].map((dt) => [dt.textContent, dt.nextElementSibling.textContent]);
    expect(filas.map(([k]) => k)).toEqual(["Pantalla", "Convenio", "Período", "Categoría", "Antigüedad (años)", "Resultado", "Página"]);
    const pagina = filas.at(-1)[1];
    expect(pagina).toContain("categoria=Vendedor+B");
    expect(pagina).not.toMatch(/afiliado_sindicato|hijos/);
  });

  it("sin descripción no manda nada: lo pide y vuelve al campo", async () => {
    const modal = await abrir();
    escribir(modal, "Descripción", "   ");
    within(modal).getByLabelText("Tu email (opcional)").focus();
    enviar(modal);
    const aviso = await within(modal).findByRole("status");
    expect(aviso.textContent).toBe("Contanos brevemente el problema.");
    expect(red).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(within(modal).getByLabelText("Descripción"));
  });

  it("lo guarda en Firestore con lo mismo que mandaba a Formspree, agradece y se cierra solo", async () => {
    red.mockResolvedValue({ ok: true, json: async () => ({}) });
    const alCerrar = vi.fn();
    const modal = await abrir({ alCerrar });
    escribir(modal, "Tu email (opcional)", "alguien@ejemplo.com");
    escribir(modal, "Descripción", "La antigüedad no me coincide.");
    enviar(modal);
    expect((await within(modal).findByRole("status")).textContent).toBe("¡Gracias! Recibimos tu reporte.");
    expect(red).toHaveBeenCalledTimes(1);
    const [url, pedido] = red.mock.calls[0];
    expect(url).toMatch(/^https:\/\/firestore\.googleapis\.com\/v1\/projects\/[^/]+\/databases\/\(default\)\/documents:commit$/);
    expect(pedido.method).toBe("POST");
    const [escritura] = JSON.parse(pedido.body).writes;
    // Un documento nuevo de la colección de los reportes, con la hora del servidor.
    expect(escritura.update.name).toMatch(/\/documents\/reportes\/[A-Za-z0-9]{20}$/);
    expect(escritura.currentDocument).toEqual({ exists: false });
    expect(escritura.updateTransforms).toEqual([{ fieldPath: "creadoEl", setToServerValue: "REQUEST_TIME" }]);
    const cuerpo = Object.fromEntries(Object.entries(escritura.update.fields).map(([k, v]) => [k, v.stringValue]));
    expect(Object.keys(cuerpo)).toEqual(["descripcion", "email", "pagina", "contexto", "entorno"]);
    expect(cuerpo.email).toBe("alguien@ejemplo.com");
    expect(cuerpo.descripcion).toBe("La antigüedad no me coincide.");
    expect(cuerpo.pagina).toContain("categoria=Vendedor+B");
    expect(cuerpo.pagina).not.toMatch(/afiliado_sindicato|hijos/);
    expect(cuerpo.contexto.split("\n")[0]).toBe("Pantalla: Calculadora Empleados de Comercio");
    // jsdom corre en localhost: va marcado de prueba, como las calificaciones hechas desde la PC.
    expect(cuerpo.entorno).toBe("prueba");
    // Se cierra solo, un respiro después (700 ms).
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull(), { timeout: 3000 });
    expect(alCerrar).toHaveBeenCalledTimes(1);
  });

  it("mientras manda, el botón dice 'Enviando…' y no se puede apretar de nuevo", async () => {
    red.mockReturnValue(new Promise(() => {}));
    const modal = await abrir();
    escribir(modal, "Descripción", "Algo no anda.");
    enviar(modal);
    const boton = await within(modal).findByRole("button", { name: "Enviando…" });
    expect(boton.disabled).toBe(true);
  });

  it.each([
    ["sin conexión", () => Promise.reject(new TypeError("Failed to fetch"))],
    ["si Firestore lo rechaza", () => Promise.resolve({ ok: false, status: 403, json: async () => ({ error: { status: "PERMISSION_DENIED" } }) })],
  ])("%s lo dice en castellano, no con el mensaje en inglés", async (_caso, respuesta) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    red.mockImplementation(respuesta);
    const modal = await abrir();
    escribir(modal, "Descripción", "Algo no anda.");
    enviar(modal);
    const aviso = await within(modal).findByRole("status");
    expect(aviso.textContent).toBe("Error al enviar. Probá nuevamente.");
    // El cartel sigue abierto, con lo escrito, para volver a probar.
    expect(within(modal).getByLabelText("Descripción").value).toBe("Algo no anda.");
    expect(within(modal).getByRole("button", { name: "Enviar reporte" }).disabled).toBe(false);
  });

  it("lleva la piel del sitio: tarjeta, campos de 48 px con letra de 16, botones en píldora y la ✕ redonda", async () => {
    const modal = await abrir();
    const tarjeta = within(modal).getByRole("document");
    for (const clase of ["rounded-tarjeta", "border-linea", "bg-papel", "shadow-tarjeta-arriba"]) expect(tarjeta.className).toContain(clase);
    for (const campo of [within(modal).getByLabelText("Tu email (opcional)"), within(modal).getByLabelText("Descripción")]) {
      for (const clase of ["min-h-12", "text-[16px]", "rounded-[14px]", "border-borde-pildora", "focus-visible:outline-principal"]) expect(campo.className).toContain(clase);
    }
    const enviarReporte = within(modal).getByRole("button", { name: "Enviar reporte" });
    for (const clase of ["rounded-full", "bg-principal", "text-sobre-principal", "min-h-11"]) expect(enviarReporte.className).toContain(clase);
    const cancelar = within(modal).getByRole("button", { name: "Cancelar" });
    for (const clase of ["rounded-full", "border-borde-pildora", "bg-papel", "min-h-11"]) expect(cancelar.className).toContain(clase);
    const cerrar = within(modal).getByRole("button", { name: "Cerrar" });
    for (const clase of ["rounded-full", "h-11", "w-11"]) expect(cerrar.className).toContain(clase);
    expect(cerrar.querySelector("svg").getAttribute("aria-hidden")).toBe("true");
    for (const boton of [cerrar, cancelar, enviarReporte]) expect(boton.className).toContain("focus-visible:outline-principal");
    // El velo: negro, sin esmerilar. Nada de la piel de antes.
    expect(modal.className).toContain("bg-black/50");
    expect(modal.outerHTML).not.toMatch(/backdrop-blur|slate-|gray-|blue-|green-|amber-|focus:ring|shadow-xl/);
  });

  it("el error va en rosa, como en la calculadora; el agradecimiento, sobre la hoja", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    red.mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({}) }).mockResolvedValueOnce({ ok: true, json: async () => ({}) });
    const modal = await abrir();
    escribir(modal, "Descripción", "Algo no anda.");
    enviar(modal);
    const error = await within(modal).findByText("Error al enviar. Probá nuevamente.");
    for (const clase of ["border-rose-300", "bg-rose-50", "text-rose-800"]) expect(error.className).toContain(clase);
    enviar(modal);
    const gracias = await within(modal).findByText("¡Gracias! Recibimos tu reporte.");
    for (const clase of ["bg-hoja", "text-tinta"]) expect(gracias.className).toContain(clase);
  });
});
