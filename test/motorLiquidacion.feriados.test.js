// test/motorLiquidacion.feriados.test.js
//
// El feriado trabajado. Hasta el 1/12/2026 el motor no lo tenía: sólo las horas
// extras al 100%, y quien cargaba ahí las ocho horas de un feriado cobraba dos
// días en vez de uno. El dueño lo vio ("no están incluidos los feriados en los
// cálculos"), se investigó la ley vigente y los tres convenios con calculadora,
// y decidió (docs/criterio.md, "Feriados trabajados"):
//
//   1. Un campo "Feriados trabajados", en días. Por cada uno, UN día más (art.
//      166 LCT). El que no se trabaja no agrega nada.
//   2. Comercio: el día es lo fijo del mes dividido 25 (arts. 169 y 155 LCT).
//   3. Camioneros: dividido 24 (ítem 6.1.6 del CCT 40/89).
//   4. Gastronómicos: dividido 25, por el art. 13 del CCT 389/04.
//   5. La base es la del valor hora (lo fijo del mes, sin no remunerativos). En
//      Comercio, las sumas no remunerativas pagan su feriado aparte, como no
//      remunerativo: "le pagaría como feriado trabajado no remunerativo".
//   6. El día de cada gremio se carga como un feriado más. Sin "plus feriado".
//
// Corre sobre las capturas vivas de test/fixtures/ (las de producción), no
// sobre la foto congelada de patron/: el divisor 24 de Camioneros es un dato
// del convenio.

import { describe, it, expect } from "vitest";
import { procesarRecibo } from "../lib/motorLiquidacion.js";
import { normalizarEntradas, TOPES } from "../lib/validacionEntradas.js";
import { valoresIniciales } from "../lib/inputsIniciales.js";
import { DIVISORES, FERIADO_TRABAJADO } from "../lib/parametrosLaborales.js";
import comercio from "./fixtures/comercio-cct-130-75.convenio.json";
import escalasComercio from "./fixtures/comercio-cct-130-75.escalas.json";
import camioneros from "./fixtures/camioneros-cct-40-89.convenio.json";
import escalasCamioneros from "./fixtures/camioneros-cct-40-89.escalas.json";
import gastronomicos from "./fixtures/gastronomicos-cct-389-04.convenio.json";
import escalasGastronomicos from "./fixtures/gastronomicos-cct-389-04.escalas.json";
import semilla from "../data/contribuciones.seed.json";

const centavos = (n) => Math.round(n * 100) / 100;
const linea = (r, texto) => r.detalle.find((l) => l.concepto.startsWith(texto));
const monto = (r, texto) => linea(r, texto)?.monto ?? 0;
const copia = (o) => JSON.parse(JSON.stringify(o));
const conEmpleador = { tablaContribuciones: semilla, periodoContribuciones: "2026-07" };

/** Lo fijo del mes: lo remunerativo que no es hora extra, feriado, SAC, vacaciones ni por unidad. */
const fijoDelMes = (r) =>
  r.detalle
    .filter((l) => l.tipo === "remunerativo" && !l.porUnidad && !/^(Horas Extras|Feriado|SAC|Plus vacacional)/.test(l.concepto))
    .reduce((a, l) => a + l.monto, 0);

// Comercio: el canario de producción (Vendedor B, 5 años, septiembre 2026).
const deComercio = (o = {}, periodo = "2026-09", convenio = comercio) =>
  procesarRecibo(convenio, escalasComercio[periodo], { ...valoresIniciales(convenio.inputs_requeridos), categoria: "Vendedor B", antiguedad_años: 5, ...o }, null, conEmpleador);
// Camioneros: conductor de primera, 5 años, noviembre 2026, sin kilómetros ni viáticos.
const deCamioneros = (o = {}, convenio = camioneros) =>
  procesarRecibo(convenio, escalasCamioneros["2026-11"], { ...valoresIniciales(convenio.inputs_requeridos), antiguedad_años: 5, dias_trabajados: 0, ...o }, null, conEmpleador);
// Gastronómicos: Escala A, nivel 6, 5 años, con asistencia perfecta.
const deGastronomicos = (o = {}, periodo = "2026-11") =>
  procesarRecibo(gastronomicos, escalasGastronomicos[periodo], { ...valoresIniciales(gastronomicos.inputs_requeridos), zona: "Escala A", categoria: "Nivel 6 (Mozo - Maître)", antiguedad_años: 5, ...o }, null, conEmpleador);

describe("sin feriados trabajados, el recibo es el de siempre", () => {
  it("el canario de producción no se mueve: $1.251.841,10", () => {
    expect(centavos(deComercio().totales.neto)).toBe(1251841.1);
    expect(centavos(deComercio({ feriados_trabajados: 0 }).totales.neto)).toBe(1251841.1);
    expect(centavos(deComercio({ feriados_trabajados: "" }).totales.neto)).toBe(1251841.1);
  });

  it("no aparece ningún renglón de feriado, ni se dice cuánto vale el día", () => {
    for (const r of [deComercio(), deCamioneros(), deGastronomicos()]) {
      expect(r.detalle.some((l) => /feriado/i.test(l.concepto))).toBe(false);
      expect(r.metodo.feriadosTrabajados).toBe(0);
      expect(r.metodo.valorDiaFeriado).toBeNull();
    }
  });
});

describe("Comercio (CCT 130/75): la ley tal cual, el día es lo fijo del mes dividido 25", () => {
  const sin = deComercio();
  const con = deComercio({ feriados_trabajados: 1 });

  it("un feriado trabajado suma un día: (básico + antigüedad + presentismo) / 25", () => {
    // Vendedor B de septiembre: 1.226.349 + 5% + 8,333% de las dos cosas.
    const basico = 1226349;
    const fijo = basico * 1.05 * 1.08333;
    expect(fijoDelMes(con)).toBeCloseTo(fijo, 4);
    expect(monto(con, "Feriado trabajado (1 día)")).toBeCloseTo(fijo / 25, 4);
    expect(centavos(monto(con, "Feriado trabajado (1 día)"))).toBe(55798.71);
  });

  it("el divisor es el de ley, y el recibo lo dice", () => {
    expect(con.metodo.divisorDiasMensuales).toBe(25);
    expect(con.metodo.divisorDiasMensuales).toBe(DIVISORES.diaDeFeriado);
    expect(con.metodo.divisorDiasLoDeclaraElConvenio).toBe(false);
    expect(con.metodo.valorDiaFeriado).toBeCloseTo(fijoDelMes(con) / 25, 6);
    expect(FERIADO_TRABAJADO.diasAdicionales).toBe(1);
  });

  it("las sumas no remunerativas pagan su feriado aparte, como no remunerativo: 'sí en Comercio'", () => {
    // $120.000 no remunerativos, con su antigüedad (5%) y su presentismo (8,333%).
    const noRemunerativoFijo = 120000 * 1.05 * 1.08333;
    const nr = linea(con, "Feriado trabajado No Remunerativo (1 día)");
    expect(nr.tipo).toBe("no_remunerativo");
    expect(nr.sinIncidencia).toBeUndefined();
    expect(nr.monto).toBeCloseTo(noRemunerativoFijo / 25, 4);
    expect(centavos(nr.monto)).toBe(5459.98);
    // Va con los demás no remunerativos, después del presentismo de la suma.
    const conceptos = con.detalle.map((l) => l.concepto);
    expect(conceptos.indexOf("Feriado trabajado No Remunerativo (1 día)")).toBeGreaterThan(conceptos.indexOf("Presentismo No Remunerativo"));
  });

  it("la suma sin incidencia (la asignación por única vez de julio) no genera feriado", () => {
    const julio = deComercio({ feriados_trabajados: 1 }, "2026-07");
    expect(julio.detalle.some((l) => l.sinIncidencia)).toBe(true);
    // La base no remunerativa del feriado son los $120.000 con sus adicionales: los $25.000 no entran.
    expect(linea(julio, "Feriado trabajado No Remunerativo").monto).toBeCloseTo((120000 * 1.05 * 1.08333) / 25, 4);
  });

  it("dos feriados son dos días; medio feriado, medio día", () => {
    const dos = deComercio({ feriados_trabajados: 2 });
    expect(monto(dos, "Feriado trabajado (2 días)")).toBeCloseTo(2 * monto(con, "Feriado trabajado (1 día)"), 6);
    expect(monto(dos, "Feriado trabajado No Remunerativo (2 días)")).toBeCloseTo(2 * monto(con, "Feriado trabajado No Remunerativo (1 día)"), 6);
    const medio = deComercio({ feriados_trabajados: 0.5 });
    expect(monto(medio, "Feriado trabajado (0,5 días)")).toBeCloseTo(monto(con, "Feriado trabajado (1 día)") / 2, 6);
  });

  it("es remunerativo: paga jubilación, PAMI y obra social, y sube el bruto", () => {
    const feriado = monto(con, "Feriado trabajado (1 día)");
    const feriadoNR = monto(con, "Feriado trabajado No Remunerativo");
    expect(con.totales.bruto - sin.totales.bruto).toBeCloseTo(feriado, 6);
    expect(con.totales.noRemunerativo - sin.totales.noRemunerativo).toBeCloseTo(feriadoNR, 6);
    expect(monto(con, "Jubilación") - monto(sin, "Jubilación")).toBeCloseTo(feriado * 0.11, 6);
    expect(monto(con, "Ley 19.032") - monto(sin, "Ley 19.032")).toBeCloseTo(feriado * 0.03, 6);
    // La obra social va sobre remunerativo + no remunerativo con incidencia: entran los dos renglones.
    expect(monto(con, "Obra Social") - monto(sin, "Obra Social")).toBeCloseTo((feriado + feriadoNR) * 0.03, 6);
    // Y el empleador paga contribuciones sobre el feriado.
    expect(con.totales.contribuciones).toBeGreaterThan(sin.totales.contribuciones);
  });

  it("no es remuneración habitual: no entra en el SAC ni en el plus vacacional", () => {
    const conSac = (o) => deComercio({ incluir_sac: true, dias_vacaciones: 14, ...o });
    expect(monto(conSac({ feriados_trabajados: 2 }), "SAC")).toBeCloseTo(monto(conSac({}), "SAC"), 6);
    expect(monto(conSac({ feriados_trabajados: 2 }), "Plus vacacional")).toBeCloseTo(monto(conSac({}), "Plus vacacional"), 6);
  });

  it("no entra en el valor hora: las horas extras valen lo mismo con feriado o sin él", () => {
    const horas = (o) => deComercio({ horas_extras_50: 10, horas_extras_100: 0, ...o });
    expect(monto(horas({ feriados_trabajados: 1 }), "Horas Extras 50%")).toBeCloseTo(monto(horas({}), "Horas Extras 50%"), 6);
    expect(horas({ feriados_trabajados: 1 }).metodo.valorHora).toBeCloseTo(horas({}).metodo.valorHora, 6);
  });

  it("un feriado es un día, no ocho horas al 100%: eso pagaba el doble", () => {
    // 200 horas mensuales son 25 días de 8: ocho horas simples son un día.
    const comoHoras = deComercio({ horas_extras_100: 8 });
    expect(monto(comoHoras, "Horas Extras 100%")).toBeCloseTo(2 * monto(con, "Feriado trabajado (1 día)"), 6);
  });

  it("jornada parcial: el día sale del sueldo de esa jornada", () => {
    const media = deComercio({ carga_horaria: 24, feriados_trabajados: 1 });
    expect(monto(media, "Feriado trabajado (1 día)")).toBeCloseTo(monto(con, "Feriado trabajado (1 día)") / 2, 4);
    expect(monto(media, "Feriado trabajado No Remunerativo")).toBeCloseTo(monto(con, "Feriado trabajado No Remunerativo") / 2, 4);
  });

  it("jornada parcial: la obra social se lleva a jornada completa por lo fijo del mes; el feriado entra tal cual, como las horas extras", () => {
    const sinFeriado = deComercio({ carga_horaria: 24 });
    const media = deComercio({ carga_horaria: 24, feriados_trabajados: 1 });
    const feriado = monto(media, "Feriado trabajado (1 día)");
    const feriadoNR = monto(media, "Feriado trabajado No Remunerativo");
    expect(feriadoNR).toBeGreaterThan(0);
    // Lo que se suma a la base de la obra social es el feriado que cobró, no su doble.
    expect(monto(media, "Obra Social") - monto(sinFeriado, "Obra Social")).toBeCloseTo((feriado + feriadoNR) * 0.03, 6);
    // Y lo mismo del lado del empleador: la contribución a la obra social sube por el feriado cobrado.
    const obraSocialPatronal = (r) => r.detalle.filter((l) => l.tipo === "contribucion" && /obra social/i.test(l.concepto)).reduce((a, l) => a + l.monto, 0);
    const tasa = obraSocialPatronal(sinFeriado) / (monto(sinFeriado, "Obra Social") / 0.03);
    expect(tasa).toBeGreaterThan(0);
    expect(obraSocialPatronal(media) - obraSocialPatronal(sinFeriado)).toBeCloseTo((feriado + feriadoNR) * tasa, 4);
  });

  it("cada renglón trae su cuenta: los días, el valor del día, la base y el divisor", () => {
    const d = linea(con, "Feriado trabajado (1 día)").detalle;
    expect(d).toMatchObject({ tipo: "feriado", cantidad: 1, divisor: 25, baseLabel: "lo fijo del mes" });
    expect(d.base).toBeCloseTo(fijoDelMes(con), 6);
    expect(d.valorDia * d.cantidad).toBeCloseTo(monto(con, "Feriado trabajado (1 día)"), 6);
    const dNR = linea(con, "Feriado trabajado No Remunerativo").detalle;
    expect(dNR).toMatchObject({ tipo: "feriado", cantidad: 1, divisor: 25, baseLabel: "la suma no remunerativa y sus adicionales" });
  });
});

describe("Camioneros (CCT 40/89): el día es el jornal, lo fijo del mes dividido 24", () => {
  const con = deCamioneros({ feriados_trabajados: 1 });

  it("el convenio declara el divisor 24 (ítem 6.1.6), y el recibo dice que es el del convenio", () => {
    expect(camioneros.reglas_calculo.jornada.divisor_dias_mensuales).toBe(24);
    expect(con.metodo.divisorDiasMensuales).toBe(24);
    expect(con.metodo.divisorDiasLoDeclaraElConvenio).toBe(true);
    // 24 jornales de 8 horas son las 192 horas del valor hora: es la misma cuenta.
    expect(camioneros.reglas_calculo.jornada.divisor_horas_mensuales).toBe(24 * 8);
  });

  it("conductor de primera con 5 años en noviembre de 2026: $50.106,61 por feriado", () => {
    // Básico 1.145.293,94 más el 5% de antigüedad, dividido 24.
    expect(fijoDelMes(con)).toBeCloseTo(1145293.94 * 1.05, 4);
    expect(centavos(monto(con, "Feriado trabajado (1 día)"))).toBe(50106.61);
    // Con el divisor de ley serían $48.102,35: un 4% menos.
    expect(centavos((1145293.94 * 1.05) / 25)).toBe(48102.35);
  });

  it("un adicional de rama (materiales peligrosos, 20%) entra en el día", () => {
    const conRama = deCamioneros({ feriados_trabajados: 1, materiales_peligrosos: true });
    expect(monto(conRama, "Feriado trabajado (1 día)")).toBeCloseTo(fijoDelMes(conRama) / 24, 4);
    expect(monto(conRama, "Feriado trabajado (1 día)")).toBeGreaterThan(monto(con, "Feriado trabajado (1 día)"));
  });

  it("la comida, los viáticos y los kilómetros no entran en el día (ítem 4.2.11), ni la antigüedad de los kilómetros", () => {
    const enRuta = deCamioneros({ feriados_trabajados: 1, dias_trabajados: 22, larga_distancia: true, km_recorridos: 5000, pernoctes: 4 });
    expect(enRuta.metodo.antiguedadSobreVariables).toBeGreaterThan(0);
    expect(monto(enRuta, "Feriado trabajado (1 día)")).toBeCloseTo(monto(con, "Feriado trabajado (1 día)"), 4);
  });

  it("no hay sumas no remunerativas de escala: no hay feriado no remunerativo", () => {
    expect(linea(con, "Feriado trabajado No Remunerativo")).toBeUndefined();
  });

  it("no entra en la contribución solidaria, que va sobre la remuneración habitual (Decreto 612/26)", () => {
    const habitual = (r) => r.detalle.filter((l) => l.tipo === "retencion" && l.detalle?.baseLabel?.startsWith("remuneración habitual"));
    const sin = deCamioneros();
    expect(habitual(sin).length).toBeGreaterThan(0);
    habitual(con).forEach((l, i) => expect(l.monto).toBeCloseTo(habitual(sin)[i].monto, 6));
  });
});

describe("Gastronómicos (CCT 389/04): el art. 13, un día más, dividido 25", () => {
  const con = deGastronomicos({ feriados_trabajados: 1 });

  it("Escala A, nivel 6, 5 años, con asistencia: $77.858,32 por feriado", () => {
    // 1.544.808 de básico, 4% de antigüedad (el tramo de 5 años), 10% de asistencia y 12% de complemento.
    const fijo = 1544808 * (1 + 0.04 + 0.1 + 0.12);
    expect(fijoDelMes(con)).toBeCloseTo(fijo, 4);
    expect(centavos(monto(con, "Feriado trabajado (1 día)"))).toBe(77858.32);
    expect(con.metodo.divisorDiasMensuales).toBe(25);
    expect(con.metodo.divisorDiasLoDeclaraElConvenio).toBe(false);
  });

  it("sin asistencia perfecta el día vale menos: la base es lo que cobra ese mes", () => {
    const sinAsistencia = deGastronomicos({ feriados_trabajados: 1, asistencia_perfecta: false });
    expect(monto(sinAsistencia, "Feriado trabajado (1 día)")).toBeCloseTo((1544808 * (1 + 0.04 + 0.12)) / 25, 4);
  });

  it("donde la suma no remunerativa no genera adicionales (art. 11.3.3), tampoco genera feriado", () => {
    // Julio de 2026 trae $98.000 no remunerativos para el nivel 6.
    const julio = deGastronomicos({ feriados_trabajados: 1 }, "2026-07");
    expect(gastronomicos.reglas_calculo.no_remunerativo_genera_adicionales).toBe(false);
    expect(monto(julio, "Asignación No Remunerativa Base")).toBe(98000);
    expect(linea(julio, "Feriado trabajado No Remunerativo")).toBeUndefined();
    expect(monto(julio, "Feriado trabajado (1 día)")).toBeCloseTo(fijoDelMes(julio) / 25, 4);
  });
});

describe("el divisor de días es del convenio, con el de ley por defecto", () => {
  const conDivisor = (valor) => {
    const c = copia(comercio);
    c.reglas_calculo.jornada = { ...(c.reglas_calculo.jornada || {}), divisor_dias_mensuales: valor };
    return c;
  };

  it("un convenio que lo declara usa el suyo; el que no, el de ley", () => {
    const de30 = deComercio({ feriados_trabajados: 1 }, "2026-09", conDivisor(30));
    const deLey = deComercio({ feriados_trabajados: 1 });
    expect(de30.metodo.divisorDiasMensuales).toBe(30);
    expect(de30.metodo.divisorDiasLoDeclaraElConvenio).toBe(true);
    expect(monto(de30, "Feriado trabajado (1 día)")).toBeCloseTo((monto(deLey, "Feriado trabajado (1 día)") * 25) / 30, 4);
  });

  it("declarar el divisor de días no cambia la jornada ni el valor hora", () => {
    const base = deComercio({ horas_extras_50: 10 });
    const conEl = deComercio({ horas_extras_50: 10 }, "2026-09", conDivisor(24));
    expect(conEl.totales.neto).toBeCloseTo(base.totales.neto, 6);
    expect(conEl.metodo.jornadaCompletaSemanal).toBe(base.metodo.jornadaCompletaSemanal);
    expect(conEl.metodo.divisorHorasMensuales).toBe(base.metodo.divisorHorasMensuales);
  });

  it.each([0, -3, "abc"])("un divisor mal cargado (%s) frena al liquidar un feriado, en castellano", (valor) => {
    expect(() => deComercio({ feriados_trabajados: 1 }, "2026-09", conDivisor(valor))).toThrow(/divisor de días/);
    // Sin feriados no hace falta el divisor: el recibo sale.
    expect(() => deComercio({}, "2026-09", conDivisor(valor))).not.toThrow();
  });
});

describe("una categoría sin básico, sólo con suma no remunerativa", () => {
  it("no lleva un renglón remunerativo de feriado en cero; el no remunerativo sí sale", () => {
    const escala = { mes_vigencia: "Prueba", categorias: { "Vendedor B": { basico: 0, no_remunerativo: 120000 } } };
    const r = procesarRecibo(comercio, escala, { ...valoresIniciales(comercio.inputs_requeridos), categoria: "Vendedor B", feriados_trabajados: 1 }, null, conEmpleador);
    expect(linea(r, "Feriado trabajado (1 día)")).toBeUndefined();
    expect(r.detalle.filter((l) => /feriado/i.test(l.concepto) && !(l.monto > 0))).toEqual([]);
    const sumaConSusAdicionales = monto(r, "Asignación No Remunerativa Base") + monto(r, "Antigüedad No Remunerativa") + monto(r, "Presentismo No Remunerativo");
    expect(sumaConSusAdicionales).toBeGreaterThan(120000);
    expect(monto(r, "Feriado trabajado No Remunerativo (1 día)")).toBeCloseTo(sumaConSusAdicionales / 25, 6);
  });
});

describe("el feriado y las horas extras al 100% son dos cosas", () => {
  it("si carga las dos, el recibo avisa que las horas al 100% van aparte", () => {
    const r = deComercio({ feriados_trabajados: 1, horas_extras_100: 2 });
    expect(r.avisos).toContain(
      "Cargaste feriados trabajados y horas extras al 100%. El feriado ya se paga con su día de más: en las horas al 100% van sólo las que pasaron la jornada de ese día, o las de un sábado a la tarde o un domingo."
    );
    expect(monto(r, "Horas Extras 100% (2 hs)")).toBeGreaterThan(0);
    expect(monto(r, "Feriado trabajado (1 día)")).toBeGreaterThan(0);
  });

  it("con una sola de las dos no avisa nada", () => {
    expect(deComercio({ feriados_trabajados: 1 }).avisos.some((a) => /feriado/i.test(a))).toBe(false);
    expect(deComercio({ horas_extras_100: 2 }).avisos.some((a) => /feriado/i.test(a))).toBe(false);
  });
});

describe("lo que la persona escribe en 'Feriados trabajados'", () => {
  const revisar = (valor) => normalizarEntradas(comercio, { ...valoresIniciales(comercio.inputs_requeridos), feriados_trabajados: valor }, "2026-09");

  it("vacío es cero; acepta coma o punto", () => {
    expect(revisar("").valores.feriados_trabajados).toBe(0);
    expect(revisar("2").valores.feriados_trabajados).toBe(2);
    expect(revisar("0,5").valores.feriados_trabajados).toBe(0.5);
    expect(revisar("0.5").valores.feriados_trabajados).toBe(0.5);
    expect(revisar("2").hayErrores).toBe(false);
  });

  it("letras, negativos o más feriados de los que entran en un mes: error en ese campo, con el porqué", () => {
    expect(revisar("dos").errores.feriados_trabajados).toMatch(/no es un número/);
    expect(revisar("-1").errores.feriados_trabajados).toBe("No puede ser negativo.");
    expect(revisar(String(TOPES.feriados_mes + 1)).errores.feriados_trabajados).toMatch(/feriados trabajados en un mes no es posible/);
    expect(revisar(String(TOPES.feriados_mes)).hayErrores).toBe(false);
    // El error típico: escribir las horas del feriado en vez de los días.
    expect(revisar("16").errores.feriados_trabajados).toMatch(/no las horas/);
  });
});
