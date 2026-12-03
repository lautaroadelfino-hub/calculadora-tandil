// lib/contribucionesDelMes.js
// La tabla de contribuciones de un mes nuevo, a partir de la última cargada.
//
// Lo único que cambia todos los meses son las bases del art. 9 y el FFEP; las
// alícuotas, la detracción y el SCVO casi nunca. Así que el mes nuevo es una
// copia del anterior con esas dos cosas cambiadas y el nombre del mes. Es la
// misma función para el botón "Copiar del mes anterior" de /admin y para la
// carga desde archivos (lib/cargaDeMes.js): un solo lugar donde se arma el
// documento.
//
// Puro. La forma del documento es la de data/contribuciones.seed.json.

import { tituloDePeriodo } from "./periodos.js";

const copia = (o) => JSON.parse(JSON.stringify(o));
const dos = (n) => Number(n || 0).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** El FFEP que trae una tabla (suma fija universal con id "ffep"), o null. */
export function ffepDe(tabla) {
  const u = ((tabla && tabla.universales) || []).find((x) => x && x.id === "ffep");
  return u && Number.isFinite(Number(u.monto)) ? Number(u.monto) : null;
}

/** Una copia de la tabla con otro FFEP. Si la tabla no lo tenía, se agrega. */
export function conFfep(tabla, monto) {
  const t = copia(tabla);
  t.universales = Array.isArray(t.universales) ? t.universales : [];
  const u = t.universales.find((x) => x && x.id === "ffep");
  if (u) u.monto = monto;
  else t.universales.unshift({ id: "ffep", label: "FFEP (Fondo Fiduciario de Enfermedades Profesionales)", unidad: "suma_fija", monto, rubro: "art" });
  return t;
}

/**
 * La tabla del período `periodo` a partir de `ultimaTabla`: todo igual salvo
 * la vigencia (el nombre del mes), las bases del art. 9 y el FFEP que se pasen.
 * Las claves que empiezan con "_" (notas de la semilla) no viajan.
 */
export function armarTablaDelMes(ultimaTabla, { periodo, bases = null, ffep = null }) {
  if (!ultimaTabla || typeof ultimaTabla !== "object") throw new Error("Falta la tabla de la que copiar.");
  let t = copia(ultimaTabla);
  for (const k of Object.keys(t)) if (k.startsWith("_")) delete t[k];
  t.vigencia = tituloDePeriodo(periodo);
  if (bases) {
    const minima = Number(bases.minima);
    const maxima = Number(bases.maxima);
    if (!Number.isFinite(minima) || !Number.isFinite(maxima) || maxima <= minima) throw new Error("Las bases del art. 9 no cierran: la máxima tiene que ser mayor que la mínima.");
    t.bases_art9 = { minima, maxima };
  }
  if (ffep != null) {
    if (!Number.isFinite(Number(ffep)) || Number(ffep) <= 0) throw new Error("El FFEP tiene que ser un importe mayor que cero.");
    t = conFfep(t, Number(ffep));
  }
  return t;
}

/** Lo que hace el botón del panel: el mes anterior tal cual, con el nombre del mes nuevo. */
export function copiarDelMesAnterior(tabla, periodo) {
  return armarTablaDelMes(tabla, { periodo });
}

/** Lo que el confirm de /admin dice antes de guardar: las bases del art. 9 y el FFEP de la tabla. */
export function lineasParaConfirmar({ datos }) {
  const b = (datos && datos.bases_art9) || {};
  const f = ffepDe(datos);
  return [
    `bases $${dos(b.minima)} / $${dos(b.maxima)}`,
    f == null ? "sin FFEP" : `FFEP $${dos(f)}`,
  ];
}
