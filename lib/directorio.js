// lib/directorio.js
// El directorio de convenios de la portada: el orden y el tamaño de las tarjetas.
//
// POR QUÉ EXISTE: la portada mostraba los convenios en el orden en que
// Firestore devolvía los documentos (o sea, ninguno estable para quien busca
// el suyo). Estas funciones son puras -entra una lista, sale otra- para que se
// puedan probar sin navegador y sin tocar la base.
//
// NO cambia el modelo de datos: lee el nombre de cada documento y no escribe
// nada.
//
// QUÉ CAMBIÓ Y POR QUÉ (29/11/2026): la portada ya no tiene buscador. Lo
// decidió el dueño al ver la portada nueva con muchos convenios: "sin barra de
// búsqueda de convenio, se muestran todos siempre". Es una sola grilla en
// orden alfabético y se recorre mirando. Se fueron de acá UMBRAL_BUSCADOR,
// debeBuscar, normalizarBusqueda, textoBuscable y filtrarConvenios (hay un
// test que frena el intento distraído de volver a agregarlos).
//
// QUÉ CAMBIÓ Y POR QUÉ (28/11/2026): la portada ya no agrupa por sector. Lo
// decidió el dueño al elegir el rediseño ("Portada D"): todos los convenios
// del sitio son del sector privado, así que ese rótulo no distingue nada. Se
// fueron UMBRAL_AGRUPAR, debeAgrupar, claveDeSector y agruparPorSector (con su
// test), y llegó la grilla compacta: con muchos convenios las tarjetas se
// achican para que entren más por fila.

/** Desde cuántos convenios activos las tarjetas pasan a ser compactas (inclusive). */
export const UMBRAL_COMPACTA = 7;

/**
 * ¿Ya hay tantos como para achicar las tarjetas? Con 6 o menos van grandes,
 * hasta tres por fila; desde 7, compactas, cuatro por fila en una compu.
 */
export function esGrillaCompacta(cantidad) {
  return Number(cantidad) >= UMBRAL_COMPACTA;
}

/** Orden alfabético por nombre, ignorando acentos y mayúsculas. No muta. */
export function ordenarConvenios(lista) {
  return [...(lista || [])].sort((a, b) =>
    String((a && a.nombre) || "").localeCompare(String((b && b.nombre) || ""), "es", {
      sensitivity: "base",
      numeric: true,
    })
  );
}
