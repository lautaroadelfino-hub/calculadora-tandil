// lib/convenioForm.js
// Conversión entre el documento de convenio (Firestore) y el estado del
// formulario del panel admin. Diseñada para ser LOSSLESS en todo lo que el
// motor de liquidación lee: preserva cualquier regla no manejada por el form
// (p. ej. adicionales_remunerativos) y reconstruye reglas_calculo idéntico.

import { parsearNumero } from "./numeros.js";
import { POR_DEFECTO, RUBROS_DEL_COSTO_LABORAL, CANTIDADES_UNIVERSALES, reglasEnOrden } from "./vocabularioConvenios.js";
import { slug as slugDe } from "./texto.js";

export const BASES = [
  { value: "remunerativo", label: "Remunerativo (bruto)" },
  { value: "remunerativo_habitual", label: "Remunerativo habitual (sólo lo fijo del mes: sin horas extras, feriados, SAC, vacaciones ni lo que se paga por km, día o viaje)" },
  { value: "remunerativo_mas_no_remunerativo", label: "Remunerativo + No remunerativo" },
  { value: "no_remunerativo", label: "No remunerativo" },
];

/** Las bases de una contribución patronal: las mismas palabras, sin "sólo no remunerativo". */
export const BASES_PATRONALES = [
  ...BASES.filter((b) => ["remunerativo", "remunerativo_mas_no_remunerativo"].includes(b.value)),
  { value: "basico", label: "Sólo el sueldo básico (Camioneros: aportes patronales del CCT 40/89)" },
];

/** Sobre qué se calcula la antigüedad. */
export const BASES_ANTIGUEDAD = [
  { value: "basico", label: "Sobre el básico" },
  { value: "basico_mas_adicionales", label: "Sobre básico + adicionales remunerativos (Camioneros, ítem 6.1.5)" },
];

/** Las unidades de los adicionales por unidad. */
export const UNIDADES_POR_UNIDAD = [
  { value: "dia", label: "Por día trabajado" },
  { value: "km", label: "Por kilómetro" },
  { value: "viaje", label: "Por viaje" },
  { value: "vez", label: "Por vez (cada cruce de frontera, cada pozo)" },
  { value: "mes", label: "Por mes (importe fijo)" },
];

export const NATURALEZAS = [
  { value: "no_remunerativo", label: "No remunerativo" },
  { value: "remunerativo", label: "Remunerativo" },
];

export const CONDICIONES = [
  { value: "siempre", label: "Siempre" },
  { value: "solo_afiliado", label: "Solo si está afiliado" },
  { value: "solo_no_afiliado", label: "Solo si NO está afiliado" },
];

// Inputs estándar para un convenio nuevo. La categoría (y la zona) las
// administra automáticamente la pestaña "Escalas paritarias".
export const INPUTS_ESTANDAR = [
  { id: "categoria", tipo: "select", label: "Categoría", default: "", opciones: [] },
  { id: "carga_horaria", tipo: "number", label: "Horas Semanales (Jornada)", default: 48 },
  { id: "antiguedad_años", tipo: "number", label: "Años de Antigüedad", default: 0 },
  { id: "horas_extras_50", tipo: "number", label: "Horas Extras al 50%", default: 0 },
  { id: "horas_extras_100", tipo: "number", label: "Horas Extras al 100%", default: 0 },
  { id: "afiliado_sindicato", tipo: "boolean", label: "Afiliado al Sindicato", default: false },
];

const round = (n) => Math.round(n * 1e6) / 1e6;

/** El id de la pregunta del presentismo cuando el convenio todavía no tiene una. */
export const PREGUNTA_DEL_PRESENTISMO = "cobra_presentismo";

// Un porcentaje escrito como fracción: "1/12". El presentismo de Comercio es
// "la doceava parte" (art. 40 del CCT 130/75), y 8,333% no es lo mismo: en un
// básico de un millón son cuatro pesos por mes (auditoría del 2/12/2026).
const COMO_FRACCION = /^\s*(\d+)\s*\/\s*(\d+)\s*$/;

/**
 * Lee un porcentaje del formulario, que puede venir como porcentaje ("8,333")
 * o como fracción ("1/12"). Devuelve la fracción de 1 (0,0833…), sin redondear
 * la que se escribió como fracción.
 * @returns {{ok: boolean, valor: number|null, motivo: string|null}} valor null = vacío.
 */
export function leerPorcentajeOFraccion(texto) {
  const partes = COMO_FRACCION.exec(String(texto ?? ""));
  if (partes) {
    const arriba = Number(partes[1]);
    const abajo = Number(partes[2]);
    if (!(abajo > 0)) return { ok: false, valor: null, motivo: "la fracción divide por cero" };
    return { ok: true, valor: arriba / abajo, motivo: null };
  }
  const r = parsearNumero(texto);
  if (!r.ok) return { ok: false, valor: null, motivo: r.motivo };
  return { ok: true, valor: r.valor === null ? null : round(r.valor / 100), motivo: null };
}

/** Cómo se muestra en el formulario un porcentaje guardado: "1/12" si es una fracción que el porcentaje redondeado no alcanza a decir. */
export function porcentajeParaElFormulario(fraccion) {
  if (fraccion === undefined || fraccion === null) return "";
  const comoPorcentaje = round(fraccion * 100);
  if (Math.abs(comoPorcentaje / 100 - fraccion) < 1e-12) return comoPorcentaje;
  for (let abajo = 2; abajo <= 366; abajo++) {
    if (Math.abs(1 / abajo - fraccion) < 1e-12) return `1/${abajo}`;
  }
  return comoPorcentaje;
}

// El id de una retención o adicional sale de su nombre. La función vive en
// lib/texto.js porque la tabla de contribuciones la necesita igual.
const slug = (s) => slugDe(s, "retencion");

/** Las preguntas que el panel escribe solo, a partir de las reglas: se regeneran en cada guardado. */
export const ORIGENES_REGENERABLES = ["adicional", "por_unidad", "presentismo"];

/** "caudales, combustibles" -> ["caudales", "combustibles"]: los ids de una lista escrita a mano. */
export const idsDeLista = (texto) => [...new Set(String(texto ?? "").split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean))];

const sinCargar = (v) => v === "" || v === null || v === undefined;

/** ¿La cantidad de este adicional por unidad sale de un campo que la calculadora pregunta siempre? */
export const esCantidadUniversal = (id) => CANTIDADES_UNIVERSALES.includes(String(id || "").trim());

/** Documento de Firestore -> estado del formulario. */
export function convenioToForm(doc = {}) {
  const r = doc.reglas_calculo || {};
  return {
    id: doc.id || "",
    nombre: doc.nombre || "",
    cct: doc.cct || "",
    activo: doc.activo !== false,
    // Antes el sector se deducía buscando palabras dentro del id del convenio,
    // y fallaba en silencio: el id gastronómico es "gastronomicos-cct-389-04",
    // que no contiene ninguna de las palabras que se buscaban.
    sector: doc.sector || "privado",
    // Por defecto sí, que es lo que el motor venía haciendo.
    nrGeneraAdicionales: r.no_remunerativo_genera_adicionales !== false,
    // El SAC de las sumas no remunerativas (2/12/2026). Por defecto no.
    nrGeneraSac: r.no_remunerativo_genera_sac === true,
    // Y sus horas extras y sus vacaciones (2/12/2026). Por defecto no.
    nrGeneraHorasExtras: r.no_remunerativo_genera_horas_extras === true,
    nrGeneraVacaciones: r.no_remunerativo_genera_vacaciones === true,
    // La jornada completa del convenio. Vacío = se usan los valores más
    // comunes (48 horas y divisor 200), que es lo que el motor hacía siempre
    // cuando estaban clavados adentro del código.
    jornadaHoras: r.jornada?.horas_semanales_completas ?? "",
    jornadaDivisor: r.jornada?.divisor_horas_mensuales ?? "",
    // El divisor del día, para los feriados (1/12/2026). Vacío = el de
    // ley, 25 (arts. 169 y 155 inc. a LCT). Camioneros declara 24.
    jornadaDivisorDias: r.jornada?.divisor_dias_mensuales ?? "",
    antiguedadModo: r.antiguedad?.modo === "tramos" ? "tramos" : "lineal",
    antiguedadBase: r.antiguedad?.aplica_sobre || "basico",
    antiguedadPct: r.antiguedad?.porcentaje_por_año != null ? round(r.antiguedad.porcentaje_por_año * 100) : "",
    antiguedadTramos: (r.antiguedad?.tramos || []).map((t) => ({
      desdeAños: t.desde_años ?? "",
      porcentajePct: t.porcentaje != null ? round(t.porcentaje * 100) : "",
    })),
    // Lo que la calculadora dice abajo de los años (3/12/2026). Camioneros
    // cuenta como un año más de seis meses (ítem 6.1.5), y el campo va en
    // años enteros: si no se lo dice, quien tiene 4 años y 7 meses pone 4.
    antiguedadAclaracion: (doc.inputs_requeridos || []).find((i) => i.id === "antiguedad_años")?.ayuda || "",
    presentismoPct: porcentajeParaElFormulario(r.presentismo?.porcentaje),
    presentismoBase: r.presentismo?.aplica_sobre || "basico_mas_antiguedad",
    // El presentismo colgado de una pregunta (2/12/2026): en Comercio se
    // pierde con más de una falta, y antes el recibo lo pagaba siempre.
    presentismoCondicional: Boolean(r.presentismo?.depende_de),
    presentismoDependeDe: r.presentismo?.depende_de || "",
    presentismoPregunta: (doc.inputs_requeridos || []).find((i) => i.id === r.presentismo?.depende_de)?.label || "",
    presentismoPreguntaPorDefecto: (doc.inputs_requeridos || []).find((i) => i.id === r.presentismo?.depende_de)?.default !== false,
    // Los adicionales remunerativos son lo que hace funcionar a gastronómicos
    // (complemento de servicio, asistencia perfecta). Hasta ahora el formulario
    // ni los leía: se preservaban de casualidad y un convenio NUEVO no podía
    // tenerlos sin entrar a la consola de Firebase.
    adicionales: reglasEnOrden(r.adicionales_remunerativos).map(([id, ad]) => {
      // Un adicional puede colgarse de una pregunta que se le hace a la
      // persona, en vez de aplicarse siempre. La pregunta vive en
      // inputs_requeridos como cualquier otra.
      const pregunta = (doc.inputs_requeridos || []).find((i) => i.id === ad.depende_de);
      return {
        id,
        label: ad.label || id,
        valorPct: ad.porcentaje != null ? round(ad.porcentaje * 100) : "",
        base: ad.aplica_sobre || "basico",
        condicional: Boolean(ad.depende_de),
        // De qué pregunta depende (18/12/2026). Vacío = de la suya, la que
        // lleva su clave. Con otro id se cuelga de la pregunta de otra regla:
        // el 10 % de profesionalidad de Camioneros va con la casilla de larga
        // distancia, que es de los kilómetros.
        dependeDe: ad.depende_de && ad.depende_de !== id ? ad.depende_de : "",
        cuando: ad.cuando === false ? "no" : "si",
        pregunta: pregunta?.label || "",
        preguntaPorDefecto: pregunta ? pregunta.default !== false : true,
        // Con qué respuestas no va (`salvo_con`): ids de preguntas de sí/no.
        salvoCon: Array.isArray(ad.salvo_con) ? ad.salvo_con.join(", ") : "",
      };
    }),
    // Los adicionales por unidad (comida por día, kilómetros): el importe está en
    // la escala del período; acá va la regla y la pregunta que pide la cantidad.
    porUnidad: reglasEnOrden(r.adicionales_por_unidad).map(([id, u]) => {
      const pregunta = (doc.inputs_requeridos || []).find((i) => i.id === u.cantidad_de);
      // Y puede colgarse de una pregunta sí/no: la comida sólo si NO es de
      // larga distancia, los kilómetros sólo si lo es. Varios adicionales
      // pueden compartir la misma pregunta.
      const condicion = (doc.inputs_requeridos || []).find((i) => i.id === u.depende_de);
      return {
        id,
        label: u.label || id,
        valor: u.valor || "",
        // En jornales (18/12/2026): el importe sale del básico, no de la planilla.
        jornales: u.jornales ?? "",
        // De qué categoría es el jornal. Vacío = de la categoría de la persona.
        jornalDe: u.jornal_de || "",
        unidad: u.unidad || "dia",
        naturaleza: u.naturaleza || "no_remunerativo",
        conIncidencia: u.con_incidencia === true,
        cantidadDe: u.cantidad_de || "",
        preguntaCantidad: pregunta?.label || "",
        cantidadPorDefecto: pregunta?.default ?? 0,
        // La aclaración que la calculadora pone abajo del nombre, y si el
        // renglón va en "Otros conceptos" (18/12/2026). Son de la pregunta.
        ayudaCantidad: pregunta?.ayuda || "",
        plegadaCantidad: pregunta?.plegada === true,
        condicional: Boolean(u.depende_de),
        dependeDe: u.depende_de || "",
        pregunta: condicion?.label || "",
        preguntaPorDefecto: condicion ? condicion.default !== false : true,
        ayudaPregunta: condicion?.ayuda || "",
        plegadaPregunta: condicion?.plegada === true,
        cuando: u.cuando === false ? "no" : "si",
      };
    }),
    retenciones: reglasEnOrden(r.retenciones_sindicales).map(([id, ret]) => ({
      id,
      label: ret.label || id,
      tipoValor: ret.valor_fijo != null ? "fijo" : "porcentaje",
      valor: ret.valor_fijo != null ? ret.valor_fijo : round((ret.porcentaje ?? 0) * 100),
      base: ret.base || "remunerativo",
      condicion: ret.condicion || "siempre",
      // El id "obra_social_extra" era una clave mágica que el motor salteaba.
      // Ahora es un campo visible, para que no dependa de cómo se llame.
      reemplazaObraSocial: ret.reemplaza_obra_social === true || id === "obra_social_extra",
      rubro: ret.rubro || "sindical",
    })),
    // Del lado del empleador: la ART típica de la actividad y lo que el CCT le
    // manda pagar. Van a la sección del costo laboral del recibo.
    artAlicuotaTipicaPct: r.art?.alicuota_tipica != null ? round(r.art.alicuota_tipica * 100) : "",
    contribuciones: reglasEnOrden(r.contribuciones_convenio).map(([id, c]) => ({
      id,
      label: c.label || id,
      tipoValor: c.valor_fijo != null ? "fijo" : "porcentaje",
      valor: c.valor_fijo != null ? c.valor_fijo : round((c.porcentaje ?? 0) * 100),
      base: c.base || "remunerativo",
      rubro: c.rubro || "",
    })),
  };
}

/**
 * Revisa el formulario ANTES de convertirlo en documento.
 *
 * POR QUÉ: antes, un valor ilegible se convertía en 0 y seguía de largo. Y
 * como más abajo la regla sólo se escribe si el número es distinto de cero,
 * escribir "8,333%" con el signo de porcentaje BORRABA la regla de
 * presentismo del convenio: todos los recibos de ese gremio perdían 8,3% de
 * haberes sin un solo mensaje de error. Ahora eso se frena acá.
 *
 * @returns {Array<{campo: string, mensaje: string}>} vacío si está todo bien.
 */
export function validarFormConvenio(form = {}) {
  const errores = [];

  if (!String(form.id || "").trim()) {
    errores.push({ campo: "id", mensaje: "Falta el identificador del convenio." });
  }
  if (!String(form.nombre || "").trim()) {
    errores.push({ campo: "nombre", mensaje: "Falta el nombre del convenio." });
  }

  const revisarNumero = (campo, etiqueta, valor) => {
    const r = parsearNumero(valor);
    if (!r.ok) {
      errores.push({ campo, mensaje: `${etiqueta}: no se entiende el número (${r.motivo}).` });
      return null;
    }
    return r.valor;
  };

  const antiguedad = revisarNumero("antiguedadPct", "Antigüedad", form.antiguedadPct);
  if (antiguedad !== null && (antiguedad < 0 || antiguedad > 100)) {
    errores.push({ campo: "antiguedadPct", mensaje: "Antigüedad: el porcentaje tiene que estar entre 0 y 100." });
  }

  // El presentismo acepta también una fracción ("1/12"): se revisa aparte.
  const presentismo = leerPorcentajeOFraccion(form.presentismoPct);
  if (!presentismo.ok) {
    errores.push({ campo: "presentismoPct", mensaje: `Presentismo: no se entiende el número (${presentismo.motivo}).` });
  } else if (presentismo.valor !== null && (presentismo.valor < 0 || presentismo.valor > 1)) {
    errores.push({ campo: "presentismoPct", mensaje: "Presentismo: el porcentaje tiene que estar entre 0 y 100." });
  }
  if (form.presentismoCondicional && presentismo.ok && presentismo.valor && !String(form.presentismoPregunta || "").trim()) {
    errores.push({
      campo: "presentismoPregunta",
      mensaje: "Presentismo: si se puede perder, escribí la pregunta que se le va a hacer a la persona.",
    });
  }

  const jornadaHoras = revisarNumero("jornadaHoras", "Jornada completa", form.jornadaHoras);
  if (jornadaHoras !== null && (jornadaHoras <= 0 || jornadaHoras > 84)) {
    errores.push({
      campo: "jornadaHoras",
      mensaje: "Jornada completa: tienen que ser horas semanales entre 1 y 84.",
    });
  }

  const jornadaDivisor = revisarNumero("jornadaDivisor", "Divisor de horas", form.jornadaDivisor);
  if (jornadaDivisor !== null && (jornadaDivisor <= 0 || jornadaDivisor > 400)) {
    errores.push({
      campo: "jornadaDivisor",
      mensaje: "Divisor de horas mensuales: tiene que estar entre 1 y 400. Lo más común es 200.",
    });
  }

  const jornadaDivisorDias = revisarNumero("jornadaDivisorDias", "Divisor de días", form.jornadaDivisorDias);
  if (jornadaDivisorDias !== null && (jornadaDivisorDias <= 0 || jornadaDivisorDias > 31)) {
    errores.push({
      campo: "jornadaDivisorDias",
      mensaje: "Divisor de días (feriados): tiene que estar entre 1 y 31. El de ley es 25.",
    });
  }

  if (form.antiguedadModo === "tramos") {
    const tramos = form.antiguedadTramos || [];
    if (tramos.length === 0) {
      errores.push({
        campo: "antiguedadTramos",
        mensaje: "Antigüedad por tramos: agregá al menos un tramo, o cambiá a porcentaje por año.",
      });
    }
    const desdes = [];
    tramos.forEach((t, i) => {
      const desde = revisarNumero(`antiguedadTramos[${i}].desdeAños`, `Tramo #${i + 1} (desde)`, t.desdeAños);
      const pct = revisarNumero(`antiguedadTramos[${i}].porcentajePct`, `Tramo #${i + 1} (porcentaje)`, t.porcentajePct);
      if (desde === null || pct === null) return;
      if (desde < 0) {
        errores.push({ campo: `antiguedadTramos[${i}].desdeAños`, mensaje: `Tramo #${i + 1}: los años no pueden ser negativos.` });
      }
      if (pct < 0 || pct > 100) {
        errores.push({ campo: `antiguedadTramos[${i}].porcentajePct`, mensaje: `Tramo #${i + 1}: el porcentaje tiene que estar entre 0 y 100.` });
      }
      if (desdes.includes(desde)) {
        errores.push({ campo: `antiguedadTramos[${i}].desdeAños`, mensaje: `Hay dos tramos que empiezan a los ${desde} años. Dejá uno solo.` });
      }
      desdes.push(desde);
    });
  }

  (form.adicionales || []).forEach((ad, i) => {
    const etiqueta = ad.label ? `Adicional "${ad.label}"` : `Adicional #${i + 1}`;
    if (!String(ad.label || "").trim()) {
      errores.push({ campo: `adicionales[${i}].label`, mensaje: `${etiqueta}: falta el nombre.` });
    }
    // Colgado de la pregunta de otra regla no hace falta escribirla: ya está
    // (y si no está, se avisa al armar el documento).
    if (ad.condicional && !String(ad.dependeDe || "").trim() && !String(ad.pregunta || "").trim()) {
      errores.push({
        campo: `adicionales[${i}].pregunta`,
        mensaje: `${etiqueta}: si sólo corresponde a veces, escribí la pregunta que se le va a hacer a la persona.`,
      });
    }
    const v = revisarNumero(`adicionales[${i}].valorPct`, etiqueta, ad.valorPct);
    // Un adicional sin porcentaje antes se descartaba en silencio al guardar,
    // con el cartel "¡Cambios guardados!" (auditoría del 23/9/2026). Ahora frena.
    if (v === null || v === 0) {
      if (v === 0 || String(ad.valorPct ?? "").trim() === "") {
        errores.push({ campo: `adicionales[${i}].valorPct`, mensaje: `${etiqueta}: falta el porcentaje. Si el adicional no corresponde, borrá la fila.` });
      }
      return;
    }
    if (v < 0 || v > 100) {
      errores.push({ campo: `adicionales[${i}].valorPct`, mensaje: `${etiqueta}: el porcentaje tiene que estar entre 0 y 100.` });
    }
  });

  if (form.antiguedadBase && !BASES_ANTIGUEDAD.some((b) => b.value === form.antiguedadBase)) {
    errores.push({ campo: "antiguedadBase", mensaje: `Antigüedad: la base "${form.antiguedadBase}" no es una de las conocidas.` });
  }

  (form.porUnidad || []).forEach((u, i) => {
    const etiqueta = u.label ? `Adicional por unidad "${u.label}"` : `Adicional por unidad #${i + 1}`;
    if (!String(u.label || "").trim()) errores.push({ campo: `porUnidad[${i}].label`, mensaje: `${etiqueta}: falta el nombre.` });
    // O el importe está en la planilla (con su clave) o son jornales: una de las dos.
    const conClave = Boolean(String(u.valor || "").trim());
    if (sinCargar(u.jornales)) {
      if (!conClave) errores.push({ campo: `porUnidad[${i}].valor`, mensaje: `${etiqueta}: falta la clave del importe en la escala (por ejemplo "comida"), o cuántos jornales paga.` });
      if (String(u.jornalDe || "").trim()) errores.push({ campo: `porUnidad[${i}].jornalDe`, mensaje: `${etiqueta}: dice de qué categoría es el jornal y no cuántos jornales paga. Completá los jornales o borrá la categoría.` });
    } else {
      const jornales = revisarNumero(`porUnidad[${i}].jornales`, `${etiqueta} (jornales)`, u.jornales);
      if (jornales !== null && !(jornales > 0)) errores.push({ campo: `porUnidad[${i}].jornales`, mensaje: `${etiqueta}: los jornales tienen que ser más que cero. Si el importe viene en la planilla, dejalos vacíos.` });
      if (conClave) errores.push({ campo: `porUnidad[${i}].valor`, mensaje: `${etiqueta}: o lleva la clave del importe en la escala o se paga en jornales, no las dos cosas. Borrá una.` });
    }
    if (!UNIDADES_POR_UNIDAD.some((x) => x.value === u.unidad)) errores.push({ campo: `porUnidad[${i}].unidad`, mensaje: `${etiqueta}: elegí la unidad.` });
    if (!NATURALEZAS.some((x) => x.value === u.naturaleza)) errores.push({ campo: `porUnidad[${i}].naturaleza`, mensaje: `${etiqueta}: elegí si es remunerativo o no.` });
    // Con una cantidad que la calculadora pregunta siempre (los días de
    // vacaciones) no hay pregunta que escribir ni cantidad por defecto.
    if (u.unidad !== "mes" && !esCantidadUniversal(u.cantidadDe)) {
      if (!String(u.cantidadDe || "").trim()) errores.push({ campo: `porUnidad[${i}].cantidadDe`, mensaje: `${etiqueta}: falta el identificador de la pregunta de la cantidad (por ejemplo "dias_trabajados").` });
      if (!String(u.preguntaCantidad || "").trim()) errores.push({ campo: `porUnidad[${i}].preguntaCantidad`, mensaje: `${etiqueta}: escribí la pregunta que pide la cantidad.` });
      const d = revisarNumero(`porUnidad[${i}].cantidadPorDefecto`, `${etiqueta} (cantidad por defecto)`, u.cantidadPorDefecto);
      if (d !== null && d < 0) errores.push({ campo: `porUnidad[${i}].cantidadPorDefecto`, mensaje: `${etiqueta}: la cantidad por defecto no puede ser negativa.` });
    }
    if (u.condicional) {
      if (!String(u.dependeDe || "").trim()) errores.push({ campo: `porUnidad[${i}].dependeDe`, mensaje: `${etiqueta}: falta el identificador de la pregunta sí/no (por ejemplo "larga_distancia").` });
      if (!String(u.pregunta || "").trim()) errores.push({ campo: `porUnidad[${i}].pregunta`, mensaje: `${etiqueta}: escribí la pregunta sí/no de la que depende.` });
    }
  });

  (form.retenciones || []).forEach((ret, i) => {
    const etiqueta = ret.label ? `Retención "${ret.label}"` : `Retención #${i + 1}`;
    const campo = `retenciones[${i}].valor`;
    if (!String(ret.label || "").trim()) {
      errores.push({ campo: `retenciones[${i}].label`, mensaje: `${etiqueta}: falta el nombre.` });
    }
    const v = revisarNumero(campo, etiqueta, ret.valor);
    if (v === null) return;
    if (v < 0) {
      errores.push({ campo, mensaje: `${etiqueta}: no puede ser negativa.` });
    }
    if (ret.tipoValor !== "fijo" && v > 100) {
      errores.push({ campo, mensaje: `${etiqueta}: un porcentaje no puede ser mayor a 100. Si querés un monto fijo en pesos, cambiá el tipo.` });
    }
  });

  const sinCargarArt = form.artAlicuotaTipicaPct === "" || form.artAlicuotaTipicaPct === null || form.artAlicuotaTipicaPct === undefined;
  if (!sinCargarArt) {
    const art = revisarNumero("artAlicuotaTipicaPct", "ART típica", form.artAlicuotaTipicaPct);
    if (art !== null && (art < 0 || art > 100)) {
      errores.push({ campo: "artAlicuotaTipicaPct", mensaje: "ART típica: el porcentaje tiene que estar entre 0 y 100." });
    }
  }

  (form.contribuciones || []).forEach((c, i) => {
    const etiqueta = c.label ? `Contribución patronal "${c.label}"` : `Contribución patronal #${i + 1}`;
    const campo = `contribuciones[${i}].valor`;
    if (!String(c.label || "").trim()) {
      errores.push({ campo: `contribuciones[${i}].label`, mensaje: `${etiqueta}: falta el nombre.` });
    }
    if (!RUBROS_DEL_COSTO_LABORAL.some((r) => r.id === c.rubro)) {
      errores.push({ campo: `contribuciones[${i}].rubro`, mensaje: `${etiqueta}: elegí a cuál de los siete rubros del decreto pertenece.` });
    }
    if (c.valor === "" || c.valor === null || c.valor === undefined) {
      errores.push({ campo, mensaje: `${etiqueta}: falta el valor.` });
      return;
    }
    const v = revisarNumero(campo, etiqueta, c.valor);
    if (v === null) return;
    if (v < 0) errores.push({ campo, mensaje: `${etiqueta}: no puede ser negativa.` });
    if (c.tipoValor !== "fijo" && v > 100) {
      errores.push({ campo, mensaje: `${etiqueta}: un porcentaje no puede ser mayor a 100. Si querés un monto fijo en pesos, cambiá el tipo.` });
    }
  });

  return errores;
}

/** Error con la lista de problemas del formulario, para mostrar en el panel. */
export class ErrorDeFormulario extends Error {
  constructor(errores) {
    super(errores.map((e) => e.mensaje).join("\n"));
    this.name = "ErrorDeFormulario";
    this.errores = errores;
  }
}

/**
 * Estado del formulario -> documento de Firestore.
 * @param form  estado del formulario
 * @param original  documento original (para preservar campos no manejados: inputs_requeridos, adicionales, etc.)
 */
export function formToConvenio(form, original = null) {
  const errores = validarFormConvenio(form);
  if (errores.length) throw new ErrorDeFormulario(errores);

  // Después de validar, leer() no puede fallar: todo llegó legible hasta acá.
  const leer = (v) => parsearNumero(v).valor ?? 0;

  // Reglas: partimos de las originales y sobreescribimos solo las manejadas.
  const reglas = { ...(original?.reglas_calculo || {}) };
  delete reglas.antiguedad;
  delete reglas.presentismo;
  delete reglas.retenciones_sindicales;
  delete reglas.adicionales_remunerativos;
  delete reglas.art;
  delete reglas.contribuciones_convenio;
  delete reglas.adicionales_por_unidad;

  delete reglas.no_remunerativo_genera_adicionales;
  // Se guarda sólo cuando es "no": el "sí" es el comportamiento por defecto y
  // escribirlo ensuciaría todos los convenios con un campo que no dice nada.
  if (form.nrGeneraAdicionales === false) reglas.no_remunerativo_genera_adicionales = false;

  delete reglas.no_remunerativo_genera_sac;
  // Al revés que la de arriba: se guarda sólo cuando es "sí", porque el "no"
  // es el comportamiento por defecto.
  if (form.nrGeneraSac === true) reglas.no_remunerativo_genera_sac = true;
  delete reglas.no_remunerativo_genera_horas_extras;
  if (form.nrGeneraHorasExtras === true) reglas.no_remunerativo_genera_horas_extras = true;
  delete reglas.no_remunerativo_genera_vacaciones;
  if (form.nrGeneraVacaciones === true) reglas.no_remunerativo_genera_vacaciones = true;

  delete reglas.jornada;
  // Vacio, nulo o ausente significan lo mismo: el convenio no lo declara y se
  // usan los valores por defecto. Distinguirlos hacia que un campo ausente se
  // guardara como CERO, y la proxima vez que se abriera el convenio el panel lo
  // rechazaba por estar fuera de rango.
  const horasJornada = sinCargar(form.jornadaHoras) ? null : leer(form.jornadaHoras);
  const divisorJornada = sinCargar(form.jornadaDivisor) ? null : leer(form.jornadaDivisor);
  const divisorDias = sinCargar(form.jornadaDivisorDias) ? null : leer(form.jornadaDivisorDias);
  if (horasJornada !== null || divisorJornada !== null || divisorDias !== null) {
    reglas.jornada = {};
    if (horasJornada !== null) reglas.jornada.horas_semanales_completas = horasJornada;
    if (divisorJornada !== null) reglas.jornada.divisor_horas_mensuales = divisorJornada;
    if (divisorDias !== null) reglas.jornada.divisor_dias_mensuales = divisorDias;
  }

  if (form.antiguedadModo === "tramos") {
    const tramos = (form.antiguedadTramos || [])
      .map((t) => ({ desde_años: leer(t.desdeAños), porcentaje: round(leer(t.porcentajePct) / 100) }))
      .sort((a, b) => a.desde_años - b.desde_años);
    if (tramos.length) {
      // Sin `aplica_sobre`: la antigüedad se calcula siempre sobre el básico y
      // el motor no lee ese campo. Guardarlo era exactamente el error que ya
      // costó dos veces -un campo que se escribe y nadie lee-, sólo que esta
      // vez el valor coincidía con lo que el motor hace, así que no molestaba.
      reglas.antiguedad = { modo: "tramos", tramos };
    }
  } else if (form.antiguedadPct !== "" && leer(form.antiguedadPct) !== 0) {
    reglas.antiguedad = { porcentaje_por_año: round(leer(form.antiguedadPct) / 100) };
  }
  // La base se escribe sólo cuando no es la de siempre (el básico).
  if (reglas.antiguedad && form.antiguedadBase === "basico_mas_adicionales") {
    reglas.antiguedad.aplica_sobre = "basico_mas_adicionales";
  }

  const preguntasDelPresentismo = [];
  const porcentajePresentismo = leerPorcentajeOFraccion(form.presentismoPct).valor;
  if (porcentajePresentismo) {
    reglas.presentismo = {
      aplica_sobre: form.presentismoBase || "basico_mas_antiguedad",
      porcentaje: porcentajePresentismo,
    };
    if (form.presentismoCondicional) {
      const idPregunta = slugDe(form.presentismoDependeDe, PREGUNTA_DEL_PRESENTISMO);
      reglas.presentismo.depende_de = idPregunta;
      preguntasDelPresentismo.push({
        id: idPregunta,
        tipo: "boolean",
        label: form.presentismoPregunta,
        default: form.presentismoPreguntaPorDefecto !== false,
        origen: "presentismo",
      });
    }
  }

  // Las preguntas que nacen de un adicional condicional. Se regeneran enteras
  // en cada guardado: si el adicional cambia de nombre, su clave cambia, y una
  // pregunta vieja colgada de la clave anterior quedaría huérfana.
  const preguntasDeAdicionales = [];
  // Las de un adicional colgado de una pregunta que no es la suya: se
  // declaran sólo si nadie más la hace (ver más abajo).
  const preguntasAjenasDeAdicionales = [];
  const usadosAdicionales = new Set();
  const adicionales = {};
  (form.adicionales || []).forEach((ad, i) => {
    const pct = round(leer(ad.valorPct) / 100);
    if (!pct) return;
    let key = ad.id || slug(ad.label);
    while (usadosAdicionales.has(key)) key = `${key}_${i}`;
    usadosAdicionales.add(key);
    adicionales[key] = {
      label: ad.label || key,
      porcentaje: pct,
      aplica_sobre: ad.base || "basico",
    };
    if (ad.condicional) {
      const idPregunta = slugDe(ad.dependeDe, key);
      adicionales[key].depende_de = idPregunta;
      if (ad.cuando === "no") adicionales[key].cuando = false;
      const pregunta = {
        id: idPregunta,
        tipo: "boolean",
        label: ad.pregunta,
        default: ad.preguntaPorDefecto !== false,
        origen: "adicional",
      };
      if (idPregunta === key) preguntasDeAdicionales.push(pregunta);
      else if (String(ad.pregunta || "").trim()) preguntasAjenasDeAdicionales.push(pregunta);
    }
    const salvoCon = idsDeLista(ad.salvoCon);
    if (salvoCon.length) adicionales[key].salvo_con = salvoCon;
  });
  if (Object.keys(adicionales).length) reglas.adicionales_remunerativos = adicionales;

  // Los adicionales por unidad, con la pregunta que pide la cantidad. Si dos
  // adicionales usan el mismo id (la comida y el viático comparten los días
  // trabajados), la pregunta se declara una sola vez.
  const preguntasPorUnidad = [];
  const porUnidad = {};
  const usadosPorUnidad = new Set();
  (form.porUnidad || []).forEach((u, i) => {
    let key = u.id || slug(u.label);
    while (usadosPorUnidad.has(key)) key = `${key}_${i}`;
    usadosPorUnidad.add(key);
    const item = sinCargar(u.jornales)
      ? { label: u.label || key, valor: slugDe(u.valor, key), unidad: u.unidad, naturaleza: u.naturaleza }
      : { label: u.label || key, jornales: leer(u.jornales), unidad: u.unidad, naturaleza: u.naturaleza };
    if (!sinCargar(u.jornales) && String(u.jornalDe || "").trim()) item.jornal_de = String(u.jornalDe).trim();
    if (u.naturaleza === "no_remunerativo") item.con_incidencia = u.conIncidencia === true;
    // La aclaración y el "va en Otros conceptos" de una pregunta.
    const conSusNotas = (pregunta, ayuda, plegada) => {
      if (String(ayuda || "").trim()) pregunta.ayuda = String(ayuda).trim();
      if (plegada === true) pregunta.plegada = true;
      return pregunta;
    };
    if (u.unidad !== "mes" && esCantidadUniversal(u.cantidadDe)) {
      item.cantidad_de = String(u.cantidadDe).trim();
    } else if (u.unidad !== "mes") {
      const idCantidad = slugDe(u.cantidadDe, `cantidad_${key}`);
      item.cantidad_de = idCantidad;
      if (!preguntasPorUnidad.some((q) => q.id === idCantidad)) {
        preguntasPorUnidad.push(conSusNotas({
          id: idCantidad,
          tipo: "number",
          label: u.preguntaCantidad,
          default: leer(u.cantidadPorDefecto),
          origen: "por_unidad",
        }, u.ayudaCantidad, u.plegadaCantidad));
      }
    }
    if (u.condicional) {
      const idCondicion = slugDe(u.dependeDe, key);
      item.depende_de = idCondicion;
      if (u.cuando === "no") item.cuando = false;
      if (!preguntasPorUnidad.some((q) => q.id === idCondicion)) {
        preguntasPorUnidad.push(conSusNotas({
          id: idCondicion,
          tipo: "boolean",
          label: u.pregunta,
          default: u.preguntaPorDefecto !== false,
          origen: "por_unidad",
        }, u.ayudaPregunta, u.plegadaPregunta));
      }
    }
    porUnidad[key] = item;
  });
  if (Object.keys(porUnidad).length) reglas.adicionales_por_unidad = porUnidad;

  const usados = new Set();
  const retenciones = {};
  (form.retenciones || []).forEach((ret, i) => {
    let key = ret.id || slug(ret.label);
    while (usados.has(key)) key = `${key}_${i}`;
    usados.add(key);
    const item = { label: ret.label || key };
    if (ret.condicion && ret.condicion !== "siempre") item.condicion = ret.condicion;
    if (ret.reemplazaObraSocial) item.reemplaza_obra_social = true;
    // El rubro se guarda sólo cuando no es el de siempre.
    if (ret.rubro && ret.rubro !== "sindical") item.rubro = ret.rubro;
    if (ret.tipoValor === "fijo") {
      // El monto fijo no usa base (el motor la ignora); no la guardamos.
      item.valor_fijo = leer(ret.valor);
    } else {
      item.base = ret.base || "remunerativo";
      item.porcentaje = round(leer(ret.valor) / 100);
    }
    retenciones[key] = item;
  });
  if (Object.keys(retenciones).length) reglas.retenciones_sindicales = retenciones;

  // Del lado del empleador. La ART típica se guarda en fracción, como todo.
  if (!(form.artAlicuotaTipicaPct === "" || form.artAlicuotaTipicaPct === null || form.artAlicuotaTipicaPct === undefined)) {
    reglas.art = { alicuota_tipica: round(leer(form.artAlicuotaTipicaPct) / 100) };
  }
  const usadosContribuciones = new Set();
  const contribuciones = {};
  (form.contribuciones || []).forEach((c, i) => {
    let key = c.id || slug(c.label);
    while (usadosContribuciones.has(key)) key = `${key}_${i}`;
    usadosContribuciones.add(key);
    const item = { label: c.label || key, rubro: c.rubro };
    if (c.tipoValor === "fijo") {
      item.valor_fijo = leer(c.valor);
    } else {
      item.base = c.base || "remunerativo";
      item.porcentaje = round(leer(c.valor) / 100);
    }
    contribuciones[key] = item;
  });
  if (Object.keys(contribuciones).length) reglas.contribuciones_convenio = contribuciones;

  // Inputs: preservar los del original; si es nuevo, usar los estándar.
  let inputs = original?.inputs_requeridos
    ? original.inputs_requeridos.map((i) => ({ ...i }))
    : INPUTS_ESTANDAR.map((i) => ({ ...i }));

  // Si alguna retención depende de la afiliación, garantizar el input booleano.
  const necesitaAfiliacion = Object.values(retenciones).some(
    (r) => r.condicion === "solo_afiliado" || r.condicion === "solo_no_afiliado"
  );
  if (necesitaAfiliacion && !inputs.some((i) => i.id === "afiliado_sindicato")) {
    inputs.push({ id: "afiliado_sindicato", tipo: "boolean", label: "Afiliado al Sindicato", default: false });
  }

  // Se sacan las preguntas que generó una versión anterior de los adicionales
  // y se ponen las de ahora. Así una pregunta deja de existir en cuanto el
  // adicional deja de ser condicional, sin quedar dando vueltas en la pantalla
  // sin afectar a nada, que es de las cosas más confusas que puede ver alguien.
  //
  // Cada pregunta regenerada vuelve al lugar que tenía (2/12/2026). Antes se
  // agregaban al final en el orden del formulario, que es el orden en que
  // Firestore devuelve las reglas: un mapa, que viene distinto cada vez. Abrir
  // Camioneros y guardarlo sin tocar nada le cambiaba el orden a las preguntas
  // de su calculadora. Las preguntas nuevas van al final.
  // Son las mismas preguntas que antes, sólo cambia dónde quedan.
  //
  // Cada pregunta se declara una sola vez (18/12/2026), y gana quien la
  // declara primero: el adicional que la tiene por suya, lo que se paga por
  // unidad, el adicional que se cuelga de la de otro y el presentismo. Una
  // pregunta fija del convenio (la afiliación) no se vuelve a declarar: antes
  // una regla colgada de una fija la duplicaba.
  const fijas = new Set(inputs.filter((i) => !ORIGENES_REGENERABLES.includes(i.origen)).map((i) => i.id));
  const pendientes = [];
  for (const pregunta of [...preguntasDeAdicionales, ...preguntasPorUnidad, ...preguntasAjenasDeAdicionales, ...preguntasDelPresentismo]) {
    if (fijas.has(pregunta.id) || pendientes.some((q) => q.id === pregunta.id)) continue;
    pendientes.push(pregunta);
  }
  // Un adicional no puede colgarse de una pregunta que el convenio no hace,
  // ni de una que no sea de sí o no: el motor frenaría a todo el mundo.
  const esDeSiONo = (id) => pendientes.some((q) => q.id === id && q.tipo === "boolean") || inputs.some((i) => fijas.has(i.id) && i.id === id && i.tipo === "boolean");
  const sinPregunta = [];
  Object.values(adicionales).forEach((ad) => {
    if (ad.depende_de && !esDeSiONo(ad.depende_de)) {
      sinPregunta.push({ campo: "adicionales", mensaje: `Adicional "${ad.label}": depende de la pregunta "${ad.depende_de}", que este convenio no hace o no es de sí o no. Escribí la pregunta o corregí el identificador.` });
    }
    for (const id of ad.salvo_con || []) {
      if (id === ad.depende_de) {
        sinPregunta.push({ campo: "adicionales", mensaje: `Adicional "${ad.label}": no puede depender de "${id}" y a la vez no ir con ella.` });
      } else if (!esDeSiONo(id)) {
        sinPregunta.push({ campo: "adicionales", mensaje: `Adicional "${ad.label}": dice que no va con "${id}", que no es una pregunta de sí o no de este convenio.` });
      }
    }
  });
  // El jornal de otra categoría sale del básico de esa categoría en la escala
  // de cada mes: tiene que ser una de las que el convenio tiene cargadas,
  // escrita igual. En un convenio nuevo, sin escalas todavía, no hay con qué
  // comparar.
  const categorias = (inputs.find((i) => i.id === "categoria") || {}).opciones || [];
  if (categorias.length) {
    Object.values(porUnidad).forEach((u) => {
      if (u.jornal_de && !categorias.includes(u.jornal_de)) {
        sinPregunta.push({ campo: "porUnidad", mensaje: `Adicional por unidad "${u.label}": el jornal es de "${u.jornal_de}", que no es una categoría de este convenio. Escribila como está en la escala.` });
      }
    });
  }
  if (sinPregunta.length) throw new ErrorDeFormulario(sinPregunta);
  const enSuLugar = [];
  for (const i of inputs) {
    if (!ORIGENES_REGENERABLES.includes(i.origen)) {
      enSuLugar.push(i);
      continue;
    }
    for (let n = 0; n < pendientes.length; ) {
      if (pendientes[n].id === i.id) enSuLugar.push(...pendientes.splice(n, 1));
      else n++;
    }
  }
  inputs = [...enSuLugar, ...pendientes];

  // La aclaración de los años va con su pregunta, que la calculadora muestra
  // abajo del campo. Vacía, la pregunta queda sin `ayuda`.
  if (form.antiguedadAclaracion !== undefined) {
    const aclaracion = String(form.antiguedadAclaracion).trim();
    inputs = inputs.map((i) => {
      if (i.id !== "antiguedad_años") return i;
      const pregunta = { ...i };
      delete pregunta.ayuda;
      if (aclaracion) pregunta.ayuda = aclaracion;
      return pregunta;
    });
  }

  return {
    ...(original || {}),
    id: form.id,
    nombre: form.nombre,
    cct: form.cct,
    activo: !!form.activo,
    sector: form.sector || "privado",
    reglas_calculo: reglas,
    inputs_requeridos: inputs,
  };
}

/**
 * Las reglas de una copia de un convenio, puestas sobre el que está cargado
 * (18/12/2026). Es para cargar de una vez un cambio grande de reglas —los
 * conceptos de Camioneros que faltaban— sin tipear cada campo: la copia se
 * elige desde /admin, se revisa en el formulario y se guarda con "Guardar
 * cambios", como cualquier otro cambio.
 *
 * De la copia salen las reglas de cálculo y las preguntas que nacen de ellas
 * (las casillas de los adicionales, las cantidades de lo que se paga por
 * unidad), con su orden. Todo lo demás queda como está cargado: el nombre, el
 * último período publicado y las preguntas fijas, que traen las categorías
 * que administra "Escalas paritarias" y una copia vieja pisaría.
 *
 * @returns {{ original: object, form: object }} lo que el panel toma como
 *   documento original y como formulario.
 */
export function aplicarCopiaDeReglas(actual, copia) {
  if (!actual || !actual.id) throw new Error("Abrí primero el convenio al que le querés cargar las reglas.");
  if (!copia || typeof copia !== "object" || Array.isArray(copia)) throw new Error("El archivo no es la copia de un convenio.");
  if (!copia.reglas_calculo || typeof copia.reglas_calculo !== "object" || Array.isArray(copia.reglas_calculo) || !Array.isArray(copia.inputs_requeridos)) {
    throw new Error("El archivo no trae las reglas y las preguntas de un convenio.");
  }
  if (String(copia.id || "") !== String(actual.id)) {
    throw new Error(`La copia es de "${copia.id || "otro convenio"}" y estás editando "${actual.id}".`);
  }
  const esRegenerable = (i) => ORIGENES_REGENERABLES.includes(i && i.origen);
  const fijas = (actual.inputs_requeridos || []).filter((i) => !esRegenerable(i));
  const puestas = new Set();
  const inputs = [];
  for (const pregunta of copia.inputs_requeridos) {
    if (!pregunta || !pregunta.id || puestas.has(pregunta.id)) continue;
    const fija = fijas.find((f) => f.id === pregunta.id);
    // Una fija va como está cargada; si el convenio no la tiene, la de la copia.
    inputs.push({ ...(!esRegenerable(pregunta) && fija ? fija : pregunta) });
    puestas.add(pregunta.id);
  }
  for (const fija of fijas) {
    if (!puestas.has(fija.id)) inputs.push({ ...fija });
  }
  const original = { ...actual, reglas_calculo: JSON.parse(JSON.stringify(copia.reglas_calculo)), inputs_requeridos: inputs };
  return { original, form: convenioToForm(original) };
}

const NOMBRES_DE_REGLAS = {
  adicionales_remunerativos: "Adicionales",
  adicionales_por_unidad: "Por día, km, viaje, vez o mes",
  retenciones_sindicales: "Retenciones",
  contribuciones_convenio: "Contribuciones patronales",
};
const NOMBRES_DE_REGLAS_SUELTAS = {
  antiguedad: "la antigüedad",
  presentismo: "el presentismo",
  jornada: "la jornada",
  art: "la ART típica",
  no_remunerativo_genera_adicionales: "si lo no remunerativo genera adicionales",
  no_remunerativo_genera_sac: "si lo no remunerativo paga aguinaldo",
  no_remunerativo_genera_horas_extras: "si lo no remunerativo paga horas extras",
  no_remunerativo_genera_vacaciones: "si lo no remunerativo paga vacaciones",
};
const enOrden = (x) => (Array.isArray(x) ? x.map(enOrden) : x && typeof x === "object" ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, enOrden(x[k])])) : x);
const loMismo = (a, b) => JSON.stringify(enOrden(a)) === JSON.stringify(enOrden(b));

/**
 * Qué cambia entre dos versiones de un convenio, dicho en renglones para
 * leer antes de aceptar la carga de una copia (18/12/2026): qué reglas y qué
 * preguntas aparecen, cuáles cambian y cuáles se van. No mira las opciones de
 * la categoría ni nada que no sean reglas y preguntas.
 *
 * @returns {string[]} vacío si no cambia nada.
 */
export function cambiosDeReglas(antes, despues) {
  const renglones = [];
  const lista = (titulo, nombres) => { if (nombres.length) renglones.push(`${titulo} (${nombres.length}): ${nombres.join("; ")}.`); };
  const reglasDe = (doc) => (doc && doc.reglas_calculo) || {};
  for (const [grupo, nombre] of Object.entries(NOMBRES_DE_REGLAS)) {
    const a = reglasDe(antes)[grupo] || {};
    const b = reglasDe(despues)[grupo] || {};
    const etiqueta = (mapa, id) => (mapa[id] && mapa[id].label) || id;
    const ids = (mapa) => reglasEnOrden(mapa).map(([id]) => id);
    lista(`${nombre}, nuevos`, ids(b).filter((id) => !(id in a)).map((id) => etiqueta(b, id)));
    lista(`${nombre}, cambian`, ids(b).filter((id) => id in a && !loMismo(a[id], b[id])).map((id) => (etiqueta(a, id) === etiqueta(b, id) ? etiqueta(b, id) : `${etiqueta(a, id)} → ${etiqueta(b, id)}`)));
    lista(`${nombre}, se van`, ids(a).filter((id) => !(id in b)).map((id) => etiqueta(a, id)));
  }
  const sueltas = Object.keys(NOMBRES_DE_REGLAS_SUELTAS).filter((regla) => !loMismo(reglasDe(antes)[regla], reglasDe(despues)[regla]));
  if (sueltas.length) renglones.push(`Cambia ${sueltas.map((regla) => NOMBRES_DE_REGLAS_SUELTAS[regla]).join(", ")}.`);

  const sinOpciones = (pregunta) => { const { opciones: _opciones, ...resto } = pregunta; return resto; };
  const preguntasDe = (doc) => (doc && doc.inputs_requeridos) || [];
  const viejas = Object.fromEntries(preguntasDe(antes).map((i) => [i.id, i]));
  const nuevas = Object.fromEntries(preguntasDe(despues).map((i) => [i.id, i]));
  lista("Preguntas nuevas", preguntasDe(despues).filter((i) => !(i.id in viejas)).map((i) => i.label || i.id));
  lista("Preguntas que cambian", preguntasDe(despues).filter((i) => i.id in viejas && !loMismo(sinOpciones(viejas[i.id]), sinOpciones(i))).map((i) => ((viejas[i.id].label || i.id) === (i.label || i.id) ? i.label || i.id : `${viejas[i.id].label || i.id} → ${i.label || i.id}`)));
  lista("Preguntas que se van", preguntasDe(antes).filter((i) => !(i.id in nuevas)).map((i) => i.label || i.id));
  const orden = (doc, ids) => preguntasDe(doc).map((i) => i.id).filter((id) => ids.has(id));
  const comunes = new Set(Object.keys(viejas).filter((id) => id in nuevas));
  if (!loMismo(orden(antes, comunes), orden(despues, comunes))) renglones.push("Cambia el orden de las preguntas.");
  return renglones;
}
