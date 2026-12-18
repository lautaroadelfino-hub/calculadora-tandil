// test/camionerosConceptos.test.js
// Los conceptos del CCT 40/89 que la calculadora de Camioneros no tenía
// (18/12/2026): la carpeta docs/acuerdos/camioneros-2026-12-conceptos trae el
// convenio con las reglas nuevas y la carga que le suma a las seis escalas
// publicadas el valor del ítem 5.1.15. Acá se prueba que esos dos archivos,
// juntos, liquidan lo que dice el convenio. Las reglas van por la misma
// carga desde ese día (el "reglas" del carga.json): eso se prueba en
// test/cargaDeReglas.test.js; acá el plan es el de los valores.
//
// Las cuentas van contra diciembre de 2026 (planilla N° 249): el básico del
// conductor de primera es $ 1.163.618,64 y su jornal, dividido 24 (ítem
// 6.1.6), $ 48.484,11, que es lo que la planilla imprime para el control de
// descarga, el transporte de automóviles y el calentamiento de asfalto.

import { describe, it, expect } from "vitest";
import { procesarRecibo } from "../lib/motorLiquidacion.js";
import { valoresIniciales } from "../lib/inputsIniciales.js";
import { normalizarEntradas, bloqueDePorUnidad, ordenDePantalla } from "../lib/validacionEntradas.js";
import { convenioToForm, formToConvenio, aplicarCopiaDeReglas } from "../lib/convenioForm.js";
import { planDeCarga } from "../lib/cargaDeMes.js";
import { valoresQueNecesita, categoriasQueNecesita, revisarEscalaAntesDePublicar } from "../lib/escalaCsv.js";
import { TIPOS_DE_LINEA } from "../lib/vocabularioConvenios.js";
import semilla from "../data/contribuciones.seed.json";
import nuevo from "../docs/acuerdos/camioneros-2026-12-conceptos/convenio.json";
import carga from "../docs/acuerdos/camioneros-2026-12-conceptos/carga.json";
import produccion from "./fixtures/camioneros-cct-40-89.convenio.json";
import escalasPublicadas from "./fixtures/camioneros-cct-40-89.escalas.json";

const ordenado = (x) => (Array.isArray(x) ? x.map(ordenado) : x && typeof x === "object" ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, ordenado(x[k])])) : x);
const money = (n) => Math.round(n * 100) / 100;
const MESES = ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"];
const CLAVE = "servicio_eventual_larga_distancia";

// Las escalas como quedan después de la carga: cada una con el valor nuevo.
// Los fixtures se recapturan después de aplicarla y ya lo van a traer; por
// eso el plan se arma contra las escalas sin ese valor.
const sinElValor = Object.fromEntries(MESES.map((p) => {
  const { [CLAVE]: _ya, ...otros } = escalasPublicadas[p].valores_del_periodo;
  return [p, { ...escalasPublicadas[p], valores_del_periodo: otros }];
}));
const { reglas: _lasReglas, ...losValores } = carga;
const plan = planDeCarga({ manifiesto: losValores, convenio: produccion, escalasVivas: sinElValor });
const escalas = Object.fromEntries(MESES.map((p) => {
  const escrito = plan.escritos.find((e) => e.ruta.endsWith(`/escalas/${p}`));
  return [p, { ...sinElValor[p], ...(escrito ? escrito.campos : {}) }];
}));
const diciembre = escalas["2026-12"];
const BASICO = 1163618.64;
const JORNAL = BASICO / 24;

const opciones = { periodo: "2026-12", tablaContribuciones: semilla, periodoContribuciones: "2026-12" };
/** El recibo de diciembre como lo arma la pantalla: lo cargado pasa primero por la revisión de entradas. */
function recibo(cambios = {}, periodo = "2026-12") {
  const revisado = normalizarEntradas(nuevo, { ...valoresIniciales(nuevo.inputs_requeridos), ...cambios }, periodo);
  expect(revisado.errores).toEqual({});
  return procesarRecibo(nuevo, escalas[periodo], revisado.valores, null, { ...opciones, periodo, periodoContribuciones: periodo });
}
const linea = (r, texto) => r.detalle.find((l) => l.concepto.startsWith(texto));
const conceptos = (r, tipo) => r.detalle.filter((l) => l.tipo === tipo).map((l) => l.concepto);

describe("el convenio de la carpeta es lo que el panel guarda", () => {
  it("abrirlo y guardarlo sin tocar nada lo deja igual", () => {
    expect(ordenado(formToConvenio(convenioToForm(nuevo), nuevo))).toEqual(ordenado(nuevo));
  });

  it("cargado como copia sobre el convenio publicado y guardado, queda este archivo", () => {
    const { original, form } = aplicarCopiaDeReglas(produccion, nuevo);
    expect(ordenado(formToConvenio(form, original))).toEqual(ordenado({ ...nuevo, ultimo_periodo: produccion.ultimo_periodo, ultimo_periodo_nombre: produccion.ultimo_periodo_nombre }));
  });

  it("del convenio publicado cambian sólo las reglas y las preguntas que nacen de ellas", () => {
    const { reglas_calculo: _r, inputs_requeridos: _i, ...deAhora } = nuevo;
    const { reglas_calculo: _r2, inputs_requeridos: _i2, ...deProduccion } = produccion;
    expect(ordenado({ ...deAhora, ultimo_periodo: 0, ultimo_periodo_nombre: 0 })).toEqual(ordenado({ ...deProduccion, ultimo_periodo: 0, ultimo_periodo_nombre: 0 }));
    for (const regla of ["antiguedad", "jornada", "retenciones_sindicales", "contribuciones_convenio", "art"]) {
      expect(ordenado(nuevo.reglas_calculo[regla]), regla).toEqual(ordenado(produccion.reglas_calculo[regla]));
    }
    // Las preguntas fijas (la categoría con sus 43 opciones, la jornada, la antigüedad, las horas extras, la afiliación) no se tocan.
    const fijas = (doc) => doc.inputs_requeridos.filter((i) => !i.origen);
    expect(fijas(nuevo)).toEqual(fijas(produccion));
  });

  it("las preguntas van en el orden en que se ven: las casillas de rama, y después el bloque", () => {
    expect(nuevo.inputs_requeridos.filter((i) => i.origen).map((i) => `${i.origen}:${i.id}${i.plegada ? " (plegada)" : ""}`)).toEqual([
      "adicional:combustibles", "adicional:materiales_peligrosos", "adicional:residuos", "adicional:caudales", "adicional:logistica_correo",
      "adicional:mudanzas", "adicional:mudanzas_reparto_frio",
      "por_unidad:larga_distancia", "por_unidad:dias_trabajados", "por_unidad:pernoctes", "por_unidad:km_recorridos", "por_unidad:dias_permanencia",
      "por_unidad:dias_control_descarga", "por_unidad:cruces_frontera", "por_unidad:viajes_automoviles",
      "por_unidad:viajes_asfalto (plegada)", "por_unidad:pozos (plegada)", "por_unidad:dias_servicio_eventual (plegada)", "por_unidad:bitrenes (plegada)",
    ]);
  });
});

describe("la carga del valor del ítem 5.1.15", () => {
  it("le suma el valor a las seis escalas publicadas y no toca nada más", () => {
    expect(plan.errores).toEqual([]);
    expect(plan.avisos).toEqual([]);
    expect(plan.escritos.map((e) => [e.ruta, e.mascara, e.campos.valores_del_periodo[CLAVE]])).toEqual([
      ["convenios/camioneros-cct-40-89/escalas/2026-07", ["valores_del_periodo"], 27589.05],
      ["convenios/camioneros-cct-40-89/escalas/2026-08", ["valores_del_periodo"], 28002.89],
      ["convenios/camioneros-cct-40-89/escalas/2026-09", ["valores_del_periodo"], 28506.94],
      ["convenios/camioneros-cct-40-89/escalas/2026-10", ["valores_del_periodo"], 29310.46],
      ["convenios/camioneros-cct-40-89/escalas/2026-11", ["valores_del_periodo"], 29808.74],
      ["convenios/camioneros-cct-40-89/escalas/2026-12", ["valores_del_periodo"], 30285.68],
    ]);
    for (const escrito of plan.escritos) {
      const periodo = escrito.ruta.split("/").pop();
      const { [CLAVE]: _nuevo, ...losDeAntes } = escrito.campos.valores_del_periodo;
      expect(losDeAntes).toEqual(sinElValor[periodo].valores_del_periodo);
    }
  });

  it("sube lo mismo que la comida, mes a mes", () => {
    for (let i = 1; i < MESES.length; i++) {
      const [antes, ahora] = [escalas[MESES[i - 1]].valores_del_periodo, escalas[MESES[i]].valores_del_periodo];
      expect(Math.abs(ahora[CLAVE] - antes[CLAVE] * (ahora.comida / antes.comida)), MESES[i]).toBeLessThan(0.011);
    }
  });

  it("con el valor, las seis escalas traen todo lo que las reglas nuevas necesitan", () => {
    expect(valoresQueNecesita(nuevo).map((v) => v.clave)).toContain(CLAVE);
    expect(categoriasQueNecesita(nuevo).map((c) => c.categoria)).toEqual(["Conductor de primera categoría"]);
    for (const periodo of MESES) {
      const e = escalas[periodo];
      const revision = revisarEscalaAntesDePublicar({ claves: Object.keys(e.categorias), sueldos: e.categorias, convenio: nuevo, valoresDelPeriodo: e.valores_del_periodo });
      expect(revision.errores, periodo).toEqual([]);
    }
    // Sin la carga, publicar un mes con las reglas nuevas frena y dice qué falta.
    const dic = sinElValor["2026-12"];
    expect(revisarEscalaAntesDePublicar({ claves: Object.keys(dic.categorias), sueldos: dic.categorias, convenio: nuevo, valoresDelPeriodo: dic.valores_del_periodo }).errores).toEqual([
      `Falta el valor del período "${CLAVE}", que usa el adicional "Viático por servicio eventual de larga distancia (ítem 5.1.15)". Sin él la calculadora de este mes no funciona.`,
    ]);
  });
});

describe("corta distancia", () => {
  it("sin tocar nada: la comida y el viático especial de 22 días, como hasta ahora", () => {
    const r = recibo();
    expect(conceptos(r, "no_remunerativo")).toEqual(["Comida (ítem 4.1.12) (22 días)", "Viático especial (ítem 4.1.13) (22 días)"]);
    expect(money(linea(r, "Comida").monto)).toBe(391715.06); // 22 × 17.805,23
    expect(money(linea(r, "Viático especial").monto)).toBe(196561.86); // 22 × 8.934,63
    expect(conceptos(r, "remunerativo")).toEqual(["Sueldo Básico"]);
    // Lo mismo que da hoy el convenio publicado.
    const hoy = procesarRecibo(produccion, sinElValor["2026-12"], valoresIniciales(produccion.inputs_requeridos), null, opciones);
    expect(r.totales).toEqual(hoy.totales);
  });

  it("la pernoctada se paga por noche, y sólo acá", () => {
    const r = recibo({ pernoctes: 3 });
    expect(linea(r, "Pernoctada").concepto).toBe("Pernoctada (ítem 4.1.14) (3 días)");
    expect(money(linea(r, "Pernoctada").monto)).toBe(62214.42); // 3 × 20.738,14
    expect(linea(recibo({ pernoctes: 3, larga_distancia: true }), "Pernoctada")).toBeUndefined();
  });

  it("lo de larga distancia no se paga aunque llegue cargado por un link", () => {
    const r = recibo({ km_recorridos: 8000, dias_permanencia: 2, dias_control_descarga: 3, cruces_frontera: 4, viajes_automoviles: 2 });
    expect(r.totales).toEqual(recibo().totales);
  });
});

describe("larga distancia", () => {
  const LD = { larga_distancia: true };

  it("cobra por kilómetro, sin comida ni viático especial, y el 10 % de profesionalidad", () => {
    const r = recibo({ ...LD, km_recorridos: 8000 });
    expect(conceptos(r, "remunerativo")).toEqual([
      "Sueldo Básico",
      "Adicional por profesionalidad, larga distancia (10%)",
      "Horas extraordinarias por km recorrido (ítem 4.2.3) (8000 km)",
    ]);
    expect(conceptos(r, "no_remunerativo")).toEqual(["Viático por km recorrido (ítem 4.2.4) (8000 km)"]);
    expect(money(linea(r, "Adicional por profesionalidad").monto)).toBe(116361.86); // 10 % de 1.163.618,64
    expect(money(linea(r, "Horas extraordinarias por km").monto)).toBe(744732); // 8000 × 93,0915
  });

  it("el control de descarga: un jornal del conductor de primera por día (ítem 4.2.6)", () => {
    const r = recibo({ ...LD, dias_control_descarga: 3 });
    const control = linea(r, "Control de descarga");
    expect(control.concepto).toBe("Control de descarga o reparto (ítem 4.2.6) (3 días)");
    expect(control.tipo).toBe("remunerativo");
    expect(money(control.detalle.valorUnitario)).toBe(48484.11);
    expect(money(control.monto)).toBe(145452.33);
  });

  it("el transporte de automóviles: un jornal del conductor de primera por viaje con carga (ítem 4.2.9)", () => {
    const r = recibo({ ...LD, viajes_automoviles: 2 });
    expect(linea(r, "Transporte de automóviles").concepto).toBe("Transporte de automóviles (ítem 4.2.9) (2 viajes)");
    expect(money(linea(r, "Transporte de automóviles").monto)).toBe(96968.22);
  });

  it("la permanencia fuera de residencia: por día, los viáticos del inciso a) y la remuneración del b)", () => {
    const r = recibo({ ...LD, dias_permanencia: 2 });
    const viaticos = linea(r, "Permanencia fuera de residencia, viáticos");
    const remuneracion = linea(r, "Permanencia fuera de residencia, remuneración");
    expect([viaticos.tipo, money(viaticos.monto)]).toEqual(["no_remunerativo", 125674.4]); // 2 × 62.837,20
    expect([remuneracion.tipo, money(remuneracion.monto)]).toEqual(["remunerativo", 65874.52]); // 2 × 32.937,26
    expect(viaticos.sinIncidencia).toBe(true);
  });

  it("el cruce de frontera: un viático por cada cruce (ítem 4.2.17)", () => {
    const r = recibo({ ...LD, cruces_frontera: 4 });
    expect(linea(r, "Cruce de frontera").concepto).toBe("Cruce de frontera (ítem 4.2.17) (4 veces)");
    expect([linea(r, "Cruce de frontera").tipo, money(linea(r, "Cruce de frontera").monto)]).toEqual(["no_remunerativo", 173094.32]); // 4 × 43.273,58
    expect(linea(recibo({ ...LD, cruces_frontera: 1 }), "Cruce de frontera").concepto).toBe("Cruce de frontera (ítem 4.2.17) (1 vez)");
  });

  it("los viáticos no pagan aportes ni cuentan para nada; lo remunerativo sí, y lleva antigüedad", () => {
    const base = recibo({ ...LD, antiguedad_años: 10 });
    const conViaticos = recibo({ ...LD, antiguedad_años: 10, cruces_frontera: 4 });
    expect(conViaticos.totales.bruto).toBe(base.totales.bruto);
    expect(conViaticos.totales.retenciones).toBe(base.totales.retenciones);
    expect(money(conViaticos.totales.neto - base.totales.neto)).toBe(173094.32);
    const conControl = recibo({ ...LD, antiguedad_años: 10, dias_control_descarga: 3 });
    // El jornal y su 10 % de antigüedad (ítem 6.1.5: sobre todo lo remunerativo).
    expect(money(conControl.totales.bruto - base.totales.bruto)).toBe(money(JORNAL * 3 * 1.1));
  });

  it("la comida y la pernoctada no se pagan aunque lleguen cargadas por un link", () => {
    const r = recibo({ ...LD, dias_trabajados: 22, pernoctes: 5 });
    expect(conceptos(r, "no_remunerativo")).toEqual([]);
  });
});

describe("otros conceptos", () => {
  it("el calentamiento de asfalto: un jornal del conductor de primera por viaje, sea cual sea la categoría (ítem 5.5.2)", () => {
    expect(money(linea(recibo({ viajes_asfalto: 1 }), "Calentamiento de asfalto").monto)).toBe(48484.11);
    const segunda = recibo({ categoria: "Conductor de segunda categoría", viajes_asfalto: 2 });
    expect(linea(segunda, "Calentamiento de asfalto").concepto).toBe("Calentamiento de asfalto (ítem 5.5.2) (2 viajes)");
    expect(money(linea(segunda, "Calentamiento de asfalto").monto)).toBe(96968.22);
    expect(linea(segunda, "Calentamiento de asfalto").detalle.jornalDe).toBe("Conductor de primera categoría");
  });

  it("la limpieza de pozos: dos jornales de su categoría por cada uno (ítem 6.2.1)", () => {
    const primera = recibo({ pozos: 1 });
    expect(linea(primera, "Limpieza de pozos").concepto).toBe("Limpieza de pozos, depósitos o tanques (ítem 6.2.1) (1 vez)");
    expect(money(linea(primera, "Limpieza de pozos").monto)).toBe(96968.22);
    const peon = recibo({ categoria: "Peón", pozos: 3 });
    expect(money(linea(peon, "Limpieza de pozos").monto)).toBe(money((diciembre.categorias["Peón"].basico / 24) * 2 * 3));
  });

  it("el viático por servicio eventual de larga distancia: por día de labor (ítem 5.1.15)", () => {
    const r = recibo({ dias_servicio_eventual: 5 });
    const viatico = linea(r, "Viático por servicio eventual");
    expect([viatico.tipo, money(viatico.monto)]).toEqual(["no_remunerativo", 151428.4]); // 5 × 30.285,68
    // No es de la casilla de larga distancia: es de caudales, que es corta.
    expect(linea(recibo({ dias_servicio_eventual: 5, larga_distancia: true }), "Viático por servicio eventual")).toBeDefined();
  });

  it("el adicional bitrenes: el importe del mes, con la casilla", () => {
    expect(linea(recibo(), "Adicional bitrenes")).toBeUndefined();
    const r = recibo({ bitrenes: true });
    expect([linea(r, "Adicional bitrenes").tipo, money(linea(r, "Adicional bitrenes").monto)]).toEqual(["remunerativo", 751930.36]);
    // Fijo por mes: se proporciona por la jornada, como el básico.
    expect(money(linea(recibo({ bitrenes: true, carga_horaria: 22 }), "Adicional bitrenes").monto)).toBe(375965.18);
  });
});

describe("los adicionales de rama", () => {
  it("expresos, mudanzas y encomiendas: 16 %, o 18 % para el reparto y las cámaras de frío, nunca los dos", () => {
    const con16 = recibo({ mudanzas: true });
    expect(money(linea(con16, "Adicional expresos, mudanzas y encomiendas (16%").monto)).toBe(186178.98);
    for (const tildadas of [{ mudanzas_reparto_frio: true }, { mudanzas: true, mudanzas_reparto_frio: true }]) {
      const con18 = recibo(tildadas);
      expect(conceptos(con18, "remunerativo")).toEqual(["Sueldo Básico", "Adicional expresos y mudanzas, reparto o cámaras de frío (18%, ítems 5.10.4 y 5.10.5)"]);
      expect(money(con18.detalle[1].monto)).toBe(209451.36);
    }
  });

  it("el 10 % de profesionalidad es para el chofer de larga distancia que no cobra un adicional de rama", () => {
    expect(linea(recibo(), "Adicional por profesionalidad")).toBeUndefined();
    expect(linea(recibo({ larga_distancia: true }), "Adicional por profesionalidad")).toBeDefined();
    for (const rama of ["caudales", "combustibles", "logistica_correo", "materiales_peligrosos", "mudanzas", "mudanzas_reparto_frio", "residuos"]) {
      expect(linea(recibo({ larga_distancia: true, [rama]: true }), "Adicional por profesionalidad"), rama).toBeUndefined();
    }
    // Cada casilla de rama del convenio está en esa lista: una nueva tiene que sumarse.
    const deRama = nuevo.inputs_requeridos.filter((i) => i.origen === "adicional").map((i) => i.id).sort();
    expect([...nuevo.reglas_calculo.adicionales_remunerativos.profesionalidad_larga_distancia.salvo_con].sort()).toEqual(deRama);
  });
});

describe("el bloque de la pantalla", () => {
  const ids = (preguntas) => preguntas.map((p) => p.id);

  it("en corta distancia: la comida y la pernoctada", () => {
    const bloque = bloqueDePorUnidad(nuevo, valoresIniciales(nuevo.inputs_requeridos));
    expect(ids(bloque.aLaVista)).toEqual(["larga_distancia", "dias_trabajados", "pernoctes"]);
    expect(ids(bloque.plegadas)).toEqual(["viajes_asfalto", "pozos", "dias_servicio_eventual", "bitrenes"]);
  });

  it("con larga distancia tildada: los kilómetros y lo del capítulo 4.2", () => {
    const bloque = bloqueDePorUnidad(nuevo, { ...valoresIniciales(nuevo.inputs_requeridos), larga_distancia: true });
    expect(ids(bloque.aLaVista)).toEqual(["larga_distancia", "km_recorridos", "dias_permanencia", "dias_control_descarga", "cruces_frontera", "viajes_automoviles"]);
    expect(ids(bloque.plegadas)).toEqual(["viajes_asfalto", "pozos", "dias_servicio_eventual", "bitrenes"]);
  });

  it("cada renglón tiene su nombre y su aclaración", () => {
    for (const pregunta of nuevo.inputs_requeridos.filter((i) => i.origen === "por_unidad")) {
      expect(pregunta.label, pregunta.id).not.toMatch(/[¿?]/);
      expect(String(pregunta.ayuda || "").trim(), pregunta.id).not.toBe("");
    }
  });

  it("el bloque va después de los datos del puesto y antes de las opciones", () => {
    const orden = ordenDePantalla(nuevo);
    expect(orden.indexOf("mudanzas_reparto_frio")).toBeLessThan(orden.indexOf("larga_distancia"));
    expect(orden.indexOf("bitrenes")).toBeLessThan(orden.indexOf("dias_vacaciones"));
    expect(orden.indexOf("viajes_automoviles")).toBeLessThan(orden.indexOf("viajes_asfalto"));
  });

  it("los topes: 31 días, 200 viajes, 200 veces", () => {
    const iniciales = { ...valoresIniciales(nuevo.inputs_requeridos), larga_distancia: true };
    const errores = (cambios) => normalizarEntradas(nuevo, { ...iniciales, ...cambios }, "2026-12").errores;
    expect(errores({ dias_permanencia: 32 })).toEqual({ dias_permanencia: "32 días en un mes no es posible (máximo 31)." });
    expect(errores({ dias_control_descarga: 31, dias_servicio_eventual: 31 })).toEqual({});
    expect(errores({ cruces_frontera: 201 })).toEqual({ cruces_frontera: "201 veces en un mes no es posible (máximo 200)." });
    expect(errores({ pozos: 201 })).toEqual({ pozos: "201 veces en un mes no es posible (máximo 200)." });
    expect(Object.keys(errores({ viajes_automoviles: 5000, viajes_asfalto: 5000 }))).toEqual(["viajes_automoviles", "viajes_asfalto"]);
  });
});

describe("no se rompe ni miente, en ninguno de los seis meses", () => {
  const todoCorta = { pernoctes: 4, viajes_asfalto: 2, pozos: 1, dias_servicio_eventual: 3, bitrenes: true, caudales: true, antiguedad_años: 12, horas_extras_50: 6, incluir_sac: true, dias_vacaciones: 7 };
  const todoLarga = { larga_distancia: true, km_recorridos: 9000, dias_permanencia: 3, dias_control_descarga: 4, cruces_frontera: 2, viajes_automoviles: 3, viajes_asfalto: 1, pozos: 2, bitrenes: true, antiguedad_años: 7, afiliado_sindicato: true };

  it.each(MESES)("%s: las líneas suman los totales y el neto cierra, con todo cargado", (periodo) => {
    for (const cambios of [{}, todoCorta, todoLarga, { ...todoLarga, carga_horaria: 22 }]) {
      const r = recibo(cambios, periodo);
      const suma = (tipo) => r.detalle.filter((l) => l.tipo === tipo).reduce((a, l) => a + l.monto, 0);
      for (const l of r.detalle) {
        expect(Number.isFinite(l.monto) && l.monto >= 0, l.concepto).toBe(true);
        expect(TIPOS_DE_LINEA).toContain(l.tipo);
      }
      expect(r.totales.bruto).toBeCloseTo(suma("remunerativo"), 6);
      expect(r.totales.noRemunerativo).toBeCloseTo(suma("no_remunerativo"), 6);
      expect(r.totales.retenciones).toBeCloseTo(suma("retencion"), 6);
      expect(r.totales.neto).toBeCloseTo(r.totales.bruto + r.totales.noRemunerativo - r.totales.retenciones, 6);
      expect(r.totales.neto).toBeGreaterThan(0);
    }
  });

  it("todas las categorías liquidan con todo cargado", () => {
    for (const categoria of nuevo.inputs_requeridos.find((i) => i.id === "categoria").opciones) {
      for (const cambios of [todoCorta, todoLarga]) {
        const r = recibo({ ...cambios, categoria });
        expect(Number.isFinite(r.totales.neto) && r.totales.neto > 0, categoria).toBe(true);
      }
    }
  });
});
