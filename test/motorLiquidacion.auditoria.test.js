// test/motorLiquidacion.auditoria.test.js
//
// Lo que salió de la auditoría de las fórmulas del 2/12/2026. El dueño la
// pidió ("larga una auditoría de las fórmulas que calculan cada remuneración")
// y contestó uno por uno qué hacer con cada hallazgo. Acá está lo que cambió
// en el motor por esas respuestas:
//
//   - Los descuentos del sindicato, siempre en el mismo orden ("sí, orden fijo").
//   - El aguinaldo: la mitad de todo lo remunerativo del mes ("contar todo lo
//     del mes"); los km de Camioneros siguen afuera.
//   - Las vacaciones: el día sale del divisor del convenio ("24, como el
//     feriado") y las horas extras del mes van como promedio ("usar las extras
//     del mes").
//   - Lo que el convenio paga por día de vacaciones (ítem 3.3.2 del CCT 40/89:
//     "sumarlo, con aportes").
//   - El presentismo que se puede perder ("agregar la pregunta") y la doceava
//     parte exacta ("corregirlo").
//   - Los años de antigüedad, enteros ("sólo año entero").
//
// La jornada que no pasa de la completa está en motorLiquidacion.jornadaTope;
// el 1/12 de Ganancias, en motorLiquidacion.gananciasSac.
//
// Corre sobre las capturas vivas de test/fixtures/ (las de producción), que
// desde el 2/12/2026 a la noche ya traen lo que se cargó en /admin por estas
// decisiones: en Comercio, la doceava parte y la pregunta del presentismo; en
// Camioneros, el adicional por día de vacaciones. Donde hace falta comparar
// con lo de antes, se arma sacándolo (`comercioDeAntes`, `camionerosDeAntes`).

import { describe, it, expect } from "vitest";
import { procesarRecibo } from "../lib/motorLiquidacion.js";
import { valoresIniciales } from "../lib/inputsIniciales.js";
import { normalizarEntradas } from "../lib/validacionEntradas.js";
import { convenioToForm, formToConvenio, PREGUNTA_DEL_PRESENTISMO } from "../lib/convenioForm.js";
import { reglasEnOrden, CANTIDADES_UNIVERSALES } from "../lib/vocabularioConvenios.js";
import { DIVISORES, divisorDelPlusVacacional } from "../lib/parametrosLaborales.js";
import comercio from "./fixtures/comercio-cct-130-75.convenio.json";
import escalasComercio from "./fixtures/comercio-cct-130-75.escalas.json";
import camioneros from "./fixtures/camioneros-cct-40-89.convenio.json";
import escalasCamioneros from "./fixtures/camioneros-cct-40-89.escalas.json";
import gastronomicos from "./fixtures/gastronomicos-cct-389-04.convenio.json";
import escalasGastronomicos from "./fixtures/gastronomicos-cct-389-04.escalas.json";
import semilla from "../data/contribuciones.seed.json";

const centavos = (n) => Math.round(n * 100) / 100;
const copia = (o) => JSON.parse(JSON.stringify(o));
const linea = (r, texto) => r.detalle.find((l) => l.concepto.startsWith(texto));
const monto = (r, texto) => linea(r, texto)?.monto ?? 0;
const conceptos = (r, tipo) => r.detalle.filter((l) => !tipo || l.tipo === tipo).map((l) => l.concepto);
const conEmpleador = { tablaContribuciones: semilla, periodoContribuciones: "2026-07" };

// Comercio: el canario de producción (Vendedor B, 5 años, septiembre 2026).
const deComercio = (o = {}, convenio = comercio, periodo = "2026-09") =>
  procesarRecibo(convenio, escalasComercio[periodo], { ...valoresIniciales(convenio.inputs_requeridos), categoria: "Vendedor B", antiguedad_años: 5, ...o }, null, conEmpleador);
// Los dos convenios como estaban antes de cargar esos datos.
const comercioDeAntes = copia(comercio);
comercioDeAntes.reglas_calculo.presentismo = { aplica_sobre: comercio.reglas_calculo.presentismo.aplica_sobre, porcentaje: 0.08333 };
comercioDeAntes.inputs_requeridos = comercio.inputs_requeridos.filter((i) => i.origen !== "presentismo");
const camionerosDeAntes = copia(camioneros);
delete camionerosDeAntes.reglas_calculo.adicionales_por_unidad.adicional_por_vacaciones_item_3_3_2;
// Camioneros: el chofer de primera de noviembre de 2026, sin días trabajados (sin comida ni viático).
// Por defecto, sin el adicional por día de vacaciones: lo trae la sección que lo prueba.
const deCamioneros = (o = {}, convenio = camionerosDeAntes, periodo = "2026-11") =>
  procesarRecibo(convenio, escalasCamioneros[periodo], { ...valoresIniciales(convenio.inputs_requeridos), dias_trabajados: 0, ...o }, null, conEmpleador);
/** Lo fijo del mes de un recibo: de ahí salen la hora extra, el día del feriado y el plus. */
const fijoDe = (r) => ["Sueldo Básico", "Antigüedad", "Presentismo"].reduce((suma, c) => suma + (r.detalle.find((l) => l.concepto === c)?.monto ?? 0), 0);

/** El mismo convenio como lo devolvería Firestore otro día: los mapas de reglas, al revés. */
const conLosMapasAlReves = (convenio) => {
  const c = copia(convenio);
  for (const regla of ["retenciones_sindicales", "adicionales_remunerativos", "adicionales_por_unidad", "contribuciones_convenio"]) {
    if (c.reglas_calculo[regla]) c.reglas_calculo[regla] = Object.fromEntries(Object.entries(c.reglas_calculo[regla]).reverse());
  }
  return c;
};

describe("los renglones salen siempre en el mismo orden, venga el convenio como venga", () => {
  it("los descuentos del sindicato de Comercio no cambian de lugar si el mapa llega al revés", () => {
    const hoy = deComercio({ afiliado_sindicato: true });
    const otroDia = deComercio({ afiliado_sindicato: true }, conLosMapasAlReves(comercio));
    expect(conceptos(otroDia, "retencion")).toEqual(conceptos(hoy, "retencion"));
    expect(otroDia.totales).toEqual(hoy.totales);
  });

  it("van los de ley primero, en su orden, y después los del sindicato por nombre", () => {
    const sindicales = conceptos(deComercio(), "retencion").slice(3);
    expect(conceptos(deComercio(), "retencion").slice(0, 3)).toEqual(["Jubilación (11%)", "Ley 19.032 PAMI (3%)", "Obra Social (3%)"]);
    expect(sindicales.length).toBeGreaterThan(1);
    expect(sindicales).toEqual([...sindicales].sort((a, b) => a.localeCompare(b, "es", { numeric: true })));
  });

  it("lo mismo los adicionales, lo que se paga por unidad y lo que paga el empleador: Camioneros con todo", () => {
    const todo = { antiguedad_años: 10, combustibles: true, caudales: true, materiales_peligrosos: true, dias_trabajados: 22, pernoctes: 3, afiliado_sindicato: true };
    const hoy = deCamioneros(todo);
    const otroDia = deCamioneros(todo, conLosMapasAlReves(camionerosDeAntes));
    expect(conceptos(otroDia)).toEqual(conceptos(hoy));
    expect(otroDia.totales).toEqual(hoy.totales);
    expect(conceptos(hoy).filter((c) => c.startsWith("Adicional")).length).toBe(3);
  });

  it("el orden es por nombre, con los números como números, y a igual nombre por la clave", () => {
    const mapa = { z: { label: "Aporte 10" }, b: { label: "aporte 2" }, a: { label: "Cuota" }, sin_nombre: {}, c: { label: "Cuota" } };
    expect(reglasEnOrden(mapa).map(([id]) => id)).toEqual(["b", "z", "a", "c", "sin_nombre"]);
    expect(reglasEnOrden(undefined)).toEqual([]);
  });
});

describe("el aguinaldo es la mitad de todo lo remunerativo del mes (art. 122 LCT: 'por todo concepto')", () => {
  it("sin nada variable es la mitad de lo fijo, como antes", () => {
    const r = deComercio({ incluir_sac: true });
    expect(monto(r, "SAC (medio aguinaldo)")).toBeCloseTo(fijoDe(r) / 2, 6);
    expect(centavos(monto(r, "SAC (medio aguinaldo)"))).toBe(697485.99);
    expect(linea(r, "SAC (medio aguinaldo)").detalle).toMatchObject({ tipo: "proporcion", alicuota: 0.5, baseLabel: "todo lo remunerativo del mes" });
  });

  it("las horas extras y los feriados del mes lo suben por la mitad de lo que pagan", () => {
    const r = deComercio({ incluir_sac: true, horas_extras_50: 10, horas_extras_100: 4, feriados_trabajados: 1, feriados_no_trabajados: 1 });
    const variable = monto(r, "Horas Extras 50% (") + monto(r, "Horas Extras 100% (") + monto(r, "Feriado trabajado (") + monto(r, "Plus feriado no trabajado");
    expect(variable).toBeGreaterThan(0);
    expect(monto(r, "SAC (medio aguinaldo)")).toBeCloseTo((fijoDe(r) + variable) / 2, 6);
    expect(r.metodo.baseSac).toBeCloseTo(fijoDe(r) + variable, 6);
    // El caso que se le mostró al dueño: 10 hs al 50%, 4 al 100% y un feriado trabajado (eran $805.593,84 con el presentismo en 8,333%).
    const mostrado = deComercio({ incluir_sac: true, horas_extras_50: 10, horas_extras_100: 4, feriados_trabajados: 1 });
    expect(centavos(monto(mostrado, "SAC (medio aguinaldo)"))).toBe(805596.32);
  });

  it("las vacaciones también cuentan: el plus y las horas extras en vacaciones", () => {
    const r = deComercio({ incluir_sac: true, horas_extras_50: 10, dias_vacaciones: 14 });
    const delMes = fijoDe(r) + monto(r, "Horas Extras 50% (") + monto(r, "Plus vacacional (") + monto(r, "Horas extras en vacaciones (");
    expect(monto(r, "SAC (medio aguinaldo)")).toBeCloseTo(delMes / 2, 6);
    // Y el bruto es todo eso más el aguinaldo.
    expect(r.totales.bruto).toBeCloseTo(delMes * 1.5, 6);
  });

  it("el recibo sigue mostrando el aguinaldo antes que las vacaciones", () => {
    const remunerativos = conceptos(deComercio({ incluir_sac: true, horas_extras_50: 10, dias_vacaciones: 14 }), "remunerativo");
    expect(remunerativos).toEqual([
      "Sueldo Básico", "Antigüedad", "Presentismo", "Horas Extras 50% (10 hs)",
      "SAC (medio aguinaldo)", "Plus vacacional (14 días)", "Horas extras en vacaciones (14 días)",
    ]);
  });

  it("Camioneros: lo que se paga por km y su antigüedad siguen afuera (decidido el 5 y el 15/10/2026)", () => {
    const r = deCamioneros({ antiguedad_años: 10, larga_distancia: true, km_recorridos: 8000, horas_extras_50: 10, incluir_sac: true });
    const km = monto(r, "Horas extraordinarias por km");
    expect(km).toBeGreaterThan(0);
    // El chofer de larga distancia cobra además el 10% de profesionalidad
    // (18/12/2026): es fijo del mes, y entra con su antigüedad.
    expect(monto(r, "Adicional por profesionalidad")).toBeCloseTo(monto(r, "Sueldo Básico") * 0.1, 6);
    const fijo = (monto(r, "Sueldo Básico") + monto(r, "Adicional por profesionalidad")) * 1.1;
    expect(linea(r, "SAC (medio aguinaldo)").detalle.base).toBeCloseTo(fijo + monto(r, "Horas Extras 50% ("), 6);
    expect(linea(r, "SAC (medio aguinaldo)").detalle.baseLabel).toBe("todo lo remunerativo del mes, sin lo que se paga por km, día o viaje");
    expect(r.metodo.porUnidadFueraDelSac).toBeCloseTo(km, 6);
    expect(r.metodo.antiguedadSobreVariables).toBeCloseTo(km * 0.1, 6);
  });

  it("la solidaria de Camioneros y de Gastronómicos sigue yendo sobre lo fijo: el aguinaldo no la mueve", () => {
    const sin = deCamioneros({ antiguedad_años: 10, horas_extras_50: 10 });
    const con = deCamioneros({ antiguedad_años: 10, horas_extras_50: 10, incluir_sac: true });
    expect(monto(con, "Contribución solidaria")).toBeCloseTo(monto(sin, "Contribución solidaria"), 6);
    expect(linea(con, "Contribución solidaria").detalle.base).toBeCloseTo(monto(con, "Sueldo Básico") * 1.1, 6);
  });
});

describe("las vacaciones: el día sale del divisor del convenio, y las horas extras del mes van como promedio", () => {
  it("el divisor del plus sale del divisor de días: 150 con 25, 120 con 24, y nada desde 30", () => {
    expect(divisorDelPlusVacacional(25)).toBe(150);
    expect(divisorDelPlusVacacional(24)).toBe(120);
    expect(divisorDelPlusVacacional()).toBe(DIVISORES.divisorVacaciones);
    expect(divisorDelPlusVacacional(30)).toBeNull();
    expect(divisorDelPlusVacacional(31)).toBeNull();
    expect(divisorDelPlusVacacional(0)).toBeNull();
  });

  it("Comercio y Gastronómicos no declaran divisor: el plus sigue siendo lo fijo dividido 150, al centavo", () => {
    const r = deComercio({ dias_vacaciones: 14 });
    expect(monto(r, "Plus vacacional (14 días)")).toBe((fijoDe(r) / 150) * 14);
    expect(centavos(monto(r, "Plus vacacional (14 días)"))).toBe(130197.39);
    expect(r.metodo.divisorPlusVacacional).toBe(150);
    const g = procesarRecibo(gastronomicos, escalasGastronomicos["2026-07"], { ...valoresIniciales(gastronomicos.inputs_requeridos), zona: "Escala A", categoria: "Nivel 6 (Mozo - Maître)", dias_vacaciones: 14 }, null, conEmpleador);
    expect(g.metodo.divisorPlusVacacional).toBe(150);
  });

  it("Camioneros: el día de vacaciones vale lo mismo que el de feriado, el jornal del ítem 6.1.6", () => {
    const r = deCamioneros({ antiguedad_años: 5, dias_vacaciones: 14, feriados_no_trabajados: 1 });
    const fijo = monto(r, "Sueldo Básico") + monto(r, "Antigüedad");
    expect(monto(r, "Plus vacacional (14 días)")).toBeCloseTo((fijo / 24 - fijo / 30) * 14, 6);
    expect(monto(r, "Plus vacacional (14 días)") / 14).toBeCloseTo(monto(r, "Plus feriado no trabajado (1 día)"), 6);
    // Lo que se le mostró al dueño: $140.298,51 con 24; con 25 eran $112.238,81.
    expect(centavos(monto(r, "Plus vacacional (14 días)"))).toBe(140298.51);
    expect(centavos((fijo / 150) * 14)).toBe(112238.81);
    expect(r.metodo.divisorPlusVacacional).toBe(120);
    expect(linea(r, "Plus vacacional").detalle).toMatchObject({ tipo: "vacaciones", cantidad: 14, baseLabel: "remuneración habitual / 120" });
  });

  it("sin vacaciones cargadas no hay divisor del plus que informar", () => {
    expect(deCamioneros().metodo.divisorPlusVacacional).toBeNull();
    expect(deCamioneros().metodo.horasExtrasEnVacaciones).toBe(0);
  });

  it("las horas extras del mes se suman divididas por el divisor de días, por cada día de vacaciones", () => {
    const r = deComercio({ horas_extras_50: 10, horas_extras_100: 4, dias_vacaciones: 14 });
    const horas = monto(r, "Horas Extras 50% (") + monto(r, "Horas Extras 100% (");
    expect(monto(r, "Horas extras en vacaciones (14 días)")).toBeCloseTo((horas / 25) * 14, 6);
    expect(centavos(monto(r, "Horas extras en vacaciones (14 días)"))).toBe(89836.2);
    expect(r.metodo.horasExtrasEnVacaciones).toBe(monto(r, "Horas extras en vacaciones (14 días)"));
    expect(linea(r, "Horas extras en vacaciones").detalle).toMatchObject({ tipo: "vacaciones", cantidad: 14, baseLabel: "las horas extras del mes / 25" });
    // En Camioneros, por 24; y las horas por km no entran.
    const c = deCamioneros({ horas_extras_50: 10, dias_vacaciones: 14, larga_distancia: true, km_recorridos: 8000 });
    expect(monto(c, "Horas extras en vacaciones (14 días)")).toBeCloseTo((monto(c, "Horas Extras 50% (") / 24) * 14, 6);
  });

  it("los feriados no cuentan para las vacaciones, y las vacaciones no mueven el valor hora ni el día del feriado", () => {
    const sin = deComercio({ horas_extras_50: 10, feriados_trabajados: 1 });
    const con = deComercio({ horas_extras_50: 10, feriados_trabajados: 1, dias_vacaciones: 14 });
    expect(monto(con, "Horas extras en vacaciones (14 días)")).toBeCloseTo((monto(con, "Horas Extras 50% (") / 25) * 14, 6);
    expect(monto(con, "Horas Extras 50% (")).toBe(monto(sin, "Horas Extras 50% ("));
    expect(monto(con, "Feriado trabajado (")).toBe(monto(sin, "Feriado trabajado ("));
  });

  it("paga aportes: entra en el bruto y en la base de la jubilación", () => {
    const sin = deComercio({ horas_extras_50: 10 });
    const con = deComercio({ horas_extras_50: 10, dias_vacaciones: 14 });
    const deMas = monto(con, "Plus vacacional (") + monto(con, "Horas extras en vacaciones (");
    expect(con.totales.bruto - sin.totales.bruto).toBeCloseTo(deMas, 6);
    expect(linea(con, "Jubilación").detalle.base - linea(sin, "Jubilación").detalle.base).toBeCloseTo(deMas, 6);
  });

  it("un día solo se nombra en singular, y los decimales van con coma", () => {
    const r = deComercio({ horas_extras_50: 7.5, horas_extras_100: 0.25, dias_vacaciones: 1 });
    expect(conceptos(r).filter((c) => /\(/.test(c) && /hs|día/.test(c))).toEqual([
      "Horas Extras 50% (7,5 hs)", "Horas Extras 100% (0,25 hs)", "Plus vacacional (1 día)", "Horas extras en vacaciones (1 día)",
      "Horas Extras 50% No Remunerativo (7,5 hs)", "Horas Extras 100% No Remunerativo (0,25 hs)",
      "Plus vacacional No Remunerativo (1 día)", "Horas extras en vacaciones No Remunerativo (1 día)",
    ]);
    // Las cantidades grandes siguen sin punto de miles, como estaban.
    expect(conceptos(deCamioneros({ larga_distancia: true, km_recorridos: 8000 })).filter((c) => /km\)$/.test(c)).every((c) => /\(8000 km\)$/.test(c))).toBe(true);
  });
});

describe("lo que el convenio paga por día de vacaciones (Camioneros, ítem 3.3.2: 'sumarlo, con aportes')", () => {
  const NOMBRE = "Adicional por vacaciones (ítem 3.3.2)";
  const CLAVE = "adicional_por_vacaciones_item_3_3_2";
  // El convenio de producción ya lo trae (se cargó desde /admin el 2/12/2026).
  const conAdicional = camioneros;
  const porDia = escalasCamioneros["2026-11"].valores_del_periodo.plus_vacacional_dia;

  it("está cargado en el convenio como un adicional por día, remunerativo, que cuenta los días de vacaciones", () => {
    expect(conAdicional.reglas_calculo.adicionales_por_unidad[CLAVE]).toEqual({
      label: NOMBRE, valor: "plus_vacacional_dia", unidad: "dia", naturaleza: "remunerativo", cantidad_de: "dias_vacaciones",
    });
    expect(camionerosDeAntes.reglas_calculo.adicionales_por_unidad[CLAVE]).toBeUndefined();
  });

  it("la cantidad sale de los días de vacaciones, que la calculadora pregunta siempre: el convenio no declara la pregunta", () => {
    expect(CANTIDADES_UNIVERSALES).toEqual(["dias_vacaciones"]);
    expect(conAdicional.inputs_requeridos.some((i) => i.id === "dias_vacaciones")).toBe(false);
    expect(porDia).toBe(26753.19);
    const r = deCamioneros({ dias_vacaciones: 14 }, conAdicional);
    expect(linea(r, NOMBRE)).toMatchObject({ concepto: `${NOMBRE} (14 días)`, tipo: "remunerativo", detalle: { tipo: "por_unidad", cantidad: 14, unidad: "dia", valorUnitario: porDia } });
    expect(centavos(monto(r, NOMBRE))).toBe(374544.66);
  });

  it("el caso que se comprobó en liquidar.ar al cargarlo: 14 días, chofer de primera con 5 años", () => {
    const r = deCamioneros({ antiguedad_años: 5, dias_vacaciones: 14 }, conAdicional);
    expect(centavos(monto(r, "Antigüedad"))).toBe(75991.93);
    expect(centavos(monto(r, "Plus vacacional"))).toBe(140298.51);
    expect(centavos(monto(r, NOMBRE))).toBe(374544.66);
    expect(centavos(r.totales.neto)).toBe(1390893.99);
  });

  it("sin vacaciones no hay renglón, y con un día va en singular", () => {
    expect(linea(deCamioneros({}, conAdicional), NOMBRE)).toBeUndefined();
    expect(linea(deCamioneros({ dias_vacaciones: 1 }, conAdicional), NOMBRE).concepto).toBe(`${NOMBRE} (1 día)`);
  });

  it("va con las vacaciones, después del plus, y no arriba con lo que se paga por km", () => {
    const r = deCamioneros({ dias_vacaciones: 14, larga_distancia: true, km_recorridos: 8000, incluir_sac: true, horas_extras_50: 4 }, conAdicional);
    const remunerativos = conceptos(r, "remunerativo");
    expect(remunerativos.slice(-4)).toEqual(["SAC (medio aguinaldo)", "Plus vacacional (14 días)", "Horas extras en vacaciones (14 días)", `${NOMBRE} (14 días)`]);
    expect(remunerativos.indexOf("Horas extraordinarias por km recorrido (ítem 4.2.3) (8000 km)")).toBeLessThan(remunerativos.indexOf("SAC (medio aguinaldo)"));
  });

  it("es remunerativo: paga aportes y lleva antigüedad (ítem 6.1.5: sobre todos los rubros remunerativos)", () => {
    const sin = deCamioneros({ antiguedad_años: 10, dias_vacaciones: 14 });
    const con = deCamioneros({ antiguedad_años: 10, dias_vacaciones: 14 }, conAdicional);
    const adicional = porDia * 14;
    expect(monto(con, "Antigüedad") - monto(sin, "Antigüedad")).toBeCloseTo(adicional * 0.1, 6);
    expect(con.totales.bruto - sin.totales.bruto).toBeCloseTo(adicional * 1.1, 6);
    expect(linea(con, "Jubilación").detalle.base).toBeCloseTo(con.totales.bruto, 6);
  });

  it("no es de lo fijo del mes: no mueve la hora extra, el día del feriado, el plus ni la solidaria", () => {
    const todo = { antiguedad_años: 10, dias_vacaciones: 14, horas_extras_50: 10, feriados_trabajados: 1 };
    const sin = deCamioneros(todo);
    const con = deCamioneros(todo, conAdicional);
    for (const c of ["Horas Extras 50% (", "Feriado trabajado (", "Plus vacacional (", "Horas extras en vacaciones (", "Contribución solidaria"]) {
      expect(monto(con, c), c).toBeCloseTo(monto(sin, c), 6);
    }
    expect(con.metodo.valorHora).toBeCloseTo(sin.metodo.valorHora, 6);
    // La parte de la antigüedad que va "como los km" no lo incluye: es de las vacaciones.
    expect(con.metodo.antiguedadSobreVariables).toBe(0);
  });

  it("es parte de las vacaciones: cuenta para el aguinaldo, con su antigüedad; los km no", () => {
    const todo = { antiguedad_años: 10, dias_vacaciones: 14, incluir_sac: true, larga_distancia: true, km_recorridos: 8000 };
    const sin = deCamioneros(todo);
    const con = deCamioneros(todo, conAdicional);
    expect(monto(con, "SAC (medio aguinaldo)") - monto(sin, "SAC (medio aguinaldo)")).toBeCloseTo((porDia * 14 * 1.1) / 2, 6);
    expect(con.metodo.porUnidadFueraDelSac).toBeCloseTo(monto(con, "Horas extraordinarias por km"), 6);
  });

  it("el panel lo guarda sin inventarle una pregunta, y al abrirlo no la pide", () => {
    const form = convenioToForm(conAdicional);
    const fila = form.porUnidad.find((u) => u.label === NOMBRE);
    expect(fila).toMatchObject({ unidad: "dia", naturaleza: "remunerativo", cantidadDe: "dias_vacaciones", preguntaCantidad: "" });
    const guardado = formToConvenio(form, conAdicional);
    expect(guardado.reglas_calculo.adicionales_por_unidad).toEqual(conAdicional.reglas_calculo.adicionales_por_unidad);
    expect(guardado.inputs_requeridos).toEqual(conAdicional.inputs_requeridos);
  });

  it("cargarlo de cero desde el panel sobre el convenio de antes da, exacto, el de producción", () => {
    const deCero = formToConvenio(
      { ...convenioToForm(camionerosDeAntes), porUnidad: [...convenioToForm(camionerosDeAntes).porUnidad, { label: NOMBRE, valor: "plus_vacacional_dia", unidad: "dia", naturaleza: "remunerativo", cantidadDe: "dias_vacaciones", preguntaCantidad: "", cantidadPorDefecto: "" }] },
      camionerosDeAntes
    );
    expect(deCero.reglas_calculo).toEqual(camioneros.reglas_calculo);
    expect(deCero.inputs_requeridos).toEqual(camioneros.inputs_requeridos);
  });

  it("la pantalla lo deja pasar: los días de vacaciones tienen su propio tope", () => {
    const valores = { ...valoresIniciales(conAdicional.inputs_requeridos), dias_vacaciones: 35, art_alicuota: 5 };
    expect(normalizarEntradas(conAdicional, valores, "2026-11").hayErrores).toBe(false);
    expect(normalizarEntradas(conAdicional, { ...valores, dias_vacaciones: 36 }, "2026-11").errores.dias_vacaciones).toMatch(/35/);
  });

  it("una cantidad que no es una pregunta del convenio ni una de la calculadora sigue frenando", () => {
    const mal = copia(conAdicional);
    mal.reglas_calculo.adicionales_por_unidad[CLAVE].cantidad_de = "dias_de_licencia";
    expect(() => deCamioneros({ dias_vacaciones: 14 }, mal)).toThrow(/"dias_de_licencia", que este convenio no le hace al usuario/);
  });
});

describe("el presentismo que se puede perder (Comercio, art. 40: 'agregar la pregunta')", () => {
  const PREGUNTA = "¿Cobra el presentismo este mes?";
  // El convenio de producción ya trae la pregunta (se cargó desde /admin el 2/12/2026).
  const conPregunta = comercio;
  // El mismo convenio sin la pregunta: el presentismo se paga siempre.
  const sinPregunta = copia(comercio);
  delete sinPregunta.reglas_calculo.presentismo.depende_de;
  sinPregunta.inputs_requeridos = comercio.inputs_requeridos.filter((i) => i.origen !== "presentismo");

  it("está cargada en el convenio: el presentismo cuelga de la pregunta, que es la última", () => {
    expect(conPregunta.reglas_calculo.presentismo.depende_de).toBe(PREGUNTA_DEL_PRESENTISMO);
    expect(conPregunta.inputs_requeridos[conPregunta.inputs_requeridos.length - 1]).toEqual({ id: PREGUNTA_DEL_PRESENTISMO, tipo: "boolean", label: PREGUNTA, default: true, origen: "presentismo" });
  });

  it("viene contestada que sí: el recibo es el mismo que sin la pregunta", () => {
    expect(valoresIniciales(conPregunta.inputs_requeridos)[PREGUNTA_DEL_PRESENTISMO]).toBe(true);
    expect(deComercio({}, conPregunta).totales).toEqual(deComercio({}, sinPregunta).totales);
    expect(conceptos(deComercio({}, conPregunta))).toEqual(conceptos(deComercio({}, sinPregunta)));
  });

  it("si contesta que no, no hay presentismo: ni el remunerativo ni el de las sumas no remunerativas", () => {
    const sin = deComercio({ [PREGUNTA_DEL_PRESENTISMO]: false }, conPregunta);
    expect(linea(sin, "Presentismo")).toBeUndefined();
    expect(conceptos(sin).some((c) => /resentismo/.test(c))).toBe(false);
    // Lo que se comprobó en liquidar.ar al cargarla: de $1.251.844,95 baja a $1.155.541,49.
    expect(centavos(deComercio().totales.neto)).toBe(1251844.95);
    expect(centavos(sin.totales.neto)).toBe(1155541.49);
  });

  it("quien llama al motor sin contestarla no cobra presentismo: la pregunta manda", () => {
    const sinContestar = { ...valoresIniciales(conPregunta.inputs_requeridos), categoria: "Vendedor B", antiguedad_años: 5 };
    delete sinContestar[PREGUNTA_DEL_PRESENTISMO];
    const r = procesarRecibo(conPregunta, escalasComercio["2026-09"], sinContestar, null, conEmpleador);
    expect(linea(r, "Presentismo")).toBeUndefined();
  });

  it("sin presentismo, todo lo que sale de lo fijo baja con él: la hora extra, el feriado, el aguinaldo y el plus", () => {
    const todo = { horas_extras_50: 10, feriados_trabajados: 1, incluir_sac: true, dias_vacaciones: 14 };
    const con = deComercio(todo, conPregunta);
    const sin = deComercio({ ...todo, [PREGUNTA_DEL_PRESENTISMO]: false }, conPregunta);
    const fijoSin = monto(sin, "Sueldo Básico") + monto(sin, "Antigüedad");
    expect(sin.metodo.valorHora).toBeCloseTo(fijoSin / 200, 6);
    expect(monto(sin, "Feriado trabajado (")).toBeCloseTo(fijoSin / 25, 6);
    expect(monto(sin, "Plus vacacional (")).toBeCloseTo((fijoSin / 150) * 14, 6);
    expect(sin.metodo.valorHora).toBeLessThan(con.metodo.valorHora);
    expect(monto(sin, "SAC (medio aguinaldo)")).toBeLessThan(monto(con, "SAC (medio aguinaldo)"));
  });

  it("si el convenio cuelga el presentismo de una pregunta que no hace, frena", () => {
    const sinLaPregunta = copia(conPregunta);
    sinLaPregunta.inputs_requeridos = sinLaPregunta.inputs_requeridos.filter((i) => i.id !== PREGUNTA_DEL_PRESENTISMO);
    expect(() => deComercio({}, sinLaPregunta)).toThrow(/El presentismo depende de la pregunta "cobra_presentismo", que este convenio no le hace al usuario/);
  });

  it("el panel la guarda: abrir y guardar no cambia nada, y la pregunta queda donde estaba", () => {
    const form = convenioToForm(conPregunta);
    expect(form).toMatchObject({ presentismoCondicional: true, presentismoDependeDe: PREGUNTA_DEL_PRESENTISMO, presentismoPregunta: PREGUNTA, presentismoPreguntaPorDefecto: true });
    const guardado = formToConvenio(form, conPregunta);
    expect(guardado.reglas_calculo.presentismo).toEqual(conPregunta.reglas_calculo.presentismo);
    expect(guardado.inputs_requeridos).toEqual(conPregunta.inputs_requeridos);
  });

  it("tildarla en el panel sobre el convenio sin la pregunta la crea, al final; destildarla la saca", () => {
    const conLaTilde = formToConvenio({ ...convenioToForm(sinPregunta), presentismoCondicional: true, presentismoPregunta: PREGUNTA }, sinPregunta);
    expect(conLaTilde.reglas_calculo.presentismo).toEqual(conPregunta.reglas_calculo.presentismo);
    expect(conLaTilde.inputs_requeridos).toEqual(conPregunta.inputs_requeridos);
    const sinLaTilde = formToConvenio({ ...convenioToForm(conLaTilde), presentismoCondicional: false }, conLaTilde);
    expect(sinLaTilde.reglas_calculo.presentismo.depende_de).toBeUndefined();
    expect(sinLaTilde.inputs_requeridos).toEqual(sinPregunta.inputs_requeridos);
  });

  it("sin escribir la pregunta, el panel no deja guardar", () => {
    expect(() => formToConvenio({ ...convenioToForm(sinPregunta), presentismoCondicional: true, presentismoPregunta: "  " }, sinPregunta)).toThrow(/escribí la pregunta/);
  });
});

describe("el presentismo de Comercio es la doceava parte (art. 40: 'corregirlo')", () => {
  it("está cargada en el convenio, exacta, y el panel la muestra como 1/12", () => {
    expect(comercio.reglas_calculo.presentismo.porcentaje).toBe(1 / 12);
    expect(convenioToForm(comercio).presentismoPct).toBe("1/12");
    // Abrir y guardar no la redondea.
    expect(formToConvenio(convenioToForm(comercio), comercio).reglas_calculo.presentismo.porcentaje).toBe(1 / 12);
  });

  it("el panel acepta 1/12 sobre el convenio de antes y guarda la fracción exacta, no 8,333%", () => {
    const guardado = formToConvenio({ ...convenioToForm(comercioDeAntes), presentismoPct: "1/12" }, comercioDeAntes);
    expect(guardado.reglas_calculo.presentismo.porcentaje).toBe(1 / 12);
    expect(convenioToForm(guardado).presentismoPct).toBe("1/12");
  });

  it("un porcentaje común se sigue leyendo y mostrando como porcentaje", () => {
    expect(convenioToForm(comercioDeAntes).presentismoPct).toBe(8.333);
    expect(formToConvenio(convenioToForm(comercioDeAntes), comercioDeAntes).reglas_calculo.presentismo.porcentaje).toBe(0.08333);
    const diez = formToConvenio({ ...convenioToForm(comercio), presentismoPct: "10" }, comercio);
    expect(diez.reglas_calculo.presentismo.porcentaje).toBe(0.1);
    expect(convenioToForm(diez).presentismoPct).toBe(10);
  });

  it("lo que no es un número ni una fracción frena, y una fracción mayor que uno también", () => {
    for (const mal of ["1/0", "un doceavo", "13/12", "1/12/3"]) {
      expect(() => formToConvenio({ ...convenioToForm(comercio), presentismoPct: mal }, comercio), mal).toThrow(/Presentismo/);
    }
  });

  it("con la doceava parte el presentismo es la base dividida 12: cuatro pesos más que con 8,333%", () => {
    const antes = deComercio({}, comercioDeAntes);
    const hoy = deComercio();
    const base = monto(hoy, "Sueldo Básico") + monto(hoy, "Antigüedad");
    expect(monto(hoy, "Presentismo")).toBeCloseTo(base / 12, 6);
    expect(centavos(monto(antes, "Presentismo"))).toBe(107301.25);
    expect(centavos(monto(hoy, "Presentismo"))).toBe(107305.54);
    expect(centavos(monto(hoy, "Presentismo No Remunerativo"))).toBe(10500);
    // El caso de referencia de producción, antes y después de corregirlo.
    expect(centavos(antes.totales.neto)).toBe(1251841.1);
    expect(centavos(hoy.totales.neto)).toBe(1251844.95);
  });
});

describe("los años de antigüedad van enteros", () => {
  it("el motor no liquida una fracción de año", () => {
    expect(() => deComercio({ antiguedad_años: 4.7 })).toThrow("La antigüedad va en años enteros.");
    expect(() => deCamioneros({ antiguedad_años: 0.5 })).toThrow("La antigüedad va en años enteros.");
  });

  it("los enteros, como número o como texto, se liquidan", () => {
    expect(monto(deComercio({ antiguedad_años: "5" }), "Antigüedad")).toBe(monto(deComercio({ antiguedad_años: 5 }), "Antigüedad"));
    expect(linea(deComercio({ antiguedad_años: 0 }), "Antigüedad")).toBeUndefined();
  });
});
