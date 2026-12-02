// test/motorLiquidacion.gananciasSac.test.js
// El SAC en Ganancias (RG 5531/2024), decidido con el dueño el 5/10/2026: la
// persona elige entre sumar 1/12 cada mes (por defecto) o el SAC entero cuando
// se cobra.
//
// Con 1/12, tildar el aguinaldo no puede mover el impuesto del mes. Lo movía:
// los descuentos del mes sin el aguinaldo se estimaban en proporción al bruto,
// y no dan así (la solidaria no alcanza al aguinaldo, el aguinaldo tiene su
// tope, lo no remunerativo paga lo suyo). Lo encontró la auditoría del
// 2/12/2026 y el dueño contestó "arreglalo": ahora se calculan de verdad.
// Y `metodo.llegaAGanancias` dice si el sueldo llega a pagar, para que la
// pantalla muestre sus opciones sólo entonces.

import { describe, it, expect } from "vitest";
import { procesarRecibo } from "../lib/motorLiquidacion.js";
import paramsGanancias from "../data/ganancias.seed.json";
import convenioComercio from "./fixtures/patron/comercio-cct-130-75.convenio.json";
import escalasComercio from "./fixtures/patron/comercio-cct-130-75.escalas.json";
import comercioVivo from "./fixtures/comercio-cct-130-75.convenio.json";
import escalasComercioVivo from "./fixtures/comercio-cct-130-75.escalas.json";
import camioneros from "./fixtures/camioneros-cct-40-89.convenio.json";
import escalasCamioneros from "./fixtures/camioneros-cct-40-89.escalas.json";
import gastronomicos from "./fixtures/gastronomicos-cct-389-04.convenio.json";
import escalasGastronomicos from "./fixtures/gastronomicos-cct-389-04.escalas.json";
import semilla from "../data/contribuciones.seed.json";
import { valoresIniciales } from "../lib/inputsIniciales.js";

const money = (n) => Math.round(n * 100) / 100;
const escala = escalasComercio["2026-07"];
// Con 250 horas extras el sueldo paga Ganancias con la plantilla de referencia.
const entradas = (o = {}) => ({
  categoria: "Vendedor B", carga_horaria: 48, antiguedad_años: 5,
  horas_extras_50: 250, horas_extras_100: 0, afiliado_sindicato: false, ...o,
});
const calcular = (o) => procesarRecibo(convenioComercio, escala, entradas(o), paramsGanancias);
const retencionesSinGanancias = (r) => r.totales.retenciones - (r.ganancias?.impuesto || 0);

describe("SAC en Ganancias", () => {
  it("por defecto suma 1/12 cada mes, al bruto y a los aportes", () => {
    const r = calcular();
    expect(r.ganancias.impuesto).toBeGreaterThan(0);
    expect(money(r.ganancias.gananciaNeta)).toBe(money(((r.totales.bruto - retencionesSinGanancias(r)) * 13) / 12));
    expect(r.metodo.gananciasSac).toBe("doceava");
  });

  it("con doceava, el mes que se cobra el SAC paga el mismo impuesto que sin cobrarlo", () => {
    const conSac = calcular({ incluir_sac: true }).ganancias;
    expect(conSac.impuesto).toBeCloseTo(calcular().ganancias.impuesto, 6);
    expect(conSac.gananciaNeta).toBeCloseTo(calcular().ganancias.gananciaNeta, 6);
  });

  it("al cobrarlo: sin SAC en el mes no suma nada", () => {
    const r = calcular({ ganancias_sac: "al_cobrar" });
    expect(money(r.ganancias.gananciaNeta)).toBe(money(r.totales.bruto - retencionesSinGanancias(r)));
    expect(r.ganancias.impuesto).toBeLessThan(calcular().ganancias.impuesto);
  });

  it("al cobrarlo: el mes del SAC lo suma entero", () => {
    const r = calcular({ ganancias_sac: "al_cobrar", incluir_sac: true });
    expect(money(r.ganancias.gananciaNeta)).toBe(money(r.totales.bruto - retencionesSinGanancias(r)));
    expect(r.ganancias.impuesto).toBeGreaterThan(calcular({ ganancias_sac: "al_cobrar" }).ganancias.impuesto);
  });
});

describe("con 1/12 por mes, tildar el aguinaldo no mueve el impuesto, en los tres convenios", () => {
  const conTodo = { tablaContribuciones: semilla, periodoContribuciones: "2026-07" };
  // Sueldos que llegan a pagar: con muchas horas extras, y en Camioneros además con km.
  const casos = [
    ["Comercio, con sus sumas no remunerativas y el SAC de esas sumas", comercioVivo, escalasComercioVivo["2026-09"], { categoria: "Vendedor B", antiguedad_años: 5, horas_extras_50: 250 }],
    ["Comercio afiliado, con feriados y vacaciones", comercioVivo, escalasComercioVivo["2026-09"], { categoria: "Vendedor B", antiguedad_años: 25, horas_extras_50: 200, horas_extras_100: 50, feriados_trabajados: 2, dias_vacaciones: 14, afiliado_sindicato: true }],
    ["Camioneros, con la solidaria sobre lo fijo, km y horas extras", camioneros, escalasCamioneros["2026-11"], { antiguedad_años: 25, combustibles: true, caudales: true, larga_distancia: true, km_recorridos: 12000, horas_extras_50: 100 }],
    ["Gastronómicos, con la solidaria sobre lo fijo", gastronomicos, escalasGastronomicos["2026-11"], { zona: "Escala A", categoria: "Nivel 7 (Jefe Brigada - Recepción)", antiguedad_años: 20, horas_extras_50: 150, horas_extras_100: 100 }],
  ];

  it.each(casos)("%s", (_, convenio, escala, entradasDelCaso) => {
    const armar = (o = {}) => procesarRecibo(convenio, escala, { ...valoresIniciales(convenio.inputs_requeridos), ...entradasDelCaso, ...o }, paramsGanancias, conTodo);
    const sin = armar();
    const con = armar({ incluir_sac: true });
    expect(sin.ganancias.impuesto).toBeGreaterThan(0);
    expect(con.totales.bruto).toBeGreaterThan(sin.totales.bruto);
    expect(con.ganancias.impuesto).toBeCloseTo(sin.ganancias.impuesto, 6);
    // Y lo que se le suma a cada cosa es una doceava parte de lo del mes sin el aguinaldo.
    expect(con.ganancias.gananciaNeta).toBeCloseTo(((sin.totales.bruto - retencionesSinGanancias(sin)) * 13) / 12, 6);
  });

  it("con el sueldo por encima de la base máxima, donde el aguinaldo tiene su propio tope, tampoco", () => {
    const escala = JSON.parse(JSON.stringify(escalasComercioVivo["2026-09"]));
    escala.categorias["Vendedor B"].basico = 6000000;
    const armar = (o = {}) => procesarRecibo(comercioVivo, escala, { ...valoresIniciales(comercioVivo.inputs_requeridos), categoria: "Vendedor B", ...o }, paramsGanancias, conTodo);
    expect(armar().metodo.topeArt9).not.toBeNull();
    expect(armar({ incluir_sac: true }).ganancias.impuesto).toBeCloseTo(armar().ganancias.impuesto, 6);
  });
});

describe("si el sueldo llega a pagar Ganancias (para mostrar o no sus opciones)", () => {
  const conTodo = { tablaContribuciones: semilla, periodoContribuciones: "2026-07" };
  const deComercio = (o = {}, tabla = paramsGanancias) =>
    procesarRecibo(comercioVivo, escalasComercioVivo["2026-09"], { ...valoresIniciales(comercioVivo.inputs_requeridos), categoria: "Vendedor B", antiguedad_años: 5, ...o }, tabla, conTodo);

  it("el caso de siempre no llega; con 250 horas extras, sí", () => {
    expect(deComercio().ganancias.impuesto).toBe(0);
    expect(deComercio().metodo.llegaAGanancias).toBe(false);
    expect(deComercio({ horas_extras_50: 250 }).metodo.llegaAGanancias).toBe(true);
  });

  it("se mira sin cónyuge ni hijos: si con ellos el impuesto queda en cero, igual llega (las opciones tienen que seguir a la vista)", () => {
    const conFamilia = deComercio({ horas_extras_50: 250, conyuge: true, hijos: 15 });
    expect(conFamilia.ganancias.impuesto).toBe(0);
    expect(conFamilia.metodo.llegaAGanancias).toBe(true);
  });

  it("se mira con las dos formas de tomar el aguinaldo: si llega sólo al cobrarlo entero, llega", () => {
    // Un sueldo que con 1/12 no paga y con el aguinaldo entero del mes sí.
    let encontrado = null;
    for (let horas = 0; horas <= 250 && !encontrado; horas += 5) {
      const doceava = deComercio({ horas_extras_50: horas, incluir_sac: true });
      const alCobrar = deComercio({ horas_extras_50: horas, incluir_sac: true, ganancias_sac: "al_cobrar" });
      if (doceava.ganancias.impuesto === 0 && alCobrar.ganancias.impuesto > 0) encontrado = { doceava, alCobrar };
    }
    expect(encontrado).not.toBeNull();
    expect(encontrado.doceava.metodo.llegaAGanancias).toBe(true);
    expect(encontrado.alCobrar.metodo.llegaAGanancias).toBe(true);
  });

  it("sin tabla de Ganancias no se sabe: null", () => {
    expect(deComercio({}, null).metodo.llegaAGanancias).toBeNull();
  });
});
