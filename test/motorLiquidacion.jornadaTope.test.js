// test/motorLiquidacion.jornadaTope.test.js
// La jornada por encima de la completa no se liquida. Hasta el 13/9/2026,
// 60 horas semanales en Comercio daban básico × 60/48: el prorrateo
// funcionaba para arriba, cuando por encima de la jornada completa lo que hay
// son horas extras. Después calculaba por jornada completa con un aviso que
// decía "el resto como horas extras" y no sumaba ninguna (auditoría del
// 2/12/2026). El dueño: "bloqueá, el máximo es 48, nunca puede superar la
// jornada completa". La pantalla lo frena antes; el motor también.

import { describe, it, expect } from "vitest";
import { procesarRecibo } from "../lib/motorLiquidacion.js";
import convenio from "./fixtures/comercio-cct-130-75.convenio.json";
import escalas from "./fixtures/comercio-cct-130-75.escalas.json";

const escala = escalas["2026-07"];
const entradas = (o = {}) => ({
  categoria: "Vendedor B", carga_horaria: 48, antiguedad_años: 0,
  horas_extras_50: 0, horas_extras_100: 0, afiliado_sindicato: false, ...o,
});
const basicoDe = (r) => r.detalle.find((l) => l.concepto === "Sueldo Básico").monto;

describe("horas por encima de la jornada completa", () => {
  it("60 hs no se liquidan: el máximo es la jornada completa", () => {
    expect(() => procesarRecibo(convenio, escala, entradas({ carga_horaria: 60 }))).toThrow("El máximo es 48 hs, la jornada completa.");
    expect(() => procesarRecibo(convenio, escala, entradas({ carga_horaria: 48.5 }))).toThrow("El máximo es 48 hs, la jornada completa.");
  });

  it("la jornada completa justa se liquida, sin aviso", () => {
    const completa = procesarRecibo(convenio, escala, entradas({ carga_horaria: 48 }));
    expect(completa.metodo.jornadaDelPuesto).toBe(48);
    expect(completa.avisos).toEqual([]);
  });

  it("el máximo es el de cada convenio: con una jornada completa de 44, 45 ya no pasa", () => {
    const de44 = { ...convenio, reglas_calculo: { ...convenio.reglas_calculo, jornada: { horas_semanales_completas: 44, divisor_horas_mensuales: 192 } } };
    expect(() => procesarRecibo(de44, escala, entradas({ carga_horaria: 45 }))).toThrow("El máximo es 44 hs, la jornada completa.");
    expect(procesarRecibo(de44, escala, entradas({ carga_horaria: 44 })).metodo.jornadaDelPuesto).toBe(44);
  });

  it("por debajo de la completa se sigue prorrateando, sin aviso", () => {
    const media = procesarRecibo(convenio, escala, entradas({ carga_horaria: 24 }));
    expect(basicoDe(media)).toBeCloseTo(basicoDe(procesarRecibo(convenio, escala, entradas())) / 2, 6);
    expect(media.avisos.some((a) => /jornada completa/.test(a))).toBe(false);
  });
});

describe("horas vacías o en cero", () => {
  it("vacías: calcula jornada completa y lo dice", () => {
    const r = procesarRecibo(convenio, escala, entradas({ carga_horaria: "" }));
    expect(r.metodo.jornadaDelPuesto).toBe(48);
    expect(r.avisos.join(" ")).toMatch(/No cargaste las horas semanales/);
  });

  it("en cero: lo mismo", () => {
    const r = procesarRecibo(convenio, escala, entradas({ carga_horaria: 0 }));
    expect(r.metodo.jornadaDelPuesto).toBe(48);
    expect(r.avisos.join(" ")).toMatch(/No cargaste las horas semanales/);
  });

  it("si quien llama no pasa el campo (uso por código), no hay aviso", () => {
    const sinCampo = entradas();
    delete sinCampo.carga_horaria;
    const r = procesarRecibo(convenio, escala, sinCampo);
    expect(r.metodo.jornadaDelPuesto).toBe(48);
    expect(r.avisos.some((a) => /horas semanales/.test(a))).toBe(false);
  });
});
