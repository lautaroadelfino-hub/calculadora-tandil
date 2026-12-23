// lib/portada.js
// Lo que muestra la portada además de los convenios: las novedades más nuevas,
// la escala que rige en cada convenio y los valores del mes para liquidar.
//
// POR QUÉ EXISTE (22/12/2026): el dueño dijo que la portada "informa poco o no
// informa nada", y que quiere una web donde el empleado simule su sueldo, un
// estudio contable tenga toda la info y las novedades del sector estén a la
// vista. Todo eso ya estaba cargado en la base; la portada no lo mostraba.
//
// Todo sale de los datos cargados, como en lib/escalasDeAcuerdo.js: si falta
// el dato, el renglón o el recuadro no aparece. Es puro (sin Firestore): las
// lecturas están en lib/datosPortada.js.

import { pesos, porciento, tablaDeEscalas, variacionDeBasicos } from "./escalasDeAcuerdo.js";
import { novedadesPublicadas, textoDelBoton, SECCION_GENERAL } from "./novedadesPublicadas.js";
import { esPeriodoValido, mesAnterior, MESES } from "./periodos.js";
import { sinCortes } from "./texto.js";

/** Cuántas novedades se le mandan a la portada. Cuántas dibuja lo decide según los convenios que haya. */
export const NOVEDADES_EN_LA_PORTADA = 8;

/** "2026-12" -> "diciembre". */
const nombreDelMes = (periodo) => (esPeriodoValido(periodo) ? MESES[Number(periodo.slice(5)) - 1] || "" : "");

/**
 * Las novedades de la portada, de la más nueva a la más vieja. Cada una lleva
 * adonde lleva su botón; la que no tiene botón, a su tarjeta en la página de
 * todas (como "Más novedades" en una nota). El detalle es sólo el primer
 * párrafo: entero está en /novedades.
 * @param items   los documentos de `novedades`
 * @param nombres { convenioId: nombre }
 */
export function novedadesDeLaPortada(items, nombres = {}, cuantas = NOVEDADES_EN_LA_PORTADA) {
  return novedadesPublicadas(items, Infinity)
    .filter((n) => n.title)
    .slice(0, cuantas)
    .map((n) => {
      const boton = textoDelBoton(n.url);
      return {
        id: n.id,
        fecha: n.date,
        seccion: n.convenioId ? nombres[n.convenioId] || null : SECCION_GENERAL,
        titulo: sinCortes(n.title),
        detalle: sinCortes(String(n.detalle || "").trim().split("\n")[0]),
        boton,
        destino: boton ? n.url.trim() : `/novedades#novedad-${n.id}`,
      };
    });
}

/** "$ 1.042.379,54 a $ 2.120.983,35"; un solo importe si son iguales; "hasta $ X" si el menor es cero. */
function rango(valores, decimales) {
  const [menor, mayor] = [Math.min(...valores), Math.max(...valores)];
  if (menor === mayor) return pesos(mayor, decimales);
  return menor > 0 ? `${pesos(menor, decimales)} a ${pesos(mayor, decimales)}` : `hasta ${pesos(mayor, decimales)}`;
}

/** "1,6 % más que en noviembre", "Entre 3,53 % y 3,63 % más…". Si unos básicos suben y otros bajan no hay una frase honesta. */
function cambioRespectoDe(cambio, mes) {
  if (!cambio || !mes) return null;
  const { min, max } = cambio;
  if (min === 0 && max === 0) return `Los mismos que en ${mes}`;
  if (min < 0 && max > 0) return null;
  const cuanto = min === max ? porciento(max) : `Entre ${porciento(max > 0 ? min : max)} y ${porciento(max > 0 ? max : min)}`;
  return `${cuanto} ${max > 0 ? "más" : "menos"} que en ${mes}`;
}

/**
 * La escala de un mes, resumida: de qué básico a qué básico va, cuánto cambió
 * respecto del mes anterior y lo no remunerativo, si hay. Null si la escala no
 * tiene ningún básico.
 * @param periodo  "AAAA-MM"
 * @param escala   el documento de ese mes
 * @param anterior el del mes anterior, si está cargado
 */
export function resumenDeEscala(periodo, escala, anterior = null) {
  if (!escala) return null;
  const tabla = tablaDeEscalas({ [periodo]: escala }, [periodo]);
  const filas = tabla.grupos.flatMap((g) => g.filas).filter((f) => f.basico[0] > 0);
  if (!filas.length) return null;
  const noRemunerativo = filas.map((f) => f.noRemunerativo[0] || 0);
  return {
    mes: nombreDelMes(periodo),
    basicos: rango(filas.map((f) => f.basico[0]), tabla.decimales),
    cambio: cambioRespectoDe(anterior ? variacionDeBasicos(escala, anterior) : null, nombreDelMes(mesAnterior(periodo))),
    noRemunerativo: Math.max(...noRemunerativo) > 0 ? rango(noRemunerativo, tabla.decimales) : null,
  };
}

/** La alícuota de un concepto en un régimen de la tabla de contribuciones, o null. */
function alicuotaDe(tabla, regimen, concepto) {
  const conceptos = ((tabla.regimenes || {})[regimen] || {}).conceptos || [];
  const encontrado = conceptos.find((c) => c && c.id === concepto);
  return encontrado && Number(encontrado.alicuota) > 0 ? Number(encontrado.alicuota) : null;
}

/**
 * Los valores del mes que un estudio busca para liquidar, de la tabla de
 * contribuciones que usa la calculadora: { mes, filas: [{ nombre, valor }] }.
 * Null si no hay ninguno.
 *
 * El FFEP no está: la SRT lo publica cerca de fin de mes y hasta entonces la
 * tabla lleva el del mes anterior.
 */
export function valoresParaLiquidar(periodo, tabla) {
  if (!tabla) return null;
  const { minima, maxima } = tabla.bases_art9 || {};
  const seguro = (tabla.universales || []).find((u) => u && u.id === "scvo");
  const enPesos = (nombre, n) => (Number(n) > 0 ? { nombre, valor: pesos(Number(n)) } : null);
  const enPorciento = (nombre, fraccion) => (fraccion ? { nombre, valor: porciento(fraccion * 100) } : null);
  const filas = [
    enPesos("Base imponible máxima", maxima),
    enPesos("Base imponible mínima", minima),
    enPesos("Detracción por trabajador", tabla.detraccion && tabla.detraccion.monto),
    enPorciento("FAL para MiPyME y sin fines de lucro", alicuotaDe(tabla, "resto_mipyme", "fal")),
    enPorciento("FAL para los demás", alicuotaDe(tabla, "resto_no_mipyme", "fal")),
    enPesos("Seguro de vida obligatorio", seguro && seguro.monto),
  ].filter(Boolean);
  return filas.length ? { mes: nombreDelMes(periodo), filas } : null;
}
