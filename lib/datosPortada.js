// lib/datosPortada.js
// Lo que la portada lee de Firestore además de los convenios (22/12/2026): el
// último acuerdo de cada uno, las novedades, la escala que rige en cada
// convenio y la tabla de contribuciones del mes. Qué se muestra de todo eso
// está en lib/portada.js.
//
// Ninguna de estas lecturas tumba la portada: si una falla, lo suyo no sale y
// lo demás sí.
//
// Por convenio son dos lecturas (el mes que rige y el anterior, para decir
// cuánto cambió). No se lista qué meses tiene cargados: el último está en
// `ultimo_periodo`, y Cloudflare corta un pedido que hace más de cincuenta.

import { leerDocumento, listarColeccion } from "./firestoreRest";
import { ultimoAcuerdoPorConvenio } from "./acuerdosPublicados";
import { CAMPOS_DE_NOVEDAD } from "./novedadesPublicadas";
import { esPeriodoValido, mesAnterior, periodoActual } from "./periodos";
import { novedadesDeLaPortada, resumenDeEscala, valoresParaLiquidar } from "./portada";

const LECTOR_REAL = { leerDocumento, listarColeccion };
/** De los acuerdos, sólo lo que hace falta para el renglón "Último acuerdo". */
const CAMPOS_DE_ACUERDO = ["convenioId", "fecha", "published"];

/** La escala que rige hoy en un convenio, resumida; null si no tiene o no se pudo leer. */
async function escalaQueRige(io, convenio, hoy) {
  const ultimo = convenio.ultimo_periodo;
  if (!esPeriodoValido(ultimo)) return null;
  const periodo = ultimo < hoy ? ultimo : hoy;
  const leer = (p) => io.leerDocumento(`convenios/${convenio.id}/escalas/${p}`).catch(() => null);
  const [escala, anterior] = await Promise.all([leer(periodo), leer(mesAnterior(periodo))]);
  return resumenDeEscala(periodo, escala, anterior);
}

/** Los valores del mes. Si el mes en curso todavía no está cargado, los del anterior, con su nombre. */
async function valoresDelMes(io, hoy) {
  for (const periodo of [hoy, mesAnterior(hoy)]) {
    const tabla = await io.leerDocumento(`parametros_contribuciones/${periodo}`).catch(() => null);
    if (tabla) return valoresParaLiquidar(periodo, tabla);
  }
  return null;
}

/**
 * @param pedirConvenios función que devuelve la lista de convenios (la comparte con la metadata); si falla, lanza
 * @returns {{ convenios: object[], ultimosAcuerdos: object, novedades: object[], escalas: object, valores: object|null }}
 */
export async function cargarPortada(pedirConvenios, io = LECTOR_REAL, hoy = periodoActual()) {
  // Las que no dependen de los convenios salen junto con ellos.
  const acuerdos = io.listarColeccion("acuerdos", { campos: CAMPOS_DE_ACUERDO }).catch(() => []);
  const novedades = io.listarColeccion("novedades", { campos: CAMPOS_DE_NOVEDAD }).catch(() => []);
  const valores = valoresDelMes(io, hoy);
  const convenios = (await pedirConvenios()).filter((c) => c.activo !== false);
  const escalas = await Promise.all(convenios.map((c) => escalaQueRige(io, c, hoy)));
  const nombres = Object.fromEntries(convenios.map((c) => [c.id, c.nombre]));
  return {
    convenios,
    ultimosAcuerdos: ultimoAcuerdoPorConvenio(await acuerdos),
    novedades: novedadesDeLaPortada(await novedades, nombres),
    escalas: Object.fromEntries(convenios.map((c, i) => [c.id, escalas[i]]).filter(([, e]) => e)),
    valores: await valores,
  };
}
