// lib/novedadesPublicadas.js
// Qué novedades se muestran y en qué orden: las publicadas, de la más nueva a
// la más vieja. Es la misma regla que getNovedades() en lib/novedades.js, pero
// pura (sin Firestore), para poder aplicarla en el servidor y en los tests.
//
// Desde octubre de 2026 una novedad puede llevar `convenioId`: es una novedad
// de ese sindicato y se ve en /novedades/<convenio>. Sin el campo es general
// del sitio. La lista general (/novedades) muestra todas, con y sin convenio.
//
// Desde el 27/11/2026 puede llevar también `detalle`: dos o tres líneas con lo
// que cambió, que se leen debajo del título. Con el título solo, las páginas
// de novedades no tenían casi texto y el lector tenía que salir de la página
// para enterarse del porcentaje de un acuerdo.

/**
 * Lo que las páginas públicas piden de cada novedad a la API REST. La nota
 * (lib/notas.js) no está en la lista: la lee entera sólo su página.
 */
export const CAMPOS_DE_NOVEDAD = ["date", "title", "detalle", "url", "tag", "published", "convenioId"];

/** La sección de lo que no es de ningún convenio: los cambios del sitio y de la calculadora. */
export const SECCION_GENERAL = "El sitio";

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
