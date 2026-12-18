// lib/validacionEntradas.js
// Lo que la persona escribe en la calculadora, antes de que llegue al motor.
//
// POR QUÉ EXISTE: la auditoría en frío del 13/9/2026 encontró la validación
// puesta al revés. El navegador rechazaba 36,5 horas semanales sin decir nada
// (el botón "Calcular" quedaba mudo), y a la vez aceptaba 999 horas, 1.000
// horas extras o 999 pernoctes en un mes y armaba un recibo de 25 millones
// con cara de correcto. Y unas horas vacías o en cero calculaban jornada
// completa en silencio.
//
// Acá se decide, con nombre y apellido, qué es un error (no se calcula, se
// dice cuál campo y por qué) y qué es un aviso (se calcula, y el recibo lo
// dice). Los números se aceptan con coma o con punto. El motor sigue teniendo
// sus propias defensas: esto es la primera línea, no la única.

import { parsearNumero } from "./numeros.js";
import { POR_DEFECTO, CANTIDADES_UNIVERSALES } from "./vocabularioConvenios.js";
import { diasDelSemestre } from "./parametrosLaborales.js";
import { reglaCorresponde } from "./motorLiquidacion.js";

/** Los límites de lo posible en un mes. Pasarse es un error, no un aviso. */
export const TOPES = {
  // El techo de la jornada completa que un convenio puede declarar (lo revisa
  // el panel). La persona nunca puede pasar la jornada completa de su convenio.
  horas_semanales: 84,
  // Decidido con el dueño (5/10/2026): la obra social va sobre la jornada
  // completa, y en jornadas más cortas el 3% se come el sueldo.
  horas_semanales_minimas: 20,
  antiguedad_años: 60,
  horas_extras_mes: 300,
  dias_mes: 31,
  dias_vacaciones: 35,
  // Ningún mes tiene más de cuatro o cinco feriados, contando el día del
  // gremio: con diez alcanza para cualquiera y frena el "22" de quien entendió
  // que eran los días trabajados.
  feriados_mes: 10,
  km_mes: 50000,
  viajes_mes: 200,
  // Lo que se paga por vez (los cruces de frontera, los pozos de Camioneros).
  veces_mes: 200,
  art_alicuota_pct: 30,
  hijos: 20,
  // El mejor sueldo del semestre y el mejor no remunerativo, para el
  // aguinaldo: son plata, no una cantidad.
  sueldo: 1000000000,
  numero_generico: 1000000,
};

/**
 * Los dos campos de feriados, en el orden de la pantalla. Son universales, pero
 * no van con las opciones de simulación: van en la grilla de los datos del
 * puesto, abajo de las horas extras (el dueño, 2/12/2026).
 */
export const CAMPOS_DE_FERIADOS = ["feriados_trabajados", "feriados_no_trabajados"];

/**
 * Los campos que van en números enteros: la pantalla no deja escribirles coma
 * ni punto, y un decimal que llegue igual (un link viejo) es un error.
 */
export const CAMPOS_ENTEROS = ["antiguedad_años"];

/**
 * Lo que se pregunta recién al tildar "Incluir SAC" (15 y 16/12/2026): el
 * mejor sueldo del semestre, el mejor no remunerativo y los días trabajados
 * (enteros, como los años). Sin el SAC tildado no cuentan, digan lo que digan
 * (un link viejo): la pantalla no los muestra.
 */
export const CAMPOS_DEL_SAC = ["sac_mejor_sueldo", "sac_mejor_no_remunerativo", "sac_dias_trabajados"];

/** Los campos numéricos que la pantalla pregunta siempre, sean del convenio o no. */
export const UNIVERSALES_NUMERICOS = [...CAMPOS_DEL_SAC, "dias_vacaciones", ...CAMPOS_DE_FERIADOS, "art_alicuota", "art_suma_fija", "hijos", "hijos_incapacitados"];

/**
 * Las preguntas de lo que se paga por unidad (los días de comida, los
 * kilómetros, los cruces de frontera de Camioneros) no van en la grilla de
 * los datos del puesto: tienen su bloque abajo, "Viáticos y otras
 * remuneraciones" (el dueño, 18/12/2026, sobre un boceto: son muchas y no
 * todas le tocan a todos). Las que el convenio marca `plegada` van en "Otros
 * conceptos", que se abre con "Ver".
 */
export const vaEnElBloque = (pregunta) => Boolean(pregunta) && pregunta.origen === "por_unidad";

/**
 * Después de qué campo del convenio van los feriados en la pantalla: del último
 * de horas extras. Si el convenio no pregunta horas extras, después del último
 * campo que tenga en la grilla; y si no tiene ninguno, null (van solos).
 */
export function campoAntesDeLosFeriados(convenio) {
  const ids = (convenio?.inputs_requeridos || []).filter((i) => !vaEnElBloque(i)).map((i) => i.id);
  return ids.filter((id) => /^horas_extras_/.test(id)).pop() ?? ids[ids.length - 1] ?? null;
}

/** Los ids de los campos en el orden en que la pantalla los muestra, de arriba hacia abajo. */
export function ordenDePantalla(convenio) {
  const preguntas = convenio?.inputs_requeridos || [];
  const deLaGrilla = preguntas.filter((i) => !vaEnElBloque(i)).map((i) => i.id);
  const delBloque = preguntas.filter(vaEnElBloque);
  const corte = deLaGrilla.indexOf(campoAntesDeLosFeriados(convenio)) + 1;
  return [
    "periodo",
    ...deLaGrilla.slice(0, corte),
    ...CAMPOS_DE_FERIADOS,
    ...deLaGrilla.slice(corte),
    ...delBloque.filter((i) => i.plegada !== true).map((i) => i.id),
    ...delBloque.filter((i) => i.plegada === true).map((i) => i.id),
    ...UNIVERSALES_NUMERICOS.filter((id) => !CAMPOS_DE_FERIADOS.includes(id)),
  ];
}

const ETIQUETAS_UNIVERSALES = {
  periodo: "Período a liquidar",
  carga_horaria: "Horas semanales",
  antiguedad_años: "Años de antigüedad",
  horas_extras_50: "Horas extras al 50%",
  horas_extras_100: "Horas extras al 100%",
  sac_mejor_sueldo: "Mejor sueldo bruto del semestre",
  sac_mejor_no_remunerativo: "Mejor no remunerativo del semestre",
  sac_dias_trabajados: "Días trabajados en el semestre",
  dias_vacaciones: "Días de vacaciones",
  feriados_trabajados: "Feriados trabajados",
  feriados_no_trabajados: "Feriados no trabajados",
  art_alicuota: "Alícuota de ART",
  art_suma_fija: "Cuota fija de la ART",
  hijos: "Hijos a cargo",
  hijos_incapacitados: "Hijos con discapacidad",
};

/** El nombre con el que la pantalla muestra un campo, para nombrarlo en un error. */
export function etiquetaDeCampo(convenio, id) {
  const declarado = (convenio?.inputs_requeridos || []).find((i) => i.id === id);
  return declarado?.label || ETIQUETAS_UNIVERSALES[id] || id;
}

/** Los ids de todos los campos numéricos de esta calculadora. */
export function camposNumericos(convenio) {
  const delConvenio = (convenio?.inputs_requeridos || []).filter((i) => i.tipo === "number").map((i) => i.id);
  return [...new Set([...delConvenio, ...UNIVERSALES_NUMERICOS])];
}

/**
 * Qué unidad mide cada pregunta de cantidad de los adicionales por unidad (día,
 * km, viaje, vez). La unidad "mes" no lleva cantidad: si una regla por mes trae un
 * `cantidad_de` colgado, no puede robarle el tope a la pregunta de otra regla.
 */
function unidadDeCantidad(convenio) {
  const unidades = {};
  for (const regla of Object.values(convenio?.reglas_calculo?.adicionales_por_unidad || {})) {
    if (regla && regla.cantidad_de && regla.unidad && regla.unidad !== "mes") unidades[regla.cantidad_de] = regla.unidad;
  }
  return unidades;
}

/**
 * Las cantidades de lo que se paga por unidad que, con lo que la persona
 * tildó, no cuentan: ninguna de las reglas que las usan corresponde. Los
 * kilómetros de Camioneros se pagan sólo al chofer de larga distancia, y la
 * comida y la pernoctada sólo al que no lo es.
 *
 * Para qué: la pantalla no las muestra (el bloque cambia sus renglones al
 * tildar la casilla) y acá valen cero, digan lo que digan. Hasta el
 * 18/12/2026 eran sólo las "atadas" al sí de una pregunta, que iban
 * bloqueadas al costado de su casilla (el dueño, 2/12/2026); antes de eso
 * iban sueltas, y quien cargaba 5.000 km sin tildar larga distancia no veía
 * ni un peso ni un aviso.
 *
 * Sólo las preguntas de cantidad del convenio: los días de vacaciones, que
 * también pueden ser la cantidad de una regla, se preguntan siempre. Si una
 * regla está mal armada (depende de una pregunta que no existe), su cantidad
 * queda a la vista: el motor es el que avisa.
 *
 * @returns {Set<string>} los ids de las cantidades que no cuentan.
 */
export function cantidadesOcultas(convenio, valores = {}) {
  const preguntas = convenio?.inputs_requeridos || [];
  const esCantidad = (id) => !CANTIDADES_UNIVERSALES.includes(id) && preguntas.some((i) => i.id === id && i.tipo === "number");
  const reglasDe = {};
  for (const regla of Object.values(convenio?.reglas_calculo?.adicionales_por_unidad || {})) {
    if (!regla || !regla.cantidad_de || regla.unidad === "mes" || !esCantidad(regla.cantidad_de)) continue;
    (reglasDe[regla.cantidad_de] ||= []).push(regla);
  }
  const corresponde = (regla) => {
    try {
      return reglaCorresponde(regla, valores, convenio, "El adicional");
    } catch {
      return true;
    }
  };
  const ocultas = new Set();
  for (const [id, reglas] of Object.entries(reglasDe)) {
    if (!reglas.some(corresponde)) ocultas.add(id);
  }
  return ocultas;
}

/**
 * El bloque de lo que se paga por unidad, como lo dibuja la pantalla: las
 * preguntas que cuentan con lo tildado, en el orden del convenio, y aparte
 * las que van en "Otros conceptos".
 *
 * @returns {{ aLaVista: object[], plegadas: object[] }}
 */
export function bloqueDePorUnidad(convenio, valores = {}) {
  const ocultas = cantidadesOcultas(convenio, valores);
  const preguntas = (convenio?.inputs_requeridos || []).filter((i) => vaEnElBloque(i) && !ocultas.has(i.id));
  return { aLaVista: preguntas.filter((i) => i.plegada !== true), plegadas: preguntas.filter((i) => i.plegada === true) };
}

const fmt = (n) => Number(n).toLocaleString("es-AR", { maximumFractionDigits: 2 });

/**
 * Si las sumas no remunerativas pagan aguinaldo: porque lo declara el convenio
 * (y entonces no se pregunta) o porque la persona dejó tildada la casilla. La
 * pantalla lo usa para mostrar la casilla y el campo del mejor no remunerativo.
 */
export const elConvenioPagaSacNoRemunerativo = (convenio) => convenio?.reglas_calculo?.no_remunerativo_genera_sac === true;
export const pagaSacNoRemunerativo = (convenio, valores = {}) =>
  elConvenioPagaSacNoRemunerativo(convenio) || valores.sac_sobre_no_remunerativo !== false;

/**
 * Revisa y normaliza lo que la persona cargó.
 *
 * @returns {{ valores: object, errores: Record<string,string>, avisos: string[], hayErrores: boolean }}
 *   `valores` es lo que va al motor: los numéricos ya convertidos a número
 *   (vacío = 0, salvo la ART, donde vacío significa "no la sé"); `errores`
 *   va por id de campo, en el orden en que aparecen en pantalla.
 */
export function normalizarEntradas(convenio, valores = {}, periodo = "") {
  const errores = {};
  const avisos = [];
  const salida = { ...valores };
  const completas = Number(convenio?.reglas_calculo?.jornada?.horas_semanales_completas) || POR_DEFECTO.jornada.horas_semanales_completas;
  const unidades = unidadDeCantidad(convenio);
  const ocultas = cantidadesOcultas(convenio, valores);

  if (!periodo) errores.periodo = "Elegí el mes que querés liquidar.";

  for (const id of camposNumericos(convenio)) {
    // Una cantidad que no cuenta con lo que la persona tildó (los km sin la
    // casilla de larga distancia, la comida con ella): la pantalla no la
    // muestra. Vale cero, diga lo que diga (un link viejo).
    if (ocultas.has(id)) {
      salida[id] = 0;
      continue;
    }
    if (CAMPOS_DEL_SAC.includes(id) && !valores.incluir_sac) {
      salida[id] = 0;
      continue;
    }
    // El mejor no remunerativo no se pregunta si la persona destildó el
    // aguinaldo de esas sumas (y el convenio no lo manda): tampoco cuenta.
    if (id === "sac_mejor_no_remunerativo" && !pagaSacNoRemunerativo(convenio, valores)) {
      salida[id] = 0;
      continue;
    }
    const crudo = valores[id];
    if (crudo === "" || crudo === null || crudo === undefined) {
      if (id === "carga_horaria") {
        errores[id] = `Cargá las horas semanales (jornada completa: ${completas} hs).`;
      } else if (id === "art_alicuota") {
        salida[id] = "";
      } else {
        salida[id] = 0;
      }
      continue;
    }
    const parseado = typeof crudo === "number" ? { ok: Number.isFinite(crudo), valor: crudo } : parsearNumero(String(crudo));
    if (!parseado.ok) {
      errores[id] = `"${crudo}" no es un número. Usá sólo cifras; para los decimales, coma o punto.`;
      continue;
    }
    const n = parseado.valor;
    if (n < 0) {
      errores[id] = "No puede ser negativo.";
      continue;
    }
    salida[id] = n;

    if (id === "carga_horaria") {
      if (n === 0) errores[id] = `Poné las horas semanales que trabaja (jornada completa: ${completas} hs).`;
      else if (n < Math.min(TOPES.horas_semanales_minimas, completas)) errores[id] = `La calculadora liquida desde ${TOPES.horas_semanales_minimas} horas semanales.`;
      // Nunca más que la jornada completa del convenio (el dueño, 2/12/2026:
      // "bloqueá, el máximo es 48"). Antes era un aviso que decía "el resto
      // como horas extras" y el recibo no sumaba ninguna: las horas de más van
      // en su campo.
      else if (n > completas) errores[id] = `El máximo es ${fmt(completas)} hs, la jornada completa.`;
    } else if (id === "antiguedad_años") {
      // Años enteros (el dueño, 2/12/2026): con decimales el porcentaje por
      // año pagaba la fracción. El campo de la pantalla no deja escribirlos;
      // esto frena lo que llegue por un link viejo.
      if (!Number.isInteger(n)) errores[id] = "Van años enteros.";
      else if (n > TOPES.antiguedad_años) errores[id] = `Más de ${TOPES.antiguedad_años} años de antigüedad no es posible.`;
    } else if (id === "sac_mejor_sueldo" || id === "sac_mejor_no_remunerativo") {
      if (n > TOPES.sueldo) errores[id] = "Ese número es demasiado grande para ser real.";
    } else if (id === "sac_dias_trabajados") {
      // Contra los días corridos del semestre del período (181, 182 o 184).
      const delSemestre = diasDelSemestre(periodo);
      if (!Number.isInteger(n)) errores[id] = "Van días enteros.";
      else if (delSemestre && n > delSemestre) errores[id] = `El semestre tiene ${delSemestre} días.`;
    } else if (id === "dias_vacaciones") {
      if (n > TOPES.dias_vacaciones) errores[id] = `Más de ${TOPES.dias_vacaciones} días de vacaciones en un mes no es posible.`;
    } else if (id === "feriados_trabajados") {
      if (n > TOPES.feriados_mes) errores[id] = `Más de ${TOPES.feriados_mes} feriados trabajados en un mes no es posible. Van los días feriados, no las horas.`;
    } else if (id === "feriados_no_trabajados") {
      if (n > TOPES.feriados_mes) errores[id] = `Más de ${TOPES.feriados_mes} feriados no trabajados en un mes no es posible. Van los días feriados, no las horas.`;
    } else if (id === "art_alicuota") {
      if (n > TOPES.art_alicuota_pct) errores[id] = `Una alícuota de ART mayor al ${TOPES.art_alicuota_pct}% no es posible. Va en porcentaje: 5 quiere decir 5%.`;
    } else if (id === "hijos" || id === "hijos_incapacitados") {
      if (n > TOPES.hijos) errores[id] = `Más de ${TOPES.hijos} no es posible.`;
    } else if (unidades[id] === "dia") {
      if (n > TOPES.dias_mes) errores[id] = `${fmt(n)} días en un mes no es posible (máximo ${TOPES.dias_mes}).`;
    } else if (unidades[id] === "km") {
      if (n > TOPES.km_mes) errores[id] = `${fmt(n)} km en un mes no es posible (máximo ${fmt(TOPES.km_mes)}).`;
    } else if (unidades[id] === "viaje") {
      if (n > TOPES.viajes_mes) errores[id] = `${fmt(n)} viajes en un mes no es posible (máximo ${TOPES.viajes_mes}).`;
    } else if (unidades[id] === "vez") {
      if (n > TOPES.veces_mes) errores[id] = `${fmt(n)} veces en un mes no es posible (máximo ${TOPES.veces_mes}).`;
    } else if (id !== "horas_extras_50" && id !== "horas_extras_100" && id !== "art_suma_fija" && n > TOPES.numero_generico) {
      errores[id] = "Ese número es demasiado grande para ser real.";
    }
  }

  // El aguinaldo de las sumas no remunerativas, donde el convenio no lo
  // declara: lo decide la persona y viene tildado ("normalmente la gente paga
  // SAC por los no remunerativos", el dueño, 15/12/2026). Sólo un "no"
  // explícito lo saca. Y el recibo del aguinaldo solo es una opción del SAC.
  salida.sac_sobre_no_remunerativo = valores.sac_sobre_no_remunerativo !== false;
  salida.solo_sac = Boolean(valores.incluir_sac) && valores.solo_sac === true;

  // Las horas extras se miran juntas: un mes tiene 720 horas.
  const extras = (Number(salida.horas_extras_50) || 0) + (Number(salida.horas_extras_100) || 0);
  if (extras > TOPES.horas_extras_mes) {
    const mensaje = `Entre las dos, ${fmt(extras)} horas extras en un mes no es posible (máximo ${TOPES.horas_extras_mes}).`;
    if (!errores.horas_extras_50) errores.horas_extras_50 = mensaje;
    if (!errores.horas_extras_100) errores.horas_extras_100 = mensaje;
  }

  // Los feriados también se miran juntos: trabajados o no, son los del mes.
  const feriados = CAMPOS_DE_FERIADOS.reduce((suma, id) => suma + (Number(salida[id]) || 0), 0);
  if (feriados > TOPES.feriados_mes && !CAMPOS_DE_FERIADOS.some((id) => errores[id])) {
    for (const id of CAMPOS_DE_FERIADOS) errores[id] = `Entre los dos, ${fmt(feriados)} feriados en un mes no es posible (máximo ${TOPES.feriados_mes}).`;
  }

  // Los errores salen en el orden de la pantalla: período, campos del
  // convenio con los feriados abajo de las horas extras, el bloque de lo que
  // se paga por unidad y después el resto de los universales. Así el primero
  // es el de más arriba.
  const orden = ordenDePantalla(convenio);
  const ordenados = {};
  for (const id of orden) if (errores[id]) ordenados[id] = errores[id];
  for (const id of Object.keys(errores)) if (!ordenados[id]) ordenados[id] = errores[id];

  return { valores: salida, errores: ordenados, avisos, hayErrores: Object.keys(ordenados).length > 0 };
}
