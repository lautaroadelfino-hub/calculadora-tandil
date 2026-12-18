// test/explicarLinea.test.js
import { describe, it, expect } from "vitest";
import { explicarLinea } from "../lib/explicarLinea.js";

describe("explicarLinea", () => {
  it("sin detalle no inventa nada", () => {
    expect(explicarLinea({ concepto: "X", monto: 1 })).toBeNull();
    expect(explicarLinea(null)).toBeNull();
    expect(explicarLinea({ detalle: { tipo: "algo_raro" } })).toBeNull();
  });

  it("escala completa y prorrateada", () => {
    expect(explicarLinea({ detalle: { tipo: "escala", base: 1000, factor: 1 } })).toBe("Escala del convenio: $1.000,00");
    expect(explicarLinea({ detalle: { tipo: "escala", base: 1000, factor: 0.5, horas: 24, horasCompletas: 48 } })).toBe("Escala del convenio: $1.000,00 × 24/48 hs");
  });

  it("porcentaje lineal, por tramos y simple", () => {
    expect(explicarLinea({ detalle: { tipo: "porcentaje", alicuota: 0.05, porAño: 0.01, años: 5, base: 200, baseLabel: "el básico" } })).toBe("1% × 5 años = 5% sobre $200,00 (el básico)");
    expect(explicarLinea({ detalle: { tipo: "porcentaje", alicuota: 0.04, tramo: { desde_años: 5, porcentaje: 0.04 }, años: 6, base: 200 } })).toBe("4% (tramo desde 5 años, 6 de antigüedad) sobre $200,00");
    expect(explicarLinea({ detalle: { tipo: "porcentaje", alicuota: 0.03, base: 1500.5, baseLabel: "remunerativo" } })).toBe("3% sobre $1.500,50 (remunerativo)");
  });

  it("por unidad, hora extra, proporción, vacaciones, suma fija, ganancias", () => {
    expect(explicarLinea({ detalle: { tipo: "por_unidad", cantidad: 22, unidad: "dia", valorUnitario: 16463.15 } })).toBe("22 días × $16.463,15");
    expect(explicarLinea({ detalle: { tipo: "por_unidad", cantidad: 1, unidad: "dia", valorUnitario: 10 } })).toBe("1 día × $10,00");
    // Por vez (el cruce de frontera) y en jornales (18/12/2026): dice de dónde sale el jornal.
    expect(explicarLinea({ detalle: { tipo: "por_unidad", cantidad: 1, unidad: "vez", valorUnitario: 10 } })).toBe("1 vez × $10,00");
    expect(explicarLinea({ detalle: { tipo: "por_unidad", cantidad: 4, unidad: "vez", valorUnitario: 10 } })).toBe("4 veces × $10,00");
    expect(explicarLinea({ detalle: { tipo: "por_unidad", cantidad: 3, unidad: "dia", valorUnitario: 48484.11, jornales: 1, baseJornal: 1163618.64, divisor: 24 } }))
      .toBe("3 días × $48.484,11 · jornal: $1.163.618,64 / 24");
    expect(explicarLinea({ detalle: { tipo: "por_unidad", cantidad: 2, unidad: "vez", valorUnitario: 96968.22, jornales: 2, baseJornal: 1163618.64, divisor: 24 } }))
      .toBe("2 veces × $96.968,22 · 2 jornales de $1.163.618,64 / 24");
    // Si el jornal es el de otra categoría, dice de cuál.
    expect(explicarLinea({ detalle: { tipo: "por_unidad", cantidad: 3, unidad: "dia", valorUnitario: 48484.11, jornales: 1, baseJornal: 1163618.64, divisor: 24, jornalDe: "Conductor de primera categoría" } }))
      .toBe("3 días × $48.484,11 · jornal de Conductor de primera categoría: $1.163.618,64 / 24");
    expect(explicarLinea({ detalle: { tipo: "por_unidad", cantidad: 1, unidad: "vez", valorUnitario: 96968.22, jornales: 2, baseJornal: 1163618.64, divisor: 24, jornalDe: "Conductor de primera categoría" } }))
      .toBe("1 vez × $96.968,22 · 2 jornales de Conductor de primera categoría, de $1.163.618,64 / 24");
    expect(explicarLinea({ detalle: { tipo: "hora_extra", cantidad: 10, valorHora: 5403.88, recargo: 1.5, baseHora: 1037544.76, divisor: 192 } })).toBe("10 horas × $5.403,88 × 1,5 · valor hora: $1.037.544,76 / 192 hs");
    expect(explicarLinea({ detalle: { tipo: "proporcion", alicuota: 0.5, base: 100, baseLabel: "la remuneración habitual" } })).toBe("50% de $100,00 (la remuneración habitual)");
    expect(explicarLinea({ detalle: { tipo: "vacaciones", cantidad: 7, valorUnitario: 10, baseLabel: "remuneración habitual / 150" } })).toBe("7 días × $10,00 (remuneración habitual / 150)");
    expect(explicarLinea({ detalle: { tipo: "suma_fija", baseLabel: "sólo afiliados" } })).toBe("Suma fija (sólo afiliados)");
    expect(explicarLinea({ detalle: { tipo: "ganancias", alicuota: 0.27, base: 250000 } })).toBe("Escala del 27% sobre una base imponible de $250.000,00");
  });

  it("feriado trabajado: los días, el valor del día y de dónde sale (la base y el divisor)", () => {
    expect(explicarLinea({ detalle: { tipo: "feriado", cantidad: 1, valorDia: 55798.71, base: 1394967.7, divisor: 25, baseLabel: "lo fijo del mes" } }))
      .toBe("1 día × $55.798,71 · valor del día: $1.394.967,70 / 25 (lo fijo del mes)");
    expect(explicarLinea({ detalle: { tipo: "feriado", cantidad: 2, valorDia: 50106.61, base: 1202558.64, divisor: 24 } }))
      .toBe("2 días × $50.106,61 · valor del día: $1.202.558,64 / 24");
    expect(explicarLinea({ detalle: { tipo: "feriado", cantidad: 0.5, valorDia: 100, base: 2500, divisor: 25 } }))
      .toBe("0,5 días × $100,00 · valor del día: $2.500,00 / 25");
  });

  it("plus del feriado no trabajado: los días, el plus de cada uno y los dos días que se restan", () => {
    const plus = (o) => ({ detalle: { tipo: "plus_feriado", cantidad: 1, plusPorDia: 9299.78, valorDia: 55798.71, divisor: 25, valorDiaYaPago: 46498.92, divisorYaPago: 30, base: 1394967.7, ...o } });
    expect(explicarLinea(plus()))
      .toBe("1 día × $9.299,78 · el día dividido 25 ($55.798,71) menos el dividido 30 ($46.498,92), que ya está en el sueldo");
    expect(explicarLinea(plus({ cantidad: 2, plusPorDia: 10021.32, valorDia: 50106.61, divisor: 24, valorDiaYaPago: 40085.29 })))
      .toBe("2 días × $10.021,32 · el día dividido 24 ($50.106,61) menos el dividido 30 ($40.085,29), que ya está en el sueldo");
  });
});
