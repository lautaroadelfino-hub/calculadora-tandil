// lib/visitas.js
// El contador de visitas del propio sitio: cuánta gente entra a liquidar.ar y
// cuánta llega a ver un recibo. Se mira en /admin → Visitas
// (components/admin/VisitasTab.jsx).
//
// POR QUÉ EXISTE: lo pidió el dueño el 27/12/2026, para medir el tráfico del
// sitio sin depender de Google ni de otro servicio.
//
// QUÉ SE CUENTA: personas, no clics en "Calcular". Quien prueba diez
// categorías aprieta diez veces; y al revés, desde el 1/12/2026 el recibo se
// recalcula solo, y un link compartido lo arma sin que nadie toque el botón.
// Son dos números: cuántas ENTRARON y cuántas CALCULARON (vieron un recibo).
// Cada una cuenta una vez por día, una por semana (de lunes a domingo) y una
// por mes, en hora argentina.
//
// CÓMO SE SABE QUE A ALGUIEN YA SE LO CONTÓ: su navegador guarda una cookie
// con fechas: la última en que se lo contó al entrar y, de cada convenio, la
// última en que vio un recibo. No lleva nada que lo distinga de otro. Con esas
// fechas el servidor sabe si es la primera vez en el día, en la semana y en el
// mes. Es como cuenta a sus usuarios el navegador Brave.
// La cookie la pone el servidor y la página no la puede leer (HttpOnly):
// Safari borra a los siete días sin visitas lo que guarda la página, y la
// misma persona, en un iPhone, contaría dos veces en el mes.
//
// POR QUÉ NO POR LA CONEXIÓN (IP): las computadoras de un estudio contable
// salen todas por la misma, con el mismo Chrome, y contarían como una.
//
// QUÉ SE GUARDA: en Firestore, un documento por día (visitas/AAAA-MM-DD) con
// totales:
//   { dia, entraron: { dia, semana, mes }, calcularon: { dia, semana, mes },
//     convenios: { "comercio-cct-130-75": { dia, semana, mes }, … } }
// "semana" y "mes" son las personas que ese día aparecieron por primera vez en
// esa semana o en ese mes: sumando los días de una semana, o de un mes, salen
// las personas distintas que hubo. De cada persona no se guarda nada: ni la IP,
// ni el navegador, ni lo que calculó.
//
// LO QUE NO PUEDE: quien usa el celular y la compu cuenta como dos, y en modo
// incógnito se cuenta de nuevo cada vez. Sin registro no hay cómo evitarlo.
//
// Acá está todo lo que no toca el entorno ni la red, para poder probarlo. El
// aviso sale de lib/avisoDeVisita.js, lo recibe app/api/visitas/route.js y lo
// escribe lib/visitasEnFirestore.js.
import { esFechaValida } from "./acuerdosPublicados.js";
import { RUTA } from "./avisoDeVisita.js";
import { lunesArgentino } from "./calificaciones.js";
import { hoyArgentina } from "./periodos.js";
import { esPaginaDelSitio } from "./reportes.js";

export const COLECCION = "visitas";
export const COOKIE = "visitas";
/** Cuántos días recuerda el navegador. Con 31 alcanza para no contar dos veces en un mes. */
export const DIAS_DE_LA_COOKIE = 40;
/** El aviso más largo que se lee: {"convenio":"…"}, con un id de hasta 60 letras. */
export const TOPE_DEL_AVISO = 200;

/** En la cookie, la marca de haber entrado. Las demás son ids de convenio. */
const ENTRO = "entro";
const PLAZOS = ["dia", "semana", "mes"];
const ID_DE_CONVENIO = /^[a-z0-9-]{1,60}$/;
const MARCA = /^([a-z0-9-]{1,60}):(.{10})$/;

/** De un día, a qué semana (su lunes) y a qué mes pertenece. */
const PERIODO_DE = {
  dia: (dia) => dia,
  semana: (dia) => lunesArgentino(`${dia}T12:00:00-03:00`),
  mes: (dia) => dia.slice(0, 7),
};

/** Las fechas que trae la cookie, por marca. La que esté mal escrita, o sea de un día que no llegó, no va. */
export function marcasDe(cookie, hoy) {
  const marcas = new Map();
  for (const parte of String(cookie ?? "").split("|")) {
    const m = MARCA.exec(parte);
    if (m && esFechaValida(m[2]) && m[2] <= hoy) marcas.set(m[1], m[2]);
  }
  return marcas;
}

/** La cookie con esas fechas. Va sólo en los avisos (Path), no en cada página que se pide. */
export function cookieDe(marcas) {
  const valor = [...marcas].map(([que, dia]) => `${que}:${dia}`).join("|");
  return `${COOKIE}=${valor}; Path=${RUTA}; Max-Age=${DIAS_DE_LA_COOKIE * 24 * 60 * 60}; HttpOnly; Secure; SameSite=Lax`;
}

/**
 * Lo que suma un aviso, como rutas adentro del documento del día
 * (["entraron", "mes"], ["convenios", "comercio-cct-130-75", "dia"]…). Con
 * `convenioId`, la persona vio un recibo; quien ve un recibo también entró, así
 * que si todavía no se contó su entrada va en el mismo aviso. Vacío: ya estaba
 * contada.
 */
export function sumasDeVisita(marcas, hoy, convenioId = null) {
  /** Los plazos en los que es la primera vez, según la última en que se la contó. */
  const nuevos = (grupo, ultima) =>
    PLAZOS.filter((plazo) => !ultima || PERIODO_DE[plazo](ultima) !== PERIODO_DE[plazo](hoy)).map((plazo) => [...grupo, plazo]);

  const sumas = nuevos(["entraron"], marcas.get(ENTRO));
  if (!convenioId) return sumas;
  const ultimoRecibo = [...marcas].filter(([que]) => que !== ENTRO).map(([, dia]) => dia).sort().at(-1);
  return [...sumas, ...nuevos(["calcularon"], ultimoRecibo), ...nuevos(["convenios", convenioId], marcas.get(convenioId))];
}

/**
 * Los robots que abren la página como un navegador (el de Google, el de Bing,
 * los que miden velocidad o sacan capturas) se presentan con su nombre. Cubot
 * es una marca de celulares.
 */
const ROBOT = /(?<!cu)bot|crawl|spider|slurp|headless|lighthouse|inspectiontool|googleother|pagespeed|gtmetrix|pingdom|ptst/i;
export const esRobot = (navegador) => !navegador || ROBOT.test(navegador);

/** El aviso: {} (entró) o {"convenio":"…"} (vio un recibo de ese convenio). null si no se entiende. */
function entenderAviso(texto) {
  if (typeof texto !== "string" || texto.length > TOPE_DEL_AVISO) return null;
  try {
    const { convenio = null } = JSON.parse(texto);
    return convenio === null || (typeof convenio === "string" && ID_DE_CONVENIO.test(convenio)) ? { convenio } : null;
  } catch {
    return null;
  }
}

/**
 * Atiende un aviso.
 *
 * @param {object} p
 * @param {string|null} p.origen      la cabecera Origin: sólo cuentan los de liquidar.ar.
 * @param {string|null} p.navegador   la cabecera User-Agent, para dejar afuera a los robots. No se guarda.
 * @param {string|undefined} p.cookie lo que trajo la cookie.
 * @param {()=>Promise<string|null>} p.leerAviso  el cuerpo del pedido (null si es demasiado grande).
 * @param {(id:string)=>Promise<boolean>} p.existeConvenio
 * @param {((dia:string, sumas:string[][])=>Promise<void>)|null} p.sumar  null si no hay cuenta con la que escribir:
 *        es la PC o una preview, y ahí no se cuenta.
 * @returns {Promise<{status:number, cookie:string|null}>} 204 haya sumado o no; la cookie, sólo si sumó.
 */
export async function atenderVisita({ origen, navegador, cookie, leerAviso, existeConvenio, sumar, ahora = new Date() }) {
  const sinSumar = (status) => ({ status, cookie: null });
  if (!sumar || !esPaginaDelSitio(origen) || esRobot(navegador)) return sinSumar(204);

  const aviso = entenderAviso(await leerAviso());
  if (!aviso) return sinSumar(400);

  const hoy = hoyArgentina(ahora);
  const marcas = marcasDe(cookie, hoy);
  const sumas = sumasDeVisita(marcas, hoy, aviso.convenio);
  if (!sumas.length) return sinSumar(204);

  try {
    // El id lo manda el navegador: uno inventado agregaría una columna al panel.
    if (aviso.convenio && !(await existeConvenio(aviso.convenio))) return sinSumar(400);
    await sumar(hoy, sumas);
  } catch (e) {
    // Sin cookie: como no se guardó, el próximo aviso lo vuelve a intentar.
    console.error(`[visitas] No se pudo sumar: ${e?.message || e}`);
    return sinSumar(503);
  }

  marcas.set(ENTRO, hoy);
  if (aviso.convenio) marcas.set(aviso.convenio, hoy);
  return { status: 204, cookie: cookieDe(marcas) };
}

// --- Para el panel ---------------------------------------------------------

/** Los días de `desde` a `hasta`, los dos incluidos. */
function diasEntre(desde, hasta) {
  const dias = [];
  const d = new Date(`${desde}T00:00:00Z`);
  for (let dia = desde; dia <= hasta; dia = d.toISOString().slice(0, 10)) {
    dias.push(dia);
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return dias;
}

/**
 * Lo que muestra la pestaña Visitas: `desde`, el primer día que se contó (null
 * si no hay ninguno), y las filas por `dia`, por `semana` y por `mes`, lo más nuevo
 * primero. Cada fila lleva cuántas personas distintas entraron y calcularon en
 * ese período, y cuántas calcularon en cada convenio. Los días sin nada también
 * van: uno en cero después de haber empezado es la señal de que se dejó de contar.
 */
export function resumenDeVisitas(documentos = [], hoy = hoyArgentina()) {
  const porDia = new Map(documentos.filter((d) => esFechaValida(d?.dia) && d.dia <= hoy).map((d) => [d.dia, d]));
  const desde = [...porDia.keys()].sort()[0] ?? null;
  const dias = diasEntre(desde ?? hoy, hoy);

  const filasPor = (plazo) => {
    const periodoDe = PERIODO_DE[plazo];
    const cuantas = (grupo) => Number(grupo?.[plazo]) || 0;
    const filas = new Map();
    for (const dia of dias) {
      const clave = periodoDe(dia);
      if (!filas.has(clave)) filas.set(clave, { clave, entraron: 0, calcularon: 0, convenios: {}, enCurso: clave === periodoDe(hoy) });
      const fila = filas.get(clave);
      const d = porDia.get(dia);
      fila.entraron += cuantas(d?.entraron);
      fila.calcularon += cuantas(d?.calcularon);
      for (const [id, grupo] of Object.entries(d?.convenios ?? {})) fila.convenios[id] = (fila.convenios[id] ?? 0) + cuantas(grupo);
    }
    return [...filas.values()].reverse();
  };
  return { desde, dia: filasPor("dia"), semana: filasPor("semana"), mes: filasPor("mes") };
}
