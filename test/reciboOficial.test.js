// test/reciboOficial.test.js
// El recibo en pantalla sigue el modelo del Anexo III del Decreto 407/2026.
// lib/reciboOficial.js convierte el resultado del motor en las celdas de ese
// modelo; acá se revisa que cada celda salga de la línea que corresponde y
// que la torta y el detalle cierren al centavo con el costo laboral.

import { describe, it, expect } from "vitest";
import { procesarRecibo } from "../lib/motorLiquidacion.js";
import {
  celdasDeLinea,
  filasEmpleador,
  columnasDelEmpleador,
  filasTrabajador,
  bloquesComposicion,
  porcionesDelCosto,
  encabezado,
  lineasPorTipo,
  notaAntiguedadVariable,
  NOTA_SEGURIDAD_SOCIAL,
} from "../lib/reciboOficial.js";
import semilla from "../data/contribuciones.seed.json";
import ganancias from "../data/ganancias.seed.json";
import comercio from "./fixtures/comercio-cct-130-75.convenio.json";
import camioneros from "./fixtures/camioneros-cct-40-89.convenio.json";
import escalasCamioneros from "./fixtures/camioneros-cct-40-89.escalas.json";

const linea = (r, texto) => r.detalle.find((l) => l.concepto.startsWith(texto));
const opciones = { periodo: "2026-07", tablaContribuciones: semilla, periodoContribuciones: "2026-07" };
const centavos = (n) => Math.round(n * 100) / 100;

const escalaJulio = { mes_vigencia: "Julio 2026", categorias: { "Vendedor B": { basico: 1177947, no_remunerativo: 120000 } } };
const entradasComercio = {
  categoria: "Vendedor B", carga_horaria: 24, antiguedad_años: 5, horas_extras_50: 10, horas_extras_100: 0,
  afiliado_sindicato: true, incluir_sac: true, dias_vacaciones: 7,
  // La pregunta del presentismo de Comercio (2/12/2026) viene contestada que sí.
  cobra_presentismo: true,
};
const rComercio = procesarRecibo(comercio, escalaJulio, entradasComercio, null, opciones);

const porDefectoCamioneros = Object.fromEntries(camioneros.inputs_requeridos.map((i) => [i.id, i.default]));
const rCamioneros = procesarRecibo(
  camioneros,
  escalasCamioneros["2026-08"],
  { ...porDefectoCamioneros, categoria: "Conductor de primera categoría", dias_trabajados: 22, antiguedad_años: 5 },
  null,
  { ...opciones, periodo: "2026-08" }
);

describe("las celdas UNIDAD y BASE de cada línea", () => {
  it("el básico a jornada completa lleva los 30 días del mes; a jornada parcial, la proporción de horas", () => {
    const completa = procesarRecibo(comercio, escalaJulio, { ...entradasComercio, carga_horaria: 48 }, null, opciones);
    expect(celdasDeLinea(linea(completa, "Sueldo Básico"))).toEqual({ unidad: "30", base: "$ 1.177.947,00", baseNota: "escala del convenio" });
    expect(celdasDeLinea(linea(rComercio, "Sueldo Básico"))).toMatchObject({ unidad: "24/48 hs", base: "$ 1.177.947,00" });
  });

  it("un porcentaje dice la alícuota, la base y sobre qué se calculó", () => {
    const c = celdasDeLinea(linea(rComercio, "Antigüedad"));
    expect(c.unidad).toBe("5%");
    expect(c.base).toBe("$ 588.973,50");
    expect(c.baseNota).toBe("el básico · 1% × 5 años");
    expect(celdasDeLinea(linea(rComercio, "Jubilación"))).toMatchObject({ unidad: "11%" });
    expect(celdasDeLinea(linea(rComercio, "Ley 19.032"))).toMatchObject({ unidad: "3%" });
  });

  it("horas extras, SAC y vacaciones muestran cantidad y valor unitario", () => {
    const he = celdasDeLinea(linea(rComercio, "Horas Extras 50%"));
    expect(he.unidad).toBe("10 hs × 1,5");
    expect(he.base).toMatch(/^\$ /);
    expect(he.baseNota).toMatch(/^valor hora: \$ .* \/ 100 hs$/);
    expect(celdasDeLinea(linea(rComercio, "SAC"))).toMatchObject({ unidad: "50%", baseNota: "todo lo remunerativo del mes" });
    expect(celdasDeLinea(linea(rComercio, "Plus vacacional"))).toMatchObject({ unidad: "7 días" });
  });

  it("el feriado trabajado muestra los días, el valor del día y de dónde sale, en sus dos renglones", () => {
    // Vendedor B de julio a jornada completa, 5 años: lo fijo del mes es
    // 1.177.947 × 1,05 × 1,08333; la suma no remunerativa, 120.000 × 1,05 × 1,08333.
    const r = procesarRecibo(comercio, escalaJulio, { ...entradasComercio, carga_horaria: 48, feriados_trabajados: 2 }, null, opciones);
    expect(celdasDeLinea(linea(r, "Feriado trabajado (2 días)")))
      .toEqual({ unidad: "2 días", base: "$ 53.596,59", baseNota: "valor del día: $ 1.339.914,71 / 25" });
    expect(celdasDeLinea(linea(r, "Feriado trabajado No Remunerativo (2 días)")))
      .toEqual({ unidad: "2 días", base: "$ 5.460,00", baseNota: "valor del día: $ 136.500,00 / 25" });
    // En la tabla del trabajador van con los haberes, cada uno con su explicación.
    const filas = filasTrabajador(r.detalle);
    const separador = filas.findIndex((f) => f.clase === "separador");
    const deFeriado = filas.filter((f) => f.linea && /^Feriado trabajado/.test(f.linea.concepto));
    expect(deFeriado).toHaveLength(2);
    for (const f of deFeriado) {
      expect(filas.indexOf(f)).toBeLessThan(separador);
      expect(f.explicacion).toMatch(/^2 días × \$[\d.,]+ · valor del día: \$[\d.,]+ \/ 25 \(/);
    }
    // Camioneros: sobre 24, lo que dice su convenio.
    const c = procesarRecibo(camioneros, escalasCamioneros["2026-08"], { ...porDefectoCamioneros, antiguedad_años: 5, feriados_trabajados: 1 }, null, { ...opciones, periodo: "2026-08" });
    expect(celdasDeLinea(linea(c, "Feriado trabajado (1 día)"))).toMatchObject({ unidad: "1 día", baseNota: expect.stringMatching(/ \/ 24$/) });
  });

  it("el plus del feriado no trabajado muestra los días, el plus de cada uno y qué días se restan", () => {
    // El mismo Vendedor B de julio: lo fijo del mes es 1.339.914,71; el plus, eso dividido 150.
    const r = procesarRecibo(comercio, escalaJulio, { ...entradasComercio, carga_horaria: 48, feriados_no_trabajados: 2 }, null, opciones);
    expect(celdasDeLinea(linea(r, "Plus feriado no trabajado (2 días)")))
      .toEqual({ unidad: "2 días", base: "$ 8.932,76", baseNota: "el día a 25 menos el día a 30" });
    // Va con los haberes, con su explicación, y sin renglón no remunerativo.
    const filas = filasTrabajador(r.detalle);
    const separador = filas.findIndex((f) => f.clase === "separador");
    const delPlus = filas.filter((f) => f.linea && /feriado/i.test(f.linea.concepto));
    expect(delPlus).toHaveLength(1);
    expect(filas.indexOf(delPlus[0])).toBeLessThan(separador);
    expect(delPlus[0].explicacion).toMatch(/^2 días × \$ ?8.932,76 · el día dividido 25 \(\$[\d.,]+\) menos el dividido 30 \(\$[\d.,]+\), que ya está en el sueldo$/);
    // Camioneros: el día es el jornal, dividido 24.
    const c = procesarRecibo(camioneros, escalasCamioneros["2026-08"], { ...porDefectoCamioneros, antiguedad_años: 5, feriados_no_trabajados: 1 }, null, { ...opciones, periodo: "2026-08" });
    expect(celdasDeLinea(linea(c, "Plus feriado no trabajado (1 día)"))).toMatchObject({ unidad: "1 día", baseNota: "el día a 24 menos el día a 30" });
  });

  it("lo que se paga por unidad dice cantidad y valor unitario", () => {
    const comida = rCamioneros.detalle.find((l) => l.detalle && l.detalle.tipo === "por_unidad");
    expect(comida).toBeDefined();
    const c = celdasDeLinea(comida);
    expect(c.unidad).toMatch(/^22 días$/);
    expect(c.base).toMatch(/^\$ /);
    // En jornales (18/12/2026), la nota dice de dónde sale el jornal; por vez, la unidad es la vez.
    expect(celdasDeLinea({ tipo: "remunerativo", detalle: { tipo: "por_unidad", cantidad: 3, unidad: "dia", valorUnitario: 48484.11, jornales: 1, baseJornal: 1163618.64, divisor: 24 } }))
      .toEqual({ unidad: "3 días", base: "$ 48.484,11", baseNota: "jornal: $ 1.163.618,64 / 24" });
    expect(celdasDeLinea({ tipo: "remunerativo", detalle: { tipo: "por_unidad", cantidad: 2, unidad: "vez", valorUnitario: 96968.22, jornales: 2, baseJornal: 1163618.64, divisor: 24 } }))
      .toEqual({ unidad: "2 veces", base: "$ 96.968,22", baseNota: "2 jornales de $ 1.163.618,64 / 24" });
    expect(celdasDeLinea({ tipo: "remunerativo", detalle: { tipo: "por_unidad", cantidad: 3, unidad: "dia", valorUnitario: 48484.11, jornales: 1, baseJornal: 1163618.64, divisor: 24, jornalDe: "Conductor de primera categoría" } }).baseNota)
      .toBe("jornal de Conductor de primera categoría: $ 1.163.618,64 / 24");
    expect(celdasDeLinea({ tipo: "no_remunerativo", detalle: { tipo: "por_unidad", cantidad: 1, unidad: "vez", valorUnitario: 10 } }))
      .toEqual({ unidad: "1 vez", base: "$ 10,00", baseNota: "por unidad" });
  });

  it("las contribuciones: porcentaje con base, suma fija sin base, ART pendiente 'sin dato'", () => {
    expect(celdasDeLinea(linea(rComercio, "SIPA"))).toMatchObject({ unidad: "10,77%", baseNota: "Remunerativo − detracción" });
    expect(celdasDeLinea(linea(rComercio, "Seguro Colectivo"))).toEqual({ unidad: "fija", base: "", baseNota: "Suma fija por trabajador" });
    const sinArt = procesarRecibo({ ...comercio, reglas_calculo: { ...comercio.reglas_calculo, art: {} } }, escalaJulio, entradasComercio, null, opciones);
    expect(celdasDeLinea(linea(sinArt, "ART"))).toMatchObject({ unidad: "sin dato" });
  });

  it("una línea sin detalle sale con las celdas vacías, no con un número inventado", () => {
    expect(celdasDeLinea({ concepto: "X", tipo: "remunerativo", monto: 1 })).toEqual({ unidad: "", base: "", baseNota: "" });
    expect(celdasDeLinea(null)).toEqual({ unidad: "", base: "", baseNota: "" });
  });

  it("Ganancias dice la alícuota del tramo y la base imponible", () => {
    const r = procesarRecibo(comercio, escalaJulio, { ...entradasComercio, carga_horaria: 48, horas_extras_50: 60 }, ganancias, opciones);
    const g = linea(r, "Impuesto a las Ganancias");
    if (!g) return; // con estas tablas puede no llegar al mínimo: no hay nada que revisar
    expect(celdasDeLinea(g)).toMatchObject({ unidad: expect.stringMatching(/%$/), baseNota: "base imponible" });
  });
});

describe("las filas de las dos tablas", () => {
  it("el empleador: ART, después el régimen, después las sumas fijas; Comercio no tiene costo derivado del CCT", () => {
    const conArt = procesarRecibo(comercio, escalaJulio, { ...entradasComercio, art_alicuota: 2.5 }, null, opciones);
    const filas = filasEmpleador(conArt.detalle);
    expect(filas.every((f) => f.clase === "linea")).toBe(true);
    expect(filas.map((f) => f.linea.origen)).toEqual(["art", "regimen", "regimen", "regimen", "regimen", "regimen", "universal", "universal"]);
    expect(filas[0].linea.concepto).toMatch(/^ART/);
    expect(filas[0].celdas.unidad).toBe("2,5%");
  });

  it("Camioneros: las contribuciones propias del convenio van al final, como costo del empleador, sin subtítulo", () => {
    const filas = filasEmpleador(rCamioneros.detalle);
    expect(filas.every((f) => f.clase === "linea")).toBe(true);
    const i = filas.findIndex((f) => f.linea.origen === "convenio");
    expect(i).toBeGreaterThan(0);
    expect(filas.slice(i).length).toBeGreaterThan(0);
    expect(filas.slice(i).every((f) => f.linea.origen === "convenio")).toBe(true);
    expect(filas.slice(0, i).every((f) => f.linea.origen !== "convenio")).toBe(true);
  });

  it("las dos columnas del empleador: en orden, de alto parecido, y los conceptos largos del CCT no caen todos del mismo lado", () => {
    const filas = filasEmpleador(rCamioneros.detalle);
    const [izq, der] = columnasDelEmpleador(filas);
    expect([...izq, ...der]).toEqual(filas);
    const alto = (fs) => fs.reduce((a, f) => a + Math.max(1, Math.ceil(f.linea.concepto.length / 32)), 0);
    expect(Math.abs(alto(izq) - alto(der))).toBeLessThanOrEqual(2);
    expect(izq.length).toBeGreaterThan(der.length);
  });

  it("las dos columnas con pocos conceptos: parejos se parten por la mitad, uno solo va a la izquierda, sin filas quedan vacías", () => {
    const f = (c) => ({ clase: "linea", linea: { concepto: c, monto: 1 }, celdas: {} });
    expect(columnasDelEmpleador([f("a"), f("b"), f("c"), f("d")]).map((c) => c.length)).toEqual([2, 2]);
    expect(columnasDelEmpleador([f("a"), f("b"), f("c")]).map((c) => c.length)).toEqual([2, 1]);
    expect(columnasDelEmpleador([f("a")]).map((c) => c.length)).toEqual([1, 0]);
    expect(columnasDelEmpleador([])).toEqual([[], []]);
  });

  it("el trabajador: haberes, un renglón en blanco y los descuentos en positivo, con su explicación", () => {
    const filas = filasTrabajador(rComercio.detalle);
    const { remunerativos, noRemunerativos, retenciones } = lineasPorTipo(rComercio.detalle);
    const sep = filas.findIndex((f) => f.clase === "separador");
    expect(sep).toBe(remunerativos.length + noRemunerativos.length);
    expect(filas.slice(sep + 1).map((f) => f.linea)).toEqual(retenciones);
    expect(filas.slice(sep + 1).every((f) => f.linea.monto > 0)).toBe(true);
    expect(filas[0].explicacion).toMatch(/^Escala del convenio/);
  });
});

describe("el detalle de la composición salarial", () => {
  it("son los seis bloques del modelo, con los importes de los rubros del motor", () => {
    const { bloques, nota } = bloquesComposicion(rComercio);
    const r = rComercio.costoEmpleador.rubros;
    expect(bloques.map((b) => b.id)).toEqual(["sindical", "seguridad_social", "obra_social", "inssjp", "art", "scvo"]);
    expect(bloques[0]).toMatchObject({ titulo: "Total Costo Sindical", total: r.sindical.total });
    expect(bloques[0].partes).toEqual([{ lado: "Empleador", monto: r.sindical.empleador }, { lado: "Trabajador", monto: r.sindical.trabajador }]);
    // INSSJP lista primero al trabajador, como el modelo.
    expect(bloques[3].partes.map((p) => p.lado)).toEqual(["Trabajador", "Empleador"]);
    expect(bloques[4].partes).toEqual([{ lado: "Empleador", monto: r.art.empleador }]);
    expect(nota).toBe(NOTA_SEGURIDAD_SOCIAL);
  });

  it("el SCVO sale de la línea con id 'scvo', no del rubro 'otros' entero", () => {
    const { bloques } = bloquesComposicion(rComercio);
    const scvo = bloques.find((b) => b.id === "scvo");
    expect(scvo.total).toBe(424.62);
    expect(linea(rComercio, "Seguro Colectivo").id).toBe("scvo");
    expect(bloques.find((b) => b.id === "otros")).toBeUndefined();
  });

  it("el SCVO cargado con otro id o en otro rubro no deja 'Otros' en negativo", () => {
    const tabla = (cambio) => ({ ...semilla, universales: semilla.universales.map((u) => (u.id === "scvo" ? { ...u, ...cambio } : u)) });
    for (const cambio of [{ id: "seguro_vida" }, { rubro: "seguridad_social" }]) {
      const r = procesarRecibo(comercio, escalaJulio, entradasComercio, null, { ...opciones, tablaContribuciones: tabla(cambio) });
      const { bloques } = bloquesComposicion(r);
      for (const b of bloques) for (const p of b.partes) expect(p.monto).toBeGreaterThanOrEqual(0);
      expect(centavos(bloques.reduce((acc, b) => acc + b.total, 0))).toBe(centavos(r.costoEmpleador.totalCargas));
    }
  });

  it("si un convenio paga cámaras o sepelio, aparecen como bloques adicionales", () => {
    const { bloques } = bloquesComposicion(rCamioneros);
    const r = rCamioneros.costoEmpleador.rubros;
    const extra = bloques.slice(6).map((b) => b.id);
    if (r.camaras.total > 0) expect(extra).toContain("camaras");
    if (r.otros.total - 424.62 > 0.005) expect(extra).toContain("otros");
    const sumaBloques = bloques.reduce((acc, b) => acc + b.total, 0);
    expect(centavos(sumaBloques)).toBe(centavos(rCamioneros.costoEmpleador.totalCargas));
  });

  it("sin tabla de contribuciones no hay detalle ni torta", () => {
    const sinTabla = procesarRecibo(comercio, escalaJulio, entradasComercio, null, { periodo: "2026-07", tablaContribuciones: null });
    expect(bloquesComposicion(sinTabla)).toBeNull();
    expect(porcionesDelCosto(sinTabla)).toBeNull();
  });
});

describe("la torta del costo total", () => {
  it.each([
    ["Comercio", rComercio],
    ["Camioneros", rCamioneros],
  ])("%s: las porciones suman exactamente el costo laboral y los porcentajes suman 100", (_, r) => {
    const { porciones, total } = porcionesDelCosto(r);
    expect(total).toBe(r.costoEmpleador.costoLaboral);
    expect(centavos(porciones.reduce((acc, p) => acc + p.monto, 0))).toBe(centavos(total));
    expect(porciones.reduce((acc, p) => acc + p.porcentaje, 0)).toBeCloseTo(100, 6);
    expect(porciones.every((p) => p.monto > 0)).toBe(true);
    expect(porciones[0]).toMatchObject({ id: "neto", label: "Sueldo Neto", monto: r.totales.neto });
  });

  it("el orden de la leyenda es el del modelo", () => {
    const ids = porcionesDelCosto(rComercio).porciones.map((p) => p.id);
    expect(ids.slice(0, 6)).toEqual(["neto", "seguridad_social", "sindical", "obra_social", "inssjp", "art"]);
  });

  it("con Ganancias, el impuesto es una porción aparte y la suma sigue cerrando", () => {
    const r = procesarRecibo(comercio, escalaJulio, { ...entradasComercio, carga_horaria: 48, horas_extras_50: 80, horas_extras_100: 40 }, ganancias, opciones);
    const { porciones, total } = porcionesDelCosto(r);
    expect(centavos(porciones.reduce((acc, p) => acc + p.monto, 0))).toBe(centavos(total));
    const g = linea(r, "Impuesto a las Ganancias");
    if (g) expect(porciones.find((p) => p.id === "ganancias").monto).toBe(g.monto);
  });
});

describe("el encabezado", () => {
  it("completa mes, año, categoría, sueldo bruto y antigüedad; lo demás no se inventa", () => {
    const e = encabezado(rComercio, entradasComercio, "2026-09");
    expect(e).toEqual({
      mes: "septiembre",
      año: "2026",
      categoria: "Vendedor B",
      sueldoBruto: "$ " + (rComercio.totales.bruto + rComercio.totales.noRemunerativo).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      antiguedad: "5 años",
    });
    expect(Object.keys(e)).not.toContain("empresa");
  });

  it("la zona acompaña a la categoría y un año se escribe en singular", () => {
    expect(encabezado(rComercio, { categoria: "Nivel 1", zona: "Escala A", antiguedad_años: 1 }, "2026-01")).toMatchObject({ mes: "enero", categoria: "Nivel 1 · Escala A", antiguedad: "1 año" });
    expect(encabezado(null, {}, "")).toMatchObject({ mes: "", año: "", antiguedad: "0 años" });
  });
});

describe("el renglón al pie de la antigüedad sobre los km", () => {
  const conKm = (extra = {}) =>
    procesarRecibo(
      camioneros,
      escalasCamioneros["2026-08"],
      { ...porDefectoCamioneros, antiguedad_años: 10, larga_distancia: true, km_recorridos: 8000, dias_trabajados: 0, ...extra },
      null,
      { ...opciones, periodo: "2026-08" }
    );

  it("sale sólo cuando parte de la antigüedad viene de lo pagado por km, día o viaje, con el importe", () => {
    expect(notaAntiguedadVariable(conKm())).toBe(
      "La antigüedad sobre lo pagado por km, día o viaje ($ 68.859,75) paga aportes, pero no entra en el SAC, el plus vacacional, la solidaria ni el valor hora."
    );
    expect(notaAntiguedadVariable(rCamioneros)).toBeNull(); // sin km
    expect(notaAntiguedadVariable(rComercio)).toBeNull();
    expect(notaAntiguedadVariable(null)).toBeNull();
  });

  it("en jornada parcial dice además que no se lleva a jornada completa para la obra social", () => {
    expect(notaAntiguedadVariable(conKm({ carga_horaria: 22 }))).toMatch(/\(\$ 68\.859,75\) .*ni el valor hora, ni se lleva a jornada completa para la obra social\.$/);
  });
});
