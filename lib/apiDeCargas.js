// lib/apiDeCargas.js
// La API de cargas: publicar escalas y la tabla de contribuciones de un mes
// con un pedido a https://liquidar.ar/api/cargas, sin la PC del dueño ni la
// contraseña de admin. La pidió el dueño el 14/12/2026 ("para poder hacer
// cargas desde acá o desde cualquier otro lado"). Desde el 15/12/2026 publica
// también lo que acompaña a una escala: la entrada de Acuerdos, con su
// archivo, y la novedad ("mi objetivo a largo plazo es automatizar esto"). Y
// desde el 18/12/2026, las reglas de cálculo de un convenio, desde la copia
// que descarga el panel (lib/cargaDeReglas.js): el dueño preguntó por qué las
// de Camioneros no iban por acá y eligió ampliarla. Desde el 21/12/2026 una
// novedad puede traer su nota, el artículo completo (lib/notas.js).
//
// Recibe lo mismo que lee scripts/cargarMes.mjs de una carpeta (el carga.json,
// el texto de cada CSV, el de la copia del convenio y los archivos de los
// acuerdos) y arma el plan con
// planDeCarga (lib/cargaDeMes.js), la función del script, y con
// planDePublicaciones (lib/cargaDePublicaciones.js): las revisiones son las
// del panel. Acá está todo lo demás, sin leer el entorno ni la red, para
// poder probarlo entero:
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
//     todo, o nada;
//   - el archivo de un acuerdo se sube a Storage antes de esa operación, y el
//     documento se escribe con la dirección que devolvió la subida. Si la
//     operación falla después, el archivo queda subido y nadie lo enlaza: la
//     carga siguiente lo pisa;
//   - `{"comprobar": true}` no carga nada: dice si la clave y la cuenta de
//     cargas andan, y el UID de la cuenta (el que va en las reglas).
//
// La ruta (app/api/cargas/route.js) lee el entorno y le pasa a `atenderCarga`
// con qué leer y escribir (lib/cargasEnFirestore.js).

import { planDeCarga } from "./cargaDeMes.js";
import { planDePublicaciones, tienePublicaciones } from "./cargaDePublicaciones.js";
import { TAMANO_MAXIMO_BYTES } from "./acuerdosPublicados.js";
import { CAMPOS_DEL_CONVENIO_AL_PUBLICAR } from "./publicarEscala.js";
import { CAMPOS_DEL_CONVENIO_CON_REGLAS } from "./cargaDeReglas.js";

/** El texto más grande que se acepta (el carga.json y los CSV). Los tres meses de Comercio pesan unos 30 KB. */
export const TOPE_DEL_CUERPO = 1_000_000;
/** Cuántos archivos de acuerdos entran en una carga. La escala de un mes es uno. */
export const ARCHIVOS_POR_CARGA = 5;
/** El pedido más grande que se acepta cuando trae archivos: lo que pesa uno (10 MB), con margen para el resto. */
export const TOPE_CON_ARCHIVOS = 12_000_000;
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
  // Un acuerdo que ya existe conserva el id que le dio el panel (letras y números al azar).
  /^acuerdos\/[A-Za-z0-9-]{1,200}$/,
  /^novedades\/[a-z0-9-]{3,120}$/,
];
/**
 * Lo único que esta API escribe de un convenio: lo que cambia al publicar una
 * escala y, desde el 18/12/2026, sus reglas. Nunca el documento entero. Es la
 * misma lista que firestore.rules le deja cambiar a la cuenta de cargas.
 */
export const CAMPOS_DEL_CONVENIO_QUE_ESCRIBE = [...new Set([...CAMPOS_DEL_CONVENIO_AL_PUBLICAR, ...CAMPOS_DEL_CONVENIO_CON_REGLAS])];
const ES_UN_CONVENIO = RUTAS_PERMITIDAS[0];

const bytes = (texto) => new TextEncoder().encode(texto);

/** El SHA-256, en hexadecimal, de un texto o de los bytes de un archivo. */
async function sha256(dato) {
  const resumen = await crypto.subtle.digest("SHA-256", typeof dato === "string" ? bytes(dato) : dato);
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
function loQueHabia(plan, { convenio, escalasVivas, contribucionesVivas, acuerdosVivos = [], novedadesVivas = [] }) {
  const antes = {};
  for (const e of plan.escritos) {
    const partes = e.ruta.split("/");
    if (partes[0] === "parametros_contribuciones") antes[e.ruta] = sinId(contribucionesVivas[partes[1]]);
    else if (partes[0] === "acuerdos") antes[e.ruta] = sinId(acuerdosVivos.find((a) => a.id === partes[1]));
    else if (partes[0] === "novedades") antes[e.ruta] = sinId(novedadesVivas.find((n) => n.id === partes[1]));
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
    // Con máscara no se reemplaza la escala: se le suman valores, y sus categorías quedan como están.
    if (partes[0] !== "convenios" || partes.length !== 4 || !e.reemplaza || e.mascara) continue;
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
 * @param {()=>Promise<string|{texto:string, archivos:Object<string,{bytes:Uint8Array}>}|null>} p.leerCuerpo
 *        devuelve el cuerpo del pedido sin interpretar: el texto, o el texto y los archivos que lo acompañan, por
 *        nombre (null si es demasiado grande). Se llama recién después de comprobar la clave: a quien no la tiene
 *        no se le lee nada.
 * @param {{clave?:string}} p.entorno   la clave configurada en el sitio.
 * @param {object} p.base
 * @param {(manifiesto:object)=>Promise<{convenio:object|null, escalasVivas:object, contribucionesVivas:object, acuerdosVivos?:object[], novedadesVivas?:object[], conveniosVivos?:object[]}>} p.base.leer
 *        lo que hay hoy en la base, sin caché.
 * @param {((carga:{escritos:object[], respaldo:{ruta:string,campos:object}})=>Promise<void>)|null} p.base.escribir
 *        escribe todo en una sola operación; null si el sitio no tiene con qué.
 * @param {((archivo:{ruta:string, tipo:string, bytes:Uint8Array})=>Promise<{url:string}>)|null} [p.base.subir]
 *        deja un archivo en Storage y devuelve su dirección de descarga; null si el sitio no tiene dónde.
 * @param {(()=>Promise<{uid:string}>)|null} [p.base.comprobar]  inicia sesión con la cuenta de cargas y dice quién es.
 * @param {(()=>Promise<unknown>)|null} [p.base.avisarFeed]  le avisa al hub de Google que cambió el feed de las
 *        novedades (lib/feedDeNovedades.js). Se llama sólo si se escribió alguna novedad, después de escribir.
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

  let cuerpo = null;
  try { cuerpo = await leerCuerpo(); } catch { cuerpo = null; }
  // Sin archivos el cuerpo es el texto; con archivos, el texto y los archivos.
  const texto = typeof cuerpo === "string" ? cuerpo : cuerpo && cuerpo.texto;
  const adjuntos = (cuerpo && typeof cuerpo === "object" && cuerpo.archivos) || {};
  if (typeof texto !== "string" || bytes(texto).length > TOPE_DEL_CUERPO) return respuesta(413, { error: "La carga es demasiado grande." });
  let pedido;
  try { pedido = JSON.parse(texto); } catch { return respuesta(400, { error: "El cuerpo del pedido no es JSON." }); }

  if (esObjeto(pedido) && pedido.comprobar === true) {
    if (typeof base.comprobar !== "function") return respuesta(503, { error: "La API de cargas no tiene configurada la cuenta con la que escribe." });
    try {
      const { uid } = await base.comprobar();
      return respuesta(200, { modo: "comprobacion", cuenta: { uid }, archivos: typeof base.subir === "function" });
    } catch (e) {
      return respuesta(502, { error: `La cuenta de cargas no anda: ${e && e.message ? e.message : "sin detalle"}` });
    }
  }
  if (!esObjeto(pedido) || !esObjeto(pedido.manifiesto)) return respuesta(400, { error: 'Falta "manifiesto": el contenido del carga.json.' });

  const { manifiesto } = pedido;
  const csv = pedido.csv === undefined ? {} : pedido.csv;
  if (!esObjeto(csv) || Object.entries(csv).some(([nombre, contenido]) => !NOMBRE_DE_CSV.test(nombre) || typeof contenido !== "string")) {
    return respuesta(400, { error: '"csv" tiene que ser un objeto con el texto de cada archivo, por nombre.' });
  }
  // La copia de un convenio, para cargar sus reglas: texto, como los CSV.
  const json = pedido.json === undefined ? {} : pedido.json;
  if (!esObjeto(json) || Object.entries(json).some(([nombre, contenido]) => !NOMBRE_DE_CSV.test(nombre) || typeof contenido !== "string")) {
    return respuesta(400, { error: '"json" tiene que ser un objeto con el texto de cada archivo, por nombre.' });
  }
  const nombres = Object.keys(adjuntos);
  if (!esObjeto(adjuntos) || nombres.some((nombre) => !NOMBRE_DE_CSV.test(nombre) || !(adjuntos[nombre] && ArrayBuffer.isView(adjuntos[nombre].bytes)))) {
    return respuesta(400, { error: "Los archivos de la carga tienen que llegar con un nombre simple, sin carpetas." });
  }
  if (nombres.length > ARCHIVOS_POR_CARGA) return respuesta(413, { error: `Una carga lleva hasta ${ARCHIVOS_POR_CARGA} archivos, y llegaron ${nombres.length}.` });
  // El convenio termina en la ruta de un documento: no puede traer barras ni puntos.
  if (manifiesto.convenio !== undefined && !ID_DE_CONVENIO.test(String(manifiesto.convenio))) {
    return respuesta(400, { error: `El convenio "${manifiesto.convenio}" no es un id válido.` });
  }

  let estado;
  try { estado = await base.leer(manifiesto); } catch (e) {
    return respuesta(502, { error: `No se pudo leer la base: ${e && e.message ? e.message : "sin detalle"}` });
  }

  // Lo que el plan necesita saber de cada archivo. El peso se revisa antes de calcular nada: uno de más no se recorre.
  const archivos = {};
  for (const nombre of nombres) {
    const contenido = adjuntos[nombre].bytes;
    const entra = contenido.length <= TAMANO_MAXIMO_BYTES;
    archivos[nombre] = { tamano: contenido.length, sha256: entra ? await sha256(contenido) : null, inicio: Array.from(contenido.subarray(0, 8)) };
  }

  // Dos planes, uno por mitad: el del mes (escalas, contribuciones y las reglas
  // del convenio) y el de lo que lo acompaña (acuerdos y novedades). Una carga
  // puede traer una sola.
  const conPublicaciones = tienePublicaciones(manifiesto);
  const tiene = (obj) => Object.keys(obj || {}).some((k) => !k.startsWith("_"));
  const delMes = conPublicaciones && !tiene(manifiesto.escalas) && !tiene(manifiesto.contribuciones) && manifiesto.reglas === undefined
    ? { errores: [], avisos: [], escritos: [] }
    : planDeCarga({ manifiesto, csv, json, ...estado });
  const publicaciones = conPublicaciones || nombres.length
    ? planDePublicaciones({ manifiesto, archivos, convenio: estado.convenio, acuerdosVivos: estado.acuerdosVivos || [], novedadesVivas: estado.novedadesVivas || [], conveniosVivos: estado.conveniosVivos || null })
    : { errores: [], avisos: [], escritos: [], sinCambios: [], notas: [] };
  const errores = [...delMes.errores, ...publicaciones.errores.filter((e) => !delMes.errores.includes(e))];
  const plan = {
    // Si una mitad no se puede publicar, la otra tampoco: una escala no sale sin su acuerdo, ni al revés.
    escritos: errores.length ? [] : [...delMes.escritos, ...publicaciones.escritos],
    avisos: [...delMes.avisos, ...publicaciones.avisos],
  };
  if (errores.length) return respuesta(422, { error: "La carga no se puede publicar.", errores, avisos: plan.avisos });
  const fuera = plan.escritos.find((e) => !RUTAS_PERMITIDAS.some((r) => r.test(e.ruta)));
  if (fuera) return respuesta(422, { error: `La API de cargas no escribe en "${fuera.ruta}".`, errores: [], avisos: plan.avisos });
  // De un convenio, sólo sus campos de la lista, y nunca el documento entero.
  const deMas = plan.escritos.find((e) => ES_UN_CONVENIO.test(e.ruta) && !(Array.isArray(e.mascara) && e.mascara.length && e.mascara.every((c) => CAMPOS_DEL_CONVENIO_QUE_ESCRIBE.includes(c))));
  if (deMas) return respuesta(422, { error: `La API de cargas no escribe esos campos de "${deMas.ruta}".`, errores: [], avisos: plan.avisos });

  const antes = loQueHabia(plan, estado);
  const borra = loQueBorra(plan, estado.escalasVivas || {});
  const huella = await huellaDe({ escritos: plan.escritos, antes });
  const resumen = {
    escritos: plan.escritos.map((e) => ({ ruta: e.ruta, reemplaza: e.reemplaza, titulo: e.titulo })),
    // Los archivos que se subirían a Storage, y lo que ya está publicado tal cual y no se toca.
    sube: plan.escritos.filter((e) => e.sube).map((e) => ({ archivo: e.sube.nombre, ruta: e.sube.ruta, bytes: e.sube.tamano, sha256: e.sube.sha256 })),
    sin_cambios: publicaciones.sinCambios,
    avisos: plan.avisos,
    borra,
    huella,
    // De qué novedades entró la nota. Va sólo si hay alguna: quien manda la
    // carga (scripts/cargarMes.mjs) lo busca para saber que esta API las
    // conoce; la de antes del 21/12/2026 pasaba el campo por alto.
    ...(publicaciones.notas.length ? { notas: publicaciones.notas } : {}),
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
  // Todo lo de la carga ya está publicado tal cual: no hay nada que escribir ni que respaldar.
  if (!plan.escritos.length) return respuesta(200, { modo: "sin_cambios", ...resumen });
  if (typeof base.escribir !== "function") return respuesta(503, { error: "La API de cargas no tiene configurada la cuenta con la que escribe." });
  if (resumen.sube.length && typeof base.subir !== "function") {
    return respuesta(503, { error: "La API de cargas no tiene configurado dónde guardar los archivos: falta NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET.", ...resumen });
  }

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
      sube: resumen.sube,
      avisos: plan.avisos,
      // Como texto: los nombres de las categorías son claves de un mapa, y un
      // mapa así de grande llena los índices de Firestore sin servir de nada.
      antes: antesComoTexto,
    },
  };

  // Primero los archivos: el documento de un acuerdo lleva la dirección que
  // devuelve la subida. La hora va como la guarda el panel, en texto.
  const escritos = [];
  for (const { sube, sello, ...escrito } of plan.escritos) {
    const alAplicar = {};
    if (sube) {
      try {
        const subido = await base.subir({ ruta: sube.ruta, tipo: sube.tipo, bytes: adjuntos[sube.nombre].bytes });
        if (!subido || typeof subido.url !== "string" || !subido.url) throw new Error("la subida no devolvió la dirección del archivo.");
        alAplicar.archivoUrl = subido.url;
      } catch (e) {
        return respuesta(502, { error: `No se escribió nada en la base: no se pudo subir "${sube.nombre}": ${e && e.message ? e.message : "Storage no lo aceptó."}`, ...resumen });
      }
    }
    if (sello) alAplicar[sello] = ahora.toISOString();
    if (!Object.keys(alAplicar).length) { escritos.push(escrito); continue; }
    escritos.push({
      ...escrito,
      campos: { ...escrito.campos, ...alAplicar },
      ...(escrito.mascara ? { mascara: [...escrito.mascara, ...Object.keys(alAplicar)] } : {}),
    });
  }

  try { await base.escribir({ escritos, respaldo }); } catch (e) {
    return respuesta(502, { error: `No se escribió nada: ${e && e.message ? e.message : "la base no aceptó la carga"}`, ...resumen });
  }
  // Si la carga escribió alguna novedad, cambió el feed: se le avisa al hub de
  // Google (desde el 21/12/2026). El aviso no cambia la respuesta: la carga ya
  // está escrita, y si el hub no contesta Google lee el feed igual, más tarde.
  if (typeof base.avisarFeed === "function" && escritos.some((e) => String(e.ruta).split("/")[0] === "novedades")) {
    try { await base.avisarFeed(); } catch { /* el aviso nunca frena una carga */ }
  }
  return respuesta(200, { modo: "aplicado", carga: id, ...resumen });
}
