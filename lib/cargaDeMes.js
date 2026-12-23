// lib/cargaDeMes.js
// El plan de una carga desde archivos: qué documentos se escribirían en
// Firestore para publicar las escalas (y la tabla de contribuciones) que
// describe un carga.json, con las mismas revisiones que hace el panel antes
// de publicar. No lee ni escribe nada: recibe lo que hay en la base y los
// textos de los CSV, y devuelve los documentos, los avisos y los errores.
// scripts/cargarMes.mjs hace la parte de leer y escribir.
//
// El carga.json tiene esta forma (las claves que empiezan con "_" se ignoran):
//
//   {
//     "convenio": "comercio-cct-130-75",
//     "escalas": {
//       "2026-10": { "csv": "comercio-2026-10.csv", "mes_vigencia": "Octubre 2026",
//                    "nombre_sin_incidencia": "Asignación …", "valores_del_periodo": { "km": 123 } }
//     },
//     "contribuciones": {
//       "2026-10": { "vigencia": "Octubre 2026", "ffep": 1971, "bases_art9": { "minima": 1, "maxima": 2 } }
//     }
//   }
//
// Cada escala es el CSV del panel. `mes_vigencia` y `vigencia` se pueden
// omitir: salen del período ("Octubre 2026").
//
// Si el mes trae varias sumas sin incidencia (22/12/2026), cada columna del
// CSV lleva su nombre: `nombre_sin_incidencia` es el de la primera,
// `nombre_sin_incidencia_2` el de la segunda, y así
// (lib/sumasSinIncidencia.js). El nombre es el renglón del recibo.
//
// Una escala SIN `csv` y con `valores_del_periodo` no publica nada nuevo: le
// suma esos valores a la escala que ya está publicada (18/12/2026). Es para
// cuando el convenio empieza a usar un valor de la planilla que los meses ya
// cargados no tienen (el viático del ítem 5.1.15 de Camioneros, de julio a
// diciembre de 2026). No toca los básicos ni las categorías: escribe sólo el
// campo de los valores, con los que había más los nuevos. Si la escala de ese
// mes no existe, es un error: primero se publica con su CSV.
//
// La tabla de contribuciones de
// un mes es la última cargada antes de ese mes con el FFEP (y las bases del
// art. 9, si vienen) reemplazados: la arma armarTablaDelMes
// (lib/contribucionesDelMes.js), la misma función del botón "Copiar del mes
// anterior" de la pestaña Contribuciones, partiendo de la tabla que el dueño
// ya revisó.
//
// Las alícuotas casi nunca cambian. El mes que cambian (diciembre de 2026: el
// Fondo de Asistencia Laboral saca su parte de SIPA, asignaciones, empleo e
// INSSJP, y los regímenes pasan de dos a cuatro), la entrada lleva además
// `regimenes`, con la forma del documento (data/contribuciones.seed.json):
//
//   "regimenes": { "resto_mipyme": { "label": "…", "predeterminado": true,
//                  "conceptos": [ { "id": "sipa", "label": "…", "unidad": "porcentaje",
//                    "alicuota": 0.0927, "base": "remunerativo", "aplica_detraccion": true,
//                    "rubro": "seguridad_social" }, … ] }, … }
//
// Reemplazan a los de la tabla anterior, enteros, y pasan por las revisiones
// del formulario del panel (lib/contribucionesForm.js). El plan avisa qué
// régimen aparece, cuál desaparece y cómo queda cada alícuota. Los meses
// siguientes los copian sin volver a escribirlos.
//
// El carga.json puede traer además `reglas`, el nombre del archivo con la
// copia de un convenio (18/12/2026):
//
//   { "convenio": "camioneros-cct-40-89", "reglas": "convenio.json" }
//
// Publica las reglas de cálculo de esa copia y las preguntas que nacen de
// ellas, con las revisiones de lib/cargaDeReglas.js. Van antes que las
// escalas: las de la misma carga se revisan contra el convenio como queda. Y
// las reglas se prueban contra las escalas como quedan: un valor que les
// faltaba puede venir en la misma carga.
//
// El carga.json puede traer además `acuerdos` y `novedades`, lo que acompaña
// a la escala. Eso no pasa por acá: lo arma lib/cargaDePublicaciones.js y lo
// publica sólo la API de cargas.

import { parsearCsvEscala, revisarEscalaAntesDePublicar, validarPeriodo } from "./escalaCsv.js";
import { campoDeNombre, campoDeSuma, nombresDeSumas, sumasConImporte } from "./sumasSinIncidencia.js";
import { documentoDeEscala, convenioConEscala, CAMPOS_DEL_CONVENIO_AL_PUBLICAR } from "./publicarEscala.js";
import { tituloDePeriodo } from "./periodos.js";
import { armarTablaDelMes, ffepDe } from "./contribucionesDelMes.js";
import { tablaToForm, formToTabla, validarFormContribuciones } from "./contribucionesForm.js";
import { revisarCopiaDeReglas, revisarReglasContraEscalas } from "./cargaDeReglas.js";

const entradas = (obj) => Object.entries(obj || {}).filter(([k]) => !k.startsWith("_")).sort(([a], [b]) => a.localeCompare(b));

// El id de un régimen viaja en los links que la gente comparte.
const ID_DE_REGIMEN = /^[a-z0-9_]{1,60}$/;
const esObjeto = (x) => Boolean(x) && typeof x === "object" && !Array.isArray(x);
const sinNotas = (x) => (Array.isArray(x) ? x.map(sinNotas) : esObjeto(x) ? Object.fromEntries(Object.entries(x).filter(([k]) => !k.startsWith("_")).map(([k, v]) => [k, sinNotas(v)])) : x);
const ordenado = (x) => (Array.isArray(x) ? x.map(ordenado) : esObjeto(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, ordenado(x[k])])) : x);
const iguales = (a, b) => JSON.stringify(ordenado(a)) === JSON.stringify(ordenado(b));
const enPorCiento = (fraccion) => `${(Number(fraccion) * 100).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 4 })} %`;

/** Las alícuotas de un régimen, concepto por concepto, y lo que suman: lo que hay que mirar antes de publicarlas. */
function alicuotasDe(regimen) {
  const porcentuales = ((regimen && regimen.conceptos) || []).filter((c) => c.unidad === "porcentaje");
  const total = porcentuales.reduce((suma, c) => suma + Math.round(Number(c.alicuota) * 1e6), 0) / 1e6;
  return { detalle: porcentuales.map((c) => `${c.id} ${enPorCiento(c.alicuota)}`).join(", "), total: enPorCiento(total) };
}

/**
 * Los regímenes nuevos de una tabla: los mismos controles del formulario del
 * panel, y que sean, campo por campo, lo que el panel guardaría.
 * @returns {{ errores: string[], avisos: string[], regimenes: object|null }}
 */
function revisarRegimenes(pedidos, tabla, anteriores) {
  const errores = [];
  const avisos = [];
  if (!esObjeto(pedidos) || !Object.keys(sinNotas(pedidos)).length) {
    return { errores: ['"regimenes" tiene que traer al menos un régimen, por su identificador.'], avisos, regimenes: null };
  }
  const regimenes = sinNotas(pedidos);
  for (const id of Object.keys(regimenes)) {
    if (!ID_DE_REGIMEN.test(id)) errores.push(`el identificador de régimen "${id}" tiene que ser de minúsculas, números y guiones bajos.`);
    else if (!esObjeto(regimenes[id]) || !Array.isArray(regimenes[id].conceptos)) errores.push(`el régimen "${id}" tiene que traer "label" y la lista de "conceptos".`);
    // El formulario del panel completa un nombre vacío con el id: acá el nombre es lo que lee la gente, y tiene que venir.
    else if (typeof regimenes[id].label !== "string" || !regimenes[id].label.trim()) errores.push(`al régimen "${id}" le falta el nombre ("label").`);
    else if (regimenes[id].conceptos.some((c) => !esObjeto(c) || typeof c.label !== "string" || !c.label.trim())) errores.push(`en el régimen "${id}" hay un concepto al que le falta el nombre ("label").`);
  }
  if (errores.length) return { errores, avisos, regimenes: null };

  const conLosNuevos = { ...tabla, regimenes };
  const formulario = tablaToForm(conLosNuevos);
  validarFormContribuciones(formulario).forEach((p) => errores.push(p.mensaje));
  if (errores.length) return { errores, avisos, regimenes: null };
  if (!iguales(formToTabla(formulario).regimenes, regimenes)) {
    errores.push("los regímenes no tienen la forma que guarda el panel: a un concepto le falta el id o lo repite, una alícuota no es una fracción de hasta seis decimales, o hay un campo de más.");
    return { errores, avisos, regimenes: null };
  }

  const predeterminado = (r) => (Object.entries(r || {}).find(([, x]) => x.predeterminado === true) || [null])[0];
  for (const [id, r] of Object.entries(regimenes)) {
    const antes = anteriores && anteriores[id];
    const ahora = alicuotasDe(r);
    if (!antes) avisos.push(`régimen nuevo "${r.label}" (${id}): ${ahora.detalle}; suman ${ahora.total}.`);
    else if (!iguales(antes, r)) avisos.push(`cambia el régimen "${r.label}" (${id})${antes.label !== r.label ? `, que se llamaba "${antes.label}"` : ""}: ${ahora.detalle}; suman ${ahora.total} (antes: ${alicuotasDe(antes).detalle}; sumaban ${alicuotasDe(antes).total}).`);
  }
  for (const [id, r] of Object.entries(anteriores || {})) {
    if (!regimenes[id]) avisos.push(`desaparece el régimen "${r.label}" (${id}): los links guardados con ese régimen pasan al predeterminado.`);
  }
  if (predeterminado(anteriores) !== predeterminado(regimenes)) {
    avisos.push(`el régimen predeterminado pasa de "${predeterminado(anteriores)}" a "${predeterminado(regimenes)}".`);
  }
  return { errores, avisos, regimenes };
}

/** Un valor de la planilla, como se lee en el plan: "27.589,05", "93,0915". */
const enNumero = (n) => Number(n).toLocaleString("es-AR", { maximumFractionDigits: 5 });

/**
 * @param {object} manifiesto         el carga.json ya leído.
 * @param {Object<string,string>} csv  texto de cada CSV, por nombre de archivo.
 * @param {Object<string,string>} json texto de cada JSON que nombra el carga.json (la copia del convenio), por nombre de archivo.
 * @param {object} convenio           el documento del convenio tal como está en Firestore.
 * @param {Object<string,object>} escalasVivas   las escalas del convenio en Firestore, por período.
 * @param {Object<string,object>} contribucionesVivas  las tablas de parametros_contribuciones, por período.
 * @returns {{ errores: string[], avisos: string[], escritos: Array<{ruta:string, campos:object, mascara?:string[], reemplaza:boolean, titulo:string}> }}
 */
export function planDeCarga({ manifiesto, csv = {}, json = {}, convenio, escalasVivas = {}, contribucionesVivas = {} }) {
  const errores = [];
  const avisos = [];
  const escritos = [];

  const periodosEscalas = entradas(manifiesto?.escalas);
  const periodosContribuciones = entradas(manifiesto?.contribuciones);
  const archivoDeReglas = manifiesto?.reglas;
  const traeReglas = archivoDeReglas !== undefined;
  if (!periodosEscalas.length && !periodosContribuciones.length && !traeReglas) {
    errores.push("El carga.json no tiene ni escalas ni contribuciones para publicar.");
    return { errores, avisos, escritos };
  }

  if (periodosEscalas.length || traeReglas) {
    if (!manifiesto.convenio) errores.push(`El carga.json no dice el "convenio" al que pertenecen las ${periodosEscalas.length ? "escalas" : "reglas"}.`);
    else if (!convenio) errores.push(`El convenio "${manifiesto.convenio}" no existe en la base.`);
  }

  // Las reglas, antes que las escalas: las de esta carga se revisan contra el
  // convenio como queda, no contra el de antes.
  let convenioActual = convenio;
  let cambianLasReglas = false;
  if (traeReglas && convenio && manifiesto.convenio) {
    const texto = typeof archivoDeReglas === "string" ? json[archivoDeReglas] : undefined;
    let copia;
    let seLee = typeof texto === "string";
    // Un archivo guardado desde Windows puede empezar con la marca de orden de bytes.
    if (seLee) { try { copia = JSON.parse(texto.replace(/^\uFEFF/, "")); } catch { seLee = false; } }
    if (typeof archivoDeReglas !== "string" || !archivoDeReglas.trim()) {
      errores.push('Reglas: "reglas" tiene que ser el nombre del archivo con la copia del convenio, por ejemplo "convenio.json".');
    } else if (typeof texto !== "string") {
      errores.push(`Reglas: falta el archivo "${archivoDeReglas}".`);
    } else if (!seLee) {
      errores.push(`Reglas: "${archivoDeReglas}" no es un JSON que se pueda leer.`);
    } else {
      // El `id` es el del documento: el campo puede no estar guardado adentro.
      const revision = revisarCopiaDeReglas({ convenio: { ...convenio, id: manifiesto.convenio }, copia, nombre: archivoDeReglas });
      revision.errores.forEach((e) => errores.push(`Reglas: ${e}`));
      revision.avisos.forEach((a) => avisos.push(`Reglas: ${a}`));
      if (!revision.errores.length) {
        if (revision.cambia) { convenioActual = revision.convenio; cambianLasReglas = true; }
        else avisos.push(`Reglas: "${archivoDeReglas}" trae las reglas que ya están publicadas; no se toca.`);
      }
    }
  }

  // Las escalas, en orden: noviembre se compara con el octubre que se está
  // por publicar, no con el septiembre que hay en la base.
  const previas = { ...escalasVivas };
  // Si alguna escala se publica entera (desde su CSV): recién ahí se tocan las
  // categorías y el último período del convenio.
  let publicaEscalas = false;
  for (const [periodo, entrada] of periodosEscalas) {
    const prefijo = `Escala ${periodo}`;
    const problemaPeriodo = validarPeriodo(periodo);
    if (problemaPeriodo) { errores.push(`${prefijo}: ${problemaPeriodo}`); continue; }
    if (!convenio) continue;

    // Sin CSV: sumarle valores a la escala que ya está publicada.
    if (esObjeto(entrada) && entrada.csv === undefined && entrada.valores_del_periodo !== undefined) {
      const existente = previas[periodo];
      if (!existente) { errores.push(`${prefijo}: no está publicada, así que no hay a qué sumarle valores. Publicala primero con su CSV.`); continue; }
      const sobra = Object.keys(entrada).filter((k) => !k.startsWith("_") && k !== "valores_del_periodo");
      if (sobra.length) { errores.push(`${prefijo}: sin "csv" sólo se pueden sumar "valores_del_periodo", y trae además ${sobra.map((k) => `"${k}"`).join(", ")}.`); continue; }
      const pedidos = entradas(entrada.valores_del_periodo);
      if (!esObjeto(entrada.valores_del_periodo) || !pedidos.length) { errores.push(`${prefijo}: "valores_del_periodo" no trae ningún valor.`); continue; }
      const actuales = existente.valores_del_periodo || {};
      const nuevos = {};
      let mal = false;
      for (const [clave, valor] of pedidos) {
        const n = typeof valor === "number" ? valor : NaN;
        if (!/^[a-z0-9_]{1,80}$/.test(clave)) { errores.push(`${prefijo}: la clave "${clave}" tiene que ser de minúsculas, números y guiones bajos.`); mal = true; continue; }
        if (!Number.isFinite(n) || n <= 0) { errores.push(`${prefijo}: el valor del período "${clave}" tiene que ser un número mayor que cero: ${JSON.stringify(valor)}`); mal = true; continue; }
        if (Number(actuales[clave]) === n) continue;
        if (clave in actuales) avisos.push(`${prefijo}: cambia el valor "${clave}", que ya estaba publicado: de ${enNumero(actuales[clave])} a ${enNumero(n)}.`);
        nuevos[clave] = n;
      }
      if (mal) continue;
      if (!Object.keys(nuevos).length) { avisos.push(`${prefijo}: los valores ya están publicados tal cual; no se toca.`); continue; }
      const valores = { ...actuales, ...nuevos };
      previas[periodo] = { ...existente, valores_del_periodo: valores };
      escritos.push({
        ruta: `convenios/${manifiesto.convenio}/escalas/${periodo}`,
        campos: { valores_del_periodo: valores },
        mascara: ["valores_del_periodo"],
        reemplaza: true,
        titulo: `escala ${periodo}: ${Object.keys(nuevos).length === 1 ? "suma el valor" : "suma los valores"} ${Object.entries(nuevos).map(([k, v]) => `"${k}" (${enNumero(v)})`).join(", ")}; los básicos y los otros ${Object.keys(actuales).filter((k) => !(k in nuevos)).length} valores no se tocan`,
      });
      continue;
    }

    const texto = entrada && entrada.csv ? csv[entrada.csv] : undefined;
    if (texto == null) { errores.push(`${prefijo}: falta el archivo "${entrada && entrada.csv}".`); continue; }

    const leido = parsearCsvEscala(texto);
    leido.errores.forEach((e) => errores.push(`${prefijo}: ${e}`));
    leido.advertencias.forEach((a) => avisos.push(`${prefijo}: ${a}`));
    if (leido.errores.length) continue;

    const mesVigencia = String(entrada.mes_vigencia || tituloDePeriodo(periodo)).trim();
    if (!mesVigencia) { errores.push(`${prefijo}: no se pudo armar el nombre descriptivo del período.`); continue; }

    // Cada suma sin incidencia va en el recibo con su nombre, que no viaja en el CSV.
    const nombresSinIncidencia = nombresDeSumas(entrada);
    const sumas = sumasConImporte(leido.claves.map((c) => leido.sueldos[c]));
    const sinNombre = sumas.filter((n) => !nombresSinIncidencia[n - 1]);
    if (sinNombre.length) {
      for (const n of sinNombre) errores.push(`${prefijo}: el CSV trae importes en ${campoDeSuma(n)} pero el carga.json no dice "${campoDeNombre(n)}" (es como aparece en el recibo).`);
      continue;
    }
    nombresSinIncidencia.forEach((nombre, i) => {
      if (nombre && !sumas.includes(i + 1)) avisos.push(`${prefijo}: tiene "${campoDeNombre(i + 1)}" pero ninguna categoría trae esa suma; el nombre se guarda igual y no se muestra.`);
    });

    const valoresDelPeriodo = {};
    for (const [clave, valor] of Object.entries(entrada.valores_del_periodo || {})) {
      if (!Number.isFinite(Number(valor))) { errores.push(`${prefijo}: el valor del período "${clave}" no es un número: ${valor}`); continue; }
      valoresDelPeriodo[clave] = Number(valor);
    }

    const existente = previas[periodo];
    const anteriores = Object.keys(previas).filter((p) => p < periodo).sort();
    const periodoAnterior = anteriores[anteriores.length - 1];
    const revision = revisarEscalaAntesDePublicar({
      claves: leido.claves,
      sueldos: leido.sueldos,
      clavesPrevias: Object.keys((existente && existente.categorias) || {}),
      convenio: convenioActual,
      valoresDelPeriodo,
      escalaAnterior: periodoAnterior ? { periodo: periodoAnterior, ...previas[periodoAnterior] } : null,
    });
    revision.errores.forEach((e) => errores.push(`${prefijo}: ${e}`));
    revision.advertencias.forEach((a) => avisos.push(`${prefijo}: ${a}`));
    if (revision.errores.length) continue;

    const escala = documentoDeEscala({ claves: leido.claves, sueldos: leido.sueldos, mesVigencia, nombresSinIncidencia, valoresDelPeriodo });
    convenioActual = convenioConEscala(convenioActual, leido.claves, periodo, mesVigencia);
    previas[periodo] = escala;
    publicaEscalas = true;
    escritos.push({
      ruta: `convenios/${manifiesto.convenio}/escalas/${periodo}`,
      campos: escala,
      reemplaza: Boolean(existente),
      titulo: `escala ${periodo} "${mesVigencia}" (${leido.claves.length} categorías${sumas.length ? `, con ${sumas.length > 1 ? `${sumas.length} sumas` : "suma"} sin incidencia` : ""})`,
    });
  }

  // Las reglas nuevas, contra las escalas como quedan con esta carga. Si una
  // escala no se pudo leer, no hay con qué probarlas todavía.
  if (cambianLasReglas && !errores.length) {
    const revision = revisarReglasContraEscalas({ convenio: convenioActual, publicado: convenio, escalas: previas });
    revision.errores.forEach((e) => errores.push(`Reglas: ${e}`));
    revision.avisos.forEach((a) => avisos.push(`Reglas: ${a}`));
  }

  // Del convenio se escribe una sola vez, y sólo lo que cambia: las reglas
  // con sus preguntas, las categorías y el último período, o todo junto.
  if (convenio && (publicaEscalas || cambianLasReglas)) {
    const mascara = [...(cambianLasReglas ? ["reglas_calculo"] : []), ...(publicaEscalas ? CAMPOS_DEL_CONVENIO_AL_PUBLICAR : ["inputs_requeridos"])];
    const campos = {};
    for (const c of mascara) campos[c] = convenioActual[c];
    const queLleva = [];
    if (cambianLasReglas) queLleva.push(`las reglas de "${archivoDeReglas}"`);
    if (publicaEscalas) queLleva.push(`escalas hasta ${convenioActual.ultimo_periodo} "${convenioActual.ultimo_periodo_nombre}"`);
    escritos.push({
      ruta: `convenios/${manifiesto.convenio}`,
      campos,
      mascara,
      reemplaza: true,
      titulo: `convenio ${manifiesto.convenio}: ${queLleva.join("; ")}`,
    });
  }

  for (const [periodo, entrada] of periodosContribuciones) {
    const prefijo = `Contribuciones ${periodo}`;
    const problemaPeriodo = validarPeriodo(periodo);
    if (problemaPeriodo) { errores.push(`${prefijo}: ${problemaPeriodo}`); continue; }

    const anteriores = Object.keys(contribucionesVivas).filter((p) => p < periodo).sort();
    const base = anteriores.length ? contribucionesVivas[anteriores[anteriores.length - 1]] : null;
    if (!base) { errores.push(`${prefijo}: no hay ninguna tabla de contribuciones anterior en la base para partir de ella.`); continue; }
    const periodoBase = anteriores[anteriores.length - 1];

    const ffep = Number(entrada && entrada.ffep);
    if (!(ffep > 0)) { errores.push(`${prefijo}: falta el "ffep" del mes (la suma fija de la SRT).`); continue; }
    const ffepAnterior = ffepDe(base);
    if (ffepAnterior == null) { errores.push(`${prefijo}: la tabla de ${periodoBase} no tiene la suma fija "ffep"; no sé dónde ponerla.`); continue; }
    if (ffep < ffepAnterior) avisos.push(`${prefijo}: el FFEP baja de ${ffepAnterior} a ${ffep}. Nunca bajó: revisalo.`);

    const cambios = [`FFEP ${ffepAnterior} → ${ffep}`];
    let bases = null;
    if (entrada.bases_art9) {
      const minima = Number(entrada.bases_art9.minima);
      const maxima = Number(entrada.bases_art9.maxima);
      if (!(minima > 0) || !(maxima > minima)) { errores.push(`${prefijo}: las bases del art. 9 no se entienden (mínima ${entrada.bases_art9.minima}, máxima ${entrada.bases_art9.maxima}).`); continue; }
      bases = { minima, maxima };
      cambios.push(`bases del art. 9 ${base.bases_art9?.minima}/${base.bases_art9?.maxima} → ${minima}/${maxima}`);
    } else {
      avisos.push(`${prefijo}: se repiten las bases del art. 9 de ${periodoBase} (${base.bases_art9?.minima}/${base.bases_art9?.maxima}). Cambian todos los meses con la movilidad: si tenés las de ${periodo}, ponelas en "bases_art9".`);
    }

    // La misma función que el botón "Copiar del mes anterior": la tabla
    // anterior con el FFEP, las bases y el nombre del mes nuevos. El `id`
    // viene de la lectura y no es un campo del documento.
    const tabla = armarTablaDelMes(base, { periodo, ffep, bases });
    delete tabla.id;
    if (entrada.vigencia) tabla.vigencia = String(entrada.vigencia).trim();

    // El mes que cambian las alícuotas: los regímenes de la carga, en lugar de los copiados.
    if (entrada.regimenes !== undefined) {
      const revision = revisarRegimenes(entrada.regimenes, tabla, base.regimenes);
      revision.errores.forEach((e) => errores.push(`${prefijo}: ${e}`));
      if (revision.errores.length) continue;
      revision.avisos.forEach((a) => avisos.push(`${prefijo}: ${a}`));
      if (iguales(revision.regimenes, base.regimenes)) avisos.push(`${prefijo}: trae "regimenes" y son los mismos de ${periodoBase}.`);
      else cambios.push(`regímenes: ${Object.keys(revision.regimenes).join(", ")} (antes: ${Object.keys(base.regimenes || {}).join(", ")})`);
      tabla.regimenes = revision.regimenes;
    }

    escritos.push({
      ruta: `parametros_contribuciones/${periodo}`,
      campos: tabla,
      reemplaza: Boolean(contribucionesVivas[periodo]),
      titulo: `contribuciones ${periodo} "${tabla.vigencia}", a partir de ${periodoBase}: ${cambios.join("; ")}`,
    });
  }

  return { errores, avisos, escritos: errores.length ? [] : escritos };
}
