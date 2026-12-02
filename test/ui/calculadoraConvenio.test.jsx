// @vitest-environment jsdom
// test/ui/calculadoraConvenio.test.jsx
// La calculadora entera, en un DOM (jsdom), con un Firestore de mentira
// armado con las capturas vivas de Comercio. Es el primer test de interfaz
// del sitio (hallazgo G1 de la auditoría del 23/9/2026): el motor tenía 700
// tests y ni uno miraba el botón que la gente aprieta.
//
// Lo que se prueba es el camino que hace una persona: carga categoría y
// antigüedad, aprieta "Calcular liquidación" y ve el recibo con el neto que
// corresponde (el canario de producción del README); se equivoca en un campo
// y recibe el aviso en ese campo, con el foco puesto ahí, sin recibo; cambia
// el mes y la calculadora va a buscar la escala de ese mes; y abre un link
// compartido y el recibo se arma solo.

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, within, fireEvent, cleanup } from "@testing-library/react";

// El módulo que habla con Firestore se reemplaza entero: nada sale a la red.
vi.mock("@/lib/firestoreRest", async () => {
  const comercio = (await import("../fixtures/comercio-cct-130-75.convenio.json")).default;
  const escalas = (await import("../fixtures/comercio-cct-130-75.escalas.json")).default;
  const contribuciones = (await import("../../data/contribuciones.seed.json")).default;
  const ganancias = (await import("../../data/ganancias.seed.json")).default;
  const documentos = {
    "convenios/comercio-cct-130-75": comercio,
    "parametros_contribuciones/2026-07": contribuciones,
    "parametros_ganancias/2026-07": ganancias,
  };
  for (const [id, escala] of Object.entries(escalas)) documentos[`convenios/comercio-cct-130-75/escalas/${id}`] = escala;
  return {
    leerDocumento: vi.fn(async (ruta) => documentos[ruta] ?? null),
    listarColeccion: vi.fn(async (ruta) =>
      ruta === "convenios/comercio-cct-130-75/escalas"
        ? Object.entries(escalas).map(([id, e]) => ({ id, mes_vigencia: e.mes_vigencia }))
        : []
    ),
    listarIds: vi.fn(async (ruta) => (ruta.startsWith("parametros_") ? ["2026-07"] : [])),
  };
});

// La calificación del pie del recibo tampoco sale a la red: se mira qué se mandaría.
vi.mock("@/lib/calificaciones", async (importOriginal) => ({
  ...(await importOriginal()),
  enviarCalificacion: vi.fn(async () => {}),
}));

import CalculadoraConvenio from "../../components/calculadora/CalculadoraConvenio.jsx";
import { enviarCalificacion } from "@/lib/calificaciones";
import { cargarDatosDeCalculadora } from "../../lib/datosCalculadora.js";
import { leerDocumento } from "../../lib/firestoreRest.js";
import { procesarRecibo } from "../../lib/motorLiquidacion.js";
import { money } from "../../lib/reciboOficial.js";
import { paramsDesdeEntradas } from "../../lib/permalink.js";
import comercio from "../fixtures/comercio-cct-130-75.convenio.json";
import escalas from "../fixtures/comercio-cct-130-75.escalas.json";
import semilla from "../../data/contribuciones.seed.json";
import gananciasSemilla from "../../data/ganancias.seed.json";

const ID = "comercio-cct-130-75";
const ultimoPeriodo = Object.keys(escalas).sort().pop();

afterEach(cleanup);
beforeEach(() => {
  leerDocumento.mockClear();
  enviarCalificacion.mockClear();
  window.localStorage.clear(); // que ningún test herede "ya calificó" de otro
  window.history.replaceState(null, "", "/calcular/comercio-cct-130-75");
});

const importeDeFranja = (titulo) =>
  screen.getByText(titulo, { selector: "span.flex-1" }).parentElement.textContent.replace(titulo, "").trim();const botonCalcular = () => screen.getByRole("button", { name: "Calcular liquidación" });

/** El neto que el motor da para estas entradas en este mes, calculado acá para no clavar números a mano. */
function netoEsperado(entradas, periodo) {
  return procesarRecibo(comercio, escalas[periodo], entradas, null, {
    periodo,
    tablaContribuciones: semilla,
    periodoContribuciones: "2026-07",
  }).totales.neto;
}

describe("la calculadora de Comercio", () => {
  it("arranca con el último mes cargado, los valores por defecto del convenio y sin recibo", async () => {
    const inicial = await cargarDatosDeCalculadora(ID);
    render(<CalculadoraConvenio convenioId={ID} inicial={inicial} />);
    expect(screen.getByLabelText("Período a liquidar").value).toBe(ultimoPeriodo);
    expect(screen.getByLabelText("Categoría").value).toBe(comercio.inputs_requeridos.find((i) => i.id === "categoria").default);
    expect(screen.getByLabelText("Horas Semanales (Jornada)").value).toBe("48");
    expect(screen.getByText("Tu recibo va a aparecer acá")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Simulación de recibo" })).toBeNull();
  });

  it("Vendedor B con 5 años en septiembre 2026: el recibo aparece con el neto del canario de producción", async () => {
    const inicial = await cargarDatosDeCalculadora(ID);
    render(<CalculadoraConvenio convenioId={ID} inicial={inicial} />);
    fireEvent.change(screen.getByLabelText("Período a liquidar"), { target: { value: "2026-09" } });
    fireEvent.change(screen.getByLabelText("Categoría"), { target: { value: "Vendedor B" } });
    fireEvent.change(screen.getByLabelText("Años de Antigüedad"), { target: { value: "5" } });
    fireEvent.click(botonCalcular());

    const titulo = await screen.findByRole("heading", { name: "Simulación de recibo" });
    expect(document.activeElement).toBe(titulo);
    expect(importeDeFranja("Sueldo neto $")).toBe("$ 1.251.841,10");
    expect(screen.getByRole("table", { name: "Datos del puesto" }).textContent).toContain("Vendedor B");
    // La URL guarda la simulación para compartirla o para un F5.
    const enLaUrl = new URLSearchParams(window.location.search);
    expect(enLaUrl.get("periodo")).toBe("2026-09");
    expect(enLaUrl.get("categoria")).toBe("Vendedor B");
    expect(enLaUrl.get("antiguedad_años")).toBe("5");
  });

  it("un campo mal cargado: el aviso va en ese campo, el foco también, y no hay recibo", async () => {
    const inicial = await cargarDatosDeCalculadora(ID);
    render(<CalculadoraConvenio convenioId={ID} inicial={inicial} />);
    leerDocumento.mockClear(); // lo que leyó el servidor al armar la página no cuenta
    const horas = screen.getByLabelText("Horas Semanales (Jornada)");
    fireEvent.change(horas, { target: { value: "-5" } });
    fireEvent.click(botonCalcular());

    expect(await screen.findByText("No puede ser negativo.")).toBeTruthy();
    expect(horas.getAttribute("aria-invalid")).toBe("true");
    expect(horas.getAttribute("aria-describedby")).toBe("carga_horaria-error");
    expect(document.activeElement).toBe(horas);
    expect(screen.queryByRole("heading", { name: "Simulación de recibo" })).toBeNull();
    expect(leerDocumento).not.toHaveBeenCalled();
    // Se ve rosa también sin el foco: el borde y el fondo de error van solos, sin
    // los de un campo bien (con los dos juntos ganaba el gris, por el orden de la
    // hoja de estilos: 30/11/2026).
    const clases = horas.className.split(/\s+/);
    expect(clases).toEqual(expect.arrayContaining(["border-rose-400", "bg-rose-50"]));
    expect(clases).not.toContain("border-borde-pildora");
    expect(clases).not.toContain("bg-papel");
    expect(clases.filter((c) => /^border-(?!\[)/.test(c) && !/^border-(rose|t|b|l|r|x|y)/.test(c))).toEqual([]);

    // Corregido el campo, calcula.
    fireEvent.change(horas, { target: { value: "48" } });
    fireEvent.click(botonCalcular());
    expect(await screen.findByRole("heading", { name: "Simulación de recibo" })).toBeTruthy();
    expect(screen.queryByText("No puede ser negativo.")).toBeNull();
  });

  it("cambiar el mes va a buscar la escala de ese mes y el recibo cambia con ella", async () => {
    const inicial = await cargarDatosDeCalculadora(ID);
    render(<CalculadoraConvenio convenioId={ID} inicial={inicial} />);
    const entradas = { ...inicial.valores, categoria: "Vendedor B", antiguedad_años: 5 };
    fireEvent.change(screen.getByLabelText("Categoría"), { target: { value: "Vendedor B" } });
    fireEvent.change(screen.getByLabelText("Años de Antigüedad"), { target: { value: "5" } });

    fireEvent.change(screen.getByLabelText("Período a liquidar"), { target: { value: "2026-07" } });
    fireEvent.click(botonCalcular());
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    expect(leerDocumento).toHaveBeenCalledWith(`convenios/${ID}/escalas/2026-07`);
    const netoJulio = importeDeFranja("Sueldo neto $");
    expect(netoJulio).toBe(money(netoEsperado(entradas, "2026-07")));

    fireEvent.change(screen.getByLabelText("Período a liquidar"), { target: { value: "2026-08" } });
    fireEvent.click(botonCalcular());
    await vi.waitFor(() => expect(importeDeFranja("Sueldo neto $")).toBe(money(netoEsperado(entradas, "2026-08"))));
    expect(leerDocumento).toHaveBeenCalledWith(`convenios/${ID}/escalas/2026-08`);
    expect(importeDeFranja("Sueldo neto $")).not.toBe(netoJulio);
  });

  it("un link compartido arma el recibo solo, con lo que trae la URL", async () => {
    const valores = { categoria: "Vendedor B", carga_horaria: 48, antiguedad_años: 5, horas_extras_50: 0, horas_extras_100: 0, afiliado_sindicato: false };
    const inicial = await cargarDatosDeCalculadora(ID, `?${paramsDesdeEntradas(comercio, valores, "2026-09")}`);
    expect(inicial.autoCalcular).toBe(true);
    render(<CalculadoraConvenio convenioId={ID} inicial={inicial} />);
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    expect(importeDeFranja("Sueldo neto $")).toBe("$ 1.251.841,10");
    expect(screen.getByLabelText("Años de Antigüedad").value).toBe("5");
  });

  it("'¿Te sirvió este cálculo?' aparece recién con el recibo, y una estrella la guarda con el contexto de la cuenta", async () => {
    const inicial = await cargarDatosDeCalculadora(ID);
    render(<CalculadoraConvenio convenioId={ID} inicial={inicial} />);
    expect(screen.queryByRole("radiogroup", { name: "¿Te sirvió este cálculo?" })).toBeNull();

    fireEvent.change(screen.getByLabelText("Período a liquidar"), { target: { value: "2026-09" } });
    fireEvent.change(screen.getByLabelText("Categoría"), { target: { value: "Vendedor B" } });
    fireEvent.click(botonCalcular());
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    fireEvent.change(screen.getByLabelText("Años de Antigüedad"), { target: { value: "5" } });
    expect(screen.getByText("Cambiaste datos.")).toBeTruthy();
    fireEvent.click(botonCalcular());
    // El segundo recibo está listo cuando se va el aviso de datos cambiados.
    await vi.waitFor(() => expect(screen.queryByText("Cambiaste datos.")).toBeNull());

    // Un toque con el dedo: guarda y pasa sola a la pregunta siguiente.
    const cinco = await screen.findByLabelText(/^5 de 5 estrellas/);
    fireEvent.pointerDown(cinco, { pointerType: "touch" });
    fireEvent.click(cinco);
    await vi.waitFor(() => expect(enviarCalificacion).toHaveBeenCalledTimes(1), { timeout: 3000 });
    const campos = enviarCalificacion.mock.calls[0][0].writes[0].update.fields;
    expect(campos).toMatchObject({
      estrellas: { integerValue: "5" },
      convenioId: { stringValue: ID },
      periodo: { stringValue: "2026-09" },
      categoria: { stringValue: "Vendedor B" },
      origen: { stringValue: "manual" },
      calculos: { integerValue: "2" },
      // El Firestore de mentira sólo tiene la tabla de contribuciones de julio:
      // al recibo de septiembre le faltan datos (usó la de otro mes).
      faltanDatos: { booleanValue: true },
      // jsdom no es liquidar.ar.
      entorno: { stringValue: "prueba" },
    });
    // Nada del sueldo viaja con la calificación.
    expect(Object.keys(campos).some((k) => /neto|bruto|antig|basico|importe/i.test(k))).toBe(false);
    expect(JSON.stringify(campos)).not.toContain("1251841");

    // Recalcula después de calificar: cada recibo lleva su tira y se puede
    // calificar. Como ya calificó, la nueva no lo invita (lo espera quieta al
    // pie del recibo), y lo que toque no se pega al recibo anterior: es otra
    // calificación, marcada como de alguien que ya había calificado.
    await screen.findByText("¡Gracias! ¿Para qué la usaste?");
    fireEvent.change(screen.getByLabelText("Años de Antigüedad"), { target: { value: "6" } });
    fireEvent.click(botonCalcular());
    await vi.waitFor(() => expect(screen.queryByText("Cambiaste datos.")).toBeNull());
    const tira = () => document.querySelector("[data-calificacion]");
    await vi.waitFor(() => expect(tira()?.hasAttribute("data-quieta")).toBe(true));
    expect(tira().dataset.calificacion).toBe("posada");
    expect(screen.getByRole("radiogroup", { name: "¿Te sirvió este cálculo?" })).toBeTruthy();
    expect(enviarCalificacion).toHaveBeenCalledTimes(1);

    const dos = screen.getByLabelText(/^2 de 5 estrellas/);
    fireEvent.pointerDown(dos, { pointerType: "touch" });
    fireEvent.click(dos);
    await vi.waitFor(() => expect(enviarCalificacion).toHaveBeenCalledTimes(2));
    const [primera, segunda] = enviarCalificacion.mock.calls.map((c) => c[0].writes[0].update);
    expect(segunda.name).not.toBe(primera.name);
    expect(segunda.fields).toMatchObject({ estrellas: { integerValue: "2" }, calculos: { integerValue: "3" }, yaCalifico: { booleanValue: true } });
    expect(primera.fields.yaCalifico).toBeUndefined();
  });

  it("si recalcula antes de que el alta conteste (red lenta), el recibo nuevo igual sabe que ya calificó: no lo vuelve a invitar, y lo que califique va marcado", async () => {
    // El alta no contesta nunca: el navegador no llega a anotar que ya calificó.
    enviarCalificacion.mockImplementationOnce(() => new Promise(() => {}));
    const inicial = await cargarDatosDeCalculadora(ID);
    render(<CalculadoraConvenio convenioId={ID} inicial={inicial} />);
    fireEvent.click(botonCalcular());
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    const cuatro = await screen.findByLabelText(/^4 de 5 estrellas/);
    fireEvent.pointerDown(cuatro, { pointerType: "touch" });
    fireEvent.click(cuatro);
    await vi.waitFor(() => expect(enviarCalificacion).toHaveBeenCalledTimes(1));
    expect(window.localStorage.length).toBe(0);

    fireEvent.change(screen.getByLabelText("Años de Antigüedad"), { target: { value: "9" } });
    fireEvent.click(botonCalcular());
    await vi.waitFor(() => expect(screen.queryByText("Cambiaste datos.")).toBeNull());
    // El navegador no anotó nada, pero la calculadora sabe que tocó una
    // estrella: la tira nueva no sube como la primera vez, espera quieta.
    await vi.waitFor(() => expect(document.querySelector("[data-calificacion]")?.hasAttribute("data-quieta")).toBe(true));
    expect(window.localStorage.length).toBe(0);
    expect(enviarCalificacion).toHaveBeenCalledTimes(1);

    const cinco = screen.getByLabelText(/^5 de 5 estrellas/);
    fireEvent.pointerDown(cinco, { pointerType: "touch" });
    fireEvent.click(cinco);
    await vi.waitFor(() => expect(enviarCalificacion).toHaveBeenCalledTimes(2));
    expect(enviarCalificacion.mock.calls[1][0].writes[0].update.fields).toMatchObject({ estrellas: { integerValue: "5" }, yaCalifico: { booleanValue: true } });
  });

  it("si el dato mal cargado está en una sección plegada, 'Calcular liquidación' la abre y lleva al campo (antes no hacía nada a la vista)", async () => {
    const inicial = await cargarDatosDeCalculadora(ID);
    render(<CalculadoraConvenio convenioId={ID} inicial={inicial} />);
    const art = screen.getByLabelText(/Alícuota de ART/);
    const seccion = art.closest("details");
    seccion.open = true;
    fireEvent.change(art, { target: { value: "abc" } });
    seccion.open = false;
    fireEvent.click(botonCalcular());
    await vi.waitFor(() => expect(seccion.open).toBe(true));
    await vi.waitFor(() => expect(document.activeElement).toBe(art));
    expect(screen.getByRole("alert").textContent).toContain("Revisá estos datos");
  });

  it("con el modal de 'Reportar error' abierto, la página de atrás no se desplaza; al cerrarlo, vuelve", async () => {
    const inicial = await cargarDatosDeCalculadora(ID);
    render(<CalculadoraConvenio convenioId={ID} inicial={inicial} />);
    fireEvent.click(botonCalcular());
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    expect(document.documentElement.style.overflowY).toBe("");
    fireEvent.click(screen.getByRole("button", { name: "Reportar error / sugerencia" }));
    const modal = await screen.findByRole("dialog");
    expect(document.documentElement.style.overflowY).toBe("hidden");
    // El fondo hace scroll: si el panel no entra en la pantalla, se llega a la ✕ y a "Enviar".
    expect(modal.className).toContain("overflow-y-auto");
    fireEvent.click(within(modal).getByRole("button", { name: "Cerrar" }));
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.documentElement.style.overflowY).toBe("");
  });

  it("la calificación va en la columna del recibo, después de 'Reportar error / sugerencia' y afuera de lo que se apaga con 'Cambiaste datos'", async () => {
    const inicial = await cargarDatosDeCalculadora(ID);
    render(<CalculadoraConvenio convenioId={ID} inicial={inicial} />);
    fireEvent.click(botonCalcular());
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    const region = await screen.findByRole("region", { name: "Calificá este cálculo" });
    const columna = document.querySelector("[data-recibo]");
    expect(columna.contains(region)).toBe(true);
    // Pegajosa con data-flotante: globals.css despega los otros sticky de main por debajo de 1536 px.
    expect(region.closest("[data-flotante]")).toBeTruthy();
    // Con Tab y con lector se llega en el orden en que se ve: después del recibo.
    const reportar = screen.getByRole("button", { name: "Reportar error / sugerencia" });
    expect(reportar.compareDocumentPosition(region) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Ya no está adentro de la tarjeta del recibo, debajo de los tres números.
    const radios = screen.getByRole("radiogroup", { name: "¿Te sirvió este cálculo?" });
    // (La tarjeta del recibo es la de radio `rounded-tarjeta` desde la piel nueva, 30/11/2026.)
    expect(columna.querySelector("[data-resumen]").closest(".rounded-tarjeta").contains(radios)).toBe(false);

    fireEvent.change(screen.getByLabelText("Años de Antigüedad"), { target: { value: "7" } });
    expect(screen.getByText("Cambiaste datos.")).toBeTruthy();
    expect(region.closest(".opacity-50")).toBeNull();
  });

  it("al calcular en una sola columna (el celular), el recibo queda arriba, debajo de la barra; en dos columnas, no", async () => {
    const llamadas = [];
    Element.prototype.scrollIntoView = function (opciones) {
      llamadas.push({ el: this, opciones });
    };
    const conAncho = (unaColumna) =>
      vi.fn((q) => ({ matches: unaColumna && q === "not all and (min-width: 64rem)", media: q, addEventListener() {}, removeEventListener() {} }));
    try {
      window.matchMedia = conAncho(true);
      let inicial = await cargarDatosDeCalculadora(ID);
      render(<CalculadoraConvenio convenioId={ID} inicial={inicial} />);
      fireEvent.click(botonCalcular());
      const titulo = await screen.findByRole("heading", { name: "Simulación de recibo" });
      expect(llamadas).toHaveLength(1);
      expect(llamadas[0].el).toBe(document.querySelector("[data-recibo]"));
      expect(llamadas[0].opciones).toEqual({ block: "start" });
      expect(document.activeElement).toBe(titulo);
      cleanup();

      llamadas.length = 0;
      window.matchMedia = conAncho(false);
      inicial = await cargarDatosDeCalculadora(ID);
      render(<CalculadoraConvenio convenioId={ID} inicial={inicial} />);
      fireEvent.click(botonCalcular());
      const tituloEnDosColumnas = await screen.findByRole("heading", { name: "Simulación de recibo" });
      expect(document.activeElement).toBe(tituloEnDosColumnas);
      expect(llamadas).toHaveLength(0);
    } finally {
      delete Element.prototype.scrollIntoView;
      delete window.matchMedia;
    }
  });

  it("la calificación queda flotando, sin × ni 'Ahora no', y vuelve con cada recibo hasta que califica", async () => {
    const inicial = await cargarDatosDeCalculadora(ID);
    render(<CalculadoraConvenio convenioId={ID} inicial={inicial} />);
    fireEvent.click(botonCalcular());
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    const estado = () => document.querySelector("[data-calificacion]")?.dataset.calificacion;
    await vi.waitFor(() => expect(estado()).toBe("flotando"), { timeout: 3000 });
    expect(screen.queryByRole("button", { name: /Cerrar|Ahora no/ })).toBeNull();

    fireEvent.change(screen.getByLabelText("Años de Antigüedad"), { target: { value: "3" } });
    fireEvent.click(botonCalcular());
    await vi.waitFor(() => expect(screen.queryByText("Cambiaste datos.")).toBeNull());
    await vi.waitFor(() => expect(estado()).toBe("flotando"));
    expect(screen.getByRole("radiogroup", { name: "¿Te sirvió este cálculo?" })).toBeTruthy();
    expect(enviarCalificacion).not.toHaveBeenCalled();
    expect(window.localStorage.length).toBe(0);
  });

  it("al calcular, la dirección guarda la simulación sin perder lo que viene después del # (#medidas, de la calificación)", async () => {
    window.history.replaceState(null, "", "/calcular/comercio-cct-130-75#medidas");
    const inicial = await cargarDatosDeCalculadora(ID);
    render(<CalculadoraConvenio convenioId={ID} inicial={inicial} />);
    fireEvent.click(botonCalcular());
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    expect(window.location.search).toContain("categoria=");
    expect(window.location.hash).toBe("#medidas");
    // Y la tira se entera: está en el modo de medidas.
    await vi.waitFor(() => expect(document.querySelector("[data-calificacion]").hasAttribute("data-de-prueba")).toBe(true));
  });

  it("'Abrió un link compartido' es sólo el recibo que arma un link de 'Copiar link'; un F5 con la simulación en la URL es 'a mano'", async () => {
    const valores = { categoria: "Vendedor B", carga_horaria: 48, antiguedad_años: 5, horas_extras_50: 0, horas_extras_100: 0, afiliado_sindicato: false };
    const query = paramsDesdeEntradas(comercio, valores, "2026-09");
    const origenAlCalificar = async (busqueda) => {
      window.localStorage.clear();
      enviarCalificacion.mockClear();
      window.history.replaceState(null, "", `/calcular/comercio-cct-130-75?${busqueda}`);
      const inicial = await cargarDatosDeCalculadora(ID, `?${busqueda}`);
      render(<CalculadoraConvenio convenioId={ID} inicial={inicial} />);
      await screen.findByRole("heading", { name: "Simulación de recibo" });
      fireEvent.click(screen.getByLabelText(/^4 de 5 estrellas/));
      await vi.waitFor(() => expect(enviarCalificacion).toHaveBeenCalledTimes(1));
      const origen = enviarCalificacion.mock.calls[0][0].writes[0].update.fields.origen.stringValue;
      cleanup();
      return origen;
    };
    expect(await origenAlCalificar(`${query}&via=link`)).toBe("link");
    expect(await origenAlCalificar(query)).toBe("manual");
  });

  it("si no se puede calcular, el aviso trae 'Reportar error / sugerencia' (abajo del recibo no hay recibo)", async () => {
    const inicial = await cargarDatosDeCalculadora(ID);
    render(<CalculadoraConvenio convenioId={ID} inicial={inicial} />);
    leerDocumento.mockRejectedValueOnce(new Error("No se pudo leer la base de datos (HTTP 503). Probá de nuevo en unos segundos."));
    fireEvent.change(screen.getByLabelText("Período a liquidar"), { target: { value: "2026-05" } });
    fireEvent.click(botonCalcular());
    const aviso = await screen.findByText(/No se pudo leer la base de datos/);
    const boton = within(aviso.closest('[role="alert"]')).getByRole("button", { name: "Reportar error / sugerencia" });
    fireEvent.click(boton);
    expect(await screen.findByRole("dialog", { name: "Reportar error / sugerencia" })).toBeTruthy();
  });

  it("nunca imprime 'undefined' ni 'NaN', antes ni después de calcular", async () => {
    const inicial = await cargarDatosDeCalculadora(ID);
    const { container } = render(<CalculadoraConvenio convenioId={ID} inicial={inicial} />);
    expect(container.textContent).not.toMatch(/undefined|NaN/);
    fireEvent.click(botonCalcular());
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    expect(container.textContent).not.toMatch(/undefined|NaN/);
  });
});

// Los feriados (decidido con el dueño el 1 y el 2/12/2026, docs/criterio.md):
// dos campos en días, abajo de las horas extras. El trabajado suma un día más
// por cada uno, y en Comercio su parte no remunerativa en un renglón aparte;
// el no trabajado, el plus feriado.
describe("los feriados", () => {
  const campoFeriados = () => screen.getByLabelText("Feriados trabajados");
  const campoNoTrabajados = () => screen.getByLabelText("Feriados no trabajados");
  const filaDelTrabajador = (empieza) =>
    Array.from(screen.getByRole("table", { name: "Haberes y descuentos del trabajador" }).querySelectorAll("tbody tr"))
      .find((tr) => tr.cells[0].textContent.startsWith(empieza));
  /** El canario de producción cargado en el formulario, sin calcular. */
  async function canarioCargado(busqueda = "") {
    const inicial = await cargarDatosDeCalculadora(ID, busqueda);
    const vista = render(<CalculadoraConvenio convenioId={ID} inicial={inicial} />);
    if (!busqueda) {
      fireEvent.change(screen.getByLabelText("Período a liquidar"), { target: { value: "2026-09" } });
      fireEvent.change(screen.getByLabelText("Categoría"), { target: { value: "Vendedor B" } });
      fireEvent.change(screen.getByLabelText("Años de Antigüedad"), { target: { value: "5" } });
    }
    return { inicial, ...vista };
  }
  const netoDelMotor = (inicial, entradas) =>
    procesarRecibo(comercio, escalas["2026-09"], { ...inicial.valores, categoria: "Vendedor B", antiguedad_años: 5, ...entradas }, gananciasSemilla, {
      periodo: "2026-09", tablaContribuciones: semilla, periodoContribuciones: "2026-07",
    }).totales.neto;

  it("los dos campos van abajo de las horas extras, en la misma grilla y con el mismo formato; arrancan vacíos", async () => {
    await canarioCargado();
    const extras100 = screen.getByLabelText("Horas Extras al 100%");
    const grilla = extras100.parentElement.parentElement;
    // El orden de la grilla: ... horas al 50, horas al 100, feriados trabajados, no trabajados, la aclaración, y sigue el convenio.
    const orden = Array.from(grilla.children).map((c) => c.querySelector("input, select")?.id || c.id);
    const desde = orden.indexOf("horas_extras_50");
    expect(orden.slice(desde, desde + 6)).toEqual([
      "horas_extras_50", "horas_extras_100", "feriados_trabajados", "feriados_no_trabajados", "feriados-ayuda", "afiliado_sindicato",
    ]);
    for (const campo of [campoFeriados(), campoNoTrabajados()]) {
      expect(campo.value).toBe("");
      expect(campo.getAttribute("inputmode")).toBe("decimal");
      // La celda es la de los otros números de la grilla: etiqueta arriba y campo a todo el ancho.
      expect(campo.parentElement.className.trim()).toBe(extras100.parentElement.className.trim());
      expect(campo.className).toBe(extras100.className);
      expect(campo.parentElement.querySelector("label").className).toBe(extras100.parentElement.querySelector("label").className);
      // La aclaración es una sola para los dos, y cada campo la tiene como descripción.
      expect(campo.getAttribute("aria-describedby")).toBe("feriados-ayuda");
    }
    expect(document.getElementById("feriados-ayuda").textContent).toBe("Los feriados van en días, no en horas.");
    // Ya no están con las opciones de simulación.
    const opciones = screen.getByRole("heading", { name: "Opciones de simulación" }).parentElement;
    expect(opciones.contains(campoFeriados())).toBe(false);
    expect(opciones.contains(campoNoTrabajados())).toBe(false);
    expect(within(opciones).getByLabelText("Días de vacaciones")).toBeTruthy();
  });

  it("cada celda de la grilla tiene sus tres pisos (etiqueta, campo y pie), para que los campos de una fila queden a la misma altura", async () => {
    // Desde 640 px las celdas comparten las filas con su vecina (subgrid): con un
    // hijo de más o de menos, el campo de una celda caería en la fila de otra cosa.
    await canarioCargado();
    const grilla = screen.getByLabelText("Horas Extras al 100%").parentElement.parentElement;
    const celdas = Array.from(grilla.children).filter((c) => c.id !== "feriados-ayuda");
    expect(celdas.length).toBe(comercio.inputs_requeridos.length + 2);
    for (const celda of celdas) {
      expect(celda.className).toContain("sm:grid-rows-subgrid");
      expect(celda.className).toContain("sm:row-span-3");
      expect(celda.children).toHaveLength(3);
      expect(celda.children[0].tagName).toBe("LABEL");
      expect(celda.children[1].matches("input, select, span")).toBe(true);
      expect(celda.children[2].tagName).toBe("DIV");
    }
    // Un error va abajo del campo, adentro del pie: no es un cuarto hijo.
    fireEvent.change(campoNoTrabajados(), { target: { value: "-1" } });
    fireEvent.click(botonCalcular());
    await screen.findByText("No puede ser negativo.");
    expect(campoNoTrabajados().parentElement.children).toHaveLength(3);
    expect(campoNoTrabajados().parentElement.children[2].textContent).toBe("No puede ser negativo.");
  });

  it("sin feriados, el recibo es el del canario y no nombra ninguno", async () => {
    const { container } = await canarioCargado();
    fireEvent.click(botonCalcular());
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    expect(importeDeFranja("Sueldo neto $")).toBe("$ 1.251.841,10");
    expect(filaDelTrabajador("Feriado")).toBeUndefined();
    expect(filaDelTrabajador("Plus feriado")).toBeUndefined();
    expect(within(container.querySelector("[data-recibo]") || container).queryByText(/Feriado trabajado:/)).toBeNull();
    expect(within(container.querySelector("[data-recibo]") || container).queryByText(/Feriado no trabajado:/)).toBeNull();
  });

  it("un feriado trabajado: su renglón, el no remunerativo de Comercio, el neto del motor y la dirección", async () => {
    const { inicial } = await canarioCargado();
    fireEvent.change(campoFeriados(), { target: { value: "1" } });
    fireEvent.click(botonCalcular());
    await screen.findByRole("heading", { name: "Simulación de recibo" });

    // Lo fijo del mes (1.226.349 × 1,05 × 1,08333) dividido 25, y lo mismo con los $120.000 no remunerativos.
    const remunerativo = filaDelTrabajador("Feriado trabajado (1 día)");
    expect(remunerativo.cells[1].textContent).toBe("1 día");
    expect(remunerativo.cells[3].textContent).toBe("$ 55.798,71");
    expect(remunerativo.cells[0].getAttribute("title")).toBe("1 día × $55.798,71 · valor del día: $1.394.967,70 / 25 (lo fijo del mes)");
    const noRemunerativo = filaDelTrabajador("Feriado trabajado No Remunerativo (1 día)");
    expect(noRemunerativo.cells[3].textContent).toBe("$ 5.459,98");
    expect(noRemunerativo.cells[0].textContent).toContain("no rem.");
    expect(noRemunerativo.cells[0].textContent).not.toContain("sin incidencia");

    expect(importeDeFranja("Sueldo neto $")).toBe(money(netoDelMotor(inicial, { feriados_trabajados: 1 })));
    expect(importeDeFranja("Sueldo neto $")).not.toBe("$ 1.251.841,10");
    expect(new URLSearchParams(window.location.search).get("feriados_trabajados")).toBe("1");
  });

  it("'Cómo se hizo esta cuenta' dice cuánto vale el día y que el divisor es el de ley", async () => {
    await canarioCargado();
    fireEvent.change(campoFeriados(), { target: { value: "2" } });
    fireEvent.click(botonCalcular());
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    const item = screen.getByText(/^Feriado trabajado: un día más por cada uno/);
    expect(item.textContent.replace(/\s+/g, " ").trim()).toBe(
      "Feriado trabajado: un día más por cada uno (art. 166 LCT). El día es lo fijo del mes dividido 25 (el de ley, arts. 169 y 155 LCT): $55.798,71. Paga aportes, pero no cuenta para el SAC ni para el plus vacacional. Las sumas no remunerativas pagan su feriado aparte, como no remunerativo."
    );
    expect(filaDelTrabajador("Feriado trabajado (2 días)").cells[3].textContent).toBe("$ 111.597,42");
  });

  it("con coma también: medio feriado es medio día", async () => {
    await canarioCargado();
    fireEvent.change(campoFeriados(), { target: { value: "0,5" } });
    fireEvent.click(botonCalcular());
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    expect(filaDelTrabajador("Feriado trabajado (0,5 días)").cells[3].textContent).toBe("$ 27.899,35");
  });

  it("más feriados de los que entran en un mes: el aviso va en ese campo, con el foco, y no hay recibo", async () => {
    await canarioCargado();
    const campo = campoFeriados();
    fireEvent.change(campo, { target: { value: "16" } });
    fireEvent.click(botonCalcular());
    expect(await screen.findByText("Más de 10 feriados trabajados en un mes no es posible. Van los días feriados, no las horas.")).toBeTruthy();
    expect(campo.getAttribute("aria-invalid")).toBe("true");
    expect(campo.getAttribute("aria-describedby")).toBe("feriados_trabajados-error feriados-ayuda");
    expect(document.activeElement).toBe(campo);
    expect(screen.queryByRole("heading", { name: "Simulación de recibo" })).toBeNull();

    fireEvent.change(campo, { target: { value: "1" } });
    fireEvent.click(botonCalcular());
    expect(await screen.findByRole("heading", { name: "Simulación de recibo" })).toBeTruthy();
    expect(screen.queryByText(/feriados trabajados en un mes no es posible/)).toBeNull();
  });

  it("con feriados y horas extras al 100%, el recibo avisa que las horas van aparte", async () => {
    await canarioCargado();
    fireEvent.change(campoFeriados(), { target: { value: "1" } });
    fireEvent.change(screen.getByLabelText("Horas Extras al 100%"), { target: { value: "2" } });
    fireEvent.click(botonCalcular());
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    expect(screen.getByText(/El feriado ya se paga con su día de más/).textContent).toMatch(/sólo las que pasaron la jornada de ese día/);
    expect(filaDelTrabajador("Feriado trabajado (1 día)")).toBeDefined();
    expect(filaDelTrabajador("Horas Extras 100% (2 hs)")).toBeDefined();
  });

  it("un feriado no trabajado: el renglón del plus, con su cuenta, el neto del motor y la dirección", async () => {
    const { inicial } = await canarioCargado();
    fireEvent.change(campoNoTrabajados(), { target: { value: "1" } });
    fireEvent.click(botonCalcular());
    await screen.findByRole("heading", { name: "Simulación de recibo" });

    // Lo fijo del mes (1.394.967,70) dividido 25 menos lo mismo dividido 30.
    const plus = filaDelTrabajador("Plus feriado no trabajado (1 día)");
    expect(plus.cells[1].textContent).toBe("1 día");
    expect(plus.cells[3].textContent).toBe("$ 9.299,78");
    expect(plus.cells[0].getAttribute("title")).toBe(
      "1 día × $9.299,78 · el día dividido 25 ($55.798,71) menos el dividido 30 ($46.498,92), que ya está en el sueldo"
    );
    expect(plus.cells[0].textContent).not.toContain("no rem.");
    // No es un día de más, ni lleva renglón no remunerativo.
    expect(filaDelTrabajador("Feriado trabajado")).toBeUndefined();

    expect(importeDeFranja("Sueldo neto $")).toBe(money(netoDelMotor(inicial, { feriados_no_trabajados: 1 })));
    expect(importeDeFranja("Sueldo neto $")).not.toBe("$ 1.251.841,10");
    expect(new URLSearchParams(window.location.search).get("feriados_no_trabajados")).toBe("1");
    expect(new URLSearchParams(window.location.search).get("feriados_trabajados")).toBeNull();
  });

  it("'Cómo se hizo esta cuenta' explica el plus: el día que ya está pago, la diferencia, y que no todos lo liquidan", async () => {
    await canarioCargado();
    fireEvent.change(campoNoTrabajados(), { target: { value: "2" } });
    fireEvent.click(botonCalcular());
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    const item = screen.getByText(/^Feriado no trabajado: el sueldo ya trae ese día pago/);
    expect(item.textContent.replace(/\s+/g, " ").trim()).toBe(
      "Feriado no trabajado: el sueldo ya trae ese día pago, dividido 30. Se suma la diferencia con el día dividido 25 (el de ley, arts. 169 y 155 LCT): $9.299,78 por feriado. Es el plus feriado, que no todos los empleadores liquidan. Paga aportes, pero no cuenta para el SAC ni para el plus vacacional. Las sumas no remunerativas no pagan este plus."
    );
    // Sin feriados trabajados, del día de más no se dice nada.
    expect(screen.queryByText(/^Feriado trabajado: un día más por cada uno/)).toBeNull();
    expect(filaDelTrabajador("Plus feriado no trabajado (2 días)").cells[3].textContent).toBe("$ 18.599,57");
  });

  it("uno trabajado y uno no: los dos renglones y las dos explicaciones", async () => {
    const { inicial } = await canarioCargado();
    fireEvent.change(campoFeriados(), { target: { value: "1" } });
    fireEvent.change(campoNoTrabajados(), { target: { value: "1" } });
    fireEvent.click(botonCalcular());
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    expect(filaDelTrabajador("Feriado trabajado (1 día)").cells[3].textContent).toBe("$ 55.798,71");
    expect(filaDelTrabajador("Plus feriado no trabajado (1 día)").cells[3].textContent).toBe("$ 9.299,78");
    expect(screen.getByText(/^Feriado trabajado: un día más por cada uno/)).toBeTruthy();
    expect(screen.getByText(/^Feriado no trabajado: el sueldo ya trae ese día pago/)).toBeTruthy();
    expect(importeDeFranja("Sueldo neto $")).toBe(money(netoDelMotor(inicial, { feriados_trabajados: 1, feriados_no_trabajados: 1 })));
  });

  it("entre los dos, más feriados de los que entran en un mes: el aviso sale en los dos campos y el foco va al de arriba", async () => {
    await canarioCargado();
    fireEvent.change(campoFeriados(), { target: { value: "6" } });
    fireEvent.change(campoNoTrabajados(), { target: { value: "6" } });
    fireEvent.click(botonCalcular());
    expect(await screen.findAllByText("Entre los dos, 12 feriados en un mes no es posible (máximo 10).")).toHaveLength(2);
    expect(campoNoTrabajados().getAttribute("aria-describedby")).toBe("feriados_no_trabajados-error feriados-ayuda");
    expect(document.activeElement).toBe(campoFeriados());
    expect(screen.queryByRole("heading", { name: "Simulación de recibo" })).toBeNull();
  });

  it("un link compartido trae los feriados no trabajados y arma el mismo recibo", async () => {
    const valores = { categoria: "Vendedor B", carga_horaria: 48, antiguedad_años: 5, horas_extras_50: 0, horas_extras_100: 0, afiliado_sindicato: false, feriados_no_trabajados: 2 };
    const { inicial } = await canarioCargado(`?${paramsDesdeEntradas(comercio, valores, "2026-09")}`);
    expect(inicial.autoCalcular).toBe(true);
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    expect(campoNoTrabajados().value).toBe("2");
    expect(campoFeriados().value).toBe("");
    expect(filaDelTrabajador("Plus feriado no trabajado (2 días)").cells[3].textContent).toBe("$ 18.599,57");
    expect(importeDeFranja("Sueldo neto $")).toBe(money(netoDelMotor(inicial, { feriados_no_trabajados: 2 })));
  });

  it("un link compartido trae los feriados y arma el mismo recibo", async () => {
    const valores = { categoria: "Vendedor B", carga_horaria: 48, antiguedad_años: 5, horas_extras_50: 0, horas_extras_100: 0, afiliado_sindicato: false, feriados_trabajados: 1 };
    const { inicial } = await canarioCargado(`?${paramsDesdeEntradas(comercio, valores, "2026-09")}`);
    expect(inicial.autoCalcular).toBe(true);
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    expect(campoFeriados().value).toBe("1");
    expect(filaDelTrabajador("Feriado trabajado (1 día)").cells[3].textContent).toBe("$ 55.798,71");
    expect(importeDeFranja("Sueldo neto $")).toBe(money(netoDelMotor(inicial, { feriados_trabajados: 1 })));
  });
});

// El SAC de las sumas no remunerativas (el dueño, 2/12/2026: "sumemos en
// empleados de comercio el sac sobre el no remunerativo"). Comercio lo declara
// en su convenio; con el SAC incluido, el recibo suma un renglón aparte.
describe("el SAC de las sumas no remunerativas, en Comercio", () => {
  const filaDelTrabajador = (empieza) =>
    Array.from(screen.getByRole("table", { name: "Haberes y descuentos del trabajador" }).querySelectorAll("tbody tr"))
      .find((tr) => tr.cells[0].textContent.startsWith(empieza));
  async function canarioCargado() {
    const inicial = await cargarDatosDeCalculadora(ID);
    render(<CalculadoraConvenio convenioId={ID} inicial={inicial} />);
    fireEvent.change(screen.getByLabelText("Período a liquidar"), { target: { value: "2026-09" } });
    fireEvent.change(screen.getByLabelText("Categoría"), { target: { value: "Vendedor B" } });
    fireEvent.change(screen.getByLabelText("Años de Antigüedad"), { target: { value: "5" } });
    return inicial;
  }
  const netoDelMotor = (inicial, entradas) =>
    procesarRecibo(comercio, escalas["2026-09"], { ...inicial.valores, categoria: "Vendedor B", antiguedad_años: 5, ...entradas }, gananciasSemilla, {
      periodo: "2026-09", tablaContribuciones: semilla, periodoContribuciones: "2026-07",
    }).totales.neto;

  it("sin incluir el SAC no aparece, y el recibo es el del canario", async () => {
    await canarioCargado();
    fireEvent.click(botonCalcular());
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    expect(importeDeFranja("Sueldo neto $")).toBe("$ 1.251.841,10");
    expect(filaDelTrabajador("SAC")).toBeUndefined();
    expect(screen.queryByText(/también cuentan para el aguinaldo/)).toBeNull();
  });

  it("con el SAC incluido: el renglón 'SAC No Remunerativo', con su cuenta, y el neto del motor", async () => {
    const inicial = await canarioCargado();
    fireEvent.click(screen.getByLabelText("Incluir SAC (medio aguinaldo)"));
    fireEvent.click(botonCalcular());
    await screen.findByRole("heading", { name: "Simulación de recibo" });

    // El SAC de siempre, sobre lo remunerativo, y aparte el de los $120.000 con su antigüedad y su presentismo.
    expect(filaDelTrabajador("SAC (medio aguinaldo)").cells[3].textContent).toBe("$ 697.483,85");
    const sacNR = filaDelTrabajador("SAC No Remunerativo");
    expect(sacNR.cells[1].textContent).toBe("50%");
    expect(sacNR.cells[3].textContent).toBe("$ 68.249,79");
    expect(sacNR.cells[0].textContent).toContain("no rem.");
    expect(sacNR.cells[0].textContent).not.toContain("sin incidencia");
    expect(sacNR.cells[0].getAttribute("title")).toBe("50% de $136.499,58 (las sumas no remunerativas del mes)");
    // Va con las demás sumas no remunerativas, después del presentismo.
    const conceptos = Array.from(sacNR.parentElement.rows).map((tr) => tr.cells[0].textContent);
    expect(conceptos.findIndex((c) => c.startsWith("SAC No Remunerativo"))).toBeGreaterThan(conceptos.findIndex((c) => c.startsWith("Presentismo No Remunerativo")));

    expect(importeDeFranja("Sueldo neto $")).toBe(money(netoDelMotor(inicial, { incluir_sac: true })));
  });

  it("'Cómo se hizo esta cuenta' dice que en este convenio las sumas cuentan para el aguinaldo, y cuánto", async () => {
    await canarioCargado();
    fireEvent.click(screen.getByLabelText("Incluir SAC (medio aguinaldo)"));
    fireEvent.click(botonCalcular());
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    const item = screen.getByText(/^Las sumas no remunerativas de la escala generan/);
    expect(item.textContent.replace(/\s+/g, " ").trim()).toBe(
      "Las sumas no remunerativas de la escala generan antigüedad, presentismo y adicionales, y pagan obra social, sindicales y contribuciones. En este convenio también cuentan para el aguinaldo: su mitad ($68.249,79) va aparte, en «SAC No Remunerativo»."
    );
  });
});
