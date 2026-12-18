// test/convenioForm.conceptos.test.js
// Lo que el panel aprendió a guardar el 18/12/2026, para los conceptos de
// Camioneros que faltaban: un adicional colgado de la pregunta de otra regla
// (o que no va si la persona tildó otra), lo que se paga en jornales, la
// aclaración y el pliegue de cada renglón del bloque de la calculadora, y la
// carga de las reglas desde la copia de un convenio.
//
// El Camioneros de este archivo es el que estuvo publicado hasta ese día, sin
// los conceptos nuevos (test/fixtures/antes-de-los-conceptos/): sobre él se
// prueba cada campo y lo que cambia al cargar la copia de la carpeta. El
// fixture de producción ya los trae desde que se publicaron.

import { describe, it, expect } from "vitest";
import { convenioToForm, formToConvenio, validarFormConvenio, aplicarCopiaDeReglas, cambiosDeReglas, idsDeLista, ErrorDeFormulario } from "../lib/convenioForm.js";
import camioneros from "./fixtures/antes-de-los-conceptos/camioneros-cct-40-89.convenio.json";
import comercio from "./fixtures/comercio-cct-130-75.convenio.json";
import nuevo from "../docs/acuerdos/camioneros-2026-12-conceptos/convenio.json";

const copia = (x) => JSON.parse(JSON.stringify(x));
/** El formulario de Camioneros con un cambio en una fila de una lista. */
const formCon = (listaDe, etiqueta, cambios) => {
  const form = convenioToForm(camioneros);
  const fila = form[listaDe].find((x) => x.label.startsWith(etiqueta));
  Object.assign(fila, cambios);
  return form;
};
const mensajes = (hacer) => {
  try { hacer(); } catch (e) { expect(e).toBeInstanceOf(ErrorDeFormulario); return e.errores.map((x) => x.mensaje); }
  return [];
};
const pregunta = (doc, id) => doc.inputs_requeridos.filter((i) => i.id === id);

describe("un adicional colgado de la pregunta de otra regla", () => {
  it("con el id de otra pregunta, depende de ésa y no se declara una propia", () => {
    const form = formCon("adicionales", "Adicional expresos", { dependeDe: "larga_distancia" });
    const doc = formToConvenio(form, camioneros);
    expect(doc.reglas_calculo.adicionales_remunerativos.mudanzas.depende_de).toBe("larga_distancia");
    // La casilla de mudanzas ya no es de nadie: se va. La de larga distancia sigue siendo una sola, y de los kilómetros.
    expect(pregunta(doc, "mudanzas")).toEqual([]);
    expect(pregunta(doc, "larga_distancia")).toEqual(pregunta(camioneros, "larga_distancia"));
    // Y vuelve al formulario como estaba.
    const deVuelta = convenioToForm(doc).adicionales.find((a) => a.id === "mudanzas");
    expect(deVuelta).toMatchObject({ condicional: true, dependeDe: "larga_distancia", cuando: "si", pregunta: pregunta(camioneros, "larga_distancia")[0].label });
  });

  it("puede pagarse con el no", () => {
    const doc = formToConvenio(formCon("adicionales", "Adicional expresos", { dependeDe: "larga_distancia", cuando: "no" }), camioneros);
    expect(doc.reglas_calculo.adicionales_remunerativos.mudanzas).toMatchObject({ depende_de: "larga_distancia", cuando: false });
    expect(convenioToForm(doc).adicionales.find((a) => a.id === "mudanzas").cuando).toBe("no");
    // Con el sí no se escribe `cuando`: es lo de siempre.
    expect("cuando" in formToConvenio(convenioToForm(camioneros), camioneros).reglas_calculo.adicionales_remunerativos.mudanzas).toBe(false);
  });

  it("colgado de una pregunta fija del convenio, no la duplica ni le cambia el texto", () => {
    const form = formCon("adicionales", "Adicional expresos", { dependeDe: "afiliado_sindicato", pregunta: "Otro texto" });
    const doc = formToConvenio(form, camioneros);
    expect(pregunta(doc, "afiliado_sindicato")).toEqual(pregunta(camioneros, "afiliado_sindicato"));
  });

  it("si nadie más hace esa pregunta, la declara el adicional con el texto que se escribió", () => {
    const form = formCon("adicionales", "Adicional expresos", { dependeDe: "reparto", pregunta: "¿Hace reparto?" });
    const doc = formToConvenio(form, camioneros);
    expect(pregunta(doc, "reparto")).toEqual([{ id: "reparto", tipo: "boolean", label: "¿Hace reparto?", default: false, origen: "adicional" }]);
  });

  it("no se guarda colgado de una pregunta que el convenio no hace, ni de una que no es de sí o no", () => {
    expect(mensajes(() => formToConvenio(formCon("adicionales", "Adicional expresos", { dependeDe: "no_existe", pregunta: "" }), camioneros))).toEqual([
      'Adicional "Adicional expresos, mudanzas y encomiendas (10%, ítem 5.10.4)": depende de la pregunta "no_existe", que este convenio no hace o no es de sí o no. Escribí la pregunta o corregí el identificador.',
    ]);
    expect(mensajes(() => formToConvenio(formCon("adicionales", "Adicional expresos", { dependeDe: "km_recorridos" }), camioneros))[0]).toContain('"km_recorridos", que este convenio no hace o no es de sí o no');
    expect(mensajes(() => formToConvenio(formCon("adicionales", "Adicional expresos", { dependeDe: "categoria" }), camioneros))[0]).toContain('"categoria", que este convenio no hace o no es de sí o no');
  });
});

describe("un adicional que no va si la persona tildó otra cosa", () => {
  it("la lista se escribe con comas y se guarda como ids", () => {
    expect(idsDeLista(" caudales,  residuos ;combustibles\ncaudales ")).toEqual(["caudales", "residuos", "combustibles"]);
    expect(idsDeLista("")).toEqual([]);
    const doc = formToConvenio(formCon("adicionales", "Adicional expresos", { salvoCon: "caudales, residuos" }), camioneros);
    expect(doc.reglas_calculo.adicionales_remunerativos.mudanzas.salvo_con).toEqual(["caudales", "residuos"]);
    expect(convenioToForm(doc).adicionales.find((a) => a.id === "mudanzas").salvoCon).toBe("caudales, residuos");
  });

  it("vacía, la regla no lleva el campo", () => {
    const doc = formToConvenio(formCon("adicionales", "Adicional expresos", { salvoCon: "  " }), camioneros);
    expect("salvo_con" in doc.reglas_calculo.adicionales_remunerativos.mudanzas).toBe(false);
  });

  it("tienen que ser preguntas de sí o no de este convenio, y no la misma de la que depende", () => {
    expect(mensajes(() => formToConvenio(formCon("adicionales", "Adicional expresos", { salvoCon: "no_existe" }), camioneros))).toEqual([
      'Adicional "Adicional expresos, mudanzas y encomiendas (10%, ítem 5.10.4)": dice que no va con "no_existe", que no es una pregunta de sí o no de este convenio.',
    ]);
    expect(mensajes(() => formToConvenio(formCon("adicionales", "Adicional expresos", { salvoCon: "km_recorridos" }), camioneros))[0]).toContain('no va con "km_recorridos"');
    expect(mensajes(() => formToConvenio(formCon("adicionales", "Adicional expresos", { salvoCon: "mudanzas" }), camioneros))).toEqual([
      'Adicional "Adicional expresos, mudanzas y encomiendas (10%, ítem 5.10.4)": no puede depender de "mudanzas" y a la vez no ir con ella.',
    ]);
  });
});

describe("lo que se paga en jornales", () => {
  const enJornales = (cambios = {}) => formCon("porUnidad", "Pernoctada", { valor: "", jornales: "2", ...cambios });

  it("lleva los jornales y no la clave del importe, y vuelve igual", () => {
    const doc = formToConvenio(enJornales(), camioneros);
    expect(doc.reglas_calculo.adicionales_por_unidad.pernoctada).toEqual({
      label: "Pernoctada (ítem 4.1.14)", jornales: 2, unidad: "dia", naturaleza: "no_remunerativo", con_incidencia: false, cantidad_de: "pernoctes",
    });
    expect(convenioToForm(doc).porUnidad.find((u) => u.id === "pernoctada")).toMatchObject({ jornales: 2, jornalDe: "", valor: "" });
    expect(formToConvenio(convenioToForm(doc), doc)).toEqual(doc);
  });

  it("el jornal puede ser el de otra categoría, escrita como está en la escala", () => {
    const doc = formToConvenio(enJornales({ jornales: "1,5", jornalDe: " Conductor de primera categoría " }), camioneros);
    expect(doc.reglas_calculo.adicionales_por_unidad.pernoctada).toMatchObject({ jornales: 1.5, jornal_de: "Conductor de primera categoría" });
    expect(convenioToForm(doc).porUnidad.find((u) => u.id === "pernoctada").jornalDe).toBe("Conductor de primera categoría");
    expect(mensajes(() => formToConvenio(enJornales({ jornalDe: "Chofer de primera" }), camioneros))).toEqual([
      'Adicional por unidad "Pernoctada (ítem 4.1.14)": el jornal es de "Chofer de primera", que no es una categoría de este convenio. Escribila como está en la escala.',
    ]);
    // En un convenio nuevo, sin categorías todavía, no hay con qué comparar.
    const nuevoConvenio = { ...convenioToForm(camioneros), id: "nuevo", porUnidad: enJornales({ jornalDe: "Oficial" }).porUnidad, adicionales: [] };
    expect(formToConvenio(nuevoConvenio, null).reglas_calculo.adicionales_por_unidad.pernoctada.jornal_de).toBe("Oficial");
  });

  it("o la clave o los jornales: ni las dos cosas ni ninguna", () => {
    const errores = (form) => validarFormConvenio(form).map((e) => e.mensaje);
    expect(errores(enJornales())).toEqual([]);
    expect(errores(enJornales({ valor: "pernoctada" }))).toEqual(['Adicional por unidad "Pernoctada (ítem 4.1.14)": o lleva la clave del importe en la escala o se paga en jornales, no las dos cosas. Borrá una.']);
    expect(errores(enJornales({ jornales: "" }))).toEqual(['Adicional por unidad "Pernoctada (ítem 4.1.14)": falta la clave del importe en la escala (por ejemplo "comida"), o cuántos jornales paga.']);
    for (const mal of ["0", "-1"]) {
      expect(errores(enJornales({ jornales: mal }))).toEqual(['Adicional por unidad "Pernoctada (ítem 4.1.14)": los jornales tienen que ser más que cero. Si el importe viene en la planilla, dejalos vacíos.']);
    }
    expect(errores(enJornales({ jornales: "dos" }))[0]).toContain("no se entiende el número");
    expect(errores(formCon("porUnidad", "Pernoctada", { jornalDe: "Peón" }))).toEqual([
      'Adicional por unidad "Pernoctada (ítem 4.1.14)": dice de qué categoría es el jornal y no cuántos jornales paga. Completá los jornales o borrá la categoría.',
    ]);
  });
});

describe("la aclaración y el pliegue de las preguntas del bloque", () => {
  it("van con la pregunta de la cantidad y con la de la casilla", () => {
    const form = formCon("porUnidad", "Pernoctada", {
      ayudaCantidad: " Por noche fuera de su residencia. ", plegadaCantidad: true,
      condicional: true, dependeDe: "bitrenes", pregunta: "Adicional bitrenes", preguntaPorDefecto: false, ayudaPregunta: "Conductor de primera a cargo de un bitren.", plegadaPregunta: true,
    });
    const doc = formToConvenio(form, camioneros);
    expect(pregunta(doc, "pernoctes")).toEqual([{ ...pregunta(camioneros, "pernoctes")[0], ayuda: "Por noche fuera de su residencia.", plegada: true }]);
    expect(pregunta(doc, "bitrenes")).toEqual([{ id: "bitrenes", tipo: "boolean", label: "Adicional bitrenes", default: false, origen: "por_unidad", ayuda: "Conductor de primera a cargo de un bitren.", plegada: true }]);
    const fila = convenioToForm(doc).porUnidad.find((u) => u.id === "pernoctada");
    expect(fila).toMatchObject({ ayudaCantidad: "Por noche fuera de su residencia.", plegadaCantidad: true, ayudaPregunta: "Conductor de primera a cargo de un bitren.", plegadaPregunta: true });
    expect(formToConvenio(convenioToForm(doc), doc)).toEqual(doc);
  });

  it("vacías, la pregunta queda sin esos campos", () => {
    const doc = formToConvenio(formCon("porUnidad", "Pernoctada", { ayudaCantidad: "   ", plegadaCantidad: false }), camioneros);
    expect(pregunta(doc, "pernoctes")).toEqual(pregunta(camioneros, "pernoctes"));
  });

  it("una pregunta compartida lleva el texto del primero de la lista", () => {
    // La comida va antes que el viático especial (por nombre): los días trabajados son de los dos.
    const form = convenioToForm(camioneros);
    form.porUnidad.find((u) => u.id === "comida").ayudaCantidad = "Por día efectivamente trabajado.";
    form.porUnidad.find((u) => u.id === "viatico_especial").ayudaCantidad = "Otra cosa";
    expect(pregunta(formToConvenio(form, camioneros), "dias_trabajados")[0].ayuda).toBe("Por día efectivamente trabajado.");
  });

  it("guardar Camioneros sin tocar nada no les agrega nada a sus preguntas", () => {
    expect(formToConvenio(convenioToForm(camioneros), camioneros).inputs_requeridos).toEqual(camioneros.inputs_requeridos);
  });
});

describe("cargar las reglas desde la copia de un convenio", () => {
  it("toma de la copia las reglas y las preguntas que nacen de ellas, con su orden", () => {
    const { original, form } = aplicarCopiaDeReglas(camioneros, nuevo);
    expect(original.reglas_calculo).toEqual(nuevo.reglas_calculo);
    expect(original.inputs_requeridos.map((i) => i.id)).toEqual(nuevo.inputs_requeridos.map((i) => i.id));
    expect(form.porUnidad.map((u) => u.id)).toContain("control_descarga");
    // Y no toca lo que se le pasa.
    expect(camioneros.reglas_calculo.adicionales_por_unidad.control_descarga).toBeUndefined();
    original.reglas_calculo.adicionales_por_unidad.control_descarga.jornales = 9;
    expect(nuevo.reglas_calculo.adicionales_por_unidad.control_descarga.jornales).toBe(1);
  });

  it("todo lo demás queda como está cargado: el nombre, el último período y las categorías", () => {
    // Una copia vieja: de cuando había 42 categorías y la última escala era la de octubre.
    const vieja = copia(nuevo);
    vieja.nombre = "Camioneros (copia)";
    vieja.ultimo_periodo = "2026-10";
    vieja.ultimo_periodo_nombre = "Octubre 2026";
    vieja.inputs_requeridos.find((i) => i.id === "categoria").opciones.pop();
    vieja.inputs_requeridos.find((i) => i.id === "carga_horaria").label = "Horas";
    const { original } = aplicarCopiaDeReglas(camioneros, vieja);
    expect(original.nombre).toBe(camioneros.nombre);
    expect(original.ultimo_periodo).toBe(camioneros.ultimo_periodo);
    expect(pregunta(original, "categoria")).toEqual(pregunta(camioneros, "categoria"));
    expect(pregunta(original, "categoria")[0].opciones).toHaveLength(43);
    expect(pregunta(original, "carga_horaria")).toEqual(pregunta(camioneros, "carga_horaria"));
  });

  it("una pregunta fija que la copia no trae se queda; una que el convenio no tiene, entra", () => {
    const sinAfiliacion = copia(nuevo);
    sinAfiliacion.inputs_requeridos = sinAfiliacion.inputs_requeridos.filter((i) => i.id !== "afiliado_sindicato");
    sinAfiliacion.inputs_requeridos.push({ id: "zona", tipo: "select", label: "Zona", default: "General", opciones: ["General"] });
    const { original } = aplicarCopiaDeReglas(camioneros, sinAfiliacion);
    expect(pregunta(original, "afiliado_sindicato")).toEqual(pregunta(camioneros, "afiliado_sindicato"));
    expect(pregunta(original, "zona")).toHaveLength(1);
    expect(new Set(original.inputs_requeridos.map((i) => i.id)).size).toBe(original.inputs_requeridos.length);
  });

  it("no acepta la copia de otro convenio, ni un archivo que no es una copia", () => {
    expect(() => aplicarCopiaDeReglas(camioneros, comercio)).toThrow('La copia es de "comercio-cct-130-75" y estás editando "camioneros-cct-40-89".');
    expect(() => aplicarCopiaDeReglas(camioneros, { reglas_calculo: {}, inputs_requeridos: [] })).toThrow('La copia es de "otro convenio"');
    for (const mal of [null, [], "texto", 7]) expect(() => aplicarCopiaDeReglas(camioneros, mal)).toThrow("El archivo no es la copia de un convenio.");
    for (const mal of [{ id: camioneros.id }, { id: camioneros.id, reglas_calculo: {} }, { id: camioneros.id, reglas_calculo: [], inputs_requeridos: [] }, { id: camioneros.id, inputs_requeridos: [] }]) {
      expect(() => aplicarCopiaDeReglas(camioneros, mal)).toThrow("El archivo no trae las reglas y las preguntas de un convenio.");
    }
    expect(() => aplicarCopiaDeReglas(null, nuevo)).toThrow("Abrí primero el convenio");
  });
});

describe("lo que cambia al cargar una copia, dicho en renglones", () => {
  it("la de Camioneros: qué reglas y preguntas aparecen y cuáles cambian", () => {
    const { original, form } = aplicarCopiaDeReglas(camioneros, nuevo);
    const cambios = cambiosDeReglas(camioneros, formToConvenio(form, original));
    expect(cambios).toEqual([
      "Adicionales, nuevos (2): Adicional expresos y mudanzas, reparto o cámaras de frío (18%, ítems 5.10.4 y 5.10.5); Adicional por profesionalidad, larga distancia (10%).",
      "Adicionales, cambian (1): Adicional expresos, mudanzas y encomiendas (10%, ítem 5.10.4) → Adicional expresos, mudanzas y encomiendas (16%, ítem 5.10.4).",
      "Por día, km, viaje, vez o mes, nuevos (9): Adicional bitrenes; Calentamiento de asfalto (ítem 5.5.2); Control de descarga o reparto (ítem 4.2.6); Cruce de frontera (ítem 4.2.17); Limpieza de pozos, depósitos o tanques (ítem 6.2.1); Permanencia fuera de residencia, remuneración (ítem 4.2.5 b); Permanencia fuera de residencia, viáticos (ítem 4.2.5 a); Transporte de automóviles (ítem 4.2.9); Viático por servicio eventual de larga distancia (ítem 5.1.15).",
      "Por día, km, viaje, vez o mes, cambian (1): Pernoctada (ítem 4.1.14).",
      "Preguntas nuevas (9): ¿Chofer de reparto o cámaras de frío, en expresos y mudanzas? (+18%); Permanencia fuera de residencia; Control de descarga o reparto; Cruce de frontera; Transporte de automóviles; Calentamiento de asfalto; Limpieza de pozos, depósitos o tanques; Servicio eventual de larga distancia; Adicional bitrenes.",
      "Preguntas que cambian (5): ¿Expresos, mudanzas o encomiendas? (+10%) → ¿Expresos, mudanzas o encomiendas? (+16%); ¿Es chofer de larga distancia (más de 100 km)? Cobra por kilómetro y no cobra comida ni viático especial. → Chofer de larga distancia; Días efectivamente trabajados en el mes → Comida y viático especial; Noches que pernoctó fuera de su residencia → Pernoctada; Kilómetros recorridos en el mes (larga distancia) → Kilómetros recorridos.",
      "Cambia el orden de las preguntas.",
    ]);
  });

  it("sin cambios no dice nada; lo que se va y las reglas sueltas, también se dicen", () => {
    expect(cambiosDeReglas(camioneros, camioneros)).toEqual([]);
    expect(cambiosDeReglas(camioneros, formToConvenio(convenioToForm(camioneros), camioneros))).toEqual([]);
    const otro = copia(camioneros);
    delete otro.reglas_calculo.adicionales_remunerativos.caudales;
    otro.inputs_requeridos = otro.inputs_requeridos.filter((i) => i.id !== "caudales");
    otro.reglas_calculo.antiguedad.porcentaje_por_año = 0.02;
    otro.reglas_calculo.jornada.divisor_dias_mensuales = 25;
    // Las opciones de la categoría las administra "Escalas paritarias": no son un cambio de reglas.
    otro.inputs_requeridos.find((i) => i.id === "categoria").opciones.push("Otra");
    expect(cambiosDeReglas(camioneros, otro)).toEqual([
      "Adicionales, se van (1): Adicional transporte de caudales (20%, ítem 5.1.13).",
      "Cambia la antigüedad, la jornada.",
      "Preguntas que se van (1): ¿Personal de unidades blindadas / caudales? (+20%).",
    ]);
  });
});
