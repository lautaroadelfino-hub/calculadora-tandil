// test/motorLiquidacion.sinIncidencia.test.js
// Dos cosas que el modelo no podía expresar hasta el 13/9/2026 y que los
// acuerdos de julio 2026 pusieron sobre la mesa:
//
//  1. Una SEGUNDA suma no remunerativa, sin incidencia: no genera antigüedad,
//     presentismo ni adicionales, y no entra en ninguna base (obra social,
//     sindicales, contribuciones). Va derecho al neto. Es la "Asignación
//     Extraordinaria por Única Vez – Revisión 2026" de Comercio ($25.000 en
//     julio y agosto), que convive con los $120.000 que SÍ generan adicionales.
//  2. Una retención sindical sobre la remuneración HABITUAL (sin horas extras,
//     SAC ni vacaciones): la contribución solidaria del 2% de UTHGRA, que por el
//     tope del Decreto 612/26 se calcula sobre los conceptos mensuales normales
//     y habituales.
//
// Desde el 22/12/2026, además, un mes puede traer VARIAS sumas sin incidencia:
// el acuerdo de Gastronómicos del 16/12/2026 paga cuatro en diciembre y pide
// que cada una vaya en el recibo con su nombre.

import { describe, it, expect } from "vitest";
import { procesarRecibo } from "../lib/motorLiquidacion.js";
import semilla from "../data/contribuciones.seed.json";
import convenioComercio from "./fixtures/patron/comercio-cct-130-75.convenio.json";
import convenioGastro from "./fixtures/patron/gastronomicos-cct-389-04.convenio.json";
import escalasGastro from "./fixtures/patron/gastronomicos-cct-389-04.escalas.json";

const money = (n) => Math.round(n * 100) / 100;
const linea = (r, texto) => r.detalle.find((l) => l.concepto.startsWith(texto));
const opciones = { periodo: "2026-07", tablaContribuciones: semilla, periodoContribuciones: "2026-07" };

describe("la suma no remunerativa sin incidencia", () => {
  // La escala de julio 2026 de Comercio, como quedó cargada en Firestore.
  const conAsignacion = {
    mes_vigencia: "Julio 2026",
    nombre_sin_incidencia: "Asignación Extraordinaria por Única Vez – Revisión 2026",
    categorias: { "Vendedor B": { basico: 1177947, no_remunerativo: 120000, no_remunerativo_sin_incidencia: 25000 } },
  };
  const sinAsignacion = {
    mes_vigencia: "Julio 2026",
    categorias: { "Vendedor B": { basico: 1177947, no_remunerativo: 120000 } },
  };
  const entradas = (o = {}) => ({
    categoria: "Vendedor B", carga_horaria: 48, antiguedad_años: 5,
    horas_extras_50: 0, horas_extras_100: 0, afiliado_sindicato: true, ...o,
  });
  const con = procesarRecibo(convenioComercio, conAsignacion, entradas(), null, opciones);
  const sin = procesarRecibo(convenioComercio, sinAsignacion, entradas(), null, opciones);

  it("aparece como línea no remunerativa con el nombre que trae la escala", () => {
    const l = linea(con, "Asignación Extraordinaria");
    expect(l).toBeDefined();
    expect(l.tipo).toBe("no_remunerativo");
    expect(l.monto).toBe(25000);
    expect(l.sinIncidencia).toBe(true);
  });

  it("suma al neto exactamente lo que vale, y a nada más", () => {
    expect(money(con.totales.neto - sin.totales.neto)).toBe(25000);
    expect(money(con.totales.noRemunerativo - sin.totales.noRemunerativo)).toBe(25000);
    expect(con.totales.bruto).toBe(sin.totales.bruto);
    // Ni una retención se mueve: ni obra social, ni sindicales.
    expect(con.totales.retenciones).toBe(sin.totales.retenciones);
    expect(linea(con, "Obra Social (3%)").monto).toBe(linea(sin, "Obra Social (3%)").monto);
    expect(linea(con, "Aporte FAECyS").monto).toBe(linea(sin, "Aporte FAECyS").monto);
    expect(linea(con, "Cuota Afiliado").monto).toBe(linea(sin, "Cuota Afiliado").monto);
  });

  it("a media jornada y con SAC y vacaciones, tampoco se mete en ninguna base", () => {
    // La auditoría del 15/10/2026 metió la suma en la remuneración habitual y en
    // el ajuste de la obra social a jornada completa sin que ningún test lo
    // viera: el par de arriba corre a jornada completa, donde ese ajuste es cero.
    const entradasB = entradas({ carga_horaria: 24, incluir_sac: true, dias_vacaciones: 14 });
    const conB = procesarRecibo(convenioComercio, conAsignacion, entradasB, null, opciones);
    const sinB = procesarRecibo(convenioComercio, sinAsignacion, entradasB, null, opciones);
    expect(money(conB.totales.neto - sinB.totales.neto)).toBe(12500); // prorrateada, y nada más
    expect(conB.totales.bruto).toBe(sinB.totales.bruto); // no entra al SAC ni al plus vacacional
    expect(conB.totales.retenciones).toBe(sinB.totales.retenciones);
    expect(conB.totales.contribuciones).toBe(sinB.totales.contribuciones);
    // No se lleva a jornada completa en la base de la obra social.
    expect(linea(conB, "Obra Social (3%)").detalle.base).toBe(linea(sinB, "Obra Social (3%)").detalle.base);
    expect(linea(conB, "SAC").monto).toBe(linea(sinB, "SAC").monto);
    expect(linea(conB, "Plus vacacional").monto).toBe(linea(sinB, "Plus vacacional").monto);
  });

  it("no genera antigüedad ni presentismo: los $120.000 sí, los $25.000 no", () => {
    expect(linea(con, "Antigüedad No Remunerativa").monto).toBe(linea(sin, "Antigüedad No Remunerativa").monto);
    expect(money(linea(con, "Antigüedad No Remunerativa").monto)).toBe(6000); // 5% de 120.000
    expect(linea(con, "Presentismo No Remunerativo").monto).toBe(linea(sin, "Presentismo No Remunerativo").monto);
  });

  it("no paga contribuciones del empleador, pero sí es costo laboral", () => {
    expect(con.totales.contribuciones).toBe(sin.totales.contribuciones);
    expect(linea(con, "Obra social (contribución").monto).toBe(linea(sin, "Obra social (contribución").monto);
    expect(money(con.totales.costoEmpleador - sin.totales.costoEmpleador)).toBe(25000);
  });

  it("se prorratea por la jornada, como todo lo de la escala", () => {
    const media = procesarRecibo(convenioComercio, conAsignacion, entradas({ carga_horaria: 24 }), null, opciones);
    expect(linea(media, "Asignación Extraordinaria").monto).toBe(12500);
  });

  it("sin nombre en la escala, usa uno genérico; en cero o ausente, no aparece", () => {
    const sinNombre = { ...conAsignacion, nombre_sin_incidencia: undefined };
    expect(linea(procesarRecibo(convenioComercio, sinNombre, entradas(), null, opciones), "Suma no remunerativa sin incidencia")).toBeDefined();
    const enCero = { categorias: { "Vendedor B": { basico: 1177947, no_remunerativo: 120000, no_remunerativo_sin_incidencia: 0 } } };
    expect(procesarRecibo(convenioComercio, enCero, entradas()).detalle.some((l) => l.sinIncidencia)).toBe(false);
    expect(sin.detalle.some((l) => l.sinIncidencia)).toBe(false);
  });

  it("el neto sigue cerrando y `metodo` lo declara", () => {
    expect(con.totales.neto).toBeCloseTo(con.totales.bruto + con.totales.noRemunerativo - con.totales.retenciones, 6);
    expect(con.metodo.noRemunerativoSinIncidencia).toBe(25000);
    expect(sin.metodo.noRemunerativoSinIncidencia).toBe(0);
  });
});

describe("varias sumas sin incidencia en el mismo mes", () => {
  // Diciembre de 2026 de Gastronómicos, Escala A, Nivel 1: los importes y los
  // nombres del acta del 16/12/2026.
  const NOMBRES = [
    "Acuerdo complementario 2026, suma no remunerativa I, cuota diciembre/26",
    "Acuerdo complementario 2026, suma no remunerativa I, cuota retroactiva octubre",
    "Acuerdo complementario 2026, suma no remunerativa II, cuota diciembre/26",
    "Acuerdo complementario 2026, suma no remunerativa II, primer pago cuota retroactiva octubre",
  ];
  const CLAVE = "Escala A|Nivel 1 (Peón - Lavacopas)";
  const sinSumas = { mes_vigencia: "Diciembre 2026", categorias: { [CLAVE]: { basico: 1160584, no_remunerativo: 0 } } };
  const conSumas = {
    mes_vigencia: "Diciembre 2026",
    nombre_sin_incidencia: NOMBRES[0], nombre_sin_incidencia_2: NOMBRES[1], nombre_sin_incidencia_3: NOMBRES[2], nombre_sin_incidencia_4: NOMBRES[3],
    categorias: {
      [CLAVE]: {
        basico: 1160584, no_remunerativo: 0,
        no_remunerativo_sin_incidencia: 54300, no_remunerativo_sin_incidencia_2: 54300,
        no_remunerativo_sin_incidencia_3: 41400, no_remunerativo_sin_incidencia_4: 20700,
      },
    },
  };
  const entradas = (o = {}) => ({
    zona: "Escala A", categoria: "Nivel 1 (Peón - Lavacopas)", carga_horaria: 48, antiguedad_años: 5,
    horas_extras_50: 0, horas_extras_100: 0, afiliado_sindicato: true, ...o,
  });
  const recibo = (escala, o) => procesarRecibo(convenioGastro, escala, entradas(o), null, opciones);
  const sumas = (r) => r.detalle.filter((l) => l.sinIncidencia).map((l) => [l.concepto, l.monto]);

  it("cada una tiene su renglón, con su nombre y en el orden del acta", () => {
    expect(sumas(recibo(conSumas))).toEqual([[NOMBRES[0], 54300], [NOMBRES[1], 54300], [NOMBRES[2], 41400], [NOMBRES[3], 20700]]);
    expect(recibo(conSumas).metodo.noRemunerativoSinIncidencia).toBe(170700);
  });

  it("entre las cuatro suman al neto lo que valen, y no mueven ningún descuento ni contribución", () => {
    for (const o of [{}, { afiliado_sindicato: false }, { incluir_sac: true, dias_vacaciones: 14, feriados_trabajados: 1, horas_extras_50: 10, sac_sobre_no_remunerativo: true }]) {
      const [con, sin] = [recibo(conSumas, o), recibo(sinSumas, o)];
      expect(money(con.totales.neto - sin.totales.neto)).toBe(170700);
      expect(money(con.totales.noRemunerativo - sin.totales.noRemunerativo)).toBe(170700);
      expect(con.totales.bruto).toBe(sin.totales.bruto);
      expect(con.totales.retenciones).toBe(sin.totales.retenciones);
      expect(con.totales.contribuciones).toBe(sin.totales.contribuciones);
      expect(money(con.totales.costoEmpleador - sin.totales.costoEmpleador)).toBe(170700);
      expect(con.detalle.filter((l) => !l.sinIncidencia)).toEqual(sin.detalle);
    }
  });

  it("cada una se prorratea por la jornada", () => {
    expect(sumas(recibo(conSumas, { carga_horaria: 24 })).map(([, monto]) => monto)).toEqual([27150, 27150, 20700, 10350]);
  });

  it("una que falta no corre a las demás, y sin nombre lleva uno genérico con su número", () => {
    const escala = { mes_vigencia: "Diciembre 2026", nombre_sin_incidencia: "Suma I", categorias: { [CLAVE]: { basico: 1160584, no_remunerativo_sin_incidencia: 100, no_remunerativo_sin_incidencia_3: 300 } } };
    expect(sumas(recibo(escala))).toEqual([["Suma I", 100], ["Suma no remunerativa sin incidencia 3", 300]]);
  });

  it("un importe mal cargado en cualquiera de ellas frena", () => {
    const mal = JSON.parse(JSON.stringify(conSumas));
    mal.categorias[CLAVE].no_remunerativo_sin_incidencia_3 = "41.400 pesos";
    expect(() => recibo(mal)).toThrow(/tiene mal cargado el no remunerativo sin incidencia de "Escala A\|Nivel 1/);
  });
});

describe("una retención sobre la remuneración habitual", () => {
  // Gastronómicos con la contribución solidaria del acuerdo de julio 2026.
  const conSolidaria = {
    ...convenioGastro,
    reglas_calculo: {
      ...convenioGastro.reglas_calculo,
      retenciones_sindicales: {
        ...convenioGastro.reglas_calculo.retenciones_sindicales,
        solidaria: {
          label: "Contribución Solidaria UTHGRA (2%)",
          porcentaje: 0.02,
          base: "remunerativo_habitual",
          condicion: "solo_no_afiliado",
        },
      },
    },
  };
  const escala = escalasGastro["2026-06"];
  const entradas = (o = {}) => ({
    zona: "Escala A", categoria: "Nivel 6 (Mozo - Maître)", carga_horaria: 48, antiguedad_años: 5,
    horas_extras_50: 20, horas_extras_100: 0, incluir_sac: true, afiliado_sindicato: false, ...o,
  });

  it("se calcula sin las horas extras ni el SAC, aunque el bruto los tenga", () => {
    const r = procesarRecibo(conSolidaria, escala, entradas());
    const habitual =
      linea(r, "Sueldo Básico").monto + linea(r, "Antigüedad").monto +
      linea(r, "Complemento de Servicio").monto + linea(r, "Asistencia Perfecta").monto;
    expect(money(linea(r, "Contribución Solidaria").monto)).toBe(money(habitual * 0.02));
    expect(linea(r, "Contribución Solidaria").monto).toBeLessThan(r.totales.bruto * 0.02);
    expect(linea(r, "Horas Extras 50%")).toBeDefined();
    expect(linea(r, "SAC")).toBeDefined();
  });

  it("al afiliado no se le retiene", () => {
    const r = procesarRecibo(conSolidaria, escala, entradas({ afiliado_sindicato: true }));
    expect(linea(r, "Contribución Solidaria")).toBeUndefined();
  });

  it("una base que el motor no conoce frena, en vez de caer callada al remunerativo", () => {
    const rota = JSON.parse(JSON.stringify(conSolidaria));
    rota.reglas_calculo.retenciones_sindicales.solidaria.base = "bruto_total";
    expect(() => procesarRecibo(rota, escala, entradas())).toThrow(/"bruto_total", que el motor no conoce/);
  });
});
