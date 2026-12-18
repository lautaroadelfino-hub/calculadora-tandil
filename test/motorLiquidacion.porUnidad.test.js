// test/motorLiquidacion.porUnidad.test.js
// Lo que Camioneros (CCT 40/89) obligó a agregar al modelo el 13/9/2026:
//  - adicionales POR UNIDAD: un importe que fija cada planilla (comida, viático
//    especial, pernoctada por día; kilómetros; sumas fijas por mes) multiplicado
//    por una cantidad que informa la persona;
//  - la antigüedad sobre TODOS los conceptos remunerativos (ítem 6.1.5), o sea
//    básico más adicionales, calculada después de ellos.
// Los números salen de la planilla 7/26 firmada por la Federación (julio 2026).

import { describe, it, expect } from "vitest";
import { procesarRecibo } from "../lib/motorLiquidacion.js";
import semilla from "../data/contribuciones.seed.json";

const money = (n) => Math.round(n * 100) / 100;
const linea = (r, texto) => r.detalle.find((l) => l.concepto.startsWith(texto));

const camioneros = {
  id: "camioneros-cct-40-89",
  nombre: "Camioneros",
  cct: "40/89",
  inputs_requeridos: [
    { id: "categoria", tipo: "select", label: "Categoría", default: "Conductor de primera categoría", opciones: ["Conductor de primera categoría", "Peón"] },
    { id: "carga_horaria", tipo: "number", label: "Horas semanales", default: 48 },
    { id: "antiguedad_años", tipo: "number", label: "Años de antigüedad", default: 0 },
    { id: "horas_extras_50", tipo: "number", label: "Horas extras al 50%", default: 0 },
    { id: "horas_extras_100", tipo: "number", label: "Horas extras al 100%", default: 0 },
    { id: "dias_trabajados", tipo: "number", label: "Días trabajados en el mes", default: 22, origen: "por_unidad" },
    { id: "km_recorridos", tipo: "number", label: "Kilómetros recorridos", default: 0, origen: "por_unidad" },
    { id: "pernoctes", tipo: "number", label: "Pernoctes fuera del domicilio", default: 0, origen: "por_unidad" },
    { id: "combustibles", tipo: "boolean", label: "¿Transporta combustibles líquidos?", default: false, origen: "adicional" },
  ],
  reglas_calculo: {
    antiguedad: { porcentaje_por_año: 0.01, aplica_sobre: "basico_mas_adicionales" },
    adicionales_remunerativos: {
      combustibles: { label: "Transporte de combustibles (15%)", porcentaje: 0.15, aplica_sobre: "basico", depende_de: "combustibles" },
    },
    adicionales_por_unidad: {
      comida: { label: "Comida (ítem 4.1.12)", valor: "comida", unidad: "dia", naturaleza: "no_remunerativo", con_incidencia: false, cantidad_de: "dias_trabajados" },
      viatico_especial: { label: "Viático especial (ítem 4.1.13)", valor: "viatico_especial", unidad: "dia", naturaleza: "no_remunerativo", con_incidencia: false, cantidad_de: "dias_trabajados" },
      pernoctada: { label: "Pernoctada (ítem 4.1.14)", valor: "pernoctada", unidad: "dia", naturaleza: "no_remunerativo", con_incidencia: false, cantidad_de: "pernoctes" },
      km: { label: "Horas extraordinarias por km recorrido (ítem 4.2.3)", valor: "km_hora_extra", unidad: "km", naturaleza: "remunerativo", cantidad_de: "km_recorridos" },
      km_viatico: { label: "Viático por km (ítem 4.2.4)", valor: "km_viatico", unidad: "km", naturaleza: "no_remunerativo", con_incidencia: false, cantidad_de: "km_recorridos" },
    },
    retenciones_sindicales: {},
  },
};

// Planilla 7/26: julio 2026, zona general.
const escalaJulio = {
  mes_vigencia: "Julio 2026",
  categorias: {
    "Conductor de primera categoría": { basico: 1060010.29, no_remunerativo: 0 },
    "Peón": { basico: 968120.14, no_remunerativo: 0 },
  },
  valores_del_periodo: { comida: 16219.85, viatico_especial: 8139.09, pernoctada: 18891.63, km_hora_extra: 84.80265, km_viatico: 84.80265 },
};

const entradas = (o = {}) => ({
  categoria: "Conductor de primera categoría", carga_horaria: 48, antiguedad_años: 0,
  horas_extras_50: 0, horas_extras_100: 0, dias_trabajados: 22, km_recorridos: 0, pernoctes: 0, combustibles: false, ...o,
});
const opciones = { periodo: "2026-07", tablaContribuciones: semilla, periodoContribuciones: "2026-07" };

describe("adicionales por unidad: la comida y el viático por día", () => {
  const r = procesarRecibo(camioneros, escalaJulio, entradas(), null, opciones);

  it("comida × 22 días = $356.836,70, no remunerativa y sin incidencia", () => {
    const comida = linea(r, "Comida");
    expect(comida.concepto).toBe("Comida (ítem 4.1.12) (22 días)");
    expect(comida.tipo).toBe("no_remunerativo");
    expect(money(comida.monto)).toBe(356836.7);
    expect(comida.sinIncidencia).toBe(true);
    expect(money(linea(r, "Viático especial").monto)).toBe(money(8139.09 * 22));
  });

  it("la pernoctada no aparece si los pernoctes son cero", () => {
    expect(linea(r, "Pernoctada")).toBeUndefined();
    const conPernoctes = procesarRecibo(camioneros, escalaJulio, entradas({ pernoctes: 3 }), null, opciones);
    expect(linea(conPernoctes, "Pernoctada").concepto).toBe("Pernoctada (ítem 4.1.14) (3 días)");
    expect(money(linea(conPernoctes, "Pernoctada").monto)).toBe(money(18891.63 * 3));
  });

  it("los viáticos van al neto y a ninguna base: ni obra social, ni contribuciones", () => {
    const sinDias = procesarRecibo(camioneros, escalaJulio, entradas({ dias_trabajados: 0 }), null, opciones);
    const viaticos = money(linea(r, "Comida").monto + linea(r, "Viático especial").monto);
    expect(money(r.totales.neto - sinDias.totales.neto)).toBe(viaticos);
    expect(r.totales.bruto).toBe(sinDias.totales.bruto);
    expect(r.totales.retenciones).toBe(sinDias.totales.retenciones);
    expect(r.totales.contribuciones).toBe(sinDias.totales.contribuciones);
    expect(money(r.totales.costoEmpleador - sinDias.totales.costoEmpleador)).toBe(viaticos);
    expect(money(r.metodo.noRemunerativoSinIncidencia)).toBe(viaticos);
  });

  it("no se prorratean por la jornada: son por día efectivo", () => {
    const media = procesarRecibo(camioneros, escalaJulio, entradas({ carga_horaria: 24 }), null, opciones);
    expect(linea(media, "Comida").monto).toBe(linea(r, "Comida").monto);
    expect(money(linea(media, "Sueldo Básico").monto)).toBe(money(1060010.29 / 2));
  });

  it("el neto cierra y toda línea tiene un tipo conocido", () => {
    expect(r.totales.neto).toBeCloseTo(r.totales.bruto + r.totales.noRemunerativo - r.totales.retenciones, 6);
    for (const l of r.detalle) expect(["remunerativo", "no_remunerativo", "retencion", "contribucion"]).toContain(l.tipo);
  });
});

describe("adicionales por unidad: los kilómetros", () => {
  const r = procesarRecibo(camioneros, escalaJulio, entradas({ km_recorridos: 1000 }), null, opciones);

  it("las horas extraordinarias por km son remunerativas: suben el bruto y pagan aportes", () => {
    const km = linea(r, "Horas extraordinarias por km");
    expect(km.tipo).toBe("remunerativo");
    expect(km.concepto).toBe("Horas extraordinarias por km recorrido (ítem 4.2.3) (1000 km)");
    expect(money(km.monto)).toBe(84802.65);
    const sinKm = procesarRecibo(camioneros, escalaJulio, entradas(), null, opciones);
    expect(money(r.totales.bruto - sinKm.totales.bruto)).toBe(84802.65);
    expect(money(linea(r, "Jubilación").monto - linea(sinKm, "Jubilación").monto)).toBe(money(84802.65 * 0.11));
    expect(r.totales.contribuciones).toBeGreaterThan(sinKm.totales.contribuciones);
  });

  it("el viático por km es no remunerativo y no paga nada", () => {
    const v = linea(r, "Viático por km");
    expect(v.tipo).toBe("no_remunerativo");
    expect(v.sinIncidencia).toBe(true);
    expect(money(v.monto)).toBe(84802.65);
  });
});

describe("la antigüedad sobre básico más adicionales (ítem 6.1.5)", () => {
  it("con 10 años y combustibles: 10% de (básico + 15% del básico + km)", () => {
    const r = procesarRecibo(camioneros, escalaJulio, entradas({ antiguedad_años: 10, combustibles: true, km_recorridos: 500 }), null, opciones);
    const basico = 1060010.29;
    const combustibles = basico * 0.15;
    const km = 84.80265 * 500;
    expect(money(linea(r, "Antigüedad").monto)).toBe(money((basico + combustibles + km) * 0.10));
    expect(r.metodo.antiguedadSobre).toBe("basico_mas_adicionales");
    // Y va justo después del básico, aunque se calcule al final.
    expect(r.detalle[0].concepto).toBe("Sueldo Básico");
    expect(r.detalle[1].concepto).toBe("Antigüedad");
  });

  it("sin adicionales da lo mismo que sobre el básico", () => {
    const r = procesarRecibo(camioneros, escalaJulio, entradas({ antiguedad_años: 5 }), null, opciones);
    expect(money(linea(r, "Antigüedad").monto)).toBe(money(1060010.29 * 0.05));
  });

  it("la de siempre sigue igual: Comercio calcula sobre el básico y `metodo` lo dice", () => {
    const sobreBasico = { ...camioneros, reglas_calculo: { ...camioneros.reglas_calculo, antiguedad: { porcentaje_por_año: 0.01 } } };
    const r = procesarRecibo(sobreBasico, escalaJulio, entradas({ antiguedad_años: 10, combustibles: true }), null, opciones);
    expect(money(linea(r, "Antigüedad").monto)).toBe(money(1060010.29 * 0.10));
    expect(r.metodo.antiguedadSobre).toBe("basico");
  });

  it("un adicional sobre básico + antigüedad, con la antigüedad sobre los adicionales, es circular y frena", () => {
    const circular = JSON.parse(JSON.stringify(camioneros));
    circular.reglas_calculo.adicionales_remunerativos.combustibles.aplica_sobre = "basico_mas_antiguedad";
    expect(() => procesarRecibo(circular, escalaJulio, entradas({ antiguedad_años: 1, combustibles: true }))).toThrow(/circular/);
  });

  it("una base de antigüedad que el motor no conoce frena", () => {
    const rota = JSON.parse(JSON.stringify(camioneros));
    rota.reglas_calculo.antiguedad.aplica_sobre = "todo";
    expect(() => procesarRecibo(rota, escalaJulio, entradas({ antiguedad_años: 1 }))).toThrow(/"todo", que el motor no conoce/);
  });
});

describe("lo variable y su antigüedad, y el importe fijo por mes (decidido con el dueño el 15/10/2026)", () => {
  const conSolidaria = JSON.parse(JSON.stringify(camioneros));
  conSolidaria.reglas_calculo.retenciones_sindicales = {
    solidaria: { label: "Solidaria (2%)", porcentaje: 0.02, base: "remunerativo_habitual" },
  };
  const basico = 1060010.29;
  const km = 84.80265 * 500;

  it("en jornada parcial, la antigüedad sobre los km no se lleva a jornada completa en la obra social", () => {
    const r = procesarRecibo(conSolidaria, escalaJulio, entradas({ carga_horaria: 24, antiguedad_años: 10, km_recorridos: 500 }), null, opciones);
    const habitual = (basico / 2) * 1.1; // básico de 24 hs + 10% del básico
    const remunerativo = habitual + km * 1.1; // más los km y su antigüedad, como se cobraron
    expect(money(r.metodo.antiguedadSobreVariables)).toBe(money(km * 0.1));
    // La obra social va sobre lo cobrado más lo que le falta a lo fijo para las 48 hs.
    expect(money(linea(r, "Obra Social (3%)").detalle.base)).toBe(money(remunerativo + habitual));
    expect(money(linea(r, "Solidaria").monto)).toBe(money(habitual * 0.02));
  });

  it("un importe fijo por mes va como el presentismo: se proporciona y es remuneración habitual", () => {
    const conPremio = JSON.parse(JSON.stringify(conSolidaria));
    conPremio.reglas_calculo.adicionales_por_unidad.premio = { label: "Premio asistencia", valor: "premio_asistencia", unidad: "mes", naturaleza: "remunerativo" };
    const escala = { ...escalaJulio, valores_del_periodo: { ...escalaJulio.valores_del_periodo, premio_asistencia: 60000 } };
    const r = procesarRecibo(conPremio, escala, entradas({ carga_horaria: 24, antiguedad_años: 10, incluir_sac: true, dias_vacaciones: 14, horas_extras_50: 4 }), null, opciones);
    const premio = linea(r, "Premio asistencia");
    expect(money(premio.monto)).toBe(30000); // 60.000 × 24/48
    expect(premio.detalle).toMatchObject({ tipo: "escala", base: 60000, factor: 0.5 });
    // La antigüedad (6.1.5) también va sobre el premio, y esa parte es habitual.
    expect(r.metodo.antiguedadSobreVariables).toBe(0);
    const habitual = (basico / 2 + 30000) * 1.1;
    expect(money(linea(r, "Solidaria").monto)).toBe(money(habitual * 0.02));
    expect(money(r.metodo.valorHora)).toBe(money(habitual / 100)); // 200 hs × 24/48
    // Y la plata, no sólo las bases que el recibo declara: la auditoría del
    // 15/10/2026 sacó el premio del SAC, del plus y de la obra social sin que
    // fallara ningún test.
    const horasExtras = (habitual / 100) * 1.5 * 4;
    const plus = (habitual / 150) * 14;
    const extrasEnVacaciones = (horasExtras / 25) * 14;
    expect(money(linea(r, "Horas Extras 50%").monto)).toBe(money(horasExtras));
    expect(money(linea(r, "Plus vacacional").monto)).toBe(money(plus));
    expect(money(linea(r, "Horas extras en vacaciones").monto)).toBe(money(extrasEnVacaciones));
    // El aguinaldo (2/12/2026) es la mitad de todo lo remunerativo del mes: lo
    // fijo, con el premio y su antigüedad, más las horas extras y las vacaciones.
    const paraElSac = habitual + horasExtras + plus + extrasEnVacaciones;
    expect(money(linea(r, "SAC").detalle.base)).toBe(money(paraElSac));
    expect(money(linea(r, "SAC").monto)).toBe(money(paraElSac / 2));
    // La obra social: lo cobrado más lo que le falta a lo fijo para las 48 hs.
    expect(money(linea(r, "Obra Social (3%)").detalle.base)).toBe(money(r.totales.bruto + habitual));
    // El premio entra al bruto y paga aportes: el número, clavado.
    expect(money(r.totales.bruto)).toBe(money(paraElSac * 1.5));
    expect(money(r.totales.bruto)).toBe(1096736.48);
    expect(money(linea(r, "Jubilación").detalle.base)).toBe(1096736.48);
  });

  it("con la antigüedad sobre el básico (Comercio, Gastronómicos): se proporciona, es habitual y no genera antigüedad ni presentismo", () => {
    const comoComercio = JSON.parse(JSON.stringify(conSolidaria));
    comoComercio.reglas_calculo.antiguedad = { porcentaje_por_año: 0.01 };
    comoComercio.reglas_calculo.presentismo = { porcentaje: 0.08333, aplica_sobre: "basico_mas_antiguedad" };
    const mismasEntradas = entradas({ carga_horaria: 24, antiguedad_años: 10, incluir_sac: true, horas_extras_50: 4 });
    const sinPremio = procesarRecibo(comoComercio, escalaJulio, mismasEntradas, null, opciones);
    comoComercio.reglas_calculo.adicionales_por_unidad.premio = { label: "Premio asistencia", valor: "premio_asistencia", unidad: "mes", naturaleza: "remunerativo" };
    const escala = { ...escalaJulio, valores_del_periodo: { ...escalaJulio.valores_del_periodo, premio_asistencia: 60000 } };
    const r = procesarRecibo(comoComercio, escala, mismasEntradas, null, opciones);
    expect(money(linea(r, "Premio asistencia").monto)).toBe(30000);
    expect(linea(r, "Premio asistencia").detalle).toMatchObject({ tipo: "escala", base: 60000, factor: 0.5 });
    // Ni la antigüedad ni el presentismo lo miran: van sobre el básico (y la antigüedad).
    expect(linea(r, "Antigüedad").monto).toBe(linea(sinPremio, "Antigüedad").monto);
    expect(money(linea(r, "Antigüedad").monto)).toBe(money((basico / 2) * 0.1));
    expect(linea(r, "Presentismo").monto).toBe(linea(sinPremio, "Presentismo").monto);
    // Pero sí es habitual: la solidaria y el valor hora suben justo $30.000 de base.
    const habitual = linea(sinPremio, "Solidaria").detalle.base + 30000;
    expect(money(linea(r, "Solidaria").detalle.base)).toBe(money(habitual));
    expect(money(linea(r, "Solidaria").monto)).toBe(money(habitual * 0.02));
    expect(money(r.metodo.valorHora)).toBe(money(habitual / 100));
    // Y el aguinaldo (2/12/2026: la mitad de todo lo remunerativo del mes) lo
    // cuenta, con las horas extras que salen de él: 4 hs al 50% son el 6% de lo fijo.
    expect(money(linea(r, "SAC").detalle.base)).toBe(money(habitual * 1.06));
    expect(money(linea(r, "SAC").monto)).toBe(money((habitual * 1.06) / 2));
  });

  it("premio por mes y kilómetros a la vez: la antigüedad se parte en la del fijo (habitual) y la de los km (variable)", () => {
    const conPremio = JSON.parse(JSON.stringify(conSolidaria));
    conPremio.reglas_calculo.adicionales_por_unidad.premio = { label: "Premio asistencia", valor: "premio_asistencia", unidad: "mes", naturaleza: "remunerativo" };
    const escala = { ...escalaJulio, valores_del_periodo: { ...escalaJulio.valores_del_periodo, premio_asistencia: 60000 } };
    const r = procesarRecibo(conPremio, escala, entradas({ carga_horaria: 24, antiguedad_años: 10, km_recorridos: 500, incluir_sac: true, horas_extras_50: 4 }), null, opciones);
    const habitual = (basico / 2 + 30000) * 1.1;
    expect(money(linea(r, "Antigüedad").monto)).toBe(money((basico / 2 + 30000 + km) * 0.1));
    expect(money(r.metodo.antiguedadSobreVariables)).toBe(money(km * 0.1));
    // El aguinaldo cuenta lo fijo y las horas extras (el 6% de lo fijo); los km y su antigüedad siguen afuera.
    expect(money(linea(r, "SAC").detalle.base)).toBe(money(habitual * 1.06));
    expect(linea(r, "SAC").detalle.baseLabel).toBe("todo lo remunerativo del mes, sin lo que se paga por km, día o viaje");
    expect(money(linea(r, "Solidaria").monto)).toBe(money(habitual * 0.02));
    expect(money(r.metodo.valorHora)).toBe(money(habitual / 100));
    // La obra social lleva a 48 hs sólo lo fijo (básico, premio y su antigüedad); los km y su antigüedad van como se cobraron.
    expect(money(linea(r, "Obra Social (3%)").detalle.base)).toBe(money(r.totales.bruto + habitual));
  });

  it("el no remunerativo por mes sigue como estaba: entero, sin proporcionar (eso no se decidió)", () => {
    const conSuma = JSON.parse(JSON.stringify(camioneros));
    conSuma.reglas_calculo.adicionales_por_unidad.suma = { label: "Suma fija no remunerativa", valor: "suma_fija", unidad: "mes", naturaleza: "no_remunerativo", con_incidencia: true };
    const escala = { ...escalaJulio, valores_del_periodo: { ...escalaJulio.valores_del_periodo, suma_fija: 20000 } };
    const r = procesarRecibo(conSuma, escala, entradas({ carga_horaria: 24 }), null, opciones);
    expect(money(linea(r, "Suma fija no remunerativa").monto)).toBe(20000);
  });
});

describe("lo que frena en vez de adivinar", () => {
  it("si la escala no trae el importe del período", () => {
    const sinComida = { ...escalaJulio, valores_del_periodo: { viatico_especial: 8139.09, pernoctada: 1, km_hora_extra: 1, km_viatico: 1 } };
    expect(() => procesarRecibo(camioneros, sinComida, entradas())).toThrow(/usa el valor "comida" y la escala de este período no lo trae/);
  });

  it("si la unidad o la naturaleza no se conocen", () => {
    const rota = JSON.parse(JSON.stringify(camioneros));
    rota.reglas_calculo.adicionales_por_unidad.comida.unidad = "hora";
    expect(() => procesarRecibo(rota, escalaJulio, entradas())).toThrow(/"hora", que el motor no conoce/);
    const rota2 = JSON.parse(JSON.stringify(camioneros));
    rota2.reglas_calculo.adicionales_por_unidad.comida.naturaleza = "mixto";
    expect(() => procesarRecibo(rota2, escalaJulio, entradas())).toThrow(/"mixto", que el motor no conoce/);
  });

  it("si la cantidad sale de una pregunta que el convenio no hace", () => {
    const rota = JSON.parse(JSON.stringify(camioneros));
    rota.reglas_calculo.adicionales_por_unidad.comida.cantidad_de = "jornadas";
    expect(() => procesarRecibo(rota, escalaJulio, entradas())).toThrow(/"jornadas", que este convenio no le hace al usuario/);
  });

  it("un importe fijo por mes no necesita cantidad", () => {
    const conBitrenes = JSON.parse(JSON.stringify(camioneros));
    conBitrenes.reglas_calculo.adicionales_por_unidad.bitrenes = { label: "Adicional bitrenes", valor: "bitrenes", unidad: "mes", naturaleza: "remunerativo" };
    const escala = { ...escalaJulio, valores_del_periodo: { ...escalaJulio.valores_del_periodo, bitrenes: 684978.64 } };
    const r = procesarRecibo(conBitrenes, escala, entradas());
    expect(linea(r, "Adicional bitrenes").concepto).toBe("Adicional bitrenes");
    expect(money(linea(r, "Adicional bitrenes").monto)).toBe(684978.64);
    expect(linea(r, "Adicional bitrenes").tipo).toBe("remunerativo");
  });
});

// Lo que se sumó el 18/12/2026 para que Camioneros pueda cargar el resto de
// lo que paga el convenio: lo que se paga en JORNALES (el control de descarga
// del 4.2.6, los viajes del 4.2.9 y del 5.5.2, los pozos del 6.2.1), lo que
// se paga POR VEZ (el cruce de frontera) y los adicionales que no van si la
// persona cobra otro (`salvo_con`).
describe("lo que se paga en jornales (18/12/2026)", () => {
  const conJornales = JSON.parse(JSON.stringify(camioneros));
  conJornales.reglas_calculo.jornada = { horas_semanales_completas: 48, divisor_horas_mensuales: 200, divisor_dias_mensuales: 24 };
  conJornales.inputs_requeridos.push(
    { id: "dias_control_descarga", tipo: "number", label: "Control de descarga o reparto", default: 0, origen: "por_unidad" },
    { id: "pozos", tipo: "number", label: "Limpieza de pozos, depósitos o tanques", default: 0, origen: "por_unidad" },
  );
  conJornales.reglas_calculo.adicionales_por_unidad.control_descarga = {
    label: "Control de descarga (ítem 4.2.6)", jornales: 1, unidad: "dia", naturaleza: "remunerativo", cantidad_de: "dias_control_descarga",
  };
  conJornales.reglas_calculo.adicionales_por_unidad.pozos = {
    label: "Limpieza de pozos (ítem 6.2.1)", jornales: 2, unidad: "vez", naturaleza: "remunerativo", cantidad_de: "pozos",
  };
  const jornal = 1060010.29 / 24; // la planilla 244 lo imprime: $ 44.167,10

  it("el control de descarga: un jornal por día, el básico de la categoría dividido 24", () => {
    const r = procesarRecibo(conJornales, escalaJulio, entradas({ dias_control_descarga: 3 }), null, opciones);
    const control = linea(r, "Control de descarga");
    expect(control.concepto).toBe("Control de descarga (ítem 4.2.6) (3 días)");
    expect(control.tipo).toBe("remunerativo");
    expect(money(control.detalle.valorUnitario)).toBe(44167.1);
    expect(money(control.monto)).toBe(132501.29);
    expect(control.detalle).toMatchObject({ tipo: "por_unidad", cantidad: 3, unidad: "dia", jornales: 1, baseJornal: 1060010.29, divisor: 24 });
    // Paga aportes, como los kilómetros.
    const sin = procesarRecibo(conJornales, escalaJulio, entradas(), null, opciones);
    expect(money(r.totales.bruto - sin.totales.bruto)).toBe(132501.29);
    expect(money(linea(r, "Jubilación").monto - linea(sin, "Jubilación").monto)).toBe(money(jornal * 3 * 0.11));
  });

  it("no pide ningún valor de la planilla: sale del básico", () => {
    const sinValores = { ...escalaJulio, valores_del_periodo: {} };
    const r = procesarRecibo(conJornales, sinValores, entradas({ dias_trabajados: 0, dias_control_descarga: 1 }), null, opciones);
    expect(money(linea(r, "Control de descarga").monto)).toBe(44167.1);
  });

  it("dos jornales por cada pozo, y la unidad es la vez", () => {
    const uno = procesarRecibo(conJornales, escalaJulio, entradas({ pozos: 1 }), null, opciones);
    expect(linea(uno, "Limpieza de pozos").concepto).toBe("Limpieza de pozos (ítem 6.2.1) (1 vez)");
    expect(money(linea(uno, "Limpieza de pozos").monto)).toBe(money(jornal * 2));
    const tres = procesarRecibo(conJornales, escalaJulio, entradas({ pozos: 3 }), null, opciones);
    expect(linea(tres, "Limpieza de pozos").concepto).toBe("Limpieza de pozos (ítem 6.2.1) (3 veces)");
    expect(money(linea(tres, "Limpieza de pozos").monto)).toBe(money(jornal * 2 * 3));
    expect(linea(tres, "Limpieza de pozos").detalle).toMatchObject({ jornales: 2, cantidad: 3, unidad: "vez" });
  });

  it("es el jornal de su categoría: el peón cobra el suyo", () => {
    const r = procesarRecibo(conJornales, escalaJulio, entradas({ categoria: "Peón", dias_control_descarga: 2 }), null, opciones);
    expect(money(linea(r, "Control de descarga").monto)).toBe(money((968120.14 / 24) * 2));
  });

  // El transporte de automóviles paga "un jornal diario del Chofer de Primera
  // Categoría" (ítem 4.2.9), y la planilla imprime ese importe también para el
  // control de descarga y el calentamiento de asfalto.
  describe("con `jornal_de`, el jornal es el de la categoría que nombra la regla", () => {
    const dePrimera = JSON.parse(JSON.stringify(conJornales));
    dePrimera.reglas_calculo.adicionales_por_unidad.control_descarga.jornal_de = "Conductor de primera categoría";

    it("el peón cobra el jornal del conductor de primera, y el renglón dice de quién es", () => {
      const r = procesarRecibo(dePrimera, escalaJulio, entradas({ categoria: "Peón", dias_control_descarga: 2 }), null, opciones);
      const control = linea(r, "Control de descarga");
      expect(money(control.monto)).toBe(money(jornal * 2));
      expect(control.detalle).toMatchObject({ jornales: 1, baseJornal: 1060010.29, divisor: 24, jornalDe: "Conductor de primera categoría" });
      // Los pozos siguen con el jornal de su categoría.
      const pozos = procesarRecibo(dePrimera, escalaJulio, entradas({ categoria: "Peón", pozos: 1 }), null, opciones);
      expect(money(linea(pozos, "Limpieza de pozos").monto)).toBe(money((968120.14 / 24) * 2));
      expect(linea(pozos, "Limpieza de pozos").detalle.jornalDe).toBeUndefined();
    });

    it("para el conductor de primera es su propio jornal: no hace falta decir de quién", () => {
      const r = procesarRecibo(dePrimera, escalaJulio, entradas({ dias_control_descarga: 3 }), null, opciones);
      expect(money(linea(r, "Control de descarga").monto)).toBe(132501.29);
      expect(linea(r, "Control de descarga").detalle.jornalDe).toBeUndefined();
    });

    it("en un convenio con zonas, es el de esa categoría en la zona de la persona", () => {
      const conZonas = JSON.parse(JSON.stringify(dePrimera));
      conZonas.inputs_requeridos.push({ id: "zona", tipo: "select", label: "Zona", default: "General", opciones: ["General", "Sur"] });
      const escala = {
        ...escalaJulio,
        categorias: {
          "General|Conductor de primera categoría": { basico: 1060010.29 }, "General|Peón": { basico: 968120.14 },
          "Sur|Conductor de primera categoría": { basico: 1272012.35 }, "Sur|Peón": { basico: 1161744.17 },
        },
      };
      const r = procesarRecibo(conZonas, escala, entradas({ categoria: "Peón", zona: "Sur", dias_control_descarga: 1 }), null, opciones);
      expect(money(linea(r, "Control de descarga").monto)).toBe(money(1272012.35 / 24));
    });

    it("si la escala del mes no trae esa categoría, frena a quien carga el concepto y a nadie más", () => {
      const sinPrimera = { ...escalaJulio, categorias: { "Peón": escalaJulio.categorias["Peón"] } };
      expect(() => procesarRecibo(dePrimera, sinPrimera, entradas({ categoria: "Peón", dias_control_descarga: 1 }), null, opciones))
        .toThrow('se paga con el jornal de "Conductor de primera categoría", y la escala de este período no trae el básico de esa categoría');
      expect(() => procesarRecibo(dePrimera, sinPrimera, entradas({ categoria: "Peón" }), null, opciones)).not.toThrow();
    });

    it("sin jornales, nombrar una categoría es un error de carga y frena", () => {
      const rota = JSON.parse(JSON.stringify(dePrimera));
      rota.reglas_calculo.adicionales_por_unidad.comida.jornal_de = "Conductor de primera categoría";
      expect(() => procesarRecibo(rota, escalaJulio, entradas())).toThrow(/dice de qué categoría es el jornal .* y no cuántos jornales paga/);
    });
  });

  it("va sobre el básico de la escala: ni los adicionales, ni la antigüedad, ni la jornada lo cambian", () => {
    const r = procesarRecibo(conJornales, escalaJulio, entradas({ dias_control_descarga: 3, combustibles: true, antiguedad_años: 10, carga_horaria: 24 }), null, opciones);
    expect(money(linea(r, "Control de descarga").monto)).toBe(132501.29);
  });

  it("es remunerativo: la antigüedad del 6.1.5 también va sobre los jornales, como parte variable", () => {
    const r = procesarRecibo(conJornales, escalaJulio, entradas({ dias_control_descarga: 3, antiguedad_años: 10 }), null, opciones);
    expect(money(linea(r, "Antigüedad").monto)).toBe(money((1060010.29 + jornal * 3) * 0.1));
    expect(money(r.metodo.antiguedadSobreVariables)).toBe(money(jornal * 3 * 0.1));
  });

  it("sin el divisor del convenio, el de ley: 25", () => {
    const sinDivisor = JSON.parse(JSON.stringify(conJornales));
    delete sinDivisor.reglas_calculo.jornada;
    const r = procesarRecibo(sinDivisor, escalaJulio, entradas({ dias_control_descarga: 1 }), null, opciones);
    expect(money(linea(r, "Control de descarga").monto)).toBe(money(1060010.29 / 25));
    expect(linea(r, "Control de descarga").detalle.divisor).toBe(25);
  });

  it("jornales fijos por mes: se proporcionan por la jornada y son remuneración habitual", () => {
    const conFijos = JSON.parse(JSON.stringify(conJornales));
    conFijos.reglas_calculo.adicionales_por_unidad.siete = { label: "Siete jornales mensuales", jornales: 7, unidad: "mes", naturaleza: "remunerativo" };
    const r = procesarRecibo(conFijos, escalaJulio, entradas({ carga_horaria: 24 }), null, opciones);
    expect(money(linea(r, "Siete jornales").monto)).toBe(money((jornal * 7) / 2));
    expect(linea(r, "Siete jornales").concepto).toBe("Siete jornales mensuales");
    expect(r.metodo.antiguedadSobreVariables).toBe(0);
  });

  it("frena si los jornales no son una cantidad o el divisor de días es cero", () => {
    for (const mal of [0, -1, "dos"]) {
      const rota = JSON.parse(JSON.stringify(conJornales));
      rota.reglas_calculo.adicionales_por_unidad.control_descarga.jornales = mal;
      expect(() => procesarRecibo(rota, escalaJulio, entradas())).toThrow(/jornales, que no es una cantidad/);
    }
    const sinDias = JSON.parse(JSON.stringify(conJornales));
    sinDias.reglas_calculo.jornada.divisor_dias_mensuales = 0;
    expect(() => procesarRecibo(sinDias, escalaJulio, entradas())).toThrow(/se paga en jornales y el convenio tiene cargado un divisor de días de cero/);
  });
});

describe("sin cantidad no se pide el importe (18/12/2026)", () => {
  const sinPernoctada = { ...escalaJulio, valores_del_periodo: { comida: 16219.85, viatico_especial: 8139.09, km_hora_extra: 84.80265, km_viatico: 84.80265 } };

  it("un mes que no trae un valor liquida igual para quien no lo carga", () => {
    const r = procesarRecibo(camioneros, sinPernoctada, entradas(), null, opciones);
    expect(linea(r, "Pernoctada")).toBeUndefined();
    expect(money(linea(r, "Comida").monto)).toBe(356836.7);
  });

  it("y frena para quien sí: no hay importe que inventar", () => {
    expect(() => procesarRecibo(camioneros, sinPernoctada, entradas({ pernoctes: 2 }), null, opciones))
      .toThrow(/usa el valor "pernoctada" y la escala de este período no lo trae/);
  });

  it("lo fijo por mes va siempre, así que frena siempre", () => {
    const conPremio = JSON.parse(JSON.stringify(camioneros));
    conPremio.reglas_calculo.adicionales_por_unidad.premio = { label: "Premio asistencia", valor: "premio_asistencia", unidad: "mes", naturaleza: "remunerativo" };
    expect(() => procesarRecibo(conPremio, escalaJulio, entradas(), null, opciones)).toThrow(/usa el valor "premio_asistencia"/);
  });

  it("una regla mal armada frena aunque la cantidad sea cero", () => {
    const rota = JSON.parse(JSON.stringify(camioneros));
    rota.reglas_calculo.adicionales_por_unidad.pernoctada.unidad = "noche";
    expect(() => procesarRecibo(rota, escalaJulio, entradas())).toThrow(/"noche", que el motor no conoce/);
  });
});

describe("lo que se paga por vez (18/12/2026)", () => {
  const conCruces = JSON.parse(JSON.stringify(camioneros));
  conCruces.inputs_requeridos.push({ id: "cruces_frontera", tipo: "number", label: "Cruce de frontera", default: 0, origen: "por_unidad" });
  conCruces.reglas_calculo.adicionales_por_unidad.cruce = {
    label: "Cruce de frontera (ítem 4.2.17)", valor: "cruce_frontera", unidad: "vez", naturaleza: "no_remunerativo", con_incidencia: false, cantidad_de: "cruces_frontera",
  };
  const escala = { ...escalaJulio, valores_del_periodo: { ...escalaJulio.valores_del_periodo, cruce_frontera: 94371.45 } };

  it("el cruce de frontera: un viático por cada cruce", () => {
    const uno = procesarRecibo(conCruces, escala, entradas({ cruces_frontera: 1 }), null, opciones);
    expect(linea(uno, "Cruce de frontera").concepto).toBe("Cruce de frontera (ítem 4.2.17) (1 vez)");
    const cuatro = procesarRecibo(conCruces, escala, entradas({ cruces_frontera: 4 }), null, opciones);
    const cruce = linea(cuatro, "Cruce de frontera");
    expect(cruce.concepto).toBe("Cruce de frontera (ítem 4.2.17) (4 veces)");
    expect(cruce.tipo).toBe("no_remunerativo");
    expect(cruce.sinIncidencia).toBe(true);
    expect(money(cruce.monto)).toBe(money(94371.45 * 4));
    expect(cuatro.totales.bruto).toBe(uno.totales.bruto);
  });
});

describe("un adicional que no va si la persona cobra otro: `salvo_con` (18/12/2026)", () => {
  const conRamas = JSON.parse(JSON.stringify(camioneros));
  conRamas.inputs_requeridos.push(
    { id: "larga_distancia", tipo: "boolean", label: "Chofer de larga distancia", default: false, origen: "por_unidad" },
    { id: "mudanzas", tipo: "boolean", label: "¿Expresos, mudanzas o encomiendas? (+16%)", default: false, origen: "adicional" },
    { id: "mudanzas_reparto_frio", tipo: "boolean", label: "¿Chofer de reparto o cámaras de frío? (+18%)", default: false, origen: "adicional" },
  );
  Object.assign(conRamas.reglas_calculo.adicionales_remunerativos, {
    mudanzas: { label: "Adicional expresos, mudanzas y encomiendas (16%)", porcentaje: 0.16, aplica_sobre: "basico", depende_de: "mudanzas", salvo_con: ["mudanzas_reparto_frio"] },
    mudanzas_reparto_frio: { label: "Adicional chofer de reparto o cámaras de frío (18%)", porcentaje: 0.18, aplica_sobre: "basico", depende_de: "mudanzas_reparto_frio" },
    profesionalidad: {
      label: "Adicional por profesionalidad, larga distancia (10%)", porcentaje: 0.1, aplica_sobre: "basico",
      depende_de: "larga_distancia", salvo_con: ["combustibles", "mudanzas", "mudanzas_reparto_frio"],
    },
  });
  const con = (o) => procesarRecibo(conRamas, escalaJulio, entradas({ larga_distancia: false, mudanzas: false, mudanzas_reparto_frio: false, ...o }), null, opciones);
  const basico = 1060010.29;

  it("el 16 % va solo; con el 18 % tildado, va el 18 % y no los dos", () => {
    const solo16 = con({ mudanzas: true });
    expect(money(linea(solo16, "Adicional expresos").monto)).toBe(money(basico * 0.16));
    expect(linea(solo16, "Adicional chofer de reparto")).toBeUndefined();
    const losDos = con({ mudanzas: true, mudanzas_reparto_frio: true });
    expect(linea(losDos, "Adicional expresos")).toBeUndefined();
    expect(money(linea(losDos, "Adicional chofer de reparto").monto)).toBe(money(basico * 0.18));
    const solo18 = con({ mudanzas_reparto_frio: true });
    expect(money(solo18.totales.bruto)).toBe(money(losDos.totales.bruto));
  });

  it("el 10 % de larga distancia es para quien no cobra un adicional de rama", () => {
    const larga = con({ larga_distancia: true });
    expect(money(linea(larga, "Adicional por profesionalidad").monto)).toBe(money(basico * 0.1));
    expect(linea(con({}), "Adicional por profesionalidad")).toBeUndefined();
    const conRama = con({ larga_distancia: true, combustibles: true });
    expect(linea(conRama, "Adicional por profesionalidad")).toBeUndefined();
    expect(money(linea(conRama, "Transporte de combustibles").monto)).toBe(money(basico * 0.15));
  });

  it("frena si nombra una pregunta que el convenio no hace, esté tildada la suya o no", () => {
    const rota = JSON.parse(JSON.stringify(conRamas));
    rota.reglas_calculo.adicionales_remunerativos.mudanzas.salvo_con = ["frio"];
    expect(() => procesarRecibo(rota, escalaJulio, entradas({ mudanzas: false }), null, opciones))
      .toThrow(/no va con la pregunta "frio", que este convenio no le hace al usuario/);
    const rota2 = JSON.parse(JSON.stringify(conRamas));
    rota2.reglas_calculo.adicionales_remunerativos.mudanzas.salvo_con = "mudanzas_reparto_frio";
    expect(() => procesarRecibo(rota2, escalaJulio, entradas(), null, opciones)).toThrow(/tiene mal cargado con qué respuestas no va/);
  });
});
