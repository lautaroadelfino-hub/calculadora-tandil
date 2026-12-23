// lib/sumasSinIncidencia.js
// Las sumas no remunerativas SIN incidencia de una escala: no generan
// antigüedad, presentismo ni adicionales, no entran en ninguna base (obra
// social, sindicales, contribuciones, aguinaldo) y van derecho al neto.
//
// POR QUÉ EXISTE: hasta el 22/12/2026 un mes podía traer una sola (la
// "asignación extraordinaria" de Comercio). El acuerdo de Gastronómicos del
// 16/12/2026 paga cuatro con el sueldo de diciembre, dos del mes y dos
// atrasadas de octubre, y pide que cada una vaya en el recibo con su nombre.
//
// Cómo se guardan: la primera, donde estuvo siempre; las que siguen, con su
// número atrás. El importe es de cada categoría y el nombre, del mes:
//
//   no_remunerativo_sin_incidencia      nombre_sin_incidencia
//   no_remunerativo_sin_incidencia_2    nombre_sin_incidencia_2
//   no_remunerativo_sin_incidencia_3    nombre_sin_incidencia_3 …
//
// Se llaman igual en el CSV, en el carga.json y en Firestore. Las escalas que
// ya estaban publicadas no cambian.

/** Cuántas puede traer un mes. */
export const TOPE_DE_SUMAS = 9;

/** 1, 2, 3… hasta el tope: el orden en que van en el recibo. */
export const NUMEROS_DE_SUMA = Array.from({ length: TOPE_DE_SUMAS }, (_, i) => i + 1);

const conNumero = (campo, n) => (n > 1 ? `${campo}_${n}` : campo);

/** Dónde va el importe de la suma `n` en cada categoría, y cómo se llama su columna en el CSV. */
export const campoDeSuma = (n) => conNumero("no_remunerativo_sin_incidencia", n);

/** Dónde va el nombre de la suma `n`. */
export const campoDeNombre = (n) => conNumero("nombre_sin_incidencia", n);

/** ¿El encabezado del CSV es el de una de estas sumas? */
export const esCampoDeSuma = (columna) => /^no_remunerativo_sin_incidencia(_\d+)?$/.test(String(columna || ""));

const texto = (v) => String(v == null ? "" : v).trim();
const importe = (fila, n) => Number(fila && fila[campoDeSuma(n)]) || 0;

/**
 * Los nombres que trae la escala de Firestore (o la entrada del carga.json),
 * en orden y con "" donde falta uno. Llega hasta el último que tiene nombre.
 */
export function nombresDeSumas(escala) {
  const nombres = NUMEROS_DE_SUMA.map((n) => texto(escala && escala[campoDeNombre(n)]));
  while (nombres.length && !nombres[nombres.length - 1]) nombres.pop();
  return nombres;
}

/** El nombre de la suma `n` como va en el recibo. Sin nombre cargado, uno genérico. */
export const nombreDeSuma = (escala, n) =>
  texto(escala && escala[campoDeNombre(n)]) || `Suma no remunerativa sin incidencia${n > 1 ? ` ${n}` : ""}`;

/** Los números de las sumas que alguna de estas categorías cobra. */
export const sumasConImporte = (filas) => NUMEROS_DE_SUMA.filter((n) => (filas || []).some((fila) => importe(fila, n) > 0));

/** Lo que una categoría cobra por todas estas sumas. */
export const totalSinIncidencia = (fila) => NUMEROS_DE_SUMA.reduce((total, n) => total + importe(fila, n), 0);

/** Los importes de estas sumas que trae una categoría, con su campo: lo que hay que conservar al copiarla. */
export const importesDeSumas = (fila) =>
  Object.fromEntries(NUMEROS_DE_SUMA.filter((n) => importe(fila, n) > 0).map((n) => [campoDeSuma(n), importe(fila, n)]));
