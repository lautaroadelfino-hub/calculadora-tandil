// test/motorLiquidacion.camioneros.test.js
// El canario de Camioneros (CCT 40/89): el convenio y las escalas de julio y
// agosto 2026 (planillas 7/26 y 8/26 de la Federación, acta del 25/6/2026),
// como están en producción. Los fixtures se capturan de nuevo cuando cambia el
// convenio (la última vez, el 18/12/2026, con los conceptos nuevos). Si alguno
// de estos números se mueve sin que nadie haya tocado el convenio, algo cambió
// en el motor.
//
// Lo que este convenio ejercita y los otros dos no:
//   - jornada de 44 horas y divisor 192 (ítem 6.1.6: jornal = mensual / 24,
//     hora = jornal / 8);
//   - antigüedad sobre básico + adicionales (ítem 6.1.5);
//   - comida y viático especial por día trabajado, no remunerativos y sin
//     incidencia; kilómetros remunerativos y no remunerativos para larga
//     distancia (4.2.3 y 4.2.4), colgados de la misma pregunta con signo opuesto;
//   - solidaria del 2% sobre el habitual (tope Ley 27.802) al no afiliado,
//     cuota del 3% al afiliado, sepelio 1,5% a todos;
//   - tres aportes patronales del convenio sobre el BÁSICO (8.1.2, 8.1.4, 8.1.5).

import { describe, it, expect } from "vitest";
import { procesarRecibo } from "../lib/motorLiquidacion.js";
import { CANTIDADES_UNIVERSALES } from "../lib/vocabularioConvenios.js";
import semilla from "../data/contribuciones.seed.json";
import convenio from "./fixtures/camioneros-cct-40-89.convenio.json";
import escalas from "./fixtures/camioneros-cct-40-89.escalas.json";

const money = (n) => Math.round(n * 100) / 100;
const linea = (r, texto) => r.detalle.find((l) => l.concepto.startsWith(texto));
const opciones = { periodo: "2026-08", tablaContribuciones: semilla, periodoContribuciones: "2026-08" };
const porDefecto = Object.fromEntries(convenio.inputs_requeridos.map((i) => [i.id, i.default]));
const agosto = escalas["2026-08"];

describe("Camioneros: el convenio cargado es coherente con el modelo", () => {
  it("declara 44 horas, divisor 192 y jornal sobre 24, antigüedad sobre básico + adicionales y sin presentismo", () => {
    // El 24 es el ítem 6.1.6 del CCT 40/89 (el jornal es el sueldo dividido 24
    // "a todos los efectos"): con él se paga el feriado trabajado desde el
    // 1/12/2026. Son 24 jornales de 8 horas: las mismas 192 del valor hora.
    expect(convenio.reglas_calculo.jornada).toEqual({ horas_semanales_completas: 44, divisor_horas_mensuales: 192, divisor_dias_mensuales: 24 });
    expect(convenio.reglas_calculo.antiguedad).toEqual({ porcentaje_por_año: 0.01, aplica_sobre: "basico_mas_adicionales" });
    expect(convenio.reglas_calculo.presentismo).toBeUndefined();
  });

  it("toda pregunta de la que depende una regla está declarada", () => {
    // Las cantidades pueden salir también de un campo que la calculadora pregunta siempre:
    // los días de vacaciones, para el adicional del ítem 3.3.2 (2/12/2026).
    const ids = new Set([...convenio.inputs_requeridos.map((i) => i.id), ...CANTIDADES_UNIVERSALES]);
    const reglas = convenio.reglas_calculo;
    for (const r of Object.values({ ...reglas.adicionales_remunerativos, ...reglas.adicionales_por_unidad })) {
      if (r.depende_de) expect(ids.has(r.depende_de), r.depende_de).toBe(true);
      if (r.cantidad_de) expect(ids.has(r.cantidad_de), r.cantidad_de).toBe(true);
    }
  });

  it("las dos escalas traen las 43 categorías y todos los valores que usan los adicionales", () => {
    for (const periodo of ["2026-07", "2026-08"]) {
      expect(Object.keys(escalas[periodo].categorias)).toHaveLength(43);
      // Lo que se paga en jornales (18/12/2026) no tiene importe en la planilla: sale del básico.
      const conImporte = Object.values(convenio.reglas_calculo.adicionales_por_unidad).filter((u) => u.jornales === undefined);
      expect(conImporte.length).toBeGreaterThanOrEqual(6);
      for (const u of conImporte) {
        expect(escalas[periodo].valores_del_periodo[u.valor], `${periodo} ${u.valor}`).toBeGreaterThan(0);
      }
    }
    // Agosto = julio × 1,015 exacto, como dice el acta (tramo del 1,5%).
    expect(money(escalas["2026-07"].categorias["Conductor de primera categoría"].basico * 1.015)).toBe(agosto.categorias["Conductor de primera categoría"].basico);
  });
});

describe("Camioneros: canarios de agosto 2026", () => {
  it("Conductor de primera, 22 días, 5 años, no afiliado: neto $1.442.051,50 y costo $2.050.674,88", () => {
    const r = procesarRecibo(convenio, agosto, { ...porDefecto, antiguedad_años: 5 }, null, opciones);
    expect(money(linea(r, "Antigüedad").monto)).toBe(53795.52);
    expect(money(linea(r, "Comida").monto)).toBe(362189.3); // 22 × 16.463,15
    expect(money(linea(r, "Viático especial").monto)).toBe(181745.96);
    expect(money(linea(r, "Contribución solidaria").monto)).toBe(22594.12); // 2% del habitual
    expect(money(linea(r, "Seguro de sepelio").monto)).toBe(16945.59);
    expect(money(linea(r, "Aporte empresario actividades sociales").monto)).toBe(21518.21); // 2% del básico
    expect(money(r.totales.bruto)).toBe(1129705.96);
    expect(money(r.totales.noRemunerativo)).toBe(543935.26);
    expect(money(r.totales.neto)).toBe(1442051.5);
    expect(money(r.totales.contribuciones)).toBe(377033.66); // con el FFEP de 07/2026 ($1.839) de la semilla
    expect(money(r.totales.costoEmpleador)).toBe(2050674.88);
    expect(r.avisos).toEqual([]);
  });

  it("Larga distancia, 8.000 km, 10 años, afiliado, combustibles: km doble y antigüedad sobre todo lo remunerativo", () => {
    const r = procesarRecibo(convenio, agosto, {
      ...porDefecto, antiguedad_años: 10, larga_distancia: true, km_recorridos: 8000, afiliado_sindicato: true, combustibles: true, dias_trabajados: 0,
    }, null, opciones);
    expect(linea(r, "Comida")).toBeUndefined();
    expect(linea(r, "Viático especial")).toBeUndefined();
    expect(money(linea(r, "Horas extraordinarias por km").monto)).toBe(688597.52);
    expect(money(linea(r, "Viático por km").monto)).toBe(688597.52);
    expect(money(linea(r, "Antigüedad").monto)).toBe(192589.45); // 10% de (básico + 15% + km)
    expect(money(r.metodo.antiguedadSobreVariables)).toBe(68859.75); // de eso, el 10% de los km
    expect(money(linea(r, "Cuota sindical").monto)).toBe(63554.52);
    expect(linea(r, "Contribución solidaria")).toBeUndefined();
    expect(money(r.totales.bruto)).toBe(2118483.98);
    expect(money(r.totales.neto)).toBe(2351607.44);
  });

  it("8.000 km, 10 años, no afiliado, con SAC, vacaciones y horas extras: la antigüedad sobre los km va como los km", () => {
    // Decidido con el dueño el 15/10/2026: la antigüedad se calcula sobre todo
    // lo remunerativo, km incluidos (6.1.5), y esa parte paga aportes; pero como
    // los km, no es remuneración habitual (SAC, plus, solidaria, valor hora).
    const r = procesarRecibo(convenio, agosto, {
      ...porDefecto, antiguedad_años: 10, larga_distancia: true, km_recorridos: 8000, afiliado_sindicato: false, dias_trabajados: 0,
      incluir_sac: true, dias_vacaciones: 14, horas_extras_50: 10,
    }, null, opciones);
    // Desde el 2/12/2026 el convenio paga además el adicional por día de vacaciones (ítem 3.3.2):
    // 14 días × $25.132,45. Es remunerativo, así que también lleva antigüedad.
    expect(money(linea(r, "Adicional por vacaciones").monto)).toBe(351854.3);
    // Desde el 18/12/2026 el chofer de larga distancia cobra el 10% de
    // profesionalidad sobre el básico: es fijo del mes, así que lleva
    // antigüedad y entra en lo habitual. Con él cambiaron los pesos de este
    // canario (antes: antigüedad 211.636,23, habitual 1.183.501,48, SAC 927.506,53).
    expect(money(linea(r, "Adicional por profesionalidad").monto)).toBe(107591.04);
    expect(money(linea(r, "Antigüedad").monto)).toBe(222395.33); // 10% de (básico + profesionalidad + km + el adicional de vacaciones)
    expect(money(r.metodo.antiguedadSobreVariables)).toBe(68859.75); // 10% de los km
    expect(money(linea(r, "Jubilación").detalle.base)).toBe(money(r.totales.bruto));
    // La remuneración habitual: el básico y la profesionalidad, con su 10% de antigüedad.
    const habitual = 1301851.63;
    expect(habitual).toBe(money((1075910.44 + 107591.044) * 1.1));
    expect(money(r.metodo.valorHora)).toBe(6780.48); // habitual / 192
    expect(money(linea(r, "Horas Extras 50%").monto)).toBe(101707.16);
    // Las vacaciones (2/12/2026): el día es el del convenio, 24, y las horas
    // extras del mes van como promedio. Los km no entran.
    expect(money(linea(r, "Plus vacacional").monto)).toBe(151882.69); // habitual / 120 × 14
    expect(money(linea(r, "Horas extras en vacaciones").monto)).toBe(59329.18); // las horas extras / 24 × 14
    // El aguinaldo (2/12/2026): la mitad de todo lo remunerativo del mes, sin
    // los km ni su antigüedad, que siguen afuera. El adicional por día de
    // vacaciones es parte de las vacaciones: entra, con su antigüedad.
    const paraElSac =
      habitual + linea(r, "Horas Extras 50%").monto + linea(r, "Plus vacacional").monto + linea(r, "Horas extras en vacaciones").monto +
      linea(r, "Adicional por vacaciones").monto * 1.1;
    expect(linea(r, "SAC").detalle.base).toBeCloseTo(paraElSac, 2);
    expect(money(linea(r, "SAC").detalle.base)).toBe(2001810.39);
    expect(money(linea(r, "SAC").monto)).toBe(1000905.19);
    expect(linea(r, "SAC").detalle.baseLabel).toBe("todo lo remunerativo del mes, sin lo que se paga por km, día o viaje");
    expect(r.totales.bruto - linea(r, "SAC").monto - linea(r, "SAC").detalle.base).toBeCloseTo(linea(r, "Horas extraordinarias por km").monto + r.metodo.antiguedadSobreVariables, 2);
    expect(money(linea(r, "Contribución solidaria").detalle.base)).toBe(habitual);
    expect(money(linea(r, "Contribución solidaria").monto)).toBe(26037.03);
  });

  it("Peón, 20 días, 3 pernoctes, 10 horas extras al 50%: la hora sale del divisor 192", () => {
    const r = procesarRecibo(convenio, agosto, { ...porDefecto, categoria: "Peón", dias_trabajados: 20, pernoctes: 3, horas_extras_50: 10 }, null, opciones);
    expect(money(linea(r, "Horas Extras 50%").monto)).toBe(money((982641.94 / 192) * 1.5 * 10));
    expect(money(linea(r, "Pernoctada").monto)).toBe(57525);
    expect(money(r.totales.neto)).toBe(1395778.6);
  });

  it("la calculadora frena si a la escala le falta un valor del período", () => {
    const rota = { ...agosto, valores_del_periodo: { ...agosto.valores_del_periodo } };
    delete rota.valores_del_periodo.comida;
    expect(() => procesarRecibo(convenio, rota, porDefecto, null, opciones)).toThrow(/"comida"/);
  });
});
