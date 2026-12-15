// lib/apiDeCargas.js
// La API de cargas: publicar escalas y la tabla de contribuciones de un mes
// con un pedido a https://liquidar.ar/api/cargas, sin la PC del dueño ni la
// contraseña de admin. La pidió el dueño el 14/12/2026 ("para poder hacer
// cargas desde acá o desde cualquier otro lado").
//
// Recibe lo mismo que lee scripts/cargarMes.mjs de una carpeta (el carga.json
// y el texto de cada CSV) y arma el plan con la misma función, planDeCarga
// (lib/cargaDeMes.js): las revisiones son las del panel. Acá está todo lo
// demás, sin leer el entorno ni la red, para poder probarlo entero:
//
//   - quién puede llamarla: una clave larga en `Authorization: Bearer …`. Si
//     el sitio no tiene la clave configurada, la API no existe (503): nunca
//     queda abierta por un olvido;
//   - dos pasos. El ensayo no escribe y devuelve el plan con su huella.
//     Aplicar exige esa huella: si la carga o la base cambiaron desde el
//     ensayo, la huella es otra y no se escribe nada. Lo que se publica es
//     exactamente lo que se revisó;
//   - borrar categorías se confirma aparte (`aceptar_borrados`);
//   - cada carga aplicada deja en `cargas/<id>` lo que había antes en cada
//     documento que tocó, y entra en la misma operación que la carga: o entra
//     todo, o nada.
//
// La ruta (app/api/cargas/route.js) lee el entorno y le pasa a `atenderCarga`
// con qué leer y escribir (lib/cargasEnFirestore.js).

import { planDeCarga } from "./cargaDeMes.js";

/** El cuerpo más grande que se acepta. Los tres meses de Comercio con sus CSV pesan unos 30 KB. */
export const TOPE_DEL_CUERPO = 1_000_000;
/** Una clave más corta que esto no se acepta ni aunque esté configurada. */
export const LARGO_MINIMO_DE_CLAVE = 32;
/** Un documento de Firestore no pasa de 1 MiB: el respaldo tiene que entrar. */
export const TOPE_DEL_RESPALDO = 900_000;

const ID_DE_CONVENIO = /^[a-z0-9-]{1,60}$/;
const NOMBRE_DE_CSV = /^[A-Za-z0-9._-]{1,120}$/;
// Lo único que esta API puede escribir, pase lo que pase con el plan.
const RUTAS_PERMITIDAS = [
  /^convenios\/[a-z0-9-]{1,60}$/,
  /^convenios\/[a-z0-9-]{1,60}\/escalas\/\d{4}-\d{2}$/,
  /^parametros_contribuciones\/\d{4}-\d{2}$/,
];

const bytes = (texto) => new TextEncoder().encode(texto);

async function sha256(texto) {
  const resumen = await crypto.subtle.digest("SHA-256", bytes(texto));
  return Array.from(new Uint8Array(resumen), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** JSON con las claves ordenadas: dos objetos iguales dan el mismo texto, vengan en el orden que vengan. */
export function canonico(valor) {
  if (Array.isArray(valor)) return `[${valor.map((v) => canonico(v === undefined ? null : v)).join(",")}]`;
  if (valor && typeof valor === "object") {
    return `{${Object.keys(valor).filter((k) => valor[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonico(valor[k])}`).join(",")}}`;
  }
  return JSON.stringify(valor === undefined ? null : valor);
}

/**
 * ¿La clave que llegó es la configurada? Se comparan los resúmenes y no los
 * textos, recorriéndolos enteros: el tiempo que tarda no dice cuántas letras
 * coinciden.
 */
export async function claveCorrecta(recibida, esperada) {
  if (typeof recibida !== "string" || typeof esperada !== "string" || !recibida || !esperada) return false;
  const [a, b] = await Promise.all([sha256(recibida), sha256(esperada)]);
  let distintos = 0;
  for (let i = 0; i < a.length; i++) distintos |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return distintos === 0;
}

/** La huella de un plan: lo que se escribiría y lo que hay hoy en esos documentos. */
export const huellaDe = ({ escritos, antes }) =>
  sha256(canonico({ escritos: escritos.map((e) => ({ ruta: e.ruta, campos: e.campos, mascara: e.mascara || null })), antes }));

const respuesta = (status, cuerpo) => ({ status, cuerpo });
const esObjeto = (x) => Boolean(x) && typeof x === "object" && !Array.isArray(x);

/** Lo que hay hoy en cada documento que el plan toca (null si no existe). Del convenio, sólo los campos que se escriben. */
function loQueHabia(plan, { convenio, escalasVivas, contribucionesVivas }) {
  const antes = {};
  for (const e of plan.escritos) {
    const partes = e.ruta.split("/");
    if (partes[0] === "parametros_contribuciones") antes[e.ruta] = sinId(contribucionesVivas[partes[1]]);
    else if (partes.length === 4) antes[e.ruta] = sinId(escalasVivas[partes[3]]);
    else antes[e.ruta] = convenio ? Object.fromEntries((e.mascara || []).map((c) => [c, convenio[c] === undefined ? null : convenio[c]])) : null;
  }
  return antes;
}

// El `id` lo agrega la lectura de una colección; no es un campo del documento.
function sinId(doc) {
  if (!doc) return null;
  const { id: _id, ...campos } = doc;
  return campos;
}

/** Las categorías que hoy están en un mes y que la carga dejaría afuera. */
function loQueBorra(plan, escalasVivas) {
  const borra = [];
  for (const e of plan.escritos) {
    const partes = e.ruta.split("/");
    if (partes.length !== 4 || !e.reemplaza) continue;
    const habia = Object.keys((escalasVivas[partes[3]] && escalasVivas[partes[3]].categorias) || {});
    const quedan = new Set(Object.keys(e.campos.categorias || {}));
    const categorias = habia.filter((c) => !quedan.has(c)).sort((a, b) => a.localeCompare(b));
    if (categorias.length) borra.push({ periodo: partes[3], categorias });
  }
  return borra;
}

/**
 * Atiende un pedido a la API de cargas.
 *
 * @param {object} p
 * @param {string|null} p.autorizacion  la cabecera Authorization tal como llegó.
 * @param {()=>Promise<string|null>} p.leerCuerpo  devuelve el cuerpo del pedido sin interpretar (null si es
 *        demasiado grande). Se llama recién después de comprobar la clave: a quien no la tiene no se le lee nada.
 * @param {{clave?:string}} p.entorno   la clave configurada en el sitio.
 * @param {object} p.base
 * @param {(manifiesto:object)=>Promise<{convenio:object|null, escalasVivas:object, contribucionesVivas:object}>} p.base.leer
 *        lo que hay hoy en la base, sin caché.
 * @param {((carga:{escritos:object[], respaldo:{ruta:string,campos:object}})=>Promise<void>)|null} p.base.escribir
 *        escribe todo en una sola operación; null si el sitio no tiene con qué.
 * @param {Date} [p.ahora]
 * @returns {Promise<{status:number, cuerpo:object}>}
 */
export async function atenderCarga({ autorizacion, leerCuerpo, entorno = {}, base, ahora = new Date() }) {
  const clave = typeof entorno.clave === "string" ? entorno.clave.trim() : "";
  // Los dos casos apagan la API; el mensaje dice cuál es, para no tener que adivinar mirando el panel de Cloudflare.
  if (!clave) return respuesta(503, { error: "La API de cargas no está configurada en este sitio: falta CARGAS_CLAVE." });
  if (clave.length < LARGO_MINIMO_DE_CLAVE) {
    // Se dice el largo: una clave así de corta no se acepta nunca, y saber cuánto mide
    // deja ver qué valor quedó cargado (otra variable, una clave vieja, una cortada al pegar).
    return respuesta(503, { error: `La API de cargas no está configurada en este sitio: CARGAS_CLAVE tiene ${clave.length} caracteres y hacen falta ${LARGO_MINIMO_DE_CLAVE} o más.` });
  }

  const recibida = /^Bearer\s+(\S+)\s*$/i.exec(autorizacion || "");
  if (!recibida || !(await claveCorrecta(recibida[1], clave))) return respuesta(401, { error: "Falta la clave de cargas, o no es la correcta." });

  let texto = null;
  try { texto = await leerCuerpo(); } catch { texto = null; }
  if (typeof texto !== "string" || bytes(texto).length > TOPE_DEL_CUERPO) return respuesta(413, { error: "La carga es demasiado grande." });
  let pedido;
  try { pedido = JSON.parse(texto); } catch { return respuesta(400, { error: "El cuerpo del pedido no es JSON." }); }
  if (!esObjeto(pedido) || !esObjeto(pedido.manifiesto)) return respuesta(400, { error: 'Falta "manifiesto": el contenido del carga.json.' });

  const { manifiesto } = pedido;
  const csv = pedido.csv === undefined ? {} : pedido.csv;
  if (!esObjeto(csv) || Object.entries(csv).some(([nombre, contenido]) => !NOMBRE_DE_CSV.test(nombre) || typeof contenido !== "string")) {
    return respuesta(400, { error: '"csv" tiene que ser un objeto con el texto de cada archivo, por nombre.' });
  }
  // El convenio termina en la ruta de un documento: no puede traer barras ni puntos.
  if (manifiesto.convenio !== undefined && !ID_DE_CONVENIO.test(String(manifiesto.convenio))) {
    return respuesta(400, { error: `El convenio "${manifiesto.convenio}" no es un id válido.` });
  }

  let estado;
  try { estado = await base.leer(manifiesto); } catch (e) {
    return respuesta(502, { error: `No se pudo leer la base: ${e && e.message ? e.message : "sin detalle"}` });
  }

  const plan = planDeCarga({ manifiesto, csv, ...estado });
  if (plan.errores.length) return respuesta(422, { error: "La carga no se puede publicar.", errores: plan.errores, avisos: plan.avisos });
  const fuera = plan.escritos.find((e) => !RUTAS_PERMITIDAS.some((r) => r.test(e.ruta)));
  if (fuera) return respuesta(422, { error: `La API de cargas no escribe en "${fuera.ruta}".`, errores: [], avisos: plan.avisos });

  const antes = loQueHabia(plan, estado);
  const borra = loQueBorra(plan, estado.escalasVivas || {});
  const huella = await huellaDe({ escritos: plan.escritos, antes });
  const resumen = {
    escritos: plan.escritos.map((e) => ({ ruta: e.ruta, reemplaza: e.reemplaza, titulo: e.titulo })),
    avisos: plan.avisos,
    borra,
    huella,
  };

  if (pedido.aplicar !== true) return respuesta(200, { modo: "ensayo", ...resumen });

  if (typeof pedido.huella !== "string" || !pedido.huella) {
    return respuesta(400, { error: 'Para aplicar hace falta la "huella" que devolvió el ensayo.', ...resumen });
  }
  if (pedido.huella !== huella) {
    return respuesta(409, { error: "La carga o la base cambiaron desde el ensayo: la huella no coincide. No se escribió nada. Revisá el plan de nuevo.", ...resumen });
  }
  if (borra.length && pedido.aceptar_borrados !== true) {
    return respuesta(409, { error: 'Esta carga borra categorías que hoy están cargadas. No se escribió nada. Si es lo que querés, mandá "aceptar_borrados": true.', ...resumen });
  }
  if (typeof base.escribir !== "function") return respuesta(503, { error: "La API de cargas no tiene configurada la cuenta con la que escribe." });

  const id = `${ahora.toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z")}-${huella.slice(0, 8)}`;
  const antesComoTexto = JSON.stringify(antes);
  if (bytes(antesComoTexto).length > TOPE_DEL_RESPALDO) {
    return respuesta(413, { error: "Lo que esta carga reemplaza no entra en un respaldo. Partila en cargas más chicas.", ...resumen });
  }
  const respaldo = {
    ruta: `cargas/${id}`,
    campos: {
      creadoEl: ahora,
      convenio: manifiesto.convenio || null,
      huella,
      escritos: resumen.escritos,
      avisos: plan.avisos,
      // Como texto: los nombres de las categorías son claves de un mapa, y un
      // mapa así de grande llena los índices de Firestore sin servir de nada.
      antes: antesComoTexto,
    },
  };

  try { await base.escribir({ escritos: plan.escritos, respaldo }); } catch (e) {
    return respuesta(502, { error: `No se escribió nada: ${e && e.message ? e.message : "la base no aceptó la carga"}`, ...resumen });
  }
  return respuesta(200, { modo: "aplicado", carga: id, ...resumen });
}
