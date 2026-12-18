// lib/explicarLinea.js
// De dónde sale cada línea del recibo, en una frase.
//
// POR QUÉ EXISTE: la auditoría en frío del 13/9/2026 lo dijo con todas las
// letras: la tabla del empleador muestra base y porcentaje fila por fila, pero
// los haberes y las retenciones del trabajador eran sólo concepto e importe.
// Dos líneas con "3%" usaban bases distintas y el recibo no lo decía. "Con
// esto no firmo nada", dijo el contador. El motor ahora deja en cada línea un
// `detalle` con la cuenta; acá se convierte en texto para la pantalla. Es
// puro: entra una línea, sale una frase o null.

const money = (n) => "$" + Number(n || 0).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct = (f) => (Number(f || 0) * 100).toLocaleString("es-AR", { maximumFractionDigits: 3 }) + "%";
const num = (n) => Number(n || 0).toLocaleString("es-AR", { maximumFractionDigits: 2 });

const UNIDADES = { dia: ["día", "días"], km: ["km", "km"], viaje: ["viaje", "viajes"], vez: ["vez", "veces"], mes: ["mes", "meses"], hora: ["hora", "horas"], año: ["año", "años"] };
const plural = (n, unidad) => {
  const [uno, varios] = UNIDADES[unidad] || [unidad, unidad];
  return Number(n) === 1 ? uno : varios;
};

/**
 * "jornal: $1.163.618,64 / 24", o "2 jornales de $1.163.618,64 / 24". Si el
 * jornal es el de otra categoría, la nombra: "jornal de Conductor de primera
 * categoría: $1.163.618,64 / 24". El recibo oficial pasa su forma de escribir
 * los pesos.
 */
export function cuentaDelJornal(d, enPesos = money) {
  const cuenta = `${enPesos(d.baseJornal)} / ${num(d.divisor)}`;
  const deQuien = d.jornalDe ? ` de ${d.jornalDe}` : "";
  if (Number(d.jornales) === 1) return `jornal${deQuien}: ${cuenta}`;
  return deQuien ? `${num(d.jornales)} jornales${deQuien}, de ${cuenta}` : `${num(d.jornales)} jornales de ${cuenta}`;
}

/**
 * @param {object} linea  una línea del recibo, con o sin `detalle`.
 * @returns {string|null} la explicación, o null si la línea no trae detalle.
 */
export function explicarLinea(linea) {
  const d = linea && linea.detalle;
  if (!d || !d.tipo) return null;

  switch (d.tipo) {
    case "escala": {
      const prorrateo = d.factor != null && Math.abs(d.factor - 1) > 1e-9
        ? ` × ${num(d.horas)}/${num(d.horasCompletas)} hs`
        : "";
      return `Escala del convenio: ${money(d.base)}${prorrateo}`;
    }
    case "porcentaje": {
      const partes = [];
      if (d.porAño != null && d.años != null) partes.push(`${pct(d.porAño)} × ${num(d.años)} ${plural(d.años, "año")} = ${pct(d.alicuota)}`);
      else if (d.tramo) partes.push(`${pct(d.alicuota)} (tramo desde ${num(d.tramo.desde_años)} años, ${num(d.años)} de antigüedad)`);
      else partes.push(pct(d.alicuota));
      partes.push(`sobre ${money(d.base)}`);
      if (d.baseLabel) partes.push(`(${d.baseLabel})`);
      return partes.join(" ");
    }
    case "por_unidad":
      // Lo que se paga en jornales dice de dónde sale el jornal: el básico de
      // la categoría dividido el divisor de días del convenio.
      return `${num(d.cantidad)} ${plural(d.cantidad, d.unidad)} × ${money(d.valorUnitario)}` + (d.jornales != null ? ` · ${cuentaDelJornal(d)}` : "");
    case "hora_extra":
      return `${num(d.cantidad)} ${plural(d.cantidad, "hora")} × ${money(d.valorHora)} × ${num(d.recargo)} · valor hora: ${money(d.baseHora)} / ${num(d.divisor)} hs`;
    case "feriado":
      // Un día más por cada feriado trabajado (art. 166 LCT); el día es la base dividida por el divisor de días.
      return `${num(d.cantidad)} ${plural(d.cantidad, "dia")} × ${money(d.valorDia)} · valor del día: ${money(d.base)} / ${num(d.divisor)}${d.baseLabel ? ` (${d.baseLabel})` : ""}`;
    case "plus_feriado":
      // El feriado no trabajado: el sueldo ya trae el día pago (dividido 30); se suma la diferencia hasta el día de ley.
      return `${num(d.cantidad)} ${plural(d.cantidad, "dia")} × ${money(d.plusPorDia)} · el día dividido ${num(d.divisor)} (${money(d.valorDia)}) menos el dividido ${num(d.divisorYaPago)} (${money(d.valorDiaYaPago)}), que ya está en el sueldo`;
    case "proporcion":
      return `${pct(d.alicuota)} de ${money(d.base)}${d.baseLabel ? ` (${d.baseLabel})` : ""}` +
        (d.dias != null ? ` × ${num(d.dias)} de los ${num(d.diasDelPeriodo)} días del semestre` : "");
    case "vacaciones":
      return `${num(d.cantidad)} ${plural(d.cantidad, "dia")} × ${money(d.valorUnitario)} (${d.baseLabel})`;
    case "suma_fija":
      return "Suma fija" + (d.baseLabel ? ` (${d.baseLabel})` : "");
    case "ganancias":
      return `Escala del ${pct(d.alicuota)} sobre una base imponible de ${money(d.base)}`;
    default:
      return null;
  }
}

export default explicarLinea;
