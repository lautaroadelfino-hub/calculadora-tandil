// lib/novedadesPublicadas.js
// Qué novedades se muestran y en qué orden: las publicadas, de la más nueva a
// la más vieja. Es la misma regla que getNovedades() en lib/novedades.js, pero
// pura (sin Firestore), para poder aplicarla en el servidor y en los tests.
//
// Desde octubre de 2026 una novedad puede llevar `convenioId`: es una novedad
// de ese sindicato y se ve en /novedades/<convenio>. Sin el campo es general:
// no es de un convenio solo (lo que dice su chip está en SECCION_GENERAL). La
// lista general (/novedades) muestra todas, con y sin convenio.
//
// Desde el 22/12/2026 las generales se ven también en la página de cada
// convenio, con su chip (novedadesDeUnConvenio). Lo pidió el dueño
// ("Sumarlas") cuando el chip pasó a decir "Todos los convenios": en
// "Novedades de Camioneros" no estaban ni el FAL ni la versión de SICOSS, que
// también son de Camioneros.
//
// Desde el 27/11/2026 puede llevar también `detalle`: dos o tres líneas con lo
// que cambió, que se leen debajo del título. Con el título solo, las páginas
// de novedades no tenían casi texto y el lector tenía que salir de la página
// para enterarse del porcentaje de un acuerdo.
//
// Desde el 21/12/2026 están acá también el título y la descripción de
// /novedades, cuántas novedades muestra y qué dice el botón de cada una: el
// feed (lib/feedDeNovedades.js) usa lo mismo que la página.
import { idDeNotaEnRuta } from "./notas.js";

/** El título y la descripción de /novedades. Son también los del feed. */
export const TITULO_DE_NOVEDADES = "Novedades de paritarias y escalas salariales";
export const DESCRIPCION_DE_NOVEDADES = "Novedades de liquidar.ar: paritarias, escalas y avisos de cada convenio, y cambios de la calculadora.";

/**
 * Cuántas entran en la página de todas, y en el feed. Las más viejas siguen
 * en la página de su convenio. Es también el tope de las generales en la
 * página de un convenio.
 */
export const EN_LA_TAPA = 20;

/** Cuántas novedades propias entran en la página de un convenio. */
export const PROPIAS_DE_UN_CONVENIO = 50;

/** Dónde está el feed de las novedades (lib/feedDeNovedades.js). */
export const RUTA_DEL_FEED = "/novedades/feed.xml";

/**
 * Lo que las páginas públicas piden de cada novedad a la API REST. La nota
 * (lib/notas.js) no está en la lista: la lee entera sólo su página.
 */
export const CAMPOS_DE_NOVEDAD = ["date", "title", "detalle", "url", "tag", "published", "convenioId"];

/**
 * Qué dice el botón de una novedad, según adónde lleva; null si no lleva
 * botón. Sin link, o con uno a un índice (todos los acuerdos, todas las
 * novedades, la portada), no hay botón: el dueño marcó que las novedades que
 * llevaban "a ningún lado o al índice de todos los convenios" no servían.
 * La página de una nota no es un índice: lleva botón.
 */
export function textoDelBoton(url) {
  const destino = String(url || "").trim();
  if (!destino) return null;
  if (/^https?:\/\//i.test(destino)) return "Ver la fuente";
  if (idDeNotaEnRuta(destino)) return "Leer la nota";
  const partes = destino.split(/[?#]/)[0].split("/").filter(Boolean);
  if (partes[0] === "acuerdos") {
    if (partes.length >= 3) return /^escala/i.test(partes[2]) ? "Ver la escala" : "Ver el acuerdo";
    return partes.length === 2 ? "Ver los acuerdos" : null;
  }
  if (partes[0] === "calcular") return partes.length >= 2 ? "Calcular" : null;
  if (partes.length === 0 || partes[0] === "novedades") return null;
  return "Ver más";
}

/**
 * Lo que dice el chip de una novedad general, la que no es de un convenio
 * solo: el FAL, las contribuciones, la versión de SICOSS, los cambios de la
 * calculadora. Lo eligió el dueño el 22/12/2026. Hasta ese día decía "El
 * sitio" ("eso de «el sitio» no me gusta, le pondría otro nombre"): en la
 * nota de SICOSS quedaba como si la nota hablara del sitio.
 */
export const SECCION_GENERAL = "Todos los convenios";

/**
 * Las píldoras de las páginas de novedades: los convenios que tienen alguna
 * novedad publicada, en orden alfabético, para que ninguna lleve a una página
 * sin novedades propias. El de la página en la que se está va siempre, aunque
 * no tenga ninguna: si no, no habría píldora que marcar.
 * @param convenios  [{ id, nombre }]
 * @param publicadas las novedades ya filtradas por novedadesPublicadas
 * @param activa     el id del convenio de la página, o null
 */
export function seccionesDeNovedades(convenios, publicadas, activa = null) {
  return (convenios || [])
    .filter((c) => c.nombre && (c.id === activa || (publicadas || []).some((n) => n.convenioId === c.id)))
    .map((c) => ({ id: c.id, nombre: c.nombre }))
    .sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), "es"));
}

export function novedadesPublicadas(items, limite = 20, { incluirNoPublicadas = false, convenioId = null } = {}) {
  let visibles = incluirNoPublicadas
    ? [...(items || [])]
    : (items || []).filter((n) => n.published !== false && n.published !== 0);
  if (convenioId) visibles = visibles.filter((n) => n.convenioId === convenioId);
  visibles.sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
  return visibles.slice(0, limite);
}

/**
 * Lo que muestra la página de un convenio: sus novedades y las generales,
 * mezcladas de la más nueva a la más vieja.
 * - Cada clase tiene su tope. Si lo compartieran, con el tiempo las generales
 *   le sacarían lugar a las del convenio, y una novedad de un convenio que
 *   sale de la tapa no se ve en ningún otro lado.
 * - Con la misma fecha van primero las del convenio. La carga de cada mes
 *   publica el mismo día la escala y una novedad general, y sin esta regla el
 *   orden lo decidía el id de cada documento: el mismo par salía al derecho
 *   en un convenio y al revés en otro.
 * @param items      los documentos de `novedades`
 * @param convenioId el convenio de la página
 */
export function novedadesDeUnConvenio(items, convenioId) {
  // Sin convenio no hay propias: novedadesPublicadas las devolvería todas.
  const propias = convenioId ? novedadesPublicadas(items, PROPIAS_DE_UN_CONVENIO, { convenioId }) : [];
  const generales = novedadesPublicadas((items || []).filter((n) => !n.convenioId), EN_LA_TAPA);
  // Las propias van primero en la lista y el orden es estable: a igual fecha quedan arriba.
  return [...propias, ...generales].sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
}
