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

/** Cuántas entran en la página de todas, y en el feed. Las más viejas siguen en la página de su convenio. */
export const EN_LA_TAPA = 20;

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
 * vacía. El de la página en la que se está va siempre, aunque no tenga
 * ninguna: si no, no habría píldora que marcar.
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
