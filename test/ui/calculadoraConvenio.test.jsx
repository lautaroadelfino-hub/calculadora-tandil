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
import { render, screen, within, fireEvent, cleanup, waitFor } from "@testing-library/react";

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

// El motor, el de verdad, con un espía: para saber cuándo se hace la cuenta.
vi.mock("@/lib/motorLiquidacion", async (importOriginal) => {
  const motor = await importOriginal();
  return { ...motor, procesarRecibo: vi.fn(motor.procesarRecibo) };
});

// El recibo oficial, el de verdad, contando cuántas veces se dibuja.
const dibujosDelRecibo = vi.hoisted(() => ({ n: 0 }));
vi.mock("@/components/calculadora/ReciboOficial", async (importOriginal) => {
  const { createElement } = await import("react");
  const { default: ReciboOficial } = await importOriginal();
  return {
    default: function ReciboContado(props) {
      dibujosDelRecibo.n += 1;
      return createElement(ReciboOficial, props);
    },
  };
});

// La calificación del pie del recibo tampoco sale a la red: se mira qué se mandaría.
vi.mock("@/lib/calificaciones", async (importOriginal) => ({
  ...(await importOriginal()),
  enviarCalificacion: vi.fn(async () => {}),
}));

// El contador de visitas, tampoco: se mira cuándo avisaría.
vi.mock("@/lib/avisoDeVisita", () => ({ avisarCalculo: vi.fn() }));

import CalculadoraConvenio from "../../components/calculadora/CalculadoraConvenio.jsx";
import { avisarCalculo } from "@/lib/avisoDeVisita";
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
  avisarCalculo.mockClear();
  window.localStorage.clear(); // que ningún test herede "ya calificó" de otro
  window.history.replaceState(null, "", "/calcular/comercio-cct-130-75");
});

const importeDeFranja = (titulo) =>
  screen.getByText(titulo, { selector: "span.flex-1" }).parentElement.textContent.replace(titulo, "").trim();const botonCalcular = () => screen.getByRole("button", { name: "Calcular liquidación" });

/**
 * El recibo en pantalla ya es el de lo que dice el formulario: dejó de estar
 * atenuado. Es la señal de que terminó un recálculo, lo haya pedido la persona
 * o haya salido solo. (Antes la señal era que se fuera "Cambiaste datos"; desde
 * que recalcula sola, el 1/12/2026, ese aviso sale sólo cuando no pudo.)
 */
const reciboAlDia = () =>
  vi.waitFor(
    () => {
      expect(document.querySelector("[data-recibo]")).toBeTruthy();
      expect(document.querySelector("[data-recibo] .opacity-50")).toBeNull();
    },
    { timeout: 4000 }
  );
/** Para los tests que no miran la pausa: que recalcule enseguida. */
const SIN_PAUSA = { alEscribir: 20, alElegir: 10 };

/**
 * El título del recibo, cuando ya tiene el foco. El foco lo pone un efecto que
 * corre después de que el recibo aparece, y desde que el recibo se dibuja en una
 * transición (21/12/2026) React puede repartir ese trabajo en varias tareas:
 * con la máquina cargada, el título estuvo un momento sin el foco y el test que
 * lo miraba en el acto falló (21/12/2026, con todos los tests a la vez).
 */
const tituloConFoco = async () => {
  const titulo = await screen.findByRole("heading", { name: "Simulación de recibo" });
  await vi.waitFor(() => expect(document.activeElement).toBe(titulo), { timeout: 4000 });
  return titulo;
};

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

    const titulo = await tituloConFoco();
    expect(document.activeElement).toBe(titulo);
    expect(importeDeFranja("Sueldo neto $")).toBe("$ 1.251.844,95");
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
    expect(importeDeFranja("Sueldo neto $")).toBe("$ 1.251.844,95");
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
    // Hasta que llegue el recibo nuevo, el que está es de los datos de antes: atenuado.
    expect(document.querySelector("[data-recibo] .opacity-50")).toBeTruthy();
    fireEvent.click(botonCalcular());
    // El segundo recibo está listo cuando deja de estar atenuado.
    await reciboAlDia();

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
    expect(JSON.stringify(campos)).not.toContain("1251844");

    // Cambia un dato después de calificar y el recibo se recalcula solo, sin
    // tocar ningún botón: cada recibo lleva su tira y se puede calificar. Como
    // ya calificó, la nueva no lo invita (lo espera quieta al pie del recibo),
    // y lo que toque no se pega al recibo anterior: es otra calificación,
    // marcada como de alguien que ya había calificado.
    await screen.findByText("¡Gracias! ¿Para qué la usaste?");
    fireEvent.change(screen.getByLabelText("Años de Antigüedad"), { target: { value: "6" } });
    await reciboAlDia();
    expect(screen.queryByText("¡Gracias! ¿Para qué la usaste?")).toBeNull();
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
    await reciboAlDia();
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

    // Un dato que no sirve: no puede recalcular sola, sale el aviso y el recibo
    // queda atenuado. La calificación no se atenúa con él.
    fireEvent.change(screen.getByLabelText("Horas Extras al 50%"), { target: { value: "siete" } });
    expect(await screen.findByText("Cambiaste datos.")).toBeTruthy();
    expect(columna.querySelector("[data-resumen]").closest(".opacity-50")).toBeTruthy();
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
      const titulo = await tituloConFoco();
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
      const tituloEnDosColumnas = await tituloConFoco();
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
    await reciboAlDia();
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
      // La tira llega un instante después que el recibo (21/12/2026).
      fireEvent.click(await screen.findByLabelText(/^4 de 5 estrellas/));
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

// El dueño (1/12/2026): "¿antes cuando se cambiaba un dato la calculadora se
// recalculaba sola o no? ahora hay que darle a un botón". No, nunca: desde el
// 13/9 avisaba y pedía "Recalcular". Dijo que recalcular sola "sería lo ideal".
describe("la calculadora recalcula sola cuando cambia un dato", () => {
  /** La calculadora con un recibo ya calculado (el primero lo pide la persona). */
  async function conRecibo(pausas = SIN_PAUSA) {
    const inicial = await cargarDatosDeCalculadora(ID);
    const vista = render(<CalculadoraConvenio convenioId={ID} inicial={inicial} pausas={pausas} />);
    fireEvent.click(botonCalcular());
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    return { inicial, ...vista };
  }
  const neto = () => importeDeFranja("Sueldo neto $");
  const antiguedad = () => screen.getByLabelText("Años de Antigüedad");

  it("con un recibo en pantalla, cambiar un dato lo vuelve a calcular sin tocar ningún botón, y sin el aviso de 'Cambiaste datos'", async () => {
    const { inicial } = await conRecibo();
    const antes = neto();
    fireEvent.change(antiguedad(), { target: { value: "8" } });
    expect(screen.queryByText("Cambiaste datos.")).toBeNull();
    await reciboAlDia();
    expect(neto()).toBe(money(netoEsperado({ ...inicial.valores, antiguedad_años: 8 }, ultimoPeriodo)));
    expect(neto()).not.toBe(antes);
    expect(screen.queryByText("Cambiaste datos.")).toBeNull();
    expect(screen.queryByRole("button", { name: "Recalcular" })).toBeNull();
    // La dirección guarda la simulación que se ve, como cuando calcula la persona.
    expect(new URLSearchParams(window.location.search).get("antiguedad_años")).toBe("8");
  });

  it("antes del primer recibo no calcula nada sola: la persona todavía está cargando sus datos", async () => {
    const inicial = await cargarDatosDeCalculadora(ID);
    render(<CalculadoraConvenio convenioId={ID} inicial={inicial} pausas={SIN_PAUSA} />);
    fireEvent.change(antiguedad(), { target: { value: "8" } });
    fireEvent.change(screen.getByLabelText("Categoría"), { target: { value: "Vendedor B" } });
    await new Promise((listo) => setTimeout(listo, 250));
    expect(screen.queryByRole("heading", { name: "Simulación de recibo" })).toBeNull();
    expect(screen.getByText("Tu recibo va a aparecer acá")).toBeTruthy();
  });

  it("no le saca el foco al campo que se está escribiendo ni mueve la página, ni siquiera en el celular", async () => {
    const llamadas = [];
    Element.prototype.scrollIntoView = function () {
      llamadas.push(this);
    };
    // Una sola columna, como en el celular: ahí "Calcular liquidación" sí baja hasta el recibo.
    window.matchMedia = vi.fn((q) => ({ matches: q === "not all and (min-width: 64rem)", media: q, addEventListener() {}, removeEventListener() {} }));
    try {
      await conRecibo();
      // Bajar hasta el recibo también lo hace el efecto del título (ver tituloConFoco):
      // se espera. Mirado en el acto falló el 27/12/2026, con todos los tests a la vez,
      // y el 29/12/2026 en GitHub.
      await vi.waitFor(() => expect(llamadas).toHaveLength(1), { timeout: 4000 });
      const campo = antiguedad();
      campo.focus();
      fireEvent.change(campo, { target: { value: "8" } });
      await reciboAlDia();
      expect(document.activeElement).toBe(campo);
      expect(llamadas).toHaveLength(1);
      // Con el botón sigue igual que siempre: baja al recibo y le da el foco al título.
      fireEvent.click(botonCalcular());
      await vi.waitFor(() => expect(llamadas).toHaveLength(2));
      expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Simulación de recibo" }));
    } finally {
      delete Element.prototype.scrollIntoView;
      delete window.matchMedia;
    }
  });

  it("al escribir espera a que la persona pare: varias teclas seguidas son un solo recálculo, con lo último", async () => {
    const { inicial } = await conRecibo({ alEscribir: 300, alElegir: 10 });
    const antes = neto();
    for (const valor of ["1", "12", "125", "12"]) fireEvent.change(antiguedad(), { target: { value: valor } });
    // Todavía no pasó la pausa: sigue el recibo de antes.
    await new Promise((listo) => setTimeout(listo, 100));
    expect(neto()).toBe(antes);
    await reciboAlDia();
    expect(neto()).toBe(money(netoEsperado({ ...inicial.valores, antiguedad_años: 12 }, ultimoPeriodo)));
    // Dos cuentas en la visita: la que pidió la persona y una sola de las que salieron solas.
    const cinco = await screen.findByLabelText(/^5 de 5 estrellas/);
    fireEvent.pointerDown(cinco, { pointerType: "touch" });
    fireEvent.click(cinco);
    await vi.waitFor(() => expect(enviarCalificacion).toHaveBeenCalledTimes(1), { timeout: 3000 });
    expect(enviarCalificacion.mock.calls[0][0].writes[0].update.fields.calculos).toEqual({ integerValue: "2" });
  });

  it("si el dato no sirve no recalcula ni marca el campo: avisa que el recibo es el de antes, y 'Recalcular' dice qué campo es", async () => {
    await conRecibo();
    const antes = neto();
    const horas = screen.getByLabelText("Horas Semanales (Jornada)");
    fireEvent.change(horas, { target: { value: "-5" } });
    expect(await screen.findByText("Cambiaste datos.")).toBeTruthy();
    expect(neto()).toBe(antes);
    // A mitad de escribir no se marca nada: todavía no apretó ningún botón.
    expect(horas.getAttribute("aria-invalid")).toBeNull();
    expect(screen.queryByText("No puede ser negativo.")).toBeNull();
    // El recibo viejo no dice que se está actualizando: no va a llegar otro solo.
    expect(document.querySelector('[data-recibo] [aria-busy="true"]')).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Recalcular" }));
    expect(await screen.findByText("No puede ser negativo.")).toBeTruthy();
    expect(horas.getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(horas);

    // Corregido el dato, vuelve a recalcular sola y el aviso se va.
    fireEvent.change(horas, { target: { value: "36" } });
    await reciboAlDia();
    expect(screen.queryByText("Cambiaste datos.")).toBeNull();
    expect(screen.queryByText("No puede ser negativo.")).toBeNull();
    expect(neto()).not.toBe(antes);
  });

  it("cambiar el mes va a buscar la escala de ese mes y recalcula sola con ella", async () => {
    const { inicial } = await conRecibo();
    leerDocumento.mockClear();
    fireEvent.change(screen.getByLabelText("Período a liquidar"), { target: { value: "2026-07" } });
    await vi.waitFor(() => expect(neto()).toBe(money(netoEsperado(inicial.valores, "2026-07"))), { timeout: 4000 });
    expect(leerDocumento).toHaveBeenCalledWith(`convenios/${ID}/escalas/2026-07`);
    // El recibo dice el mes con el que se calculó.
    expect(screen.getByRole("heading", { name: "Simulación de recibo" }).nextElementSibling.textContent).toContain("Julio 2026");
    expect(new URLSearchParams(window.location.search).get("periodo")).toBe("2026-07");
  });

  it("si no se puede leer la escala del mes nuevo, lo dice y deja el recibo de antes con su aviso", async () => {
    await conRecibo();
    const antes = neto();
    leerDocumento.mockRejectedValueOnce(new Error("No se pudo leer la base de datos (HTTP 503). Probá de nuevo en unos segundos."));
    fireEvent.change(screen.getByLabelText("Período a liquidar"), { target: { value: "2026-05" } });
    expect(await screen.findByText(/No se pudo leer la base de datos/)).toBeTruthy();
    expect(await screen.findByText("Cambiaste datos.")).toBeTruthy();
    expect(neto()).toBe(antes);
  });

  it("mientras llega el recibo nuevo, el de antes se atenúa y le avisa al lector de pantalla que se está actualizando", async () => {
    await conRecibo({ alEscribir: 300, alElegir: 10 });
    const cuerpo = () => document.querySelector("[data-recibo] [data-resumen]").parentElement;
    expect(cuerpo().getAttribute("aria-busy")).toBeNull();
    fireEvent.change(antiguedad(), { target: { value: "8" } });
    expect(cuerpo().getAttribute("aria-busy")).toBe("true");
    expect(cuerpo().className).toContain("opacity-50");
    // El atenuado arranca con un atraso: un recálculo que llega enseguida no parpadea.
    expect(cuerpo().className).toContain("delay-300");
    await reciboAlDia();
    expect(cuerpo().getAttribute("aria-busy")).toBeNull();
    expect(cuerpo().className).not.toContain("delay-300");
  });

  it("la calificación que nadie tocó no se rearma con cada recálculo: es la misma, y no parpadea", async () => {
    await conRecibo();
    const tira = () => document.querySelector("[data-calificacion]");
    await vi.waitFor(() => expect(tira()?.dataset.calificacion).toBe("flotando"), { timeout: 3000 });
    const laDeAntes = tira();
    fireEvent.change(antiguedad(), { target: { value: "8" } });
    // Mientras recalcula sola no se esconde (se escondía con "Cambiaste datos").
    expect(tira().dataset.calificacion).toBe("flotando");
    await reciboAlDia();
    expect(tira()).toBe(laDeAntes);
    expect(tira().dataset.calificacion).toBe("flotando");
    // Y lo que califique es del recibo que está en pantalla: la segunda cuenta de la visita.
    const cuatro = screen.getByLabelText(/^4 de 5 estrellas/);
    fireEvent.pointerDown(cuatro, { pointerType: "touch" });
    fireEvent.click(cuatro);
    await vi.waitFor(() => expect(enviarCalificacion).toHaveBeenCalledTimes(1), { timeout: 3000 });
    expect(enviarCalificacion.mock.calls[0][0].writes[0].update.fields).toMatchObject({ estrellas: { integerValue: "4" }, calculos: { integerValue: "2" } });
  });

  it("si calificó el recibo y después cambia un dato, el recibo nuevo lleva una tira nueva, que no lo vuelve a invitar", async () => {
    await conRecibo();
    const tira = () => document.querySelector("[data-calificacion]");
    await vi.waitFor(() => expect(tira()?.dataset.calificacion).toBe("flotando"), { timeout: 3000 });
    const laDeAntes = tira();
    const cinco = screen.getByLabelText(/^5 de 5 estrellas/);
    fireEvent.pointerDown(cinco, { pointerType: "touch" });
    fireEvent.click(cinco);
    await vi.waitFor(() => expect(enviarCalificacion).toHaveBeenCalledTimes(1), { timeout: 3000 });

    fireEvent.change(antiguedad(), { target: { value: "8" } });
    await reciboAlDia();
    await vi.waitFor(() => expect(tira()?.hasAttribute("data-quieta")).toBe(true));
    expect(tira()).not.toBe(laDeAntes);
    expect(screen.getByRole("radiogroup", { name: "¿Te sirvió este cálculo?" })).toBeTruthy();
    // Recalcular sola no manda ninguna calificación por su cuenta.
    expect(enviarCalificacion).toHaveBeenCalledTimes(1);
  });

  it("'Calcular liquidación' sigue andando igual con un recibo en pantalla, y gana si llega antes que el recálculo solo", async () => {
    const { inicial } = await conRecibo({ alEscribir: 400, alElegir: 400 });
    fireEvent.change(antiguedad(), { target: { value: "8" } });
    fireEvent.click(botonCalcular());
    await reciboAlDia();
    expect(neto()).toBe(money(netoEsperado({ ...inicial.valores, antiguedad_años: 8 }, ultimoPeriodo)));
    // Pasada la pausa no sale otro cálculo: el recibo ya era el de esos datos.
    await new Promise((listo) => setTimeout(listo, 600));
    const tres = await screen.findByLabelText(/^3 de 5 estrellas/);
    fireEvent.pointerDown(tres, { pointerType: "touch" });
    fireEvent.click(tres);
    await vi.waitFor(() => expect(enviarCalificacion).toHaveBeenCalledTimes(1), { timeout: 3000 });
    expect(enviarCalificacion.mock.calls[0][0].writes[0].update.fields.calculos).toEqual({ integerValue: "2" });
  });

  // Los campos de feriados llegaron después (2/12/2026) y van en la grilla de
  // los datos del puesto: tienen que recalcular como cualquier otro.
  it("cargar un feriado con un recibo en pantalla lo recalcula solo, sin sacar el foco del campo", async () => {
    const { inicial } = await conRecibo();
    const antes = neto();
    const campo = screen.getByLabelText("Feriados trabajados");
    campo.focus();
    fireEvent.change(campo, { target: { value: "1" } });
    await reciboAlDia();
    expect(neto()).toBe(money(netoEsperado({ ...inicial.valores, feriados_trabajados: 1 }, ultimoPeriodo)));
    expect(neto()).not.toBe(antes);
    expect(document.activeElement).toBe(campo);
    const tabla = screen.getByRole("table", { name: "Haberes y descuentos del trabajador" });
    expect(Array.from(tabla.querySelectorAll("tbody tr")).some((tr) => tr.cells[0].textContent.startsWith("Feriado trabajado (1 día)"))).toBe(true);
    // Y el no trabajado, lo mismo: suma su renglón sin tocar ningún botón.
    fireEvent.change(screen.getByLabelText("Feriados no trabajados"), { target: { value: "1" } });
    await reciboAlDia();
    expect(neto()).toBe(money(netoEsperado({ ...inicial.valores, feriados_trabajados: 1, feriados_no_trabajados: 1 }, ultimoPeriodo)));
    expect(new URLSearchParams(window.location.search).get("feriados_no_trabajados")).toBe("1");
  });

  it("si los feriados cargados no pueden ser (más de 10 entre los dos), no recalcula: avisa y deja 'Recalcular', sin marcar los campos", async () => {
    await conRecibo();
    const antes = neto();
    fireEvent.change(screen.getByLabelText("Feriados trabajados"), { target: { value: "6" } });
    await reciboAlDia();
    fireEvent.change(screen.getByLabelText("Feriados no trabajados"), { target: { value: "6" } });
    expect(await screen.findByText("Cambiaste datos.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Recalcular" })).toBeTruthy();
    // El recibo que se ve es el último que se pudo calcular (con 6 trabajados), y ningún campo quedó marcado.
    expect(neto()).not.toBe(antes);
    expect(screen.queryByText(/Entre los dos, 12 feriados/)).toBeNull();
    // Con el botón, sí: dice qué campo es.
    fireEvent.click(screen.getByRole("button", { name: "Recalcular" }));
    expect(await screen.findAllByText("Entre los dos, 12 feriados en un mes no es posible (máximo 10).")).toHaveLength(2);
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
    expect(importeDeFranja("Sueldo neto $")).toBe("$ 1.251.844,95");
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
    expect(remunerativo.cells[3].textContent).toBe("$ 55.798,88");
    expect(remunerativo.cells[0].getAttribute("title")).toBe("1 día × $55.798,88 · valor del día: $1.394.971,99 / 25 (lo fijo del mes)");
    const noRemunerativo = filaDelTrabajador("Feriado trabajado No Remunerativo (1 día)");
    expect(noRemunerativo.cells[3].textContent).toBe("$ 5.460,00");
    expect(noRemunerativo.cells[0].textContent).toContain("no rem.");
    expect(noRemunerativo.cells[0].textContent).not.toContain("sin incidencia");

    expect(importeDeFranja("Sueldo neto $")).toBe(money(netoDelMotor(inicial, { feriados_trabajados: 1 })));
    expect(importeDeFranja("Sueldo neto $")).not.toBe("$ 1.251.844,95");
    expect(new URLSearchParams(window.location.search).get("feriados_trabajados")).toBe("1");
  });

  it("'Cómo se hizo esta cuenta' dice cuánto vale el día y que el divisor es el de ley", async () => {
    await canarioCargado();
    fireEvent.change(campoFeriados(), { target: { value: "2" } });
    fireEvent.click(botonCalcular());
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    const item = screen.getByText(/^Feriado trabajado: un día más por cada uno/);
    expect(item.textContent.replace(/\s+/g, " ").trim()).toBe(
      "Feriado trabajado: un día más por cada uno (art. 166 LCT). El día es lo fijo del mes dividido 25 (el de ley, arts. 169 y 155 LCT): $55.798,88. Paga aportes y cuenta para el aguinaldo; para el plus vacacional, no. Las sumas no remunerativas pagan su feriado aparte, como no remunerativo."
    );
    expect(filaDelTrabajador("Feriado trabajado (2 días)").cells[3].textContent).toBe("$ 111.597,76");
  });

  it("con coma también: medio feriado es medio día", async () => {
    await canarioCargado();
    fireEvent.change(campoFeriados(), { target: { value: "0,5" } });
    fireEvent.click(botonCalcular());
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    expect(filaDelTrabajador("Feriado trabajado (0,5 días)").cells[3].textContent).toBe("$ 27.899,44");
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

    // Lo fijo del mes (1.394.971,99) dividido 25 menos lo mismo dividido 30.
    const plus = filaDelTrabajador("Plus feriado no trabajado (1 día)");
    expect(plus.cells[1].textContent).toBe("1 día");
    expect(plus.cells[3].textContent).toBe("$ 9.299,81");
    expect(plus.cells[0].getAttribute("title")).toBe(
      "1 día × $9.299,81 · el día dividido 25 ($55.798,88) menos el dividido 30 ($46.499,07), que ya está en el sueldo"
    );
    expect(plus.cells[0].textContent).not.toContain("no rem.");
    // No es un día de más, ni lleva renglón no remunerativo.
    expect(filaDelTrabajador("Feriado trabajado")).toBeUndefined();

    expect(importeDeFranja("Sueldo neto $")).toBe(money(netoDelMotor(inicial, { feriados_no_trabajados: 1 })));
    expect(importeDeFranja("Sueldo neto $")).not.toBe("$ 1.251.844,95");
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
      "Feriado no trabajado: el sueldo ya trae ese día pago, dividido 30. Se suma la diferencia con el día dividido 25 (el de ley, arts. 169 y 155 LCT): $9.299,81 por feriado. Es el plus feriado, que no todos los empleadores liquidan. Paga aportes y cuenta para el aguinaldo; para el plus vacacional, no. Las sumas no remunerativas no pagan este plus."
    );
    // Sin feriados trabajados, del día de más no se dice nada.
    expect(screen.queryByText(/^Feriado trabajado: un día más por cada uno/)).toBeNull();
    expect(filaDelTrabajador("Plus feriado no trabajado (2 días)").cells[3].textContent).toBe("$ 18.599,63");
  });

  it("uno trabajado y uno no: los dos renglones y las dos explicaciones", async () => {
    const { inicial } = await canarioCargado();
    fireEvent.change(campoFeriados(), { target: { value: "1" } });
    fireEvent.change(campoNoTrabajados(), { target: { value: "1" } });
    fireEvent.click(botonCalcular());
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    expect(filaDelTrabajador("Feriado trabajado (1 día)").cells[3].textContent).toBe("$ 55.798,88");
    expect(filaDelTrabajador("Plus feriado no trabajado (1 día)").cells[3].textContent).toBe("$ 9.299,81");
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
    expect(filaDelTrabajador("Plus feriado no trabajado (2 días)").cells[3].textContent).toBe("$ 18.599,63");
    expect(importeDeFranja("Sueldo neto $")).toBe(money(netoDelMotor(inicial, { feriados_no_trabajados: 2 })));
  });

  it("un link compartido trae los feriados y arma el mismo recibo", async () => {
    const valores = { categoria: "Vendedor B", carga_horaria: 48, antiguedad_años: 5, horas_extras_50: 0, horas_extras_100: 0, afiliado_sindicato: false, feriados_trabajados: 1 };
    const { inicial } = await canarioCargado(`?${paramsDesdeEntradas(comercio, valores, "2026-09")}`);
    expect(inicial.autoCalcular).toBe(true);
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    expect(campoFeriados().value).toBe("1");
    expect(filaDelTrabajador("Feriado trabajado (1 día)").cells[3].textContent).toBe("$ 55.798,88");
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
    expect(importeDeFranja("Sueldo neto $")).toBe("$ 1.251.844,95");
    expect(filaDelTrabajador("SAC")).toBeUndefined();
    expect(screen.queryByText(/también cuentan para el aguinaldo/)).toBeNull();
  });

  it("con el SAC incluido: el renglón 'SAC No Remunerativo', con su cuenta, y el neto del motor", async () => {
    const inicial = await canarioCargado();
    fireEvent.click(screen.getByLabelText("Incluir SAC (medio aguinaldo)"));
    fireEvent.click(botonCalcular());
    await screen.findByRole("heading", { name: "Simulación de recibo" });

    // El SAC de siempre, sobre lo remunerativo, y aparte el de los $120.000 con su antigüedad y su presentismo.
    expect(filaDelTrabajador("SAC (medio aguinaldo)").cells[3].textContent).toBe("$ 697.485,99");
    const sacNR = filaDelTrabajador("SAC No Remunerativo");
    expect(sacNR.cells[1].textContent).toBe("50%");
    expect(sacNR.cells[3].textContent).toBe("$ 68.250,00");
    expect(sacNR.cells[0].textContent).toContain("no rem.");
    expect(sacNR.cells[0].textContent).not.toContain("sin incidencia");
    expect(sacNR.cells[0].getAttribute("title")).toBe("50% de $136.500,00 (las sumas no remunerativas del mes)");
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
      "Las sumas no remunerativas de la escala generan antigüedad, presentismo y adicionales, y pagan obra social, sindicales y contribuciones. En este convenio también cuentan para el aguinaldo ($68.250,00): va aparte, como no remunerativo."
    );
  });

  it("con horas extras y vacaciones: sus renglones no remunerativos, con la cuenta de cada uno", async () => {
    const inicial = await canarioCargado();
    fireEvent.change(screen.getByLabelText("Horas Extras al 50%"), { target: { value: "10" } });
    fireEvent.change(screen.getByLabelText("Días de vacaciones"), { target: { value: "14" } });
    fireEvent.click(botonCalcular());
    await screen.findByRole("heading", { name: "Simulación de recibo" });

    // Las de siempre, sobre lo remunerativo, no cambian.
    expect(filaDelTrabajador("Horas Extras 50% (10 hs)").cells[3].textContent).toBe("$ 104.622,90");
    expect(filaDelTrabajador("Plus vacacional (14 días)").cells[3].textContent).toBe("$ 130.197,39");
    // Y aparte, la parte de los $120.000 con su antigüedad y su presentismo ($136.500,00).
    const horasNR = filaDelTrabajador("Horas Extras 50% No Remunerativo (10 hs)");
    expect(horasNR.cells[3].textContent).toBe("$ 10.237,50");
    expect(horasNR.cells[0].textContent).toContain("no rem.");
    expect(horasNR.cells[0].getAttribute("title")).toBe("10 horas × $682,50 × 1,5 · valor hora: $136.500,00 / 200 hs");
    const plusNR = filaDelTrabajador("Plus vacacional No Remunerativo (14 días)");
    expect(plusNR.cells[3].textContent).toBe("$ 12.740,00");
    expect(plusNR.cells[0].textContent).toContain("no rem.");
    expect(plusNR.cells[0].getAttribute("title")).toBe("14 días × $910,00 (las sumas no remunerativas del mes / 150)");
    // Las horas extras del mes van a las vacaciones como promedio (2/12/2026):
    // divididas 25, por cada día. Lo remunerativo y lo no remunerativo, cada uno en su renglón.
    const extras = filaDelTrabajador("Horas extras en vacaciones (14 días)");
    expect(extras.cells[3].textContent).toBe("$ 58.588,82");
    expect(extras.cells[0].getAttribute("title")).toBe("14 días × $4.184,92 (las horas extras del mes / 25)");
    const extrasNR = filaDelTrabajador("Horas extras en vacaciones No Remunerativo (14 días)");
    expect(extrasNR.cells[3].textContent).toBe("$ 5.733,00");
    expect(extrasNR.cells[0].textContent).toContain("no rem.");
    expect(extrasNR.cells[0].getAttribute("title")).toBe("14 días × $409,50 (las horas extras no remunerativas del mes / 25)");
    // Van con las demás sumas no remunerativas: las horas antes que el plus.
    const conceptos = Array.from(horasNR.parentElement.rows).map((tr) => tr.cells[0].textContent);
    const lugar = (empieza) => conceptos.findIndex((c) => c.startsWith(empieza));
    expect(lugar("Horas Extras 50% No Remunerativo")).toBeGreaterThan(lugar("Presentismo No Remunerativo"));
    expect(lugar("Plus vacacional No Remunerativo")).toBeGreaterThan(lugar("Horas Extras 50% No Remunerativo"));
    expect(lugar("Horas extras en vacaciones No Remunerativo")).toBeGreaterThan(lugar("Plus vacacional No Remunerativo"));
    expect(lugar("Horas extras en vacaciones (")).toBeGreaterThan(lugar("Plus vacacional ("));

    expect(importeDeFranja("Sueldo neto $")).toBe(money(netoDelMotor(inicial, { horas_extras_50: 10, dias_vacaciones: 14 })));
    const item = screen.getByText(/^Las sumas no remunerativas de la escala generan/);
    expect(item.textContent.replace(/\s+/g, " ").trim()).toBe(
      "Las sumas no remunerativas de la escala generan antigüedad, presentismo y adicionales, y pagan obra social, sindicales y contribuciones. En este convenio también cuentan para las horas extras (su hora vale $682,50) y las vacaciones ($18.473,00): va aparte, como no remunerativo."
    );
    const vacaciones = screen.getByText(/^Vacaciones: el plus es lo fijo del mes/);
    expect(vacaciones.textContent.replace(/\s+/g, " ").trim()).toBe(
      "Vacaciones: el plus es lo fijo del mes dividido 150 por día (el día dividido 25, art. 155 LCT, menos el dividido 30 que ya está en el sueldo). Las horas extras de este mes se toman como el promedio de los últimos meses."
    );
  });

  it("el aguinaldo es la mitad de todo lo remunerativo del mes: las horas extras lo suben (2/12/2026)", async () => {
    await canarioCargado();
    fireEvent.click(screen.getByLabelText("Incluir SAC (medio aguinaldo)"));
    fireEvent.click(botonCalcular());
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    const sinHoras = filaDelTrabajador("SAC (medio aguinaldo)");
    expect(sinHoras.cells[3].textContent).toBe("$ 697.485,99");
    expect(sinHoras.cells[0].getAttribute("title")).toBe("50% de $1.394.971,99 (todo lo remunerativo del mes)");

    fireEvent.change(screen.getByLabelText("Horas Extras al 50%"), { target: { value: "10" } });
    fireEvent.click(botonCalcular());
    await waitFor(() => expect(filaDelTrabajador("Horas Extras 50% (10 hs)")).toBeTruthy());
    // La mitad de $1.394.971,99 + $104.622,90.
    expect(filaDelTrabajador("SAC (medio aguinaldo)").cells[3].textContent).toBe("$ 749.797,44");
    expect(filaDelTrabajador("SAC (medio aguinaldo)").cells[0].getAttribute("title")).toBe("50% de $1.499.594,89 (todo lo remunerativo del mes)");
  });
});

describe("la jornada completa es el máximo, y los años van enteros (el dueño, 2/12/2026)", () => {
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

  it("con más horas que la jornada completa no calcula, y lo dice corto", async () => {
    await canarioCargado();
    fireEvent.change(screen.getByLabelText(/^Horas Semanales/), { target: { value: "54" } });
    fireEvent.click(botonCalcular());
    const campo = screen.getByLabelText(/^Horas Semanales/);
    await waitFor(() => expect(campo.getAttribute("aria-invalid")).toBe("true"));
    expect(document.getElementById("carga_horaria-error").textContent).toBe("El máximo es 48 hs, la jornada completa.");
    expect(screen.queryByRole("heading", { name: "Simulación de recibo" })).toBeNull();
    // Con 48 calcula.
    fireEvent.change(campo, { target: { value: "48" } });
    fireEvent.click(botonCalcular());
    await screen.findByRole("heading", { name: "Simulación de recibo" });
  });

  it("el campo de los años no deja escribir decimales: de '4,7' queda 4, no 47", async () => {
    await canarioCargado();
    const años = screen.getByLabelText("Años de Antigüedad");
    expect(años.getAttribute("inputmode")).toBe("numeric");
    // Tecla por tecla: el 4, la coma (no se escribe) y el 7 (son los decimales: tampoco).
    fireEvent.change(años, { target: { value: "4" } });
    fireEvent.change(años, { target: { value: "4," } });
    expect(años.value).toBe("4");
    expect(screen.getByText("Van años enteros.")).toBeTruthy();
    fireEvent.change(años, { target: { value: "47" } });
    expect(años.value).toBe("4");
    // Borra y escribe de nuevo: ya se puede.
    fireEvent.change(años, { target: { value: "" } });
    fireEvent.change(años, { target: { value: "1" } });
    fireEvent.change(años, { target: { value: "12" } });
    expect(años.value).toBe("12");
    expect(screen.queryByText("Van años enteros.")).toBeNull();
    // Pegado de una, o con punto: queda la parte entera.
    fireEvent.change(años, { target: { value: "4.7" } });
    expect(años.value).toBe("4");
    // Al salir del campo deja de descartar: lo que se escriba después es otra cosa.
    fireEvent.blur(años);
    expect(screen.queryByText("Van años enteros.")).toBeNull();
    fireEvent.change(años, { target: { value: "45" } });
    expect(años.value).toBe("45");
    // Los otros campos siguen aceptando decimales.
    const horas = screen.getByLabelText("Horas Extras al 50%");
    fireEvent.change(horas, { target: { value: "7,5" } });
    expect(horas.value).toBe("7,5");
    expect(horas.getAttribute("inputmode")).toBe("decimal");
  });

  it("los decimales del nombre de un renglón van con coma, y un día es 'día'", async () => {
    await canarioCargado();
    fireEvent.change(screen.getByLabelText("Horas Extras al 50%"), { target: { value: "7,5" } });
    fireEvent.change(screen.getByLabelText("Días de vacaciones"), { target: { value: "1" } });
    fireEvent.click(botonCalcular());
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    expect(filaDelTrabajador("Horas Extras 50% (7,5 hs)")).toBeTruthy();
    expect(filaDelTrabajador("Plus vacacional (1 día)")).toBeTruthy();
    expect(filaDelTrabajador("Plus vacacional No Remunerativo (1 día)")).toBeTruthy();
  });
});

// El aguinaldo completo (el dueño, 15/12/2026): el mejor sueldo del semestre,
// los días trabajados y el recibo del aguinaldo solo, que es como se paga en
// diciembre. Todo se pregunta recién al tildar "Incluir SAC".
describe("lo que se pregunta al tildar el SAC", () => {
  const filaDelTrabajador = (empieza) =>
    Array.from(screen.getByRole("table", { name: "Haberes y descuentos del trabajador" }).querySelectorAll("tbody tr"))
      .find((tr) => tr.cells[0].textContent.startsWith(empieza));
  const filas = () =>
    Array.from(screen.getByRole("table", { name: "Haberes y descuentos del trabajador" }).querySelectorAll("tbody tr"))
      .map((tr) => tr.cells[0].textContent.trim()).filter(Boolean);
  async function canarioCargado() {
    const inicial = await cargarDatosDeCalculadora(ID);
    render(<CalculadoraConvenio convenioId={ID} inicial={inicial} pausas={SIN_PAUSA} />);
    fireEvent.change(screen.getByLabelText("Período a liquidar"), { target: { value: "2026-09" } });
    fireEvent.change(screen.getByLabelText("Categoría"), { target: { value: "Vendedor B" } });
    fireEvent.change(screen.getByLabelText("Años de Antigüedad"), { target: { value: "5" } });
    return inicial;
  }
  const delMotor = (inicial, entradas) =>
    procesarRecibo(comercio, escalas["2026-09"], { ...inicial.valores, categoria: "Vendedor B", antiguedad_años: 5, ...entradas }, gananciasSemilla, {
      periodo: "2026-09", tablaContribuciones: semilla, periodoContribuciones: "2026-07",
    });

  it("sin tildarlo, los campos no están; al tildarlo aparecen, vacíos, arriba de las vacaciones", async () => {
    await canarioCargado();
    expect(screen.queryByLabelText(/Mejor sueldo bruto del semestre/)).toBeNull();
    expect(screen.queryByLabelText(/Liquidar sólo el SAC/)).toBeNull();
    fireEvent.click(screen.getByLabelText("Incluir SAC (medio aguinaldo)"));
    const mejor = screen.getByLabelText(/Mejor sueldo bruto del semestre/);
    const mejorNR = screen.getByLabelText(/Mejor no remunerativo del semestre/);
    const dias = screen.getByLabelText(/Días trabajados en el semestre/);
    expect(mejor.value).toBe("");
    expect(mejorNR.value).toBe("");
    expect(dias.value).toBe("");
    expect(dias.getAttribute("inputmode")).toBe("numeric");
    // Septiembre es del segundo semestre: 184 días corridos.
    expect(screen.getByText("Corridos, de 184.")).toBeTruthy();
    // La misma aclaración en los dos "mejor": el sueldo y lo no remunerativo.
    expect(screen.getAllByText("Vacío: el de este mes.")).toHaveLength(2);
    expect(mejor.compareDocumentPosition(mejorNR) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(mejorNR.compareDocumentPosition(dias) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByLabelText("Liquidar sólo el SAC").checked).toBe(false);
    const vacaciones = screen.getByLabelText("Días de vacaciones");
    expect(mejor.compareDocumentPosition(vacaciones) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("con un sueldo mejor y 92 días, el recibo es el del motor y la línea dice sobre qué se calculó", async () => {
    const inicial = await canarioCargado();
    fireEvent.click(screen.getByLabelText("Incluir SAC (medio aguinaldo)"));
    fireEvent.change(screen.getByLabelText(/Mejor sueldo bruto del semestre/), { target: { value: "2.000.000" } });
    fireEvent.change(screen.getByLabelText(/Días trabajados en el semestre/), { target: { value: "92" } });
    fireEvent.click(botonCalcular());
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    await reciboAlDia();
    const sac = filaDelTrabajador("SAC (medio aguinaldo)");
    expect(sac.cells[1].textContent).toBe("50% × 92/184");
    expect(sac.cells[3].textContent).toBe("$ 500.000,00");
    const esperado = delMotor(inicial, { incluir_sac: true, sac_mejor_sueldo: 2000000, sac_dias_trabajados: 92, sac_sobre_no_remunerativo: true });
    expect(importeDeFranja("Sueldo neto $")).toBe(money(esperado.totales.neto));
    // Sobre qué se calculó lo dice el renglón: el sueldo cargado y los días.
    expect(sac.cells[2].textContent).toContain("$ 2.000.000,00");
    expect(sac.cells[2].textContent).toContain("el mejor sueldo del semestre · 92 de los 184 días del semestre");
    expect(window.location.search).toContain("sac_mejor_sueldo=2.000.000");
    expect(window.location.search).toContain("sac_dias_trabajados=92");
  });

  it("más días que los del semestre: el error va en ese campo y no hay recibo", async () => {
    await canarioCargado();
    fireEvent.click(screen.getByLabelText("Incluir SAC (medio aguinaldo)"));
    fireEvent.change(screen.getByLabelText(/Días trabajados en el semestre/), { target: { value: "200" } });
    fireEvent.click(botonCalcular());
    expect(await screen.findByText("El semestre tiene 184 días.")).toBeTruthy();
    expect(screen.getByLabelText(/Días trabajados en el semestre/).getAttribute("aria-invalid")).toBe("true");
    expect(screen.queryByRole("heading", { name: "Simulación de recibo" })).toBeNull();
  });

  it("el recibo del aguinaldo solo lleva el SAC y sus descuentos, y el neto es el del motor", async () => {
    const inicial = await canarioCargado();
    fireEvent.click(screen.getByLabelText("Incluir SAC (medio aguinaldo)"));
    fireEvent.click(screen.getByLabelText("Liquidar sólo el SAC"));
    fireEvent.click(botonCalcular());
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    await reciboAlDia();
    const conceptos = filas();
    expect(conceptos[0]).toMatch(/^SAC \(medio aguinaldo\)/);
    expect(conceptos[1]).toMatch(/^SAC No Remunerativo/);
    expect(conceptos.some((c) => /^Sueldo Básico|^Antigüedad|^Presentismo/.test(c))).toBe(false);
    const esperado = delMotor(inicial, { incluir_sac: true, solo_sac: true, sac_sobre_no_remunerativo: true });
    expect(importeDeFranja("Sueldo neto $")).toBe(money(esperado.totales.neto));
    // El sueldo sin aguinaldo más este recibo dan el sueldo con el aguinaldo adentro.
    const sueldo = delMotor(inicial, {}).totales.neto;
    const juntos = delMotor(inicial, { incluir_sac: true, sac_sobre_no_remunerativo: true }).totales.neto;
    expect(Math.abs(sueldo + esperado.totales.neto - juntos)).toBeLessThan(0.02);
    expect(screen.getByText(/Impuesto a las Ganancias:/).textContent).toMatch(/no corresponde en este recibo\.$/);
    expect(window.location.search).toContain("solo_sac=1");
    fireEvent.click(screen.getByText("Cómo se hizo esta cuenta"));
    expect(screen.getByText("Las sumas fijas del mes van con el sueldo.")).toBeTruthy();
  });

  it("Comercio declara el SAC de las sumas no remunerativas: no se pregunta", async () => {
    await canarioCargado();
    fireEvent.click(screen.getByLabelText("Incluir SAC (medio aguinaldo)"));
    fireEvent.click(botonCalcular());
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    await reciboAlDia();
    expect(filaDelTrabajador("SAC No Remunerativo")).toBeTruthy();
    expect(screen.queryByLabelText("Sumar SAC por lo no remunerativo")).toBeNull();
  });

  it("con un no remunerativo mejor que el del mes, ese aguinaldo va sobre el cargado y el recibo es el del motor", async () => {
    const inicial = await canarioCargado();
    fireEvent.click(screen.getByLabelText("Incluir SAC (medio aguinaldo)"));
    fireEvent.change(screen.getByLabelText(/Mejor no remunerativo del semestre/), { target: { value: "400.000" } });
    fireEvent.click(botonCalcular());
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    await reciboAlDia();
    const sacNR = filaDelTrabajador("SAC No Remunerativo");
    expect(sacNR.cells[2].textContent).toContain("$ 400.000,00");
    expect(sacNR.cells[2].textContent).toContain("el mejor no remunerativo del semestre");
    expect(sacNR.cells[3].textContent).toBe("$ 200.000,00");
    const esperado = delMotor(inicial, { incluir_sac: true, sac_mejor_no_remunerativo: 400000 });
    expect(esperado.metodo.baseSacNoRemunerativo).toBeLessThan(400000);
    expect(importeDeFranja("Sueldo neto $")).toBe(money(esperado.totales.neto));
    expect(window.location.search).toContain("sac_mejor_no_remunerativo=400.000");
  });

  it("con uno más bajo que el del mes, vale el del mes y el recibo lo avisa", async () => {
    const inicial = await canarioCargado();
    fireEvent.click(screen.getByLabelText("Incluir SAC (medio aguinaldo)"));
    fireEvent.change(screen.getByLabelText(/Mejor no remunerativo del semestre/), { target: { value: "1.000" } });
    fireEvent.click(botonCalcular());
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    await reciboAlDia();
    expect(screen.getByText("El mejor no remunerativo que cargaste es menor que el de este mes: se usó el de este mes.")).toBeTruthy();
    expect(importeDeFranja("Sueldo neto $")).toBe(money(delMotor(inicial, { incluir_sac: true }).totales.neto));
  });

  it("un link con el aguinaldo solo abre el formulario con todo cargado y arma ese recibo", async () => {
    const busqueda = "?periodo=2026-09&categoria=Vendedor+B&antiguedad_a%C3%B1os=5&incluir_sac=1&solo_sac=1&sac_mejor_sueldo=2000000&sac_dias_trabajados=92";
    window.history.replaceState(null, "", `/calcular/comercio-cct-130-75${busqueda}`);
    const inicial = await cargarDatosDeCalculadora(ID, busqueda);
    render(<CalculadoraConvenio convenioId={ID} inicial={inicial} pausas={SIN_PAUSA} />);
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    await reciboAlDia();
    expect(screen.getByLabelText(/Mejor sueldo bruto del semestre/).value).toBe("2000000");
    expect(screen.getByLabelText("Liquidar sólo el SAC").checked).toBe(true);
    expect(filaDelTrabajador("SAC (medio aguinaldo)").cells[3].textContent).toBe("$ 500.000,00");
    expect(filas().some((c) => /^Sueldo Básico/.test(c))).toBe(false);
  });
});

describe("al tocar 'Calcular liquidación' la página responde enseguida (21/12/2026)", () => {
  // Google midió 361 ms entre el toque y lo que se ve (INP) en los celulares
  // de quienes nos visitan; el límite es 200. La cuenta y el recibo corrían
  // adentro del toque. Ahora el navegador dibuja primero.

  it("la cuenta no se hace adentro del toque: el navegador dibuja primero y el recibo llega después", async () => {
    const inicial = await cargarDatosDeCalculadora(ID);
    render(<CalculadoraConvenio convenioId={ID} inicial={inicial} />);
    // El dibujo que sigue al toque queda en espera hasta que el test lo suelte.
    const cuadros = [];
    vi.stubGlobal("requestAnimationFrame", (f) => cuadros.push(f));
    try {
      procesarRecibo.mockClear();
      fireEvent.click(botonCalcular());
      for (let i = 0; i < 20; i++) await Promise.resolve();
      expect(cuadros.length).toBeGreaterThan(0);
      expect(procesarRecibo).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
    cuadros.forEach((f) => f(performance.now()));
    const titulo = await tituloConFoco();
    expect(procesarRecibo).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(titulo);
  });

  it("si un dato está mal, el aviso y el foco salen en el acto, como antes", async () => {
    const inicial = await cargarDatosDeCalculadora(ID);
    render(<CalculadoraConvenio convenioId={ID} inicial={inicial} />);
    const horas = screen.getByLabelText("Horas Semanales (Jornada)");
    fireEvent.change(horas, { target: { value: "-5" } });
    fireEvent.click(botonCalcular());
    expect(screen.getByText("No puede ser negativo.")).toBeTruthy();
    expect(document.activeElement).toBe(horas);
  });

  it("si aprieta el botón justo cuando iba a recalcular sola, el recibo es el que pidió: baja hasta él y le da el foco al título", async () => {
    const llamadas = [];
    Element.prototype.scrollIntoView = function () {
      llamadas.push(this);
    };
    // Una sola columna, como en el celular: ahí el botón baja hasta el recibo.
    window.matchMedia = vi.fn((q) => ({ matches: q === "not all and (min-width: 64rem)", media: q, addEventListener() {}, removeEventListener() {} }));
    try {
      // La pausa de recalcular sola es más corta que el dibujo que espera el botón:
      // si el botón no la apagara, saldría el cálculo solo, que no mueve nada.
      const inicial = await cargarDatosDeCalculadora(ID);
      render(<CalculadoraConvenio convenioId={ID} inicial={inicial} pausas={{ alEscribir: 1, alElegir: 1 }} />);
      fireEvent.click(botonCalcular());
      await screen.findByRole("heading", { name: "Simulación de recibo" });
      await vi.waitFor(() => expect(llamadas).toHaveLength(1));
      const campo = screen.getByLabelText("Años de Antigüedad");
      campo.focus();
      fireEvent.change(campo, { target: { value: "8" } });
      fireEvent.click(botonCalcular());
      await reciboAlDia();
      await vi.waitFor(() => expect(llamadas).toHaveLength(2));
      expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Simulación de recibo" }));
      expect(importeDeFranja("Sueldo neto $")).toBe(money(netoEsperado({ ...inicial.valores, antiguedad_años: 8 }, ultimoPeriodo)));
    } finally {
      delete Element.prototype.scrollIntoView;
      delete window.matchMedia;
    }
  });

  it("escribir en el formulario no vuelve a dibujar las tablas del recibo: las dibuja el recibo nuevo", async () => {
    const inicial = await cargarDatosDeCalculadora(ID);
    render(<CalculadoraConvenio convenioId={ID} inicial={inicial} pausas={{ alEscribir: 300, alElegir: 300 }} />);
    fireEvent.click(botonCalcular());
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    const antes = dibujosDelRecibo.n;
    for (const valor of ["1", "12"]) fireEvent.change(screen.getByLabelText("Años de Antigüedad"), { target: { value: valor } });
    expect(dibujosDelRecibo.n).toBe(antes);
    await reciboAlDia();
    expect(dibujosDelRecibo.n).toBeGreaterThan(antes);
  });
});

describe("el contador de visitas (lib/visitas.js)", () => {
  it("abrir la calculadora no es calcular: avisa recién con el recibo en pantalla, y de qué convenio es", async () => {
    const inicial = await cargarDatosDeCalculadora(ID);
    render(<CalculadoraConvenio convenioId={ID} inicial={inicial} />);
    fireEvent.change(screen.getByLabelText("Categoría"), { target: { value: "Vendedor B" } });
    expect(avisarCalculo).not.toHaveBeenCalled();
    fireEvent.click(botonCalcular());
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    await vi.waitFor(() => expect(avisarCalculo).toHaveBeenCalledWith(ID));
  });

  it("un link compartido también cuenta: esa persona ve un recibo sin tocar el botón", async () => {
    const inicial = await cargarDatosDeCalculadora(ID, `?${paramsDesdeEntradas(comercio, { categoria: "Vendedor B" }, "2026-09")}`);
    render(<CalculadoraConvenio convenioId={ID} inicial={inicial} />);
    await screen.findByRole("heading", { name: "Simulación de recibo" });
    await vi.waitFor(() => expect(avisarCalculo).toHaveBeenCalledWith(ID));
  });

  it("si no se pudo calcular, no cuenta", async () => {
    const inicial = await cargarDatosDeCalculadora(ID);
    render(<CalculadoraConvenio convenioId={ID} inicial={inicial} />);
    fireEvent.change(screen.getByLabelText("Horas Semanales (Jornada)"), { target: { value: "-5" } });
    fireEvent.click(botonCalcular());
    expect(await screen.findByText("No puede ser negativo.")).toBeTruthy();
    expect(avisarCalculo).not.toHaveBeenCalled();
  });
});
