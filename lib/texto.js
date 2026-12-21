// lib/texto.js
// Utilidades de texto compartidas por los formularios del panel y, desde el
// 21/12/2026, por las novedades y sus notas (sinCortes).

// Rango de acentos combinados (tras normalize NFD). Se arma con escapes ASCII
// para no meter caracteres combinados crudos en el código fuente.
const COMBINING = new RegExp("[̀-ͯ]", "g");

/**
 * "Cuota Afiliado (2,5%)" -> "cuota_afiliado_2_5". Sirve de id estable para lo
 * que el usuario nombra a mano: retenciones, adicionales, conceptos de una
 * tabla. Si el texto no deja nada utilizable, se usa `siVacio`.
 */
export function slug(texto, siVacio = "item") {
  return (
    String(texto || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(COMBINING, "")
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "") || siVacio
  );
}

/**
 * Lo mismo pero con guiones, para una URL: "Escala salarial Septiembre 2026"
 * -> "escala-salarial-septiembre-2026". `slug()` usa guiones bajos y ya está
 * en ids guardados en Firestore y en rutas de Storage: no se toca.
 */
export function slugDeUrl(texto, siVacio = "item") {
  return (
    String(texto || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(COMBINING, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || siVacio
  );
}

/**
 * "$ 50.000" y "1,7 %" como estén escritos, pero sin que el signo quede en un
 * renglón y el número en el siguiente: el espacio pasa a ser uno que no se
 * corta.
 */
export const sinCortes = (texto) => String(texto || "").replace(/\$ (?=\d)/g, "$\u00a0").replace(/(\d) %/g, "$1\u00a0%");
