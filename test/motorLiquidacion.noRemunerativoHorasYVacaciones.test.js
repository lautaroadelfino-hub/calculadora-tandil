// test/motorLiquidacion.noRemunerativoHorasYVacaciones.test.js
//
// Las horas extras y las vacaciones de las sumas no remunerativas. Después del
// SAC ("sumemos en empleados de comercio el sac sobre el no remunerativo"), se
// le dijo al dueño que el mismo acuerdo cuenta esas sumas también para las
// horas extras y las vacaciones, y el 2/12/2026 contestó que sí a las dos. El
// acuerdo de Comercio del 26/3/2026 (cláusula tercera) manda tomarlas en
// cuenta para el SAC, las horas extraordinarias y la licencia por vacaciones.
//
//   - Cada una la declara el convenio: `no_remunerativo_genera_horas_extras` y
//     `no_remunerativo_genera_vacaciones`. Por defecto no, que es lo que el
//     motor hacía (la hora extra iba sin no remunerativos desde el 5/10/2026).
//   - La base es lo no remunerativo fijo del mes, con incidencia: la suma de
//     la escala con su antigüedad, su presentismo y sus adicionales.
//   - Las horas: el mismo divisor y los mismos recargos. Las vacaciones: la
//     misma cuenta del plus (dividido 150) y, desde el 2/12/2026, las horas
//     extras del mes tomadas como promedio (divididas 25, por cada día).
//   - Van en renglones aparte y son no remunerativos, como la suma: pagan obra
//     social, sindicales y contribuciones. Son variables: no entran en el
//     feriado ni en la obra social a jornada completa. En el SAC no
//     remunerativo sí, desde el 2/12/2026 ("contar todo lo del mes").
//
// Corre sobre las capturas vivas de test/fixtures/ (las de producción).

import { describe, it, expect } from "vitest";
import { procesarRecibo } from "../lib/motorLiquidacion.js";
import { valoresIniciales } from "../lib/inputsIniciales.js";
import { convenioToForm, formToConvenio } from "../lib/convenioForm.js";
import { DIVISORES, RECARGOS_HORA_EXTRA } from "../lib/parametrosLaborales.js";
import comercio from "./fixtures/comercio-cct-130-75.convenio.json";
import escalasComercio from "./fixtures/comercio-cct-130-75.escalas.json";
import camioneros from "./fixtures/camioneros-cct-40-89.convenio.json";
import gastronomicos from "./fixtures/gastronomicos-cct-389-04.convenio.json";
import escalasCongeladas from "./fixtures/patron/gastronomicos-cct-389-04.escalas.json";
import semilla from "../data/contribuciones.seed.json";

const centavos = (n) => Math.round(n * 100) / 100;
const linea = (r, texto) => r.detalle.find((l) => l.concepto.startsWith(texto));
const monto = (r, texto) => linea(r, texto)?.monto ?? 0;
const copia = (o) => JSON.parse(JSON.stringify(o));
const conEmpleador = { tablaContribuciones: semilla, periodoContribuciones: "2026-07" };
const HORAS = "no_remunerativo_genera_horas_extras";
const VACACIONES = "no_remunerativo_genera_vacaciones";
const H50_NR = "Horas Extras 50% No Remunerativo";
const H100_NR = "Horas Extras 100% No Remunerativo";
const PLUS_NR = "Plus vacacional No Remunerativo";
const EXTRAS_EN_VACACIONES_NR = "Horas extras en vacaciones No Remunerativo";

/** El mismo convenio con las reglas puestas en lo que se diga (undefined las saca). */
const conReglas = (convenio, reglas) => {
  const c = copia(convenio);
  for (const [regla, valor] of Object.entries(reglas)) {
    if (valor === undefined) delete c.reglas_calculo[regla];
    else c.reglas_calculo[regla] = valor;
  }
  return c;
};
const sinLasDos = conReglas(comercio, { [HORAS]: undefined, [VACACIONES]: undefined });

// Comercio: el canario de producción (Vendedor B, 5 años, septiembre 2026).
const deComercio = (o = {}, convenio = comercio, periodo = "2026-09") =>
  procesarRecibo(convenio, escalasComercio[periodo], { ...valoresIniciales(convenio.inputs_requeridos), categoria: "Vendedor B", antiguedad_años: 5, ...o }, null, conEmpleador);
// Los $120.000 no remunerativos con su antigüedad (5%) y su presentismo (la doceava parte).
const NR_DEL_MES = 120000 * 1.05 * (1 + 1 / 12);

describe("las declara el convenio, cada una por su lado, y por defecto no", () => {
  it("Comercio declara las dos; Camioneros y Gastronómicos, ninguna", () => {
    expect(comercio.reglas_calculo[HORAS]).toBe(true);
    expect(comercio.reglas_calculo[VACACIONES]).toBe(true);
    for (const c of [camioneros, gastronomicos]) {
      expect(c.reglas_calculo[HORAS]).toBeUndefined();
      expect(c.reglas_calculo[VACACIONES]).toBeUndefined();
    }
  });

  it.each([undefined, false, "si", 1])("con las reglas en %s no hay renglones no remunerativos: sólo vale un sí explícito", (valor) => {
    const r = deComercio({ horas_extras_50: 10, horas_extras_100: 4, dias_vacaciones: 14 }, conReglas(comercio, { [HORAS]: valor, [VACACIONES]: valor }));
    expect(r.detalle.filter((l) => /^(Horas Extras|Plus vacacional)/.test(l.concepto)).map((l) => l.tipo)).toEqual(["remunerativo", "remunerativo", "remunerativo"]);
    expect(r.metodo.noRemunerativoGeneraHorasExtras).toBe(false);
    expect(r.metodo.noRemunerativoGeneraVacaciones).toBe(false);
    expect(r.metodo.valorHoraNoRemunerativo).toBeNull();
    expect(r.metodo.horasExtrasNoRemunerativas).toBe(0);
    expect(r.metodo.plusVacacionalNoRemunerativo).toBe(0);
  });

  it("sin las reglas, el recibo con horas extras y vacaciones es el de antes", () => {
    const entradas = { horas_extras_50: 10, horas_extras_100: 4, dias_vacaciones: 14, incluir_sac: true };
    const sin = deComercio(entradas, sinLasDos);
    const apagadas = deComercio(entradas, conReglas(comercio, { [HORAS]: false, [VACACIONES]: false }));
    expect(apagadas.totales).toEqual(sin.totales);
    expect(apagadas.detalle.map((l) => [l.concepto, l.monto])).toEqual(sin.detalle.map((l) => [l.concepto, l.monto]));
  });

  it("son independientes: se puede declarar una sola", () => {
    const entradas = { horas_extras_50: 10, dias_vacaciones: 14 };
    const soloHoras = deComercio(entradas, conReglas(comercio, { [VACACIONES]: undefined }));
    expect(monto(soloHoras, H50_NR)).toBeGreaterThan(0);
    expect(linea(soloHoras, PLUS_NR)).toBeUndefined();
    const soloVacaciones = deComercio(entradas, conReglas(comercio, { [HORAS]: undefined }));
    expect(linea(soloVacaciones, H50_NR)).toBeUndefined();
    expect(monto(soloVacaciones, PLUS_NR)).toBeGreaterThan(0);
  });
});

describe("sin horas extras ni vacaciones, el recibo es el de siempre", () => {
  it("el canario de producción no se mueve: $1.251.844,95", () => {
    const r = deComercio();
    expect(centavos(r.totales.neto)).toBe(1251844.95);
    expect(r.detalle.some((l) => /^(Horas Extras|Plus vacacional)/.test(l.concepto))).toBe(false);
    expect(r.metodo.noRemunerativoGeneraHorasExtras).toBe(true);
    expect(r.metodo.noRemunerativoGeneraVacaciones).toBe(true);
    expect(r.metodo.valorHoraNoRemunerativo).toBeNull();
    expect(r.metodo.plusVacacionalNoRemunerativo).toBe(0);
  });
});

describe("Comercio: las horas extras de las sumas no remunerativas", () => {
  const entradas = { horas_extras_50: 10, horas_extras_100: 4 };
  const con = deComercio(entradas);
  const antes = deComercio(entradas, sinLasDos);

  it("la hora de esas sumas es lo no remunerativo del mes sobre el mismo divisor: $682,50", () => {
    expect(con.metodo.divisorHorasMensuales).toBe(200);
    expect(con.metodo.valorHoraNoRemunerativo).toBeCloseTo(NR_DEL_MES / 200, 6);
    expect(centavos(con.metodo.valorHoraNoRemunerativo)).toBe(682.5);
  });

  it("10 horas al 50% son $10.237,50 y 4 al 100%, $5.460,00: los mismos recargos", () => {
    expect(monto(con, `${H50_NR} (10 hs)`)).toBeCloseTo((NR_DEL_MES / 200) * RECARGOS_HORA_EXTRA.al50 * 10, 6);
    expect(centavos(monto(con, `${H50_NR} (10 hs)`))).toBe(10237.5);
    expect(monto(con, `${H100_NR} (4 hs)`)).toBeCloseTo((NR_DEL_MES / 200) * RECARGOS_HORA_EXTRA.al100 * 4, 6);
    expect(centavos(monto(con, `${H100_NR} (4 hs)`))).toBe(5460);
    expect(con.metodo.horasExtrasNoRemunerativas).toBeCloseTo(monto(con, H50_NR) + monto(con, H100_NR), 6);
  });

  it("guardan con las horas remunerativas la proporción de las sumas con lo fijo del mes", () => {
    const proporcion = NR_DEL_MES / (1226349 * 1.05 * (1 + 1 / 12));
    expect(monto(con, H50_NR) / monto(con, "Horas Extras 50% (10 hs)")).toBeCloseTo(proporcion, 8);
    expect(monto(con, H100_NR) / monto(con, "Horas Extras 100% (4 hs)")).toBeCloseTo(proporcion, 8);
  });

  it("las horas extras de lo remunerativo no cambian", () => {
    expect(monto(con, "Horas Extras 50% (10 hs)")).toBeCloseTo(monto(antes, "Horas Extras 50% (10 hs)"), 6);
    expect(monto(con, "Horas Extras 100% (4 hs)")).toBeCloseTo(monto(antes, "Horas Extras 100% (4 hs)"), 6);
    expect(con.metodo.valorHora).toBeCloseTo(antes.metodo.valorHora, 6);
    expect(con.totales.bruto).toBeCloseTo(antes.totales.bruto, 6);
  });

  it("son no remunerativas y con incidencia, y van con las demás sumas, las del 50% antes que las del 100%", () => {
    for (const l of [linea(con, H50_NR), linea(con, H100_NR)]) {
      expect(l.tipo).toBe("no_remunerativo");
      expect(l.sinIncidencia).toBeUndefined();
    }
    const conceptos = con.detalle.map((l) => l.concepto);
    const lugar = (empieza) => conceptos.findIndex((c) => c.startsWith(empieza));
    expect(lugar(H50_NR)).toBeGreaterThan(lugar("Presentismo No Remunerativo"));
    expect(lugar(H100_NR)).toBe(lugar(H50_NR) + 1);
    expect(lugar(H100_NR)).toBeLessThan(lugar("Jubilación"));
  });

  it("cada renglón trae su cuenta: las horas, el valor de la hora, el recargo, la base y el divisor", () => {
    const d = linea(con, H50_NR).detalle;
    expect(d).toMatchObject({ tipo: "hora_extra", cantidad: 10, recargo: 1.5, divisor: 200 });
    expect(d.baseHora).toBeCloseTo(NR_DEL_MES, 4);
    expect(d.valorHora).toBeCloseTo(NR_DEL_MES / 200, 6);
    expect(d.valorHora * d.recargo * d.cantidad).toBeCloseTo(monto(con, H50_NR), 6);
    expect(linea(con, H100_NR).detalle).toMatchObject({ tipo: "hora_extra", cantidad: 4, recargo: 2, divisor: 200 });
  });

  it("pagan obra social y los aportes del gremio que van sobre lo no remunerativo; jubilación y PAMI, no", () => {
    const horasNR = monto(con, H50_NR) + monto(con, H100_NR);
    const sube = (texto) => monto(con, texto) - monto(antes, texto);
    expect(con.totales.noRemunerativo - antes.totales.noRemunerativo).toBeCloseTo(horasNR, 6);
    expect(sube("Obra Social")).toBeCloseTo(horasNR * 0.03, 6);
    expect(sube("Aporte FAECyS")).toBeCloseTo(horasNR * 0.005, 6);
    expect(sube("Aporte Solidario Gremial")).toBeCloseTo(horasNR * 0.02, 6);
    expect(sube("Jubilación")).toBeCloseTo(0, 6);
    expect(sube("Ley 19.032")).toBeCloseTo(0, 6);
    expect(con.totales.neto - antes.totales.neto).toBeCloseTo(horasNR * (1 - 0.055), 4);
    expect(con.totales.contribuciones).toBeGreaterThan(antes.totales.contribuciones);
  });

  it("con una sola clase de horas sale un solo renglón", () => {
    const solo50 = deComercio({ horas_extras_50: 3 });
    expect(monto(solo50, `${H50_NR} (3 hs)`)).toBeGreaterThan(0);
    expect(linea(solo50, H100_NR)).toBeUndefined();
    const solo100 = deComercio({ horas_extras_100: 2 });
    expect(linea(solo100, H50_NR)).toBeUndefined();
    expect(monto(solo100, `${H100_NR} (2 hs)`)).toBeGreaterThan(0);
  });

  it("jornada parcial: la hora vale lo mismo que a jornada completa, y a la obra social entra como se cobró", () => {
    const media = deComercio({ ...entradas, carga_horaria: 24 });
    const mediaAntes = deComercio({ ...entradas, carga_horaria: 24 }, sinLasDos);
    expect(media.metodo.valorHoraNoRemunerativo).toBeCloseTo(con.metodo.valorHoraNoRemunerativo, 4);
    expect(monto(media, H50_NR)).toBeCloseTo(monto(con, H50_NR), 4);
    const horasNR = monto(media, H50_NR) + monto(media, H100_NR);
    expect(monto(media, "Obra Social") - monto(mediaAntes, "Obra Social")).toBeCloseTo(horasNR * 0.03, 6);
  });
});

describe("Comercio: las vacaciones de las sumas no remunerativas", () => {
  const con = deComercio({ dias_vacaciones: 14 });
  const antes = deComercio({ dias_vacaciones: 14 }, sinLasDos);

  it("14 días: la misma cuenta del plus (dividido 150) sobre lo no remunerativo del mes, $12.740,00", () => {
    expect(DIVISORES.divisorVacaciones).toBe(150);
    expect(monto(con, `${PLUS_NR} (14 días)`)).toBeCloseTo((NR_DEL_MES / 150) * 14, 6);
    expect(centavos(monto(con, `${PLUS_NR} (14 días)`))).toBe(12740);
    expect(con.metodo.plusVacacionalNoRemunerativo).toBeCloseTo(monto(con, PLUS_NR), 6);
  });

  it("guarda con el plus remunerativo la proporción de las sumas con lo fijo del mes", () => {
    expect(monto(con, PLUS_NR) / monto(con, "Plus vacacional (14 días)")).toBeCloseTo(NR_DEL_MES / (1226349 * 1.05 * (1 + 1 / 12)), 8);
  });

  it("el plus de lo remunerativo no cambia: $130.197,39", () => {
    expect(monto(con, "Plus vacacional (14 días)")).toBeCloseTo(monto(antes, "Plus vacacional (14 días)"), 6);
    expect(centavos(monto(con, "Plus vacacional (14 días)"))).toBe(130197.39);
    expect(con.totales.bruto).toBeCloseTo(antes.totales.bruto, 6);
  });

  it("es no remunerativo y con incidencia, y trae su cuenta: los días y el plus de cada uno", () => {
    const l = linea(con, PLUS_NR);
    expect(l.tipo).toBe("no_remunerativo");
    expect(l.sinIncidencia).toBeUndefined();
    expect(l.detalle).toMatchObject({ tipo: "vacaciones", cantidad: 14, baseLabel: "las sumas no remunerativas del mes / 150" });
    expect(l.detalle.valorUnitario).toBeCloseTo(NR_DEL_MES / 150, 6);
    expect(centavos(l.detalle.valorUnitario)).toBe(910);
  });

  it("paga obra social y los aportes del gremio que van sobre lo no remunerativo", () => {
    const plusNR = monto(con, PLUS_NR);
    expect(con.totales.noRemunerativo - antes.totales.noRemunerativo).toBeCloseTo(plusNR, 6);
    expect(monto(con, "Obra Social") - monto(antes, "Obra Social")).toBeCloseTo(plusNR * 0.03, 6);
    expect(monto(con, "Jubilación") - monto(antes, "Jubilación")).toBeCloseTo(0, 6);
    expect(con.totales.neto - antes.totales.neto).toBeCloseTo(plusNR * (1 - 0.055), 4);
  });

  it("jornada parcial: sale de las sumas de esa jornada, y a la obra social entra como se cobró", () => {
    const media = deComercio({ dias_vacaciones: 14, carga_horaria: 24 });
    const mediaAntes = deComercio({ dias_vacaciones: 14, carga_horaria: 24 }, sinLasDos);
    expect(monto(media, PLUS_NR)).toBeCloseTo(monto(con, PLUS_NR) / 2, 4);
    expect(monto(media, "Obra Social") - monto(mediaAntes, "Obra Social")).toBeCloseTo(monto(media, PLUS_NR) * 0.03, 6);
  });
});

describe("todo junto, y lo que no se mezcla", () => {
  const todo = { horas_extras_50: 10, horas_extras_100: 4, dias_vacaciones: 14, incluir_sac: true, feriados_trabajados: 1 };
  const con = deComercio(todo);

  it("el orden de los renglones no remunerativos es el de los remunerativos: horas, feriado, SAC, vacaciones", () => {
    const noRemunerativos = con.detalle.filter((l) => l.tipo === "no_remunerativo").map((l) => l.concepto);
    expect(noRemunerativos).toEqual([
      "Asignación No Remunerativa Base",
      "Antigüedad No Remunerativa",
      "Presentismo No Remunerativo",
      "Horas Extras 50% No Remunerativo (10 hs)",
      "Horas Extras 100% No Remunerativo (4 hs)",
      "Feriado trabajado No Remunerativo (1 día)",
      "SAC No Remunerativo",
      "Plus vacacional No Remunerativo (14 días)",
      "Horas extras en vacaciones No Remunerativo (14 días)",
    ]);
  });

  it("el feriado, las horas y el plus no remunerativos salen de lo fijo del mes: no se mezclan entre sí", () => {
    expect(monto(con, "Feriado trabajado No Remunerativo")).toBeCloseTo(NR_DEL_MES / 25, 4);
    expect(monto(con, H50_NR)).toBeCloseTo(monto(deComercio({ horas_extras_50: 10 }), H50_NR), 6);
    expect(monto(con, PLUS_NR)).toBeCloseTo(monto(deComercio({ dias_vacaciones: 14 }), PLUS_NR), 6);
  });

  it("las horas extras del mes van a las vacaciones como promedio: divididas 25, por cada día (2/12/2026)", () => {
    const horasNR = monto(con, H50_NR) + monto(con, H100_NR);
    expect(monto(con, EXTRAS_EN_VACACIONES_NR)).toBeCloseTo((horasNR / 25) * 14, 6);
    expect(centavos(monto(con, EXTRAS_EN_VACACIONES_NR))).toBe(8790.6);
    // Y del lado remunerativo, lo mismo con las horas remunerativas.
    const horas = monto(con, "Horas Extras 50% (") + monto(con, "Horas Extras 100% (");
    expect(monto(con, "Horas extras en vacaciones (")).toBeCloseTo((horas / 25) * 14, 6);
    expect(centavos(monto(con, "Horas extras en vacaciones ("))).toBe(89836.2);
    // Sin horas extras no hay renglón; sin vacaciones, tampoco.
    expect(linea(deComercio({ dias_vacaciones: 14 }), "Horas extras en vacaciones")).toBeUndefined();
    expect(linea(deComercio({ horas_extras_50: 10 }), "Horas extras en vacaciones")).toBeUndefined();
    // Donde el convenio no cuenta las sumas para las vacaciones, la parte no remunerativa no va.
    const sinVacaciones = deComercio(todo, conReglas(comercio, { [VACACIONES]: undefined }));
    expect(linea(sinVacaciones, EXTRAS_EN_VACACIONES_NR)).toBeUndefined();
    expect(linea(sinVacaciones, "Horas extras en vacaciones (")).toBeDefined();
  });

  it("el SAC no remunerativo es la mitad de todo lo no remunerativo con incidencia del mes (2/12/2026)", () => {
    const delMes =
      NR_DEL_MES + monto(con, H50_NR) + monto(con, H100_NR) + monto(con, "Feriado trabajado No Remunerativo") +
      monto(con, PLUS_NR) + monto(con, EXTRAS_EN_VACACIONES_NR);
    expect(monto(con, "SAC No Remunerativo")).toBeCloseTo(delMes / 2, 6);
    expect(linea(con, "SAC No Remunerativo").detalle.base).toBeCloseTo(delMes, 6);
    // Sin nada variable sigue siendo la mitad de las sumas del mes.
    expect(monto(deComercio({ incluir_sac: true }), "SAC No Remunerativo")).toBeCloseTo(NR_DEL_MES / 2, 4);
  });

  it("la suma sin incidencia (la asignación por única vez de julio) no entra en ninguna", () => {
    const julio = deComercio({ horas_extras_50: 10, dias_vacaciones: 14 }, comercio, "2026-07");
    expect(julio.detalle.some((l) => l.sinIncidencia)).toBe(true);
    expect(monto(julio, H50_NR)).toBeCloseTo((NR_DEL_MES / 200) * 1.5 * 10, 4);
    expect(monto(julio, PLUS_NR)).toBeCloseTo((NR_DEL_MES / 150) * 14, 4);
  });

  it("lo no remunerativo del recibo es la suma de sus renglones", () => {
    const renglones = con.detalle.filter((l) => l.tipo === "no_remunerativo").reduce((a, l) => a + l.monto, 0);
    expect(con.totales.noRemunerativo).toBeCloseTo(renglones, 6);
  });
});

describe("otros convenios, si las declararan", () => {
  const entradas = { ...valoresIniciales(gastronomicos.inputs_requeridos), zona: "Escala A", categoria: "Nivel 6 (Mozo - Maître)", antiguedad_años: 5, horas_extras_50: 10, dias_vacaciones: 14 };

  it("Gastronómicos hoy no las paga; si las declarara, saldrían de la suma sola (ahí no genera adicionales)", () => {
    // Una suma con incidencia: la de junio de 2026 en la foto congelada, $53.300 para el nivel 6.
    const junio = escalasCongeladas["2026-06"];
    const hoy = procesarRecibo(gastronomicos, junio, entradas, null, conEmpleador);
    expect(linea(hoy, H50_NR)).toBeUndefined();
    expect(linea(hoy, PLUS_NR)).toBeUndefined();
    const siLasDeclarara = procesarRecibo(conReglas(gastronomicos, { [HORAS]: true, [VACACIONES]: true }), junio, entradas, null, conEmpleador);
    const divisor = siLasDeclarara.metodo.divisorHorasMensuales;
    expect(monto(siLasDeclarara, H50_NR)).toBeCloseTo((53300 / divisor) * 1.5 * 10, 6);
    expect(monto(siLasDeclarara, PLUS_NR)).toBeCloseTo((53300 / 150) * 14, 6);
  });

  it("un convenio sin sumas no remunerativas no lleva los renglones aunque las declare", () => {
    const sinSumas = { mes_vigencia: "Prueba", categorias: { "Vendedor B": { basico: 1000000 } } };
    const r = procesarRecibo(comercio, sinSumas, { ...valoresIniciales(comercio.inputs_requeridos), categoria: "Vendedor B", horas_extras_50: 10, dias_vacaciones: 14 }, null, conEmpleador);
    expect(r.detalle.filter((l) => l.tipo === "no_remunerativo")).toEqual([]);
    expect(r.metodo.valorHoraNoRemunerativo).toBeNull();
    expect(r.metodo.plusVacacionalNoRemunerativo).toBe(0);
  });
});

describe("el panel: las casillas de las horas extras y de las vacaciones", () => {
  it("leen lo que dice el convenio, y sin las reglas arrancan destildadas", () => {
    expect(convenioToForm(comercio)).toMatchObject({ nrGeneraHorasExtras: true, nrGeneraVacaciones: true });
    expect(convenioToForm(sinLasDos)).toMatchObject({ nrGeneraHorasExtras: false, nrGeneraVacaciones: false });
    expect(convenioToForm(conReglas(comercio, { [HORAS]: false, [VACACIONES]: "si" }))).toMatchObject({ nrGeneraHorasExtras: false, nrGeneraVacaciones: false });
    expect(convenioToForm(gastronomicos)).toMatchObject({ nrGeneraHorasExtras: false, nrGeneraVacaciones: false });
  });

  it("tildadas se guardan, cada una en su regla; destildadas no dejan nada escrito", () => {
    const soloHoras = formToConvenio({ ...convenioToForm(sinLasDos), nrGeneraHorasExtras: true }, sinLasDos).reglas_calculo;
    expect(soloHoras[HORAS]).toBe(true);
    expect(VACACIONES in soloHoras).toBe(false);
    const soloVacaciones = formToConvenio({ ...convenioToForm(sinLasDos), nrGeneraVacaciones: true }, sinLasDos).reglas_calculo;
    expect(soloVacaciones[VACACIONES]).toBe(true);
    expect(HORAS in soloVacaciones).toBe(false);
    const destildadas = formToConvenio({ ...convenioToForm(comercio), nrGeneraHorasExtras: false, nrGeneraVacaciones: false }, comercio).reglas_calculo;
    expect(HORAS in destildadas).toBe(false);
    expect(VACACIONES in destildadas).toBe(false);
    // Y la del SAC, que no se tocó, sigue.
    expect(destildadas.no_remunerativo_genera_sac).toBe(true);
  });

  it("tildarlas no cambia ninguna otra cosa del convenio", () => {
    const guardado = formToConvenio({ ...convenioToForm(sinLasDos), nrGeneraHorasExtras: true, nrGeneraVacaciones: true }, sinLasDos);
    const ordenado = (x) => (Array.isArray(x) ? x.map(ordenado) : x && typeof x === "object" ? Object.keys(x).sort().reduce((o, k) => ((o[k] = ordenado(x[k])), o), {}) : x);
    expect(ordenado(guardado)).toEqual(ordenado(comercio));
    expect(guardado.inputs_requeridos.map((i) => i.id)).toEqual(comercio.inputs_requeridos.map((i) => i.id));
  });

  it("abrir Comercio y guardarlo sin tocar nada conserva las dos reglas", () => {
    const guardado = formToConvenio(convenioToForm(comercio), comercio).reglas_calculo;
    expect(guardado[HORAS]).toBe(true);
    expect(guardado[VACACIONES]).toBe(true);
  });
});
