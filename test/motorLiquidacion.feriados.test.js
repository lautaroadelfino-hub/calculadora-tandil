// test/motorLiquidacion.feriados.test.js
//
// Los feriados: el trabajado y el no trabajado. Hasta el 1/12/2026 el motor no lo tenía: sólo las horas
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
//   6. El día de cada gremio se carga como un feriado más.
//
// El 2/12/2026 pidió el segundo campo, "Feriados no trabajados", y decidió que
// pague el "plus feriado": el sueldo ya trae ese día pago (dividido 30) y se
// suma la diferencia hasta el día de ley (dividido 25, o el del convenio). Es
// la cuenta del plus vacacional. Hasta ese día no agregaba nada.
//
// Corre sobre las capturas vivas de test/fixtures/ (las de producción), no
// sobre la foto congelada de patron/: el divisor 24 de Camioneros es un dato
// del convenio.

import { describe, it, expect } from "vitest";
import { procesarRecibo } from "../lib/motorLiquidacion.js";
import { normalizarEntradas, TOPES, CAMPOS_DE_FERIADOS, campoAntesDeLosFeriados, ordenDePantalla } from "../lib/validacionEntradas.js";
import { valoresIniciales } from "../lib/inputsIniciales.js";
import { DIVISORES, FERIADO_TRABAJADO } from "../lib/parametrosLaborales.js";
import comercio from "./fixtures/comercio-cct-130-75.convenio.json";
import escalasComercio from "./fixtures/comercio-cct-130-75.escalas.json";
import camioneros from "./fixtures/camioneros-cct-40-89.convenio.json";
import escalasCamioneros from "./fixtures/camioneros-cct-40-89.escalas.json";
import gastronomicos from "./fixtures/gastronomicos-cct-389-04.convenio.json";
import escalasGastronomicos from "./fixtures/gastronomicos-cct-389-04.escalas.json";
import escalasCongeladas from "./fixtures/patron/gastronomicos-cct-389-04.escalas.json";
import semilla from "../data/contribuciones.seed.json";

const centavos = (n) => Math.round(n * 100) / 100;
const linea = (r, texto) => r.detalle.find((l) => l.concepto.startsWith(texto));
const monto = (r, texto) => linea(r, texto)?.monto ?? 0;
const copia = (o) => JSON.parse(JSON.stringify(o));
const conEmpleador = { tablaContribuciones: semilla, periodoContribuciones: "2026-07" };

// Una suma con incidencia ($53.300 para el nivel 6): la de junio de 2026 en la
// foto congelada. Las de julio en adelante van sin incidencia desde el 22/12/2026.
const JUNIO_CON_SUMA = escalasCongeladas["2026-06"];

/** Lo fijo del mes: lo remunerativo que no es hora extra, feriado, SAC, vacaciones ni por unidad. */
const fijoDelMes = (r) =>
  r.detalle
    .filter((l) => l.tipo === "remunerativo" && !l.porUnidad && !/^(Horas Extras|Feriado|Plus feriado|SAC|Plus vacacional)/.test(l.concepto))
    .reduce((a, l) => a + l.monto, 0);

// Comercio: el canario de producción (Vendedor B, 5 años, septiembre 2026).
const deComercio = (o = {}, periodo = "2026-09", convenio = comercio) =>
  procesarRecibo(convenio, escalasComercio[periodo], { ...valoresIniciales(convenio.inputs_requeridos), categoria: "Vendedor B", antiguedad_años: 5, ...o }, null, conEmpleador);
// Camioneros: conductor de primera, 5 años, noviembre 2026, sin kilómetros ni viáticos.
const deCamioneros = (o = {}, convenio = camioneros) =>
  procesarRecibo(convenio, escalasCamioneros["2026-11"], { ...valoresIniciales(convenio.inputs_requeridos), antiguedad_años: 5, dias_trabajados: 0, ...o }, null, conEmpleador);
// Gastronómicos: Escala A, nivel 6, 5 años, con asistencia perfecta.
const deGastronomicos = (o = {}, escala = escalasGastronomicos["2026-11"]) =>
  procesarRecibo(gastronomicos, escala, { ...valoresIniciales(gastronomicos.inputs_requeridos), zona: "Escala A", categoria: "Nivel 6 (Mozo - Maître)", antiguedad_años: 5, ...o }, null, conEmpleador);

describe("sin feriados, el recibo es el de siempre", () => {
  it("el canario de producción no se mueve: $1.251.844,95", () => {
    expect(centavos(deComercio().totales.neto)).toBe(1251844.95);
    expect(centavos(deComercio({ feriados_trabajados: 0 }).totales.neto)).toBe(1251844.95);
    expect(centavos(deComercio({ feriados_trabajados: "" }).totales.neto)).toBe(1251844.95);
    expect(centavos(deComercio({ feriados_no_trabajados: 0 }).totales.neto)).toBe(1251844.95);
    expect(centavos(deComercio({ feriados_no_trabajados: "" }).totales.neto)).toBe(1251844.95);
  });

  it("no aparece ningún renglón de feriado, ni se dice cuánto vale el día ni el plus", () => {
    for (const r of [deComercio(), deCamioneros(), deGastronomicos()]) {
      expect(r.detalle.some((l) => /feriado/i.test(l.concepto))).toBe(false);
      expect(r.metodo.feriadosTrabajados).toBe(0);
      expect(r.metodo.feriadosNoTrabajados).toBe(0);
      expect(r.metodo.valorDiaFeriado).toBeNull();
      expect(r.metodo.plusPorFeriadoNoTrabajado).toBeNull();
    }
  });
});

describe("Comercio (CCT 130/75): la ley tal cual, el día es lo fijo del mes dividido 25", () => {
  const sin = deComercio();
  const con = deComercio({ feriados_trabajados: 1 });

  it("un feriado trabajado suma un día: (básico + antigüedad + presentismo) / 25", () => {
    // Vendedor B de septiembre: 1.226.349 + 5% + la doceava parte de las dos cosas.
    const basico = 1226349;
    const fijo = basico * 1.05 * (1 + 1 / 12);
    expect(fijoDelMes(con)).toBeCloseTo(fijo, 4);
    expect(monto(con, "Feriado trabajado (1 día)")).toBeCloseTo(fijo / 25, 4);
    expect(centavos(monto(con, "Feriado trabajado (1 día)"))).toBe(55798.88);
  });

  it("el trabajado solo no trae plus: ese renglón es del feriado que no se trabajó", () => {
    expect(con.detalle.some((l) => /^Plus feriado/.test(l.concepto))).toBe(false);
    expect(con.metodo.feriadosNoTrabajados).toBe(0);
    expect(con.metodo.plusPorFeriadoNoTrabajado).toBeNull();
  });

  it("el divisor es el de ley, y el recibo lo dice", () => {
    expect(con.metodo.divisorDiasMensuales).toBe(25);
    expect(con.metodo.divisorDiasMensuales).toBe(DIVISORES.diaDeFeriado);
    expect(con.metodo.divisorDiasLoDeclaraElConvenio).toBe(false);
    expect(con.metodo.valorDiaFeriado).toBeCloseTo(fijoDelMes(con) / 25, 6);
    expect(FERIADO_TRABAJADO.diasAdicionales).toBe(1);
  });

  it("las sumas no remunerativas pagan su feriado aparte, como no remunerativo: 'sí en Comercio'", () => {
    // $120.000 no remunerativos, con su antigüedad (5%) y su presentismo (la doceava parte).
    const noRemunerativoFijo = 120000 * 1.05 * (1 + 1 / 12);
    const nr = linea(con, "Feriado trabajado No Remunerativo (1 día)");
    expect(nr.tipo).toBe("no_remunerativo");
    expect(nr.sinIncidencia).toBeUndefined();
    expect(nr.monto).toBeCloseTo(noRemunerativoFijo / 25, 4);
    expect(centavos(nr.monto)).toBe(5460);
    // Va con los demás no remunerativos, después del presentismo de la suma.
    const conceptos = con.detalle.map((l) => l.concepto);
    expect(conceptos.indexOf("Feriado trabajado No Remunerativo (1 día)")).toBeGreaterThan(conceptos.indexOf("Presentismo No Remunerativo"));
  });

  it("la suma sin incidencia (la asignación por única vez de julio) no genera feriado", () => {
    const julio = deComercio({ feriados_trabajados: 1 }, "2026-07");
    expect(julio.detalle.some((l) => l.sinIncidencia)).toBe(true);
    // La base no remunerativa del feriado son los $120.000 con sus adicionales: los $25.000 no entran.
    expect(linea(julio, "Feriado trabajado No Remunerativo").monto).toBeCloseTo((120000 * 1.05 * (1 + 1 / 12)) / 25, 4);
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

  it("no es remuneración habitual: no entra en el plus vacacional; en el aguinaldo sí, por la mitad (2/12/2026)", () => {
    const conSac = (o) => deComercio({ incluir_sac: true, dias_vacaciones: 14, ...o });
    const con2 = conSac({ feriados_trabajados: 2 });
    expect(monto(con2, "Plus vacacional")).toBeCloseTo(monto(conSac({}), "Plus vacacional"), 6);
    // El aguinaldo es la mitad de todo lo remunerativo del mes: sube la mitad de lo que pagaron los feriados.
    expect(monto(con2, "SAC")).toBeCloseTo(monto(conSac({}), "SAC") + monto(con2, "Feriado trabajado") / 2, 6);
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
    // De corta distancia: 22 días de comida y viático especial y 4 pernoctadas.
    const conViaticos = deCamioneros({ feriados_trabajados: 1, dias_trabajados: 22, pernoctes: 4 });
    expect(monto(conViaticos, "Comida")).toBeGreaterThan(0);
    expect(monto(conViaticos, "Pernoctada")).toBeGreaterThan(0);
    expect(monto(conViaticos, "Feriado trabajado (1 día)")).toBeCloseTo(monto(con, "Feriado trabajado (1 día)"), 4);
    // De larga distancia: el mismo chofer con 5.000 km y sin ellos.
    const sinKm = deCamioneros({ feriados_trabajados: 1, larga_distancia: true });
    const enRuta = deCamioneros({ feriados_trabajados: 1, larga_distancia: true, km_recorridos: 5000 });
    expect(enRuta.metodo.antiguedadSobreVariables).toBeGreaterThan(0);
    expect(monto(enRuta, "Feriado trabajado (1 día)")).toBeCloseTo(monto(sinKm, "Feriado trabajado (1 día)"), 4);
    // Lo que sí entra es su 10% de profesionalidad (18/12/2026), que es fijo del mes.
    expect(monto(sinKm, "Feriado trabajado (1 día)")).toBeCloseTo(monto(con, "Feriado trabajado (1 día)") * 1.1, 4);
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

  it("Escala A, nivel 6, 5 años, con asistencia: $77.858,98 por feriado", () => {
    // 1.544.821 de básico, 4% de antigüedad (el tramo de 5 años), 10% de asistencia y 12% de complemento.
    const fijo = 1544821 * (1 + 0.04 + 0.1 + 0.12);
    expect(fijoDelMes(con)).toBeCloseTo(fijo, 4);
    expect(centavos(monto(con, "Feriado trabajado (1 día)"))).toBe(77858.98);
    expect(con.metodo.divisorDiasMensuales).toBe(25);
    expect(con.metodo.divisorDiasLoDeclaraElConvenio).toBe(false);
  });

  it("sin asistencia perfecta el día vale menos: la base es lo que cobra ese mes", () => {
    const sinAsistencia = deGastronomicos({ feriados_trabajados: 1, asistencia_perfecta: false });
    expect(monto(sinAsistencia, "Feriado trabajado (1 día)")).toBeCloseTo((1544821 * (1 + 0.04 + 0.12)) / 25, 4);
  });

  it("donde la suma no remunerativa no genera adicionales (art. 11.3.3), tampoco genera feriado", () => {
    const junio = deGastronomicos({ feriados_trabajados: 1 }, JUNIO_CON_SUMA);
    expect(gastronomicos.reglas_calculo.no_remunerativo_genera_adicionales).toBe(false);
    expect(monto(junio, "Asignación No Remunerativa Base")).toBe(53300);
    expect(linea(junio, "Feriado trabajado No Remunerativo")).toBeUndefined();
    expect(monto(junio, "Feriado trabajado (1 día)")).toBeCloseTo(fijoDelMes(junio) / 25, 4);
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

// --- El feriado NO trabajado: el plus feriado (el dueño, 2/12/2026) ---

describe("Comercio: el feriado no trabajado paga el plus feriado, el día a 25 menos el día a 30", () => {
  const sin = deComercio();
  const con = deComercio({ feriados_no_trabajados: 1 });
  const PLUS = "Plus feriado no trabajado";

  it("un feriado no trabajado suma lo fijo del mes dividido 25 menos lo mismo dividido 30: $9.299,81", () => {
    const fijo = 1226349 * 1.05 * (1 + 1 / 12);
    expect(fijoDelMes(con)).toBeCloseTo(fijo, 4);
    expect(monto(con, `${PLUS} (1 día)`)).toBeCloseTo(fijo / 25 - fijo / 30, 4);
    expect(centavos(monto(con, `${PLUS} (1 día)`))).toBe(9299.81);
    // El 30 es el día que el sueldo ya trae pago; con 25 queda la cuenta del plus vacacional (150).
    expect(DIVISORES.diaYaPagoEnElSueldo).toBe(30);
    expect(monto(con, PLUS)).toBeCloseTo(fijo / DIVISORES.divisorVacaciones, 4);
  });

  it("es la misma plata que el plus de un día de vacaciones", () => {
    expect(monto(con, PLUS)).toBeCloseTo(monto(deComercio({ dias_vacaciones: 1 }), "Plus vacacional"), 6);
  });

  it("el recibo dice cuántos no trabajó, cuánto vale el día y cuánto es el plus de cada uno", () => {
    expect(con.metodo.feriadosNoTrabajados).toBe(1);
    expect(con.metodo.feriadosTrabajados).toBe(0);
    expect(con.metodo.divisorDiasMensuales).toBe(25);
    expect(con.metodo.valorDiaFeriado).toBeCloseTo(fijoDelMes(con) / 25, 6);
    expect(con.metodo.plusPorFeriadoNoTrabajado).toBeCloseTo(fijoDelMes(con) / 25 - fijoDelMes(con) / 30, 6);
  });

  it("no es un día de más: el renglón del feriado trabajado no aparece", () => {
    expect(con.detalle.some((l) => /^Feriado trabajado/.test(l.concepto))).toBe(false);
    expect(monto(con, PLUS)).toBeLessThan(monto(deComercio({ feriados_trabajados: 1 }), "Feriado trabajado (1 día)") / 5);
  });

  it("las sumas no remunerativas no pagan plus, como en las vacaciones: no hay renglón no remunerativo", () => {
    expect(con.detalle.filter((l) => /feriado/i.test(l.concepto)).map((l) => l.tipo)).toEqual(["remunerativo"]);
    expect(con.totales.noRemunerativo).toBeCloseTo(sin.totales.noRemunerativo, 6);
  });

  it("dos feriados son dos veces el plus; medio feriado, la mitad", () => {
    expect(monto(deComercio({ feriados_no_trabajados: 2 }), `${PLUS} (2 días)`)).toBeCloseTo(2 * monto(con, PLUS), 6);
    expect(monto(deComercio({ feriados_no_trabajados: 0.5 }), `${PLUS} (0,5 días)`)).toBeCloseTo(monto(con, PLUS) / 2, 6);
  });

  it("es remunerativo: sube el bruto y paga jubilación, PAMI, obra social y contribuciones", () => {
    const plus = monto(con, PLUS);
    expect(linea(con, PLUS).tipo).toBe("remunerativo");
    expect(con.totales.bruto - sin.totales.bruto).toBeCloseTo(plus, 6);
    expect(monto(con, "Jubilación") - monto(sin, "Jubilación")).toBeCloseTo(plus * 0.11, 6);
    expect(monto(con, "Ley 19.032") - monto(sin, "Ley 19.032")).toBeCloseTo(plus * 0.03, 6);
    expect(monto(con, "Obra Social") - monto(sin, "Obra Social")).toBeCloseTo(plus * 0.03, 6);
    expect(con.totales.contribuciones).toBeGreaterThan(sin.totales.contribuciones);
    expect(con.totales.neto).toBeGreaterThan(sin.totales.neto);
  });

  it("no es remuneración habitual: no entra en el plus vacacional; en el aguinaldo sí, por la mitad (2/12/2026)", () => {
    const conSac = (o) => deComercio({ incluir_sac: true, dias_vacaciones: 14, ...o });
    const con2 = conSac({ feriados_no_trabajados: 2 });
    expect(monto(con2, "Plus vacacional")).toBeCloseTo(monto(conSac({}), "Plus vacacional"), 6);
    expect(monto(con2, "SAC")).toBeCloseTo(monto(conSac({}), "SAC") + monto(con2, "Plus feriado no trabajado") / 2, 6);
  });

  it("no entra en el valor hora ni en el día del feriado trabajado", () => {
    const horas = (o) => deComercio({ horas_extras_50: 10, ...o });
    expect(monto(horas({ feriados_no_trabajados: 1 }), "Horas Extras 50%")).toBeCloseTo(monto(horas({}), "Horas Extras 50%"), 6);
    const trabajado = (o) => monto(deComercio({ feriados_trabajados: 1, ...o }), "Feriado trabajado (1 día)");
    expect(trabajado({ feriados_no_trabajados: 2 })).toBeCloseTo(trabajado({}), 6);
  });

  it("uno trabajado y otro no: cada uno con su renglón, y el recibo suma los dos", () => {
    const los2 = deComercio({ feriados_trabajados: 1, feriados_no_trabajados: 1 });
    const trabajado = deComercio({ feriados_trabajados: 1 });
    expect(monto(los2, "Feriado trabajado (1 día)")).toBeCloseTo(monto(trabajado, "Feriado trabajado (1 día)"), 6);
    expect(monto(los2, `${PLUS} (1 día)`)).toBeCloseTo(monto(con, PLUS), 6);
    expect(los2.totales.bruto - sin.totales.bruto).toBeCloseTo(monto(trabajado, "Feriado trabajado (1 día)") + monto(con, PLUS), 6);
    // El plus va con los haberes, después del feriado trabajado y antes del SAC.
    const conceptos = deComercio({ feriados_trabajados: 1, feriados_no_trabajados: 1, incluir_sac: true }).detalle.map((l) => l.concepto);
    expect(conceptos.indexOf(`${PLUS} (1 día)`)).toBeGreaterThan(conceptos.indexOf("Feriado trabajado (1 día)"));
    expect(conceptos.indexOf(`${PLUS} (1 día)`)).toBeLessThan(conceptos.indexOf("SAC (medio aguinaldo)"));
  });

  it("jornada parcial: el plus sale del sueldo de esa jornada, y a la obra social entra como se cobró", () => {
    const sinFeriado = deComercio({ carga_horaria: 24 });
    const media = deComercio({ carga_horaria: 24, feriados_no_trabajados: 1 });
    expect(monto(media, PLUS)).toBeCloseTo(monto(con, PLUS) / 2, 4);
    expect(monto(media, "Obra Social") - monto(sinFeriado, "Obra Social")).toBeCloseTo(monto(media, PLUS) * 0.03, 6);
  });

  it("el renglón trae su cuenta: los días, el día de ley, el que ya está pago y la diferencia", () => {
    const d = linea(con, PLUS).detalle;
    expect(d).toMatchObject({ tipo: "plus_feriado", cantidad: 1, divisor: 25, divisorYaPago: 30, baseLabel: "lo fijo del mes" });
    expect(d.base).toBeCloseTo(fijoDelMes(con), 6);
    expect(d.valorDia).toBeCloseTo(d.base / 25, 6);
    expect(d.valorDiaYaPago).toBeCloseTo(d.base / 30, 6);
    expect(d.plusPorDia).toBeCloseTo(d.valorDia - d.valorDiaYaPago, 6);
    expect(d.plusPorDia * d.cantidad).toBeCloseTo(monto(con, PLUS), 6);
  });

  it("el aviso de las horas al 100% es del feriado trabajado: con el no trabajado no sale", () => {
    expect(deComercio({ feriados_no_trabajados: 1, horas_extras_100: 2 }).avisos.some((a) => /feriado/i.test(a))).toBe(false);
  });
});

describe("el plus feriado en Camioneros y en Gastronómicos", () => {
  const PLUS = "Plus feriado no trabajado (1 día)";

  it("Camioneros: el día es el jornal (dividido 24), así que el plus es lo fijo del mes dividido 120: $10.021,32", () => {
    const con = deCamioneros({ feriados_no_trabajados: 1 });
    const fijo = 1145293.94 * 1.05;
    expect(fijoDelMes(con)).toBeCloseTo(fijo, 4);
    expect(monto(con, PLUS)).toBeCloseTo(fijo / 24 - fijo / 30, 4);
    expect(centavos(monto(con, PLUS))).toBe(10021.32);
    expect(con.metodo.divisorDiasLoDeclaraElConvenio).toBe(true);
    expect(linea(con, PLUS).detalle).toMatchObject({ divisor: 24, divisorYaPago: 30 });
  });

  it("Camioneros: no entra en la contribución solidaria, que va sobre la remuneración habitual", () => {
    const habitual = (r) => r.detalle.filter((l) => l.tipo === "retencion" && l.detalle?.baseLabel?.startsWith("remuneración habitual"));
    const sin = deCamioneros();
    const con = deCamioneros({ feriados_no_trabajados: 2 });
    expect(habitual(sin).length).toBeGreaterThan(0);
    habitual(con).forEach((l, i) => expect(l.monto).toBeCloseTo(habitual(sin)[i].monto, 6));
  });

  it("Camioneros: los kilómetros, la comida y los viáticos no entran en el plus", () => {
    const sinNada = monto(deCamioneros({ feriados_no_trabajados: 1 }), PLUS);
    expect(monto(deCamioneros({ feriados_no_trabajados: 1, dias_trabajados: 22, pernoctes: 4 }), PLUS)).toBeCloseTo(sinNada, 4);
    // De larga distancia se compara con el mismo chofer sin kilómetros: su 10%
    // de profesionalidad (18/12/2026) es fijo del mes, y ése sí entra.
    const sinKm = monto(deCamioneros({ feriados_no_trabajados: 1, larga_distancia: true }), PLUS);
    expect(monto(deCamioneros({ feriados_no_trabajados: 1, larga_distancia: true, km_recorridos: 5000 }), PLUS)).toBeCloseTo(sinKm, 4);
    expect(sinKm).toBeCloseTo(sinNada * 1.1, 4);
  });

  it("Gastronómicos: dividido 25, $12.976,50; la suma no remunerativa no paga plus", () => {
    const con = deGastronomicos({ feriados_no_trabajados: 1 });
    const fijo = 1544821 * (1 + 0.04 + 0.1 + 0.12);
    expect(monto(con, PLUS)).toBeCloseTo(fijo / 150, 4);
    expect(centavos(monto(con, PLUS))).toBe(12976.5);
    const junio = deGastronomicos({ feriados_no_trabajados: 1 }, JUNIO_CON_SUMA);
    expect(monto(junio, "Asignación No Remunerativa Base")).toBe(53300);
    expect(junio.detalle.filter((l) => /feriado/i.test(l.concepto)).map((l) => l.tipo)).toEqual(["remunerativo"]);
    expect(monto(junio, PLUS)).toBeCloseTo(fijoDelMes(junio) / 150, 4);
  });
});

describe("el plus feriado y el divisor de días del convenio", () => {
  const conDivisor = (valor) => {
    const c = copia(comercio);
    c.reglas_calculo.jornada = { ...(c.reglas_calculo.jornada || {}), divisor_dias_mensuales: valor };
    return c;
  };

  it("usa el mismo divisor que el feriado trabajado", () => {
    const de24 = deComercio({ feriados_no_trabajados: 1 }, "2026-09", conDivisor(24));
    expect(monto(de24, "Plus feriado no trabajado")).toBeCloseTo(fijoDelMes(de24) / 24 - fijoDelMes(de24) / 30, 4);
    expect(de24.metodo.divisorDiasLoDeclaraElConvenio).toBe(true);
  });

  it.each([30, 31])("con un divisor de %s no hay diferencia que pagar: ni renglón ni descuento", (valor) => {
    const sin = deComercio({}, "2026-09", conDivisor(valor));
    const con = deComercio({ feriados_no_trabajados: 2 }, "2026-09", conDivisor(valor));
    expect(con.detalle.some((l) => /feriado/i.test(l.concepto))).toBe(false);
    expect(con.detalle.every((l) => !(l.monto < 0))).toBe(true);
    expect(con.totales.neto).toBeCloseTo(sin.totales.neto, 6);
    expect(con.totales.bruto).toBeCloseTo(sin.totales.bruto, 6);
    expect(con.metodo.plusPorFeriadoNoTrabajado).toBe(0);
  });

  it.each([0, -3, "abc"])("un divisor mal cargado (%s) frena también con sólo feriados no trabajados", (valor) => {
    expect(() => deComercio({ feriados_no_trabajados: 1 }, "2026-09", conDivisor(valor))).toThrow(/divisor de días/);
  });

  it("una categoría sin básico no tiene plus: no hay renglón en cero", () => {
    const escala = { mes_vigencia: "Prueba", categorias: { "Vendedor B": { basico: 0, no_remunerativo: 120000 } } };
    const r = procesarRecibo(comercio, escala, { ...valoresIniciales(comercio.inputs_requeridos), categoria: "Vendedor B", feriados_no_trabajados: 1 }, null, conEmpleador);
    expect(r.detalle.some((l) => /feriado/i.test(l.concepto))).toBe(false);
  });
});

describe("lo que la persona escribe en 'Feriados no trabajados'", () => {
  const revisar = (o) => normalizarEntradas(comercio, { ...valoresIniciales(comercio.inputs_requeridos), ...o }, "2026-09");

  it("vacío es cero; acepta coma o punto", () => {
    expect(revisar({ feriados_no_trabajados: "" }).valores.feriados_no_trabajados).toBe(0);
    expect(revisar({ feriados_no_trabajados: "2" }).valores.feriados_no_trabajados).toBe(2);
    expect(revisar({ feriados_no_trabajados: "0,5" }).valores.feriados_no_trabajados).toBe(0.5);
    expect(revisar({ feriados_no_trabajados: "2" }).hayErrores).toBe(false);
  });

  it("letras, negativos o más de los que entran en un mes: error en ese campo, con el porqué", () => {
    expect(revisar({ feriados_no_trabajados: "dos" }).errores.feriados_no_trabajados).toMatch(/no es un número/);
    expect(revisar({ feriados_no_trabajados: "-1" }).errores.feriados_no_trabajados).toBe("No puede ser negativo.");
    expect(revisar({ feriados_no_trabajados: String(TOPES.feriados_mes + 1) }).errores.feriados_no_trabajados)
      .toBe("Más de 10 feriados no trabajados en un mes no es posible. Van los días feriados, no las horas.");
    expect(revisar({ feriados_no_trabajados: String(TOPES.feriados_mes) }).hayErrores).toBe(false);
  });

  it("los dos campos se miran juntos: entre trabajados y no trabajados no puede haber más feriados que el tope", () => {
    const pasados = revisar({ feriados_trabajados: "6", feriados_no_trabajados: "6" }).errores;
    expect(pasados.feriados_trabajados).toBe("Entre los dos, 12 feriados en un mes no es posible (máximo 10).");
    expect(pasados.feriados_no_trabajados).toBe(pasados.feriados_trabajados);
    expect(revisar({ feriados_trabajados: "5", feriados_no_trabajados: "5" }).hayErrores).toBe(false);
    // Si uno ya tiene su propio error, vale ése y el otro no se marca.
    const unoMal = revisar({ feriados_trabajados: "16", feriados_no_trabajados: "3" }).errores;
    expect(unoMal.feriados_trabajados).toMatch(/feriados trabajados en un mes no es posible/);
    expect(unoMal.feriados_no_trabajados).toBeUndefined();
  });
});

describe("los feriados van en la pantalla abajo de las horas extras, y los errores salen en ese orden", () => {
  it("en los tres convenios van después de 'Horas Extras al 100%'", () => {
    for (const c of [comercio, camioneros, gastronomicos]) expect(campoAntesDeLosFeriados(c)).toBe("horas_extras_100");
  });

  it("un convenio que no pregunta horas extras los lleva después de su último campo; uno sin campos, solos", () => {
    const sinExtras = { inputs_requeridos: [{ id: "categoria", tipo: "select" }, { id: "antiguedad_años", tipo: "number" }] };
    expect(campoAntesDeLosFeriados(sinExtras)).toBe("antiguedad_años");
    expect(ordenDePantalla(sinExtras).slice(0, 5)).toEqual(["periodo", "categoria", "antiguedad_años", ...CAMPOS_DE_FERIADOS]);
    expect(campoAntesDeLosFeriados({ inputs_requeridos: [] })).toBeNull();
    expect(campoAntesDeLosFeriados(undefined)).toBeNull();
    expect(ordenDePantalla({}).slice(0, 3)).toEqual(["periodo", ...CAMPOS_DE_FERIADOS]);
  });

  it("el orden de la pantalla: período, los campos del convenio con los feriados abajo de las horas extras, y el resto", () => {
    const orden = ordenDePantalla(comercio);
    expect(orden.slice(0, 9)).toEqual([
      "periodo", "categoria", "carga_horaria", "antiguedad_años", "horas_extras_50", "horas_extras_100",
      "feriados_trabajados", "feriados_no_trabajados", "afiliado_sindicato",
    ]);
    expect(orden.indexOf("dias_vacaciones")).toBeGreaterThan(orden.indexOf("afiliado_sindicato"));
    // Ningún campo aparece dos veces.
    expect(new Set(orden).size).toBe(orden.length);
  });

  it("el primer error es el del campo de más arriba", () => {
    const { errores } = normalizarEntradas(
      comercio,
      { ...valoresIniciales(comercio.inputs_requeridos), dias_vacaciones: "99", feriados_no_trabajados: "-1", horas_extras_50: "x" },
      "2026-09"
    );
    expect(Object.keys(errores)).toEqual(["horas_extras_50", "feriados_no_trabajados", "dias_vacaciones"]);
  });
});
