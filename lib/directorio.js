// lib/directorio.js
// El directorio de convenios de la portada: ordenar y buscar.
//
// POR QUÉ EXISTE: la portada mostraba los convenios en el orden en que
// Firestore devolvía los documentos (o sea, ninguno estable para quien busca
// el suyo) y sin forma de filtrar. Con 3 convenios eso se nota poco; con 40
// obliga a leer una grilla entera. Estas funciones son puras -entra una lista,
// sale otra- para que se puedan probar sin navegador y sin tocar la base.
//
// NO cambia el modelo de datos: lee los mismos campos que ya trae cada
// documento (nombre, cct, sector, descripcion) y no escribe nada.
//
// QUÉ CAMBIÓ Y POR QUÉ (28/11/2026): la portada ya no agrupa por sector. Lo
// decidió el dueño al elegir el rediseño ("Portada D"): todos los convenios
// del sitio son del sector privado, así que ese rótulo no distingue nada, y
// una sola grilla en orden alfabético con buscador se recorre mejor que
// varios cajones. Se fueron de acá UMBRAL_AGRUPAR, debeAgrupar, claveDeSector
// y agruparPorSector (hay un test que frena el intento distraído de volver a
// agregarlos), y llegó la grilla compacta: con muchos convenios las tarjetas
// se achican para que entren más por fila.

import { SECTORES } from "./herramientas.js";

/** Desde cuántos convenios activos aparece el buscador (inclusive). */
export const UMBRAL_BUSCADOR = 8;

/** Desde cuántos convenios activos las tarjetas pasan a ser compactas (inclusive). */
export const UMBRAL_COMPACTA = 7;

/** ¿Ya hay tantos convenios como para que buscar sea más rápido que mirar? */
export function debeBuscar(cantidad) {
  return Number(cantidad) >= UMBRAL_BUSCADOR;
}

/**
 * ¿Ya hay tantos como para achicar las tarjetas? Con 6 o menos van grandes,
 * hasta tres por fila; desde 7, compactas, cuatro por fila en una compu.
 */
export function esGrillaCompacta(cantidad) {
  return Number(cantidad) >= UMBRAL_COMPACTA;
}

// Rango de acentos combinados (tras normalize NFD), escrito con escapes ASCII
// para no meter caracteres combinados crudos en el código fuente. Mismo
// criterio que lib/texto.js.
const COMBINING = new RegExp("[\u0300-\u036f]", "g");

/**
 * "Gastronómicos (UTHGRA)" -> "gastronomicos uthgra".
 * Sin acentos, sin mayúsculas y sin signos: así "gastronomicos" encuentra
 * "Gastronómicos", y "130/75" se parte en "130 75" para encontrar "CCT 130/75".
 */
export function normalizarBusqueda(texto) {
  return String(texto ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(COMBINING, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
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

/**
 * El rubro por el que se puede buscar un convenio: la etiqueta de su sector,
 * salvo la del cajón por defecto. "Sector privado" es donde cae todo convenio
 * sin rubro propio (y todo el sitio es del sector privado): buscar "privado"
 * traía casi la lista entera, que es lo mismo que no buscar.
 */
function rubroBuscable(convenio) {
  const sector = SECTORES.find((s) => s.value === convenio.sector);
  return sector && sector !== SECTORES[0] ? sector.label : "";
}

/**
 * El texto contra el que se busca un convenio: nombre, número de CCT, rubro
 * y descripción. El rubro entra acá aunque NO se imprima en la tarjeta: que
 * no se muestre no quiere decir que no se pueda buscar por ahí (quien escribe
 * "transporte" espera encontrar Camioneros).
 */
export function textoBuscable(convenio) {
  const c = convenio || {};
  return [
    c.nombre,
    c.cct ? `cct ${c.cct}` : "",
    rubroBuscable(c),
    c.descripcion,
  ]
    .filter(Boolean)
    .join(" ");
}

/**
 * Filtra por nombre, número de CCT, rubro o descripción.
 * - Consulta vacía = lista completa.
 * - Varias palabras = tienen que aparecer TODAS, en cualquier orden
 *   ("comercio 130" encuentra Empleados de Comercio CCT 130/75).
 * - También compara contra la versión "pegada" (sin separadores), para que
 *   "4089" encuentre el CCT 40/89.
 */
export function filtrarConvenios(lista, consulta) {
  const base = lista || [];
  const terminos = normalizarBusqueda(consulta).split(" ").filter(Boolean);
  if (terminos.length === 0) return [...base];
  return base.filter((c) => {
    const heno = normalizarBusqueda(textoBuscable(c));
    const henoPegado = heno.replace(/ /g, "");
    return terminos.every((t) => heno.includes(t) || henoPegado.includes(t));
  });
}
