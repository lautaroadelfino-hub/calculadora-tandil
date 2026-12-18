// lib/cargaDeReglas.js
// Las reglas de un convenio, por la API de cargas (18/12/2026). Hasta ese día
// la cuenta de cargas publicaba escalas, contribuciones, acuerdos y novedades,
// y las reglas las guardaba sólo el administrador desde /admin. Con los
// conceptos de Camioneros que faltaban, el dueño preguntó por qué eso no iba
// por la API y eligió ampliarla ("Ampliar la API").
//
// El carga.json nombra el archivo con la copia del convenio:
//
//   { "convenio": "camioneros-cct-40-89", "reglas": "convenio.json" }
//
// La copia es la que descarga el panel ("Descargar copia de seguridad"), la
// misma que toma "Cargar reglas desde una copia". Por acá pasa por el mismo
// camino que en el panel: aplicarCopiaDeReglas, las revisiones del formulario
// y formToConvenio (lib/convenioForm.js). Del convenio se escriben dos campos,
// `reglas_calculo` e `inputs_requeridos`, y lo que se escribe es lo que arma
// el formulario, no el archivo.
//
// Como acá nadie mira el formulario antes de guardar, se revisa además:
//
//   - que cada regla y cada opción de la copia estén en el modelo
//     (lib/vocabularioConvenios.js). En el panel las opciones salen de un
//     desplegable; en un archivo se pueden escribir mal, y el motor frenaría
//     recién con el recibo de alguien;
//   - que la copia sea, campo por campo, lo que el panel guardaría. Si el
//     formulario le saca o le cambia algo, no se publica: lo publicado es lo
//     que dice el archivo;
//   - que las preguntas fijas (la categoría, la jornada, la afiliación) sean
//     las publicadas. Por acá no se agregan ni se cambian: quedan como están,
//     con las categorías que administra "Escalas paritarias";
//   - que las escalas publicadas traigan lo que las reglas nuevas usan (los
//     valores del período, la categoría de la que sale un jornal), y que el
//     recibo de cada mes siga saliendo.
//
// No lee ni escribe nada: planDeCarga (lib/cargaDeMes.js) le pasa el convenio
// y las escalas, y arma el documento con lo que devuelve.

import { REGLAS_DE_CALCULO, RUBROS_DEL_COSTO_LABORAL } from "./vocabularioConvenios.js";
import { aplicarCopiaDeReglas, formToConvenio, cambiosDeReglas, ErrorDeFormulario, ORIGENES_REGENERABLES } from "./convenioForm.js";
import { valoresQueNecesita, categoriasQueNecesita, leerClave } from "./escalaCsv.js";
import { valoresIniciales } from "./inputsIniciales.js";
import { procesarRecibo } from "./motorLiquidacion.js";

/** Los dos campos del convenio que escribe una carga de reglas. */
export const CAMPOS_DEL_CONVENIO_CON_REGLAS = ["reglas_calculo", "inputs_requeridos"];

/** Cuántas diferencias se nombran antes de decir "y N más". */
const DIFERENCIAS_A_LA_VISTA = 6;

const esObjeto = (x) => Boolean(x) && typeof x === "object" && !Array.isArray(x);
const ordenado = (x) => (Array.isArray(x) ? x.map(ordenado) : esObjeto(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, ordenado(x[k])])) : x);
const iguales = (a, b) => JSON.stringify(ordenado(a)) === JSON.stringify(ordenado(b));
const esRegenerable = (pregunta) => ORIGENES_REGENERABLES.includes(pregunta && pregunta.origen);
const enCorto = (valor) => { const texto = JSON.stringify(valor); return texto && texto.length > 60 ? `${texto.slice(0, 57)}…` : String(texto); };
const conLasPrimeras = (lista) => lista.slice(0, DIFERENCIAS_A_LA_VISTA).join("; ") + (lista.length > DIFERENCIAS_A_LA_VISTA ? `; y ${lista.length - DIFERENCIAS_A_LA_VISTA} más` : "");

// Las listas con nombre del modelo (`opcionesDeLista`), por su nombre.
const LISTAS_DEL_MODELO = { RUBROS_DEL_COSTO_LABORAL: RUBROS_DEL_COSTO_LABORAL.map((r) => r.id) };

/** Las reglas que el modelo no tiene y las opciones que no son ninguna de las suyas. */
function fueraDelModelo(reglas) {
  const errores = [];
  for (const [regla, valor] of Object.entries(reglas)) {
    // Sólo lo que el modelo declara como propio: "constructor" o "__proto__" no son reglas.
    const forma = Object.hasOwn(REGLAS_DE_CALCULO, regla) ? REGLAS_DE_CALCULO[regla] : null;
    if (!forma) { errores.push(`la regla "${regla}" no existe en el modelo de un convenio.`); continue; }
    const opciones = { ...(forma.opcionesDe || {}) };
    for (const [campo, lista] of Object.entries(forma.opcionesDeLista || {})) opciones[campo] = LISTAS_DEL_MODELO[lista] || [];
    const items = forma.porCada ? Object.entries(esObjeto(valor) ? valor : {}) : [[null, valor]];
    for (const [id, item] of items) {
      if (!esObjeto(item)) continue;
      for (const [campo, permitidas] of Object.entries(opciones)) {
        if (item[campo] !== undefined && !permitidas.includes(item[campo])) {
          errores.push(`${regla}${id ? `.${id}` : ""}.${campo} dice ${enCorto(item[campo])}, que no es una de sus opciones (${permitidas.join(", ")}).`);
        }
      }
    }
  }
  return errores;
}

/** En qué se diferencia lo que trae la copia de lo que el panel guardaría, ruta por ruta. */
function diferencias(deLaCopia, delPanel, ruta, salida = []) {
  if (esObjeto(deLaCopia) && esObjeto(delPanel)) {
    for (const clave of [...new Set([...Object.keys(deLaCopia), ...Object.keys(delPanel)])].sort()) {
      if (!Object.hasOwn(delPanel, clave)) salida.push(`${ruta}.${clave} (el panel no lo guarda)`);
      else if (!Object.hasOwn(deLaCopia, clave)) salida.push(`${ruta}.${clave} (falta: el panel guardaría ${enCorto(delPanel[clave])})`);
      else diferencias(deLaCopia[clave], delPanel[clave], `${ruta}.${clave}`, salida);
    }
  } else if (Array.isArray(deLaCopia) && Array.isArray(delPanel) && deLaCopia.length === delPanel.length) {
    deLaCopia.forEach((item, i) => diferencias(item, delPanel[i], `${ruta}[${i}]`, salida));
  } else if (!iguales(deLaCopia, delPanel)) {
    salida.push(`${ruta} (dice ${enCorto(deLaCopia)} y el panel guardaría ${enCorto(delPanel)})`);
  }
  return salida;
}

/** Una pregunta fija sin lo que administra "Escalas paritarias": las opciones y la que viene elegida. */
function sinLoDeLaEscala(pregunta) {
  const { opciones: _opciones, ...resto } = pregunta;
  if (pregunta.tipo === "select") delete resto.default;
  return resto;
}

/**
 * La copia de un convenio, revisada contra el que está publicado.
 *
 * @param {object} p
 * @param {object} p.convenio  el documento del convenio tal como está en la base, con su `id`.
 * @param {*} p.copia          el contenido del archivo, ya leído.
 * @param {string} [p.nombre]  el nombre del archivo, para los mensajes.
 * @returns {{ errores: string[], avisos: string[], convenio: object|null, cambia: boolean }}
 *   `convenio` es el publicado con las reglas y las preguntas nuevas; `cambia`,
 *   si eso es distinto de lo que hay.
 */
export function revisarCopiaDeReglas({ convenio, copia, nombre = "la copia" }) {
  const fallar = (errores) => ({ errores, avisos: [], convenio: null, cambia: false });

  if (!esObjeto(copia) || !esObjeto(copia.reglas_calculo) || !Array.isArray(copia.inputs_requeridos)) {
    return fallar([`"${nombre}" no es la copia de un convenio: tiene que traer "reglas_calculo" y "inputs_requeridos".`]);
  }
  if (String(copia.id || "") !== String(convenio.id || "")) {
    return fallar([`"${nombre}" es la copia de "${copia.id || "un convenio sin id"}" y la carga es de "${convenio.id}".`]);
  }
  const ids = copia.inputs_requeridos.map((i) => (esObjeto(i) && typeof i.id === "string" ? i.id : ""));
  if (ids.some((id) => !id)) return fallar([`en "${nombre}" hay una pregunta sin "id".`]);
  const repetida = ids.find((id, i) => ids.indexOf(id) !== i);
  if (repetida) return fallar([`"${nombre}" trae dos veces la pregunta "${repetida}".`]);

  const palabras = fueraDelModelo(copia.reglas_calculo);
  if (palabras.length) return fallar(palabras);

  // El camino del panel: la copia sobre el convenio publicado, por el formulario.
  let guardado;
  try {
    const { original, form } = aplicarCopiaDeReglas(convenio, copia);
    guardado = formToConvenio(form, original);
  } catch (e) {
    if (e instanceof ErrorDeFormulario) return fallar(e.errores.map((problema) => problema.mensaje));
    return fallar([`"${nombre}" no se pudo leer como un convenio: ${e && e.message ? e.message : "sin detalle"}`]);
  }

  const errores = [];
  const avisos = [];

  // Las preguntas fijas son las publicadas: ni una más, ni una menos.
  const fijasDe = (doc) => (doc.inputs_requeridos || []).filter((i) => !esRegenerable(i));
  const publicadas = fijasDe(convenio);
  const deLaCopia = fijasDe(copia);
  const tiene = (lista, id) => lista.some((i) => i.id === id);
  for (const { id } of deLaCopia) {
    if (!tiene(publicadas, id)) errores.push(`"${nombre}" trae la pregunta fija "${id}", que el convenio publicado no tiene. Por acá van las reglas y las preguntas que nacen de ellas; una pregunta fija se agrega desde /admin.`);
  }
  for (const { id } of publicadas) {
    if (!tiene(deLaCopia, id)) errores.push(`a "${nombre}" le falta la pregunta fija "${id}", que el convenio publicado tiene. La copia tiene que partir de lo publicado.`);
  }
  for (const { id } of fijasDe(guardado)) {
    if (!tiene(publicadas, id) && !tiene(deLaCopia, id)) errores.push(`las reglas de "${nombre}" necesitan la pregunta fija "${id}", que el convenio no tiene. Guardalas desde /admin, que la agrega.`);
  }

  // La copia tiene que ser lo que el panel guardaría: sus reglas, y las preguntas que nacen de ellas, en su orden.
  const distintas = diferencias(copia.reglas_calculo, guardado.reglas_calculo, "reglas_calculo");
  const nacen = guardado.inputs_requeridos.filter(esRegenerable);
  const traidas = copia.inputs_requeridos.filter(esRegenerable);
  for (const pregunta of traidas) {
    const laQueNace = nacen.find((i) => i.id === pregunta.id);
    if (!laQueNace) distintas.push(`la pregunta "${pregunta.id}" (no nace de ninguna regla de la copia)`);
    else diferencias(pregunta, laQueNace, `la pregunta "${pregunta.id}"`, distintas);
  }
  for (const pregunta of nacen) {
    if (!tiene(traidas, pregunta.id)) distintas.push(`la pregunta "${pregunta.id}" (falta: nace de las reglas de la copia)`);
  }
  if (!distintas.length && !iguales(traidas, nacen)) distintas.push("el orden de las preguntas");
  if (distintas.length) errores.push(`"${nombre}" no es lo que el panel guardaría: ${conLasPrimeras(distintas)}. Partí de la copia que descarga el panel.`);
  if (errores.length) return fallar(errores);

  for (const pregunta of deLaCopia) {
    const publicada = publicadas.find((i) => i.id === pregunta.id);
    if (!iguales(sinLoDeLaEscala(pregunta), sinLoDeLaEscala(publicada))) {
      avisos.push(`"${nombre}" trae distinta la pregunta fija "${pregunta.id}": queda como está publicada. Las preguntas fijas no se cambian por acá.`);
    }
  }

  const nuevo = { ...convenio, reglas_calculo: guardado.reglas_calculo, inputs_requeridos: guardado.inputs_requeridos };
  const cambia = !iguales(nuevo.reglas_calculo, convenio.reglas_calculo) || !iguales(nuevo.inputs_requeridos, convenio.inputs_requeridos);
  if (cambia) {
    const cambios = cambiosDeReglas(convenio, nuevo);
    if (cambios.length) avisos.push(...cambios);
    // Lo que cambiosDeReglas no nombra: una regla vieja, que el modelo ya no tiene y se va; las opciones de una pregunta.
    else avisos.push(`Cambia ${conLasPrimeras([...diferencias(convenio.reglas_calculo, nuevo.reglas_calculo, "reglas_calculo").map((d) => d.replace(/ \(.*$/, "")), ...(iguales(nuevo.inputs_requeridos, convenio.inputs_requeridos) ? [] : ["inputs_requeridos"])])}.`);
  }
  return { errores, avisos, convenio: nuevo, cambia };
}

const enLista = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}` : xs[0] || "");

/**
 * Las reglas nuevas contra las escalas que quedan publicadas después de la
 * carga: lo que el último mes no trae frena, lo que le falta a un mes
 * anterior se avisa (un concepto nuevo puede no tener importe en los meses de
 * antes), y el recibo tiene que seguir saliendo.
 *
 * @param {object} p
 * @param {object} p.convenio  el convenio con las reglas nuevas.
 * @param {object} p.publicado el convenio como está en la base.
 * @param {Object<string,object>} p.escalas  las escalas por período, contando lo que la misma carga publica.
 * @returns {{ errores: string[], avisos: string[] }}
 */
export function revisarReglasContraEscalas({ convenio, publicado, escalas = {} }) {
  const errores = [];
  const avisos = [];
  const periodos = Object.keys(escalas).sort();
  if (!periodos.length) {
    avisos.push("el convenio no tiene escalas publicadas: las reglas no se probaron con ningún mes.");
    return { errores, avisos };
  }
  const ultimo = periodos[periodos.length - 1];
  const losQueNo = (cumple) => periodos.filter((periodo) => !cumple(escalas[periodo] || {}));
  // Los meses anteriores a los que les falta algo que las reglas nuevas usan.
  const incompletos = new Set();
  const deMasAtras = (faltan, queFalta, paraQue) => {
    const viejos = faltan.filter((periodo) => periodo !== ultimo);
    viejos.forEach((periodo) => incompletos.add(periodo));
    if (viejos.length) avisos.push(`${enLista(viejos)} no ${viejos.length === 1 ? "trae" : "traen"} ${queFalta}, que usa "${paraQue}": quien cargue ese concepto en ${viejos.length === 1 ? "ese mes" : "esos meses"} no va a ver el recibo.`);
  };

  for (const { clave, adicional } of valoresQueNecesita(convenio)) {
    const faltan = losQueNo((escala) => Number.isFinite(Number((escala.valores_del_periodo || {})[clave])) && clave in (escala.valores_del_periodo || {}));
    if (faltan.includes(ultimo)) errores.push(`la escala de ${ultimo} no trae el valor "${clave}", que usa "${adicional}". Sumáselo en esta misma carga: una entrada de "escalas" sin "csv", con "valores_del_periodo".`);
    deMasAtras(faltan, `el valor "${clave}"`, adicional);
  }
  for (const { categoria, adicional } of categoriasQueNecesita(convenio)) {
    const faltan = losQueNo((escala) => Object.entries(escala.categorias || {}).some(([clave, sueldo]) => (clave === categoria || clave.endsWith(`|${categoria}`)) && Number(sueldo && sueldo.basico) > 0));
    if (faltan.includes(ultimo)) errores.push(`la escala de ${ultimo} no trae la categoría "${categoria}" con su básico: de ahí sale el jornal de "${adicional}".`);
    deMasAtras(faltan, `la categoría "${categoria}" con su básico`, adicional);
  }
  if (errores.length) return { errores, avisos };

  // El recibo del último mes tiene que salir como sale al abrir la
  // calculadora y con cada concepto cargado: una unidad de todo lo que se paga
  // por unidad, con las casillas tildadas y sin tildar. Ahí las reglas nuevas
  // corren enteras antes de publicarse. De los meses anteriores se prueban los
  // que no traen algo, y sólo como se abren: que a uno de antes le falte el
  // importe de un concepto nuevo está bien mientras no le frene el recibo a
  // quien no lo carga.
  const conCadaConcepto = (tildadas) => (doc) => {
    const respuestas = valoresIniciales(doc.inputs_requeridos);
    for (const pregunta of doc.inputs_requeridos || []) {
      if (!pregunta) continue;
      if (pregunta.tipo === "boolean") respuestas[pregunta.id] = tildadas;
      else if (pregunta.tipo === "number" && pregunta.origen === "por_unidad") respuestas[pregunta.id] = 1;
    }
    return respuestas;
  };
  const PRUEBAS = [
    { como: "sin tocar nada", respuestasDe: (doc) => valoresIniciales(doc.inputs_requeridos), enLosDeAntes: true },
    { como: "con todas las casillas tildadas y una unidad de cada concepto", respuestasDe: conCadaConcepto(true), enLosDeAntes: false },
    { como: "sin ninguna casilla tildada y con una unidad de cada concepto", respuestasDe: conCadaConcepto(false), enLosDeAntes: false },
  ];
  const motivoDeQueNoSalga = (doc, escala, respuestas, periodo) => {
    try { procesarRecibo(doc, escala, respuestas, null, { periodo }); return null; } catch (e) { return e && e.message ? e.message : "el motor frenó sin decir por qué"; }
  };
  const fallas = new Map();
  for (const periodo of periodos) {
    if (periodo !== ultimo && !incompletos.has(periodo)) continue;
    const escala = escalas[periodo];
    const claves = Object.keys((escala && escala.categorias) || {});
    if (!claves.length) continue;
    for (const { como, respuestasDe, enLosDeAntes } of PRUEBAS) {
      if (!enLosDeAntes && periodo !== ultimo) continue;
      const respuestas = respuestasDe(convenio);
      // La categoría que viene elegida; si ese mes no la tiene, la primera que tenga.
      const elegida = respuestas.zona ? `${respuestas.zona}|${respuestas.categoria}` : respuestas.categoria;
      const { zona, categoria } = leerClave(claves.includes(elegida) ? elegida : claves[0]);
      const lugar = { categoria, ...(zona ? { zona } : {}) };
      const motivo = motivoDeQueNoSalga(convenio, escala, { ...respuestas, ...lugar }, periodo);
      if (!motivo) continue;
      // Si con las reglas publicadas tampoco salía, no es de esta carga.
      const yaFallaba = motivoDeQueNoSalga(publicado, escala, { ...respuestasDe(publicado), ...lugar }, periodo) !== null;
      const clave = `${yaFallaba}|${como}|${motivo}`;
      if (!fallas.has(clave)) fallas.set(clave, { yaFallaba, como, motivo, categoria, meses: [] });
      fallas.get(clave).meses.push(periodo);
    }
  }
  for (const { yaFallaba, como, motivo, categoria, meses } of fallas.values()) {
    const caso = `el recibo de ${enLista(meses)} ("${categoria}", ${como})`;
    if (yaFallaba) avisos.push(`${caso} ya no salía antes de esta carga: ${motivo}`);
    else errores.push(`con las reglas nuevas, ${caso} no sale: ${motivo}`);
  }
  return { errores, avisos };
}
