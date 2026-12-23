// test/motorLiquidacion.sacCompleto.test.js
//
// El aguinaldo completo. El dueño, el 15/12/2026: "te lo calcula con lo de ese
// mes, si vos tuviste un mejor sueldo otro mes no se puede calcular", y en
// diciembre "la mayoría lo paga en recibos separados". Tres cosas nuevas, las
// tres dentro de "Incluir SAC":
//
//   - `sac_mejor_sueldo`: el mejor sueldo bruto del semestre. El aguinaldo va
//     sobre el mayor entre ése y el del mes.
//   - `sac_dias_trabajados`: en proporción a los días corridos del semestre
//     (181, 182 o 184), si no lo trabajó entero.
//   - `solo_sac`: el recibo del aguinaldo solo. Los dos recibos por separado
//     (el sueldo sin aguinaldo y el aguinaldo) suman lo mismo que el sueldo
//     con el aguinaldo adentro.
//
// Y `sac_sobre_no_remunerativo`: donde el convenio no lo declara, la persona
// decide si las sumas no remunerativas pagan aguinaldo ("en la ley no dice,
// pero normalmente la gente paga SAC por los no remunerativos"). Con
// `sac_mejor_no_remunerativo` (16/12/2026: "¿y mejor sueldo no rem?") carga
// el mejor no remunerativo del semestre, si no fue el de este mes.
//
// Corre sobre las capturas vivas de test/fixtures/ (las de producción).

import { describe, it, expect } from "vitest";
import { procesarRecibo } from "../lib/motorLiquidacion.js";
import { valoresIniciales } from "../lib/inputsIniciales.js";
import { diasDelSemestre } from "../lib/parametrosLaborales.js";
import { celdasDeLinea } from "../lib/reciboOficial.js";
import { explicarLinea } from "../lib/explicarLinea.js";
import comercio from "./fixtures/comercio-cct-130-75.convenio.json";
import escalasComercio from "./fixtures/comercio-cct-130-75.escalas.json";
import camioneros from "./fixtures/camioneros-cct-40-89.convenio.json";
import escalasCamioneros from "./fixtures/camioneros-cct-40-89.escalas.json";
import gastronomicos from "./fixtures/gastronomicos-cct-389-04.convenio.json";
import escalasGastronomicos from "./fixtures/gastronomicos-cct-389-04.escalas.json";
import escalasCongeladas from "./fixtures/patron/gastronomicos-cct-389-04.escalas.json";
import noviembre from "./fixtures/contribuciones/parametros_contribuciones-2026-11.json";
import paramsGanancias from "../data/ganancias.seed.json";

const centavos = (n) => Math.round(n * 100) / 100;
const linea = (r, texto) => r.detalle.find((l) => l.concepto.startsWith(texto));
const monto = (r, texto) => linea(r, texto)?.monto ?? 0;
const copia = (o) => JSON.parse(JSON.stringify(o));
const SAC = "SAC (medio aguinaldo)";
const SAC_NR = "SAC No Remunerativo";
const opciones = (periodo) => ({ tablaContribuciones: noviembre, periodoContribuciones: "2026-11", periodo });

const deComercio = (o = {}, periodo = "2026-09", ganancias = null) =>
  procesarRecibo(comercio, escalasComercio[periodo], { ...valoresIniciales(comercio.inputs_requeridos), categoria: "Vendedor B", antiguedad_años: 5, ...o }, ganancias, opciones(periodo));
const deCamioneros = (o = {}, periodo = "2026-12", ganancias = null) => {
  const escala = escalasCamioneros[periodo];
  const categoria = Object.keys(escala.categorias)[0];
  const [zona, nombre] = categoria.includes("|") ? categoria.split("|") : [undefined, categoria];
  return procesarRecibo(camioneros, escala, { ...valoresIniciales(camioneros.inputs_requeridos), ...(zona ? { zona } : {}), categoria: nombre, antiguedad_años: 5, ...o }, ganancias, opciones(periodo));
};
// Gastronómicos en junio, en la foto congelada: la escala trae una suma con incidencia y el convenio no
// declara su aguinaldo. Las de julio en adelante van sin incidencia desde el 22/12/2026.
const ESCALAS_DE_GASTRONOMICOS = { ...escalasGastronomicos, "2026-06": escalasCongeladas["2026-06"] };
const deGastronomicos = (o = {}, periodo = "2026-06") =>
  procesarRecibo(gastronomicos, ESCALAS_DE_GASTRONOMICOS[periodo], { ...valoresIniciales(gastronomicos.inputs_requeridos), zona: "Escala A", categoria: Object.keys(ESCALAS_DE_GASTRONOMICOS[periodo].categorias).find((c) => c.startsWith("Escala A|")).split("|")[1], ...o }, null, opciones(periodo));

describe("los días del semestre", () => {
  it("181 de enero a junio, 182 si el año es bisiesto, 184 de julio a diciembre", () => {
    expect(diasDelSemestre("2026-06")).toBe(181);
    expect(diasDelSemestre("2028-01")).toBe(182);
    expect(diasDelSemestre("2100-03")).toBe(181);
    expect(diasDelSemestre("2026-07")).toBe(184);
    expect(diasDelSemestre("2026-12")).toBe(184);
    expect(diasDelSemestre("")).toBeNull();
  });
});

describe("el mejor sueldo del semestre", () => {
  const delMes = deComercio({ incluir_sac: true });
  const base = delMes.metodo.baseSac;

  it("sin cargar nada, el aguinaldo es el de siempre: la mitad de lo del mes", () => {
    expect(monto(delMes, SAC)).toBeCloseTo(base / 2, 6);
    expect(delMes.metodo.mejorRemuneracionDelSemestre).toBe(base);
    expect(delMes.metodo.mejorSueldoCargado).toBe(0);
    expect(deComercio({ incluir_sac: true, sac_mejor_sueldo: 0, sac_dias_trabajados: 0 }).totales).toEqual(delMes.totales);
  });

  it("con un sueldo mejor, va sobre ése, y la línea lo dice", () => {
    const r = deComercio({ incluir_sac: true, sac_mejor_sueldo: base + 300000 });
    expect(monto(r, SAC)).toBeCloseTo((base + 300000) / 2, 6);
    expect(linea(r, SAC).detalle).toMatchObject({ tipo: "proporcion", alicuota: 0.5, base: base + 300000, baseLabel: "el mejor sueldo del semestre" });
    expect(r.totales.bruto - delMes.totales.bruto).toBeCloseTo(150000, 6);
    expect(r.avisos.join(" ")).not.toMatch(/mejor sueldo/);
  });

  it("con uno más bajo que el del mes, vale el del mes y el recibo lo avisa", () => {
    const r = deComercio({ incluir_sac: true, sac_mejor_sueldo: base - 100000 });
    expect(monto(r, SAC)).toBeCloseTo(base / 2, 6);
    expect(r.avisos.some((a) => /menor que el de este mes: se usó el de este mes/.test(a))).toBe(true);
    expect(linea(r, SAC).detalle.baseLabel).toBe("todo lo remunerativo del mes");
  });

  it("sin tildar el SAC, lo cargado no cuenta", () => {
    const sin = deComercio({ incluir_sac: false, sac_mejor_sueldo: 9000000, sac_dias_trabajados: 30, solo_sac: true });
    expect(sin.totales).toEqual(deComercio().totales);
    expect(sin.metodo.soloSac).toBe(false);
    expect(sin.metodo.mejorRemuneracionDelSemestre).toBeNull();
  });
});

describe("el aguinaldo proporcional a los días trabajados", () => {
  const entero = deComercio({ incluir_sac: true });

  it("92 de los 184 días del segundo semestre: la mitad del aguinaldo, también el no remunerativo", () => {
    const r = deComercio({ incluir_sac: true, sac_dias_trabajados: 92 });
    expect(monto(r, SAC)).toBeCloseTo(monto(entero, SAC) / 2, 6);
    expect(monto(entero, SAC_NR)).toBeGreaterThan(0);
    expect(monto(r, SAC_NR)).toBeCloseTo(monto(entero, SAC_NR) / 2, 6);
    expect(r.metodo.sacProporcional).toEqual({ dias: 92, diasDelSemestre: 184 });
    expect(linea(r, SAC).detalle).toMatchObject({ dias: 92, diasDelPeriodo: 184 });
  });

  it("en el primer semestre se divide por 181", () => {
    const junio = (o) => deComercio({ incluir_sac: true, ...o }, "2026-06");
    expect(monto(junio({ sac_dias_trabajados: 100 }), SAC)).toBeCloseTo((monto(junio(), SAC) * 100) / 181, 6);
  });

  it("el semestre entero, o nada cargado, no cambia nada", () => {
    expect(deComercio({ incluir_sac: true, sac_dias_trabajados: 184 }).totales).toEqual(entero.totales);
    expect(deComercio({ incluir_sac: true, sac_dias_trabajados: 184 }).metodo.sacProporcional).toBeNull();
    expect(linea(entero, SAC).detalle.dias).toBeUndefined();
  });

  it("más días que los del semestre, o sin período, frena", () => {
    expect(() => deComercio({ incluir_sac: true, sac_dias_trabajados: 185 })).toThrow(/184 días/);
    expect(() => procesarRecibo(comercio, escalasComercio["2026-09"], { ...valoresIniciales(comercio.inputs_requeridos), categoria: "Vendedor B", incluir_sac: true, sac_dias_trabajados: 90 })).toThrow(/período/);
  });

  it("el recibo y la explicación de la línea muestran los días", () => {
    const l = linea(deComercio({ incluir_sac: true, sac_dias_trabajados: 92 }), SAC);
    expect(celdasDeLinea(l).unidad).toBe("50% × 92/184");
    expect(celdasDeLinea(l).baseNota).toMatch(/92 de los 184 días del semestre/);
    expect(explicarLinea(l)).toMatch(/× 92 de los 184 días del semestre$/);
    expect(celdasDeLinea(linea(entero, SAC)).unidad).toBe("50%");
  });
});

describe("el recibo del aguinaldo solo", () => {
  const casos = [
    ["Comercio, no afiliado", (o) => deComercio(o)],
    ["Comercio, afiliado, con horas extras y vacaciones", (o) => deComercio({ afiliado_sindicato: true, horas_extras_50: 12, dias_vacaciones: 7, ...o })],
    ["Comercio, media jornada", (o) => deComercio({ carga_horaria: 24, ...o })],
    ["Comercio, con un sueldo mejor y 120 días", (o) => deComercio(o.incluir_sac ? { sac_mejor_sueldo: 2500000, sac_dias_trabajados: 120, ...o } : o)],
    ["Camioneros, afiliado", (o) => deCamioneros({ afiliado_sindicato: true, ...o })],
    ["Camioneros, sueldo sobre el tope del art. 9", (o) => deCamioneros(o.incluir_sac ? { sac_mejor_sueldo: 12000000, ...o } : o)],
  ];

  it.each(casos)("%s: el sueldo sin aguinaldo más el aguinaldo solo dan el sueldo con aguinaldo", (_, armar) => {
    const sueldo = armar({ incluir_sac: false });
    const juntos = armar({ incluir_sac: true });
    const solo = armar({ incluir_sac: true, solo_sac: true });
    for (const total of ["bruto", "noRemunerativo", "retenciones", "neto", "contribuciones", "costoEmpleador"]) {
      expect(centavos(sueldo.totales[total] + solo.totales[total]), total).toBeCloseTo(centavos(juntos.totales[total]), 1);
    }
  });

  it("lleva sólo las líneas del aguinaldo, sus descuentos y sus contribuciones", () => {
    const solo = deComercio({ incluir_sac: true, solo_sac: true, afiliado_sindicato: false });
    const haberes = solo.detalle.filter((l) => l.tipo === "remunerativo" || l.tipo === "no_remunerativo").map((l) => l.concepto);
    expect(haberes).toEqual([SAC, SAC_NR]);
    expect(solo.totales.bruto).toBeCloseTo(monto(solo, SAC), 6);
    expect(solo.totales.noRemunerativo).toBeCloseTo(monto(solo, SAC_NR), 6);
    expect(solo.metodo.soloSac).toBe(true);
    // Ninguna suma fija: ni del sindicato ni del empleador (FFEP, seguro de vida).
    expect(solo.detalle.filter((l) => l.detalle?.tipo === "suma_fija" || l.unidad === "suma_fija")).toEqual([]);
    expect(solo.detalle.some((l) => l.tipo === "contribucion" && /FFEP|Seguro/i.test(l.concepto))).toBe(false);
    expect(solo.costoEmpleador.costoPorDia).toBeNull();
    expect(solo.costoEmpleador.costoPorHora).toBeNull();
  });

  it("lo que el convenio le cobra al empleador sobre el básico no va: el aguinaldo no tiene básico", () => {
    // Camioneros cobra así sus contribuciones (ítems 8.1.2, 8.1.4 y 8.1.5).
    const sobreElBasico = Object.values(camioneros.reglas_calculo.contribuciones_convenio).filter((c) => c.base === "basico");
    expect(sobreElBasico.length).toBeGreaterThan(0);
    const delEmpleador = (r) => r.detalle.filter((l) => l.tipo === "contribucion");
    const sueldo = deCamioneros({ incluir_sac: true });
    const solo = deCamioneros({ incluir_sac: true, solo_sac: true });
    expect(delEmpleador(sueldo).filter((l) => l.baseLabel === "Sueldo básico").length).toBe(sobreElBasico.length);
    expect(delEmpleador(solo).filter((l) => l.baseLabel === "Sueldo básico")).toEqual([]);
    // Y ningún renglón en cero.
    expect(delEmpleador(solo).filter((l) => !(l.monto > 0)).map((l) => l.concepto)).toEqual([]);
  });

  it("los aportes van sobre el aguinaldo, con su tope y sin el mínimo", () => {
    const solo = deComercio({ incluir_sac: true, solo_sac: true });
    const jubilacion = solo.detalle.find((l) => l.tipo === "retencion" && /Jubilaci/i.test(l.concepto));
    expect(jubilacion.detalle.base).toBeCloseTo(monto(solo, SAC), 6);
    expect(jubilacion.detalle.baseLabel).toMatch(/tope del aguinaldo/);
    // Media jornada: el aguinaldo queda por debajo de la base mínima y no se lleva a ella.
    const chico = deComercio({ incluir_sac: true, solo_sac: true, carga_horaria: 20, sac_dias_trabajados: 10 });
    const jubilacionChica = chico.detalle.find((l) => l.tipo === "retencion" && /Jubilaci/i.test(l.concepto));
    expect(jubilacionChica.detalle.base).toBeCloseTo(monto(chico, SAC), 6);
    expect(jubilacionChica.detalle.base).toBeLessThan(noviembre.bases_art9.minima);
    // Un aguinaldo enorme: se topea en la mitad de la base máxima.
    const baseDeJubilacion = (r) => r.detalle.find((l) => l.tipo === "retencion" && /Jubilaci/i.test(l.concepto)).detalle.base;
    const grande = deComercio({ incluir_sac: true, solo_sac: true, sac_mejor_sueldo: 30000000 });
    expect(baseDeJubilacion(grande)).toBe(noviembre.bases_art9.maxima / 2);
    // Y si es proporcional, el tope también (Decreto 433/94): con medio semestre, la cuarta parte.
    const medioSemestre = { incluir_sac: true, sac_mejor_sueldo: 30000000, sac_dias_trabajados: 92 };
    expect(baseDeJubilacion(deComercio({ ...medioSemestre, solo_sac: true }))).toBeCloseTo(noviembre.bases_art9.maxima / 4, 6);
    expect(baseDeJubilacion(deComercio(medioSemestre)) - baseDeJubilacion(deComercio())).toBeCloseTo(noviembre.bases_art9.maxima / 4, 6);
  });

  it("la detracción del empleador es la mitad: la que el aguinaldo le suma al mes", () => {
    const solo = deComercio({ incluir_sac: true, solo_sac: true });
    expect(solo.costoEmpleador.detraccion.monto).toBeCloseTo(noviembre.detraccion.monto / 2, 6);
    expect(deComercio({ incluir_sac: true }).costoEmpleador.detraccion.monto).toBeCloseTo(noviembre.detraccion.monto * 1.5, 6);
  });

  it("si el aguinaldo es proporcional, su parte de la detracción también (Ley 27.541, art. 22)", () => {
    const delMes = noviembre.detraccion.monto;
    const mitadDelSemestre = { incluir_sac: true, sac_dias_trabajados: 92 };
    expect(deComercio(mitadDelSemestre).costoEmpleador.detraccion.monto).toBeCloseTo(delMes * 1.25, 6);
    expect(deComercio({ ...mitadDelSemestre, solo_sac: true }).costoEmpleador.detraccion.monto).toBeCloseTo(delMes * 0.25, 6);
  });

  it("solo_sac sin incluir_sac no hace nada", () => {
    expect(deComercio({ solo_sac: true }).totales).toEqual(deComercio().totales);
  });
});

// Lo mismo que arriba, pero en todos los convenios capturados y todos sus
// meses, con entradas variadas: el recibo del aguinaldo solo cierra (las
// líneas suman los totales, nada da NaN ni negativo) y, sumado al sueldo sin
// aguinaldo, da el sueldo con el aguinaldo adentro, peso por peso.
describe.each([
  ["comercio-cct-130-75", comercio, escalasComercio],
  ["camioneros-cct-40-89", camioneros, escalasCamioneros],
  ["gastronomicos-cct-389-04", gastronomicos, escalasGastronomicos],
])("el aguinaldo solo en %s, mes por mes", (_, convenio, escalas) => {
  const entradas = [
    [{}, {}],
    [{ afiliado_sindicato: true, horas_extras_50: 10, dias_vacaciones: 7, antiguedad_años: 12 }, {}],
    [{ carga_horaria: 20 }, { sac_dias_trabajados: 45 }],
    [{ antiguedad_años: 3 }, { sac_mejor_sueldo: 5000000, sac_dias_trabajados: 100, sac_sobre_no_remunerativo: true }],
    [{ horas_extras_100: 150, ganancias_sac: "al_cobrar" }, { sac_sobre_no_remunerativo: true }],
    [{ horas_extras_50: 200, horas_extras_100: 100 }, { sac_mejor_sueldo: 14000000 }],
    [{}, { sac_sobre_no_remunerativo: true, sac_mejor_no_remunerativo: 400000 }],
    [{ antiguedad_años: 8, afiliado_sindicato: true }, { sac_mejor_sueldo: 3000000, sac_mejor_no_remunerativo: 9000000, sac_dias_trabajados: 120, sac_sobre_no_remunerativo: true }],
  ];

  it.each(Object.keys(escalas).sort())("%s", (periodo) => {
    const armar = (o) =>
      procesarRecibo(convenio, escalas[periodo], { ...valoresIniciales(convenio.inputs_requeridos), ...o }, paramsGanancias, opciones(periodo));
    for (const [delMes, delSac] of entradas) {
      const caso = JSON.stringify({ ...delMes, ...delSac });
      const sueldo = armar(delMes);
      const juntos = armar({ ...delMes, ...delSac, incluir_sac: true });
      const solo = armar({ ...delMes, ...delSac, incluir_sac: true, solo_sac: true });

      for (const l of solo.detalle) {
        expect(Number.isFinite(l.monto), `${caso}: "${l.concepto}"`).toBe(true);
        expect(l.monto, `${caso}: "${l.concepto}"`).toBeGreaterThanOrEqual(0);
      }
      const suma = (tipo) => solo.detalle.filter((l) => l.tipo === tipo).reduce((a, l) => a + l.monto, 0);
      expect(solo.totales.bruto, caso).toBeCloseTo(suma("remunerativo"), 6);
      expect(solo.totales.noRemunerativo, caso).toBeCloseTo(suma("no_remunerativo"), 6);
      expect(solo.totales.retenciones, caso).toBeCloseTo(suma("retencion"), 6);
      expect(solo.totales.contribuciones, caso).toBeCloseTo(suma("contribucion"), 6);
      expect(solo.totales.neto, caso).toBeCloseTo(solo.totales.bruto + solo.totales.noRemunerativo - solo.totales.retenciones, 6);
      expect(solo.totales.costoEmpleador, caso).toBeCloseTo(solo.totales.bruto + solo.totales.noRemunerativo + solo.totales.contribuciones, 6);
      expect(solo.totales.neto, caso).toBeGreaterThan(0);
      // Los haberes son sólo los del aguinaldo.
      expect(solo.detalle.filter((l) => l.tipo === "remunerativo" || l.tipo === "no_remunerativo").every((l) => l.concepto.startsWith("SAC")), caso).toBe(true);

      for (const total of ["bruto", "noRemunerativo", "retenciones", "neto", "contribuciones", "costoEmpleador"]) {
        expect(centavos(sueldo.totales[total] + solo.totales[total]), `${caso}: ${total}`).toBeCloseTo(centavos(juntos.totales[total]), 1);
      }
    }
  });
});

describe("Ganancias en el recibo del aguinaldo solo", () => {
  // Con muchas horas extras el sueldo paga Ganancias con la plantilla de referencia.
  const alto = (o) => deComercio({ horas_extras_50: 250, ...o }, "2026-09", paramsGanancias);

  it("con 1/12 por mes no retiene: el aguinaldo ya pagó mes a mes", () => {
    const sueldo = alto({});
    expect(sueldo.ganancias.impuesto).toBeGreaterThan(0);
    const solo = alto({ incluir_sac: true, solo_sac: true });
    expect(solo.ganancias.impuesto).toBe(0);
    expect(solo.ganancias.aplica).toBe(false);
    expect(solo.ganancias.delMes).toBeCloseTo(sueldo.ganancias.impuesto, 6);
    expect(solo.detalle.some((l) => /Ganancias/.test(l.concepto))).toBe(false);
    expect(solo.metodo.llegaAGanancias).toBe(true);
  });

  it("con el aguinaldo al cobrar, retiene lo que el aguinaldo le suma al impuesto del mes", () => {
    const sueldo = alto({ ganancias_sac: "al_cobrar" });
    const juntos = alto({ ganancias_sac: "al_cobrar", incluir_sac: true });
    const solo = alto({ ganancias_sac: "al_cobrar", incluir_sac: true, solo_sac: true });
    expect(solo.ganancias.impuesto).toBeGreaterThan(0);
    expect(solo.ganancias.impuesto).toBeCloseTo(juntos.ganancias.impuesto - sueldo.ganancias.impuesto, 2);
    expect(centavos(sueldo.totales.neto + solo.totales.neto)).toBeCloseTo(centavos(juntos.totales.neto), 1);
  });
});

describe("el aguinaldo de las sumas no remunerativas, donde el convenio no lo declara", () => {
  it("Gastronómicos en junio: no va si la persona no lo pide, y va si lo pide", () => {
    expect(gastronomicos.reglas_calculo.no_remunerativo_genera_sac).toBeUndefined();
    const sin = deGastronomicos({ incluir_sac: true });
    expect(linea(sin, SAC_NR)).toBeUndefined();
    expect(sin.metodo.baseSacNoRemunerativo).toBeGreaterThan(0);
    expect(sin.metodo.sacNoRemunerativoLoDeclaraElConvenio).toBe(false);
    const con = deGastronomicos({ incluir_sac: true, sac_sobre_no_remunerativo: true });
    expect(monto(con, SAC_NR)).toBeCloseTo(con.metodo.baseSacNoRemunerativo / 2, 6);
    expect(con.totales.noRemunerativo - sin.totales.noRemunerativo).toBeCloseTo(monto(con, SAC_NR), 6);
    expect(con.metodo.noRemunerativoGeneraSac).toBe(true);
  });

  it("no hace nada sin el SAC tildado ni donde no hay sumas no remunerativas", () => {
    expect(deGastronomicos({ sac_sobre_no_remunerativo: true }).totales).toEqual(deGastronomicos().totales);
    const noviembre = deGastronomicos({ incluir_sac: true, sac_sobre_no_remunerativo: true }, "2026-11");
    expect(noviembre.metodo.noRemunerativoSinIncidencia).toBe(0);
    expect(linea(noviembre, SAC_NR)).toBeUndefined();
    expect(noviembre.metodo.baseSacNoRemunerativo).toBe(0);
  });

  it("Gastronómicos en diciembre: las cuatro sumas van sin incidencia, así que no pagan aguinaldo solas (22/12/2026)", () => {
    const diciembre = deGastronomicos({ incluir_sac: true, sac_sobre_no_remunerativo: true }, "2026-12");
    expect(diciembre.detalle.filter((l) => l.tipo === "no_remunerativo")).toHaveLength(4);
    expect(diciembre.metodo.noRemunerativoSinIncidencia).toBeGreaterThan(0);
    expect(diciembre.metodo.baseSacNoRemunerativo).toBe(0);
    expect(linea(diciembre, SAC_NR)).toBeUndefined();
  });

  it("donde el convenio lo declara (Comercio) va siempre, diga lo que diga la persona", () => {
    const base = deComercio({ incluir_sac: true });
    expect(base.metodo.sacNoRemunerativoLoDeclaraElConvenio).toBe(true);
    expect(deComercio({ incluir_sac: true, sac_sobre_no_remunerativo: false }).totales).toEqual(base.totales);
    const sinRegla = copia(comercio);
    delete sinRegla.reglas_calculo.no_remunerativo_genera_sac;
    const armar = (o) => procesarRecibo(sinRegla, escalasComercio["2026-09"], { ...valoresIniciales(sinRegla.inputs_requeridos), categoria: "Vendedor B", antiguedad_años: 5, incluir_sac: true, ...o }, null, opciones("2026-09"));
    expect(armar({ sac_sobre_no_remunerativo: true }).totales).toEqual(base.totales);
    expect(linea(armar({}), SAC_NR)).toBeUndefined();
  });
});

describe("el mejor no remunerativo del semestre", () => {
  const AVISO = "El mejor no remunerativo que cargaste es menor que el de este mes: se usó el de este mes.";

  it("Gastronómicos en diciembre, donde las sumas van sin incidencia: el aguinaldo va sobre el que se cargó", () => {
    const sin = deGastronomicos({ incluir_sac: true, sac_sobre_no_remunerativo: true }, "2026-12");
    expect(sin.metodo.baseSacNoRemunerativo).toBe(0);
    expect(linea(sin, SAC_NR)).toBeUndefined();
    const con = deGastronomicos({ incluir_sac: true, sac_sobre_no_remunerativo: true, sac_mejor_no_remunerativo: 87000 }, "2026-12");
    expect(monto(con, SAC_NR)).toBe(43500);
    expect(linea(con, SAC_NR).detalle).toMatchObject({ tipo: "proporcion", alicuota: 0.5, base: 87000, baseLabel: "el mejor no remunerativo del semestre" });
    expect(con.metodo).toMatchObject({ mejorNoRemunerativoCargado: 87000, mejorNoRemunerativoDelSemestre: 87000, sacNoRemunerativo: 43500 });
    expect(con.avisos).not.toContain(AVISO);
    // Es no remunerativo con incidencia: suma al no remunerativo y paga obra social.
    expect(con.totales.noRemunerativo - sin.totales.noRemunerativo).toBeCloseTo(43500, 6);
    expect(con.totales.bruto).toBe(sin.totales.bruto);
    expect(monto(con, "Obra Social") - monto(sin, "Obra Social")).toBeCloseTo(43500 * 0.03, 6);
    expect(monto(con, "Jubilación")).toBe(monto(sin, "Jubilación"));
  });

  it("va sobre el mayor de los dos: con uno más bajo que el del mes, vale el del mes y el recibo lo avisa", () => {
    const delMes = deGastronomicos({ incluir_sac: true, sac_sobre_no_remunerativo: true });
    const base = delMes.metodo.baseSacNoRemunerativo;
    expect(base).toBeGreaterThan(0);
    expect(delMes.metodo.mejorNoRemunerativoDelSemestre).toBe(base);
    expect(linea(delMes, SAC_NR).detalle.baseLabel).toBe("las sumas no remunerativas del mes");

    const mejor = deGastronomicos({ incluir_sac: true, sac_sobre_no_remunerativo: true, sac_mejor_no_remunerativo: base + 50000 });
    expect(monto(mejor, SAC_NR)).toBeCloseTo((base + 50000) / 2, 6);
    expect(mejor.avisos).not.toContain(AVISO);

    const menor = deGastronomicos({ incluir_sac: true, sac_sobre_no_remunerativo: true, sac_mejor_no_remunerativo: base - 1 });
    expect(menor.totales).toEqual(delMes.totales);
    expect(menor.avisos).toContain(AVISO);
    expect(linea(menor, SAC_NR).detalle.baseLabel).toBe("las sumas no remunerativas del mes");
    expect(deGastronomicos({ incluir_sac: true, sac_sobre_no_remunerativo: true, sac_mejor_no_remunerativo: base }).avisos).not.toContain(AVISO);
  });

  it("no cuenta sin el SAC tildado ni si la persona no paga ese aguinaldo", () => {
    expect(deGastronomicos({ sac_sobre_no_remunerativo: true, sac_mejor_no_remunerativo: 87000 }, "2026-12").totales).toEqual(deGastronomicos({}, "2026-12").totales);
    const sinPedirlo = deGastronomicos({ incluir_sac: true }, "2026-12");
    for (const o of [{}, { sac_sobre_no_remunerativo: false }]) {
      const r = deGastronomicos({ incluir_sac: true, sac_mejor_no_remunerativo: 87000, ...o }, "2026-12");
      expect(r.totales).toEqual(sinPedirlo.totales);
      expect(linea(r, SAC_NR)).toBeUndefined();
      expect(r.metodo).toMatchObject({ mejorNoRemunerativoCargado: 0, mejorNoRemunerativoDelSemestre: null });
      expect(r.avisos).not.toContain(AVISO);
    }
  });

  it("donde el convenio lo declara (Comercio) también se puede cargar, diga lo que diga la casilla", () => {
    const delMes = deComercio({ incluir_sac: true });
    const base = delMes.metodo.baseSacNoRemunerativo;
    const mejor = deComercio({ incluir_sac: true, sac_mejor_no_remunerativo: base + 100000, sac_sobre_no_remunerativo: false });
    expect(monto(mejor, SAC_NR)).toBeCloseTo((base + 100000) / 2, 6);
    expect(monto(mejor, SAC)).toBe(monto(delMes, SAC));
  });

  it("con días trabajados va en proporción, igual que el otro", () => {
    const r = deGastronomicos({ incluir_sac: true, sac_sobre_no_remunerativo: true, sac_mejor_no_remunerativo: 87000, sac_dias_trabajados: 92 }, "2026-12");
    expect(monto(r, SAC_NR)).toBeCloseTo(87000 * 0.5 * (92 / 184), 6);
    expect(celdasDeLinea(linea(r, SAC_NR))).toMatchObject({ unidad: "50% × 92/184", base: "$ 87.000,00" });
    expect(celdasDeLinea(linea(r, SAC_NR)).baseNota).toBe("el mejor no remunerativo del semestre · 92 de los 184 días del semestre");
  });

  it("en el recibo del aguinaldo solo van los dos, y con el sueldo aparte suman lo mismo", () => {
    const cargado = { sac_sobre_no_remunerativo: true, sac_mejor_sueldo: 2500000, sac_mejor_no_remunerativo: 87000 };
    const sueldo = deGastronomicos({}, "2026-12");
    const juntos = deGastronomicos({ incluir_sac: true, ...cargado }, "2026-12");
    const solo = deGastronomicos({ incluir_sac: true, solo_sac: true, ...cargado }, "2026-12");
    expect(solo.detalle.filter((l) => l.tipo === "remunerativo" || l.tipo === "no_remunerativo").map((l) => [l.concepto, l.monto])).toEqual([[SAC, 1250000], [SAC_NR, 43500]]);
    for (const total of ["bruto", "noRemunerativo", "retenciones", "neto", "contribuciones", "costoEmpleador"]) {
      expect(centavos(sueldo.totales[total] + solo.totales[total]), total).toBeCloseTo(centavos(juntos.totales[total]), 1);
    }
  });

  it("en Camioneros la comida y los viáticos de este mes no suman solos: va lo que se cargue", () => {
    const delMes = deCamioneros({ incluir_sac: true, sac_sobre_no_remunerativo: true });
    expect(delMes.metodo.noRemunerativoSinIncidencia).toBeGreaterThan(0);
    expect(delMes.metodo.baseSacNoRemunerativo).toBe(0);
    expect(linea(delMes, SAC_NR)).toBeUndefined();
    const cargado = deCamioneros({ incluir_sac: true, sac_sobre_no_remunerativo: true, sac_mejor_no_remunerativo: 600000 });
    expect(monto(cargado, SAC_NR)).toBe(300000);
  });
});
