// test/motorLiquidacion.sacNoRemunerativo.test.js
//
// El SAC de las sumas no remunerativas. El dueño, el 2/12/2026: "sumemos en
// empleados de comercio el sac sobre el no remunerativo". Los acuerdos de
// Comercio cuentan esas sumas para el aguinaldo; el motor sólo pagaba el SAC
// de lo remunerativo.
//
//   - Lo declara el convenio: `no_remunerativo_genera_sac`. Por defecto no, que
//     es lo que el motor hacía. Comercio lo declara.
//   - Es la cuenta del SAC, del lado no remunerativo: la mitad de lo no
//     remunerativo con incidencia del mes. La suma de la escala con su
//     antigüedad, su presentismo y sus adicionales y, desde el 2/12/2026
//     ("contar todo lo del mes"), sus horas extras, su feriado y sus vacaciones.
//   - Va en un renglón aparte, "SAC No Remunerativo", y es no remunerativo como
//     la suma de la que sale: paga obra social, sindicales y contribuciones.
//   - No entran la suma sin incidencia ni lo que se paga por unidad.
//
// Corre sobre las capturas vivas de test/fixtures/ (las de producción).

import { describe, it, expect } from "vitest";
import { procesarRecibo } from "../lib/motorLiquidacion.js";
import { valoresIniciales } from "../lib/inputsIniciales.js";
import { convenioToForm, formToConvenio } from "../lib/convenioForm.js";
import { AGUINALDO } from "../lib/parametrosLaborales.js";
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
const SAC_NR = "SAC No Remunerativo";

/** El mismo convenio con la regla puesta en lo que se diga (undefined la saca). */
const conRegla = (convenio, valor) => {
  const c = copia(convenio);
  if (valor === undefined) delete c.reglas_calculo.no_remunerativo_genera_sac;
  else c.reglas_calculo.no_remunerativo_genera_sac = valor;
  return c;
};
const comercioSinRegla = conRegla(comercio, undefined);

// Comercio: el canario de producción (Vendedor B, 5 años, septiembre 2026).
const deComercio = (o = {}, periodo = "2026-09", convenio = comercio, opciones = conEmpleador) =>
  procesarRecibo(convenio, escalasComercio[periodo], { ...valoresIniciales(convenio.inputs_requeridos), categoria: "Vendedor B", antiguedad_años: 5, ...o }, null, opciones);
// Los $120.000 no remunerativos con su antigüedad (5%) y su presentismo (la doceava parte).
const NR_DEL_MES = 120000 * 1.05 * (1 + 1 / 12);

describe("lo declara el convenio, y por defecto no", () => {
  it("Comercio lo declara; Camioneros y Gastronómicos no", () => {
    expect(comercio.reglas_calculo.no_remunerativo_genera_sac).toBe(true);
    expect(camioneros.reglas_calculo.no_remunerativo_genera_sac).toBeUndefined();
    expect(gastronomicos.reglas_calculo.no_remunerativo_genera_sac).toBeUndefined();
  });

  it.each([undefined, false, "si", 1])("con la regla en %s no hay SAC no remunerativo: sólo vale un sí explícito", (valor) => {
    const r = deComercio({ incluir_sac: true }, "2026-09", conRegla(comercio, valor));
    expect(linea(r, SAC_NR)).toBeUndefined();
    expect(r.metodo.noRemunerativoGeneraSac).toBe(false);
    expect(r.metodo.sacNoRemunerativo).toBe(0);
  });

  it("sin la regla, el recibo con SAC es el de antes", () => {
    const sinRegla = deComercio({ incluir_sac: true }, "2026-09", comercioSinRegla);
    const apagada = deComercio({ incluir_sac: true }, "2026-09", conRegla(comercio, false));
    expect(apagada.totales).toEqual(sinRegla.totales);
    expect(apagada.detalle.map((l) => [l.concepto, l.monto])).toEqual(sinRegla.detalle.map((l) => [l.concepto, l.monto]));
  });
});

describe("sin incluir el SAC, el recibo es el de siempre", () => {
  it("el canario de producción no se mueve: $1.251.844,95", () => {
    expect(centavos(deComercio().totales.neto)).toBe(1251844.95);
    expect(centavos(deComercio({ incluir_sac: false }).totales.neto)).toBe(1251844.95);
  });

  it("no hay renglón, y el recibo dice que el convenio lo paga pero que este mes dio cero", () => {
    const r = deComercio();
    expect(linea(r, "SAC")).toBeUndefined();
    expect(r.metodo.noRemunerativoGeneraSac).toBe(true);
    expect(r.metodo.sacNoRemunerativo).toBe(0);
  });
});

describe("Comercio con el SAC incluido: la mitad de las sumas no remunerativas, aparte", () => {
  const con = deComercio({ incluir_sac: true });
  const antes = deComercio({ incluir_sac: true }, "2026-09", comercioSinRegla);

  it("Vendedor B, 5 años, septiembre de 2026: $68.250,00", () => {
    expect(monto(con, SAC_NR)).toBeCloseTo(NR_DEL_MES / 2, 4);
    expect(centavos(monto(con, SAC_NR))).toBe(68250);
    expect(AGUINALDO.proporcionDeLaMejorRemuneracion).toBe(0.5);
    expect(con.metodo.sacNoRemunerativo).toBeCloseTo(NR_DEL_MES / 2, 4);
  });

  it("es la suma de la escala con su antigüedad y su presentismo: los tres renglones no remunerativos del mes", () => {
    const delMes = monto(con, "Asignación No Remunerativa Base") + monto(con, "Antigüedad No Remunerativa") + monto(con, "Presentismo No Remunerativo");
    expect(delMes).toBeCloseTo(NR_DEL_MES, 4);
    expect(monto(con, SAC_NR)).toBeCloseTo(delMes / 2, 6);
  });

  it("el SAC de lo remunerativo no cambia: $697.485,99", () => {
    expect(monto(con, "SAC (medio aguinaldo)")).toBeCloseTo(monto(antes, "SAC (medio aguinaldo)"), 6);
    expect(centavos(monto(con, "SAC (medio aguinaldo)"))).toBe(697485.99);
  });

  it("es no remunerativo y con incidencia, y va con las demás sumas no remunerativas", () => {
    const l = linea(con, SAC_NR);
    expect(l.tipo).toBe("no_remunerativo");
    expect(l.sinIncidencia).toBeUndefined();
    const conceptos = con.detalle.map((x) => x.concepto);
    expect(conceptos.indexOf(SAC_NR)).toBeGreaterThan(conceptos.indexOf("Presentismo No Remunerativo"));
    expect(conceptos.indexOf(SAC_NR)).toBeLessThan(conceptos.findIndex((c) => c.startsWith("Jubilación")));
  });

  it("el renglón trae su cuenta: la mitad de las sumas no remunerativas del mes", () => {
    const d = linea(con, SAC_NR).detalle;
    expect(d).toMatchObject({ tipo: "proporcion", alicuota: 0.5, baseLabel: "las sumas no remunerativas del mes" });
    expect(d.base).toBeCloseTo(NR_DEL_MES, 4);
    expect(d.base * d.alicuota).toBeCloseTo(monto(con, SAC_NR), 6);
  });

  it("sube lo no remunerativo y no toca el bruto", () => {
    expect(con.totales.noRemunerativo - antes.totales.noRemunerativo).toBeCloseTo(monto(con, SAC_NR), 6);
    expect(con.totales.bruto).toBeCloseTo(antes.totales.bruto, 6);
    expect(con.metodo.noRemunerativoConIncidencia - antes.metodo.noRemunerativoConIncidencia).toBeCloseTo(monto(con, SAC_NR), 6);
  });

  it("paga obra social y los aportes del gremio que van sobre lo no remunerativo; jubilación y PAMI, no", () => {
    const sacNR = monto(con, SAC_NR);
    const sube = (texto) => monto(con, texto) - monto(antes, texto);
    expect(sube("Obra Social")).toBeCloseTo(sacNR * 0.03, 6);
    expect(sube("Aporte FAECyS")).toBeCloseTo(sacNR * 0.005, 6);
    expect(sube("Aporte Solidario Gremial")).toBeCloseTo(sacNR * 0.02, 6);
    expect(sube("Jubilación")).toBeCloseTo(0, 6);
    expect(sube("Ley 19.032")).toBeCloseTo(0, 6);
    // El neto sube el SAC no remunerativo menos lo que se le descuenta (3% + 0,5% + 2%).
    expect(con.totales.neto - antes.totales.neto).toBeCloseTo(sacNR * (1 - 0.055), 4);
  });

  it("el afiliado paga su cuota sobre el SAC no remunerativo, como sobre las demás sumas", () => {
    const afiliado = (convenio) => deComercio({ incluir_sac: true, afiliado_sindicato: true }, "2026-09", convenio);
    const retenciones = (r) => r.detalle.filter((l) => l.tipo === "retencion").reduce((a, l) => a + l.monto, 0);
    const sacNR = monto(afiliado(comercio), SAC_NR);
    const deMas = retenciones(afiliado(comercio)) - retenciones(afiliado(comercioSinRegla));
    expect(deMas).toBeGreaterThan(sacNR * 0.03);
    expect(deMas).toBeLessThan(sacNR * 0.1);
  });

  it("el empleador paga contribuciones sobre el SAC no remunerativo", () => {
    expect(con.totales.contribuciones).toBeGreaterThan(antes.totales.contribuciones);
    const obraSocialPatronal = (r) => r.detalle.filter((l) => l.tipo === "contribucion" && /obra social/i.test(l.concepto)).reduce((a, l) => a + l.monto, 0);
    const tasa = obraSocialPatronal(antes) / (monto(antes, "Obra Social") / 0.03);
    expect(tasa).toBeGreaterThan(0);
    expect(obraSocialPatronal(con) - obraSocialPatronal(antes)).toBeCloseTo(monto(con, SAC_NR) * tasa, 4);
  });

  it("si el criterio dice que el SAC no paga contribuciones, el no remunerativo tampoco", () => {
    const tabla = { ...semilla, criterios_contables: { ...semilla.criterios_contables, sac_integra_base_contribuciones: false } };
    const opciones = { ...conEmpleador, tablaContribuciones: tabla };
    const conCriterio = deComercio({ incluir_sac: true }, "2026-09", comercio, opciones);
    const antesConCriterio = deComercio({ incluir_sac: true }, "2026-09", comercioSinRegla, opciones);
    expect(monto(conCriterio, SAC_NR)).toBeGreaterThan(0);
    expect(conCriterio.totales.contribuciones).toBeCloseTo(antesConCriterio.totales.contribuciones, 6);
    // Y con el criterio de siempre (el SAC paga), sí se nota.
    expect(con.totales.contribuciones - antes.totales.contribuciones).toBeGreaterThan(1000);
  });
});

describe("lo que no entra en el SAC no remunerativo", () => {
  const con = deComercio({ incluir_sac: true });

  it("la suma sin incidencia (la asignación por única vez de julio)", () => {
    const julio = deComercio({ incluir_sac: true }, "2026-07");
    expect(julio.detalle.some((l) => l.sinIncidencia)).toBe(true);
    expect(monto(julio, SAC_NR)).toBeCloseTo(NR_DEL_MES / 2, 4);
  });

  it("el feriado, las horas extras y las vacaciones de esas sumas sí entran, desde el 2/12/2026: es la mitad de todo lo del mes", () => {
    const cargado = deComercio({ incluir_sac: true, feriados_trabajados: 2, feriados_no_trabajados: 1, horas_extras_50: 10, horas_extras_100: 4, dias_vacaciones: 14 });
    expect(monto(cargado, "Feriado trabajado No Remunerativo")).toBeGreaterThan(0);
    const variables = cargado.detalle
      .filter((l) => l.tipo === "no_remunerativo" && /^(Horas Extras|Feriado trabajado|Plus vacacional|Horas extras en vacaciones)/.test(l.concepto))
      .reduce((suma, l) => suma + l.monto, 0);
    expect(variables).toBeGreaterThan(0);
    expect(monto(cargado, SAC_NR)).toBeCloseTo(monto(con, SAC_NR) + variables / 2, 6);
    // El feriado no trabajado no tiene parte no remunerativa: no mueve nada.
    const sinElNoTrabajado = deComercio({ incluir_sac: true, feriados_trabajados: 2, horas_extras_50: 10, horas_extras_100: 4, dias_vacaciones: 14 });
    expect(monto(cargado, SAC_NR)).toBeCloseTo(monto(sinElNoTrabajado, SAC_NR), 6);
    // Y va después del feriado no remunerativo.
    const conceptos = cargado.detalle.map((x) => x.concepto);
    expect(conceptos.indexOf(SAC_NR)).toBeGreaterThan(conceptos.findIndex((c) => c.startsWith("Feriado trabajado No Remunerativo")));
  });

  it("y el SAC no remunerativo no entra en el feriado, el valor hora ni el plus vacacional", () => {
    const con1 = (o, convenio) => deComercio({ feriados_trabajados: 1, horas_extras_50: 10, dias_vacaciones: 7, ...o }, "2026-09", convenio);
    for (const concepto of ["Feriado trabajado (1 día)", "Feriado trabajado No Remunerativo", "Horas Extras 50%", "Plus vacacional"]) {
      expect(monto(con1({ incluir_sac: true }, comercio), concepto)).toBeCloseTo(monto(con1({ incluir_sac: true }, comercioSinRegla), concepto), 6);
    }
  });
});

describe("jornada parcial", () => {
  it("el SAC no remunerativo sale de las sumas de esa jornada, y a la obra social entra como se cobró", () => {
    const media = deComercio({ incluir_sac: true, carga_horaria: 24 });
    const mediaAntes = deComercio({ incluir_sac: true, carga_horaria: 24 }, "2026-09", comercioSinRegla);
    expect(monto(media, SAC_NR)).toBeCloseTo(NR_DEL_MES / 4, 4);
    // No se lleva a jornada completa: lo que se suma a la base es lo cobrado.
    expect(monto(media, "Obra Social") - monto(mediaAntes, "Obra Social")).toBeCloseTo(monto(media, SAC_NR) * 0.03, 6);
  });
});

describe("otros convenios, si lo declararan", () => {
  it("donde la suma no genera adicionales (Gastronómicos), el SAC es la mitad de la suma sola", () => {
    // Una suma con incidencia: la de junio de 2026 en la foto congelada, $53.300 para el nivel 6.
    const junio = escalasCongeladas["2026-06"];
    const entradas = { ...valoresIniciales(gastronomicos.inputs_requeridos), zona: "Escala A", categoria: "Nivel 6 (Mozo - Maître)", antiguedad_años: 5, incluir_sac: true };
    const hoy = procesarRecibo(gastronomicos, junio, entradas, null, conEmpleador);
    expect(linea(hoy, SAC_NR)).toBeUndefined();
    const siLoDeclarara = procesarRecibo(conRegla(gastronomicos, true), junio, entradas, null, conEmpleador);
    expect(monto(siLoDeclarara, "Asignación No Remunerativa Base")).toBe(53300);
    expect(monto(siLoDeclarara, SAC_NR)).toBe(26650);
  });

  it("un convenio sin sumas no remunerativas no lleva el renglón aunque lo declare", () => {
    const sinSumas = { mes_vigencia: "Prueba", categorias: { "Vendedor B": { basico: 1000000 } } };
    const r = procesarRecibo(comercio, sinSumas, { ...valoresIniciales(comercio.inputs_requeridos), categoria: "Vendedor B", incluir_sac: true }, null, conEmpleador);
    expect(linea(r, SAC_NR)).toBeUndefined();
    expect(r.detalle.filter((l) => /SAC/.test(l.concepto)).map((l) => l.concepto)).toEqual(["SAC (medio aguinaldo)"]);
    expect(r.metodo.sacNoRemunerativo).toBe(0);
  });

  it("una categoría sin básico, sólo con suma no remunerativa, cobra el SAC de esa suma", () => {
    const soloSuma = { mes_vigencia: "Prueba", categorias: { "Vendedor B": { basico: 0, no_remunerativo: 120000 } } };
    const r = procesarRecibo(comercio, soloSuma, { ...valoresIniciales(comercio.inputs_requeridos), categoria: "Vendedor B", incluir_sac: true }, null, conEmpleador);
    const delMes = monto(r, "Asignación No Remunerativa Base") + monto(r, "Antigüedad No Remunerativa") + monto(r, "Presentismo No Remunerativo");
    expect(monto(r, SAC_NR)).toBeCloseTo(delMes / 2, 6);
  });
});

describe("los topes del art. 9: el SAC tiene el suyo, y cuenta el remunerativo más el no remunerativo", () => {
  const { minima, maxima } = semilla.bases_art9;
  // Un sueldo alto: el mes pasa la base máxima y los dos SAC juntos pasan la mitad.
  const alta = { mes_vigencia: "Prueba", categorias: { "Vendedor B": { basico: 3000000, no_remunerativo: 2000000 } } };
  const entradas = { ...valoresIniciales(comercio.inputs_requeridos), categoria: "Vendedor B", antiguedad_años: 0, incluir_sac: true };
  const r = procesarRecibo(comercio, alta, entradas, null, conEmpleador);

  it("la obra social va sobre el mes topeado más los dos SAC topeados juntos", () => {
    const sac = monto(r, "SAC (medio aguinaldo)");
    const sacNR = monto(r, SAC_NR);
    const mes = r.totales.bruto + r.metodo.noRemunerativoConIncidencia - sac - sacNR;
    expect(mes).toBeGreaterThan(maxima);
    expect(sac + sacNR).toBeGreaterThan(maxima / 2);
    expect(sac).toBeLessThan(maxima / 2);
    expect(linea(r, "Obra Social").detalle.base).toBeCloseTo(Math.min(maxima, Math.max(minima, mes)) + maxima / 2, 4);
    expect(linea(r, "Obra Social").detalle.base).toBeCloseTo(maxima * 1.5, 4);
  });

  it("la jubilación sigue yendo sobre lo remunerativo: el mes topeado más su SAC", () => {
    const sac = monto(r, "SAC (medio aguinaldo)");
    expect(linea(r, "Jubilación").detalle.base).toBeCloseTo(Math.min(maxima, r.totales.bruto - sac) + Math.min(sac, maxima / 2), 4);
  });
});

describe("el panel: la casilla 'Las sumas no remunerativas generan aguinaldo (SAC)'", () => {
  it("lee lo que dice el convenio, y sin la regla arranca destildada", () => {
    expect(convenioToForm(comercio).nrGeneraSac).toBe(true);
    expect(convenioToForm(comercioSinRegla).nrGeneraSac).toBe(false);
    expect(convenioToForm(conRegla(comercio, false)).nrGeneraSac).toBe(false);
    expect(convenioToForm(gastronomicos).nrGeneraSac).toBe(false);
  });

  it("tildada se guarda; destildada no deja nada escrito (el no es el valor por defecto)", () => {
    const tildada = formToConvenio({ ...convenioToForm(comercioSinRegla), nrGeneraSac: true }, comercioSinRegla);
    expect(tildada.reglas_calculo.no_remunerativo_genera_sac).toBe(true);
    const destildada = formToConvenio({ ...convenioToForm(comercio), nrGeneraSac: false }, comercio);
    expect("no_remunerativo_genera_sac" in destildada.reglas_calculo).toBe(false);
  });

  it("tildarla no cambia ninguna otra cosa del convenio", () => {
    const guardado = formToConvenio({ ...convenioToForm(comercioSinRegla), nrGeneraSac: true }, comercioSinRegla);
    const sinLaRegla = copia(guardado);
    delete sinLaRegla.reglas_calculo.no_remunerativo_genera_sac;
    const ordenado = (x) => (Array.isArray(x) ? x.map(ordenado) : x && typeof x === "object" ? Object.keys(x).sort().reduce((o, k) => ((o[k] = ordenado(x[k])), o), {}) : x);
    expect(ordenado(sinLaRegla)).toEqual(ordenado(comercioSinRegla));
    expect(guardado.inputs_requeridos.map((i) => i.id)).toEqual(comercio.inputs_requeridos.map((i) => i.id));
  });

  it("abrir Comercio y guardarlo sin tocar nada conserva la regla", () => {
    expect(formToConvenio(convenioToForm(comercio), comercio).reglas_calculo.no_remunerativo_genera_sac).toBe(true);
  });
});
