// test/validacionEntradas.test.js
// La validación de la calculadora, que la auditoría del 13/9/2026 encontró al
// revés: rechazaba 36,5 horas sin decir nada y aceptaba 999 pernoctes.

import { describe, it, expect } from "vitest";
import {
  normalizarEntradas, etiquetaDeCampo, camposNumericos, cantidadesOcultas, bloqueDePorUnidad, ordenDePantalla, campoAntesDeLosFeriados,
  TOPES, CAMPOS_ENTEROS, elConvenioPagaSacNoRemunerativo, pagaSacNoRemunerativo,
} from "../lib/validacionEntradas.js";
import gastronomicos from "./fixtures/gastronomicos-cct-389-04.convenio.json";
import camioneros from "./fixtures/camioneros-cct-40-89.convenio.json";
import comercio from "./fixtures/comercio-cct-130-75.convenio.json";

const base = (convenio, extra = {}) => ({
  ...Object.fromEntries(convenio.inputs_requeridos.map((i) => [i.id, i.default])),
  dias_vacaciones: 0, art_alicuota: 5, art_suma_fija: 0, hijos: 0, hijos_incapacitados: 0,
  ...extra,
});

describe("lo que se acepta", () => {
  it("36,5 horas semanales, con coma o con punto, es un número válido", () => {
    for (const v of ["36,5", "36.5", 36.5]) {
      const r = normalizarEntradas(comercio, base(comercio, { carga_horaria: v }), "2026-09");
      expect(r.hayErrores, JSON.stringify(r.errores)).toBe(false);
      expect(r.valores.carga_horaria).toBe(36.5);
    }
  });

  it("los valores por defecto de los dos convenios pasan sin errores", () => {
    expect(normalizarEntradas(comercio, base(comercio), "2026-09").hayErrores).toBe(false);
    expect(normalizarEntradas(camioneros, base(camioneros), "2026-08").hayErrores).toBe(false);
  });

  it("un numérico vacío vale 0, salvo la ART, donde vacío significa 'no la sé'", () => {
    const r = normalizarEntradas(comercio, base(comercio, { antiguedad_años: "", art_alicuota: "" }), "2026-09");
    expect(r.valores.antiguedad_años).toBe(0);
    expect(r.valores.art_alicuota).toBe("");
    expect(r.hayErrores).toBe(false);
  });
});

describe("lo que frena, y dice por qué", () => {
  it("sin período", () => {
    const r = normalizarEntradas(comercio, base(comercio), "");
    expect(r.errores.periodo).toMatch(/mes/);
  });

  it("horas semanales vacías o en cero: no se calcula jornada completa en silencio", () => {
    expect(normalizarEntradas(comercio, base(comercio, { carga_horaria: "" }), "2026-09").errores.carga_horaria).toMatch(/48 hs/);
    expect(normalizarEntradas(comercio, base(comercio, { carga_horaria: 0 }), "2026-09").errores.carga_horaria).toMatch(/jornada completa: 48 hs/);
    expect(normalizarEntradas(camioneros, base(camioneros, { carga_horaria: "" }), "2026-08").errores.carga_horaria).toMatch(/44 hs/);
  });

  it("menos de 20 horas semanales no se calcula (decidido con el dueño el 5/10/2026)", () => {
    expect(normalizarEntradas(comercio, base(comercio, { carga_horaria: 19.5 }), "2026-09").errores.carga_horaria).toMatch(/desde 20 horas semanales/);
    expect(normalizarEntradas(comercio, base(comercio, { carga_horaria: 4 }), "2026-09").errores.carga_horaria).toMatch(/desde 20 horas semanales/);
    expect(normalizarEntradas(comercio, base(comercio, { carga_horaria: 20 }), "2026-09").errores.carga_horaria).toBeUndefined();
  });

  it("texto en un campo numérico", () => {
    const r = normalizarEntradas(comercio, base(comercio, { antiguedad_años: "diez" }), "2026-09");
    expect(r.errores.antiguedad_años).toMatch(/no es un número/);
  });

  it("negativos", () => {
    const r = normalizarEntradas(camioneros, base(camioneros, { larga_distancia: true, km_recorridos: -50000 }), "2026-08");
    expect(r.errores.km_recorridos).toBe("No puede ser negativo.");
  });

  it("valores imposibles en un mes: 999 horas, 1.000 extras, 999 pernoctes, 99 días, 365 días de vacaciones, 200 años", () => {
    const c = normalizarEntradas(comercio, base(comercio, { carga_horaria: 999, horas_extras_50: 500, horas_extras_100: 500, antiguedad_años: 200, dias_vacaciones: 365 }), "2026-09");
    expect(c.errores.carga_horaria).toBe("El máximo es 48 hs, la jornada completa.");
    expect(c.errores.horas_extras_50).toMatch(/300/);
    expect(c.errores.horas_extras_100).toMatch(/300/);
    expect(c.errores.antiguedad_años).toMatch(/60/);
    expect(c.errores.dias_vacaciones).toMatch(/35/);
    const k = normalizarEntradas(camioneros, base(camioneros, { pernoctes: 999, dias_trabajados: 99 }), "2026-08");
    expect(k.errores.pernoctes).toMatch(/máximo 31/);
    expect(k.errores.dias_trabajados).toMatch(/máximo 31/);
    const larga = normalizarEntradas(camioneros, base(camioneros, { larga_distancia: true, km_recorridos: 999999 }), "2026-08");
    expect(larga.errores.km_recorridos).toMatch(/km en un mes/);
  });

  it("lo que se paga por vez tiene su tope (18/12/2026)", () => {
    const conCruces = JSON.parse(JSON.stringify(camioneros));
    conCruces.inputs_requeridos.push({ id: "cruces_frontera", tipo: "number", label: "Cruce de frontera", default: 0, origen: "por_unidad" });
    conCruces.reglas_calculo.adicionales_por_unidad.cruce = { label: "Cruce de frontera", valor: "cruce_frontera", unidad: "vez", naturaleza: "no_remunerativo", cantidad_de: "cruces_frontera" };
    expect(normalizarEntradas(conCruces, base(conCruces, { cruces_frontera: 201 }), "2026-08").errores.cruces_frontera).toBe("201 veces en un mes no es posible (máximo 200).");
    expect(normalizarEntradas(conCruces, base(conCruces, { cruces_frontera: 8 }), "2026-08").hayErrores).toBe(false);
  });

  it("una regla por mes con una pregunta de cantidad colgada no le saca el tope a la pregunta de otra regla", () => {
    // Por mes no hay cantidad (el motor fija 1). Si el documento trae igual un
    // `cantidad_de`, el tope de los días sigue siendo 31.
    const conPremio = JSON.parse(JSON.stringify(camioneros));
    conPremio.reglas_calculo.adicionales_por_unidad.premio = { label: "Premio", valor: "premio", unidad: "mes", naturaleza: "remunerativo", cantidad_de: "dias_trabajados" };
    const r = normalizarEntradas(conPremio, base(camioneros, { dias_trabajados: 400 }), "2026-08");
    expect(r.errores.dias_trabajados).toMatch(/máximo 31/);
  });

  it("una ART del 500% es un error, no una cuota", () => {
    expect(normalizarEntradas(comercio, base(comercio, { art_alicuota: 500 }), "2026-09").errores.art_alicuota).toMatch(/30%/);
  });

  it("los errores salen en el orden de la pantalla", () => {
    const r = normalizarEntradas(comercio, base(comercio, { antiguedad_años: -1, carga_horaria: 0, hijos: 99 }), "");
    expect(Object.keys(r.errores)).toEqual(["periodo", "carga_horaria", "antiguedad_años", "hijos"]);
  });
});

describe("la jornada completa es el máximo (el dueño, 2/12/2026: 'bloqueá, el máximo es 48')", () => {
  it("más horas que la jornada completa no se calcula, y el error es corto", () => {
    const r = normalizarEntradas(comercio, base(comercio, { carga_horaria: 60 }), "2026-09");
    expect(r.hayErrores).toBe(true);
    expect(r.errores.carga_horaria).toBe("El máximo es 48 hs, la jornada completa.");
    expect(r.avisos).toEqual([]);
  });

  it("la jornada completa justa pasa; medio punto más, no", () => {
    expect(normalizarEntradas(comercio, base(comercio, { carga_horaria: 48 }), "2026-09").hayErrores).toBe(false);
    expect(normalizarEntradas(comercio, base(comercio, { carga_horaria: "48,5" }), "2026-09").errores.carga_horaria).toBe("El máximo es 48 hs, la jornada completa.");
  });

  it("el máximo es el del convenio: en Camioneros, 44", () => {
    expect(normalizarEntradas(camioneros, base(camioneros, { carga_horaria: 44 }), "2026-08").hayErrores).toBe(false);
    expect(normalizarEntradas(camioneros, base(camioneros, { carga_horaria: 45 }), "2026-08").errores.carga_horaria).toBe("El máximo es 44 hs, la jornada completa.");
  });
});

// Hasta el 18/12/2026 los km iban "al costadito" de la casilla de larga
// distancia, bloqueados hasta tildarla (el dueño, 2/12/2026). Ese día aprobó,
// sobre un boceto, el bloque "Viáticos y otras remuneraciones": al tildar la
// casilla cambian los renglones. Lo que no cambia es la regla: una cantidad
// que no cuenta con lo tildado vale cero y no frena.
describe("las cantidades que no cuentan con lo que la persona tildó (18/12/2026)", () => {
  it("en Camioneros, sin la casilla no cuenta lo de larga distancia; con ella, ni los días de la comida ni las pernoctadas", () => {
    // Desde que se publicaron los conceptos que faltaban (18/12/2026), de larga
    // distancia son también la permanencia, el control de descarga, los cruces
    // y los viajes de automóviles; y la pernoctada, sólo de corta.
    const deLarga = ["cruces_frontera", "dias_control_descarga", "dias_permanencia", "km_recorridos", "viajes_automoviles"];
    expect([...cantidadesOcultas(camioneros, { larga_distancia: false })].sort()).toEqual(deLarga);
    expect([...cantidadesOcultas(camioneros, {})].sort()).toEqual(deLarga);
    expect([...cantidadesOcultas(camioneros, { larga_distancia: true })].sort()).toEqual(["dias_trabajados", "pernoctes"]);
  });

  it("Comercio y Gastronómicos no tienen ninguna", () => {
    expect(cantidadesOcultas(comercio, {}).size).toBe(0);
    expect(cantidadesOcultas(gastronomicos, {}).size).toBe(0);
    expect(cantidadesOcultas(undefined).size).toBe(0);
  });

  it("una cantidad que usa alguna regla que va siempre, o una por el sí y otra por el no, cuenta siempre", () => {
    const suelta = JSON.parse(JSON.stringify(camioneros));
    suelta.reglas_calculo.adicionales_por_unidad.peaje = { label: "Peaje", valor: "km_viatico", unidad: "km", naturaleza: "no_remunerativo", cantidad_de: "km_recorridos" };
    expect(cantidadesOcultas(suelta, { larga_distancia: false }).has("km_recorridos")).toBe(false);
    const porElNo = JSON.parse(JSON.stringify(camioneros));
    porElNo.reglas_calculo.adicionales_por_unidad.km_viatico.cuando = false;
    expect(cantidadesOcultas(porElNo, { larga_distancia: false }).has("km_recorridos")).toBe(false);
    expect(cantidadesOcultas(porElNo, { larga_distancia: true }).has("km_recorridos")).toBe(false);
  });

  it("los días de vacaciones se preguntan siempre, aunque su regla dependa de una casilla", () => {
    const atada = JSON.parse(JSON.stringify(camioneros));
    atada.reglas_calculo.adicionales_por_unidad.adicional_por_vacaciones_item_3_3_2.depende_de = "larga_distancia";
    expect(cantidadesOcultas(atada, { larga_distancia: false }).has("dias_vacaciones")).toBe(false);
    expect(normalizarEntradas(atada, base(atada, { dias_vacaciones: 14 }), "2026-08").valores.dias_vacaciones).toBe(14);
  });

  it("si la regla está mal armada, la cantidad queda a la vista: el que avisa es el motor", () => {
    const rota = JSON.parse(JSON.stringify(camioneros));
    for (const regla of Object.values(rota.reglas_calculo.adicionales_por_unidad)) {
      if (regla.cantidad_de === "km_recorridos") regla.depende_de = "no_existe";
    }
    expect(cantidadesOcultas(rota, {}).has("km_recorridos")).toBe(false);
  });

  it("con larga distancia tildada, los días de la comida valen cero digan lo que digan, y no frenan", () => {
    for (const dias of [22, "22", 99, -3, "muchos"]) {
      const r = normalizarEntradas(camioneros, base(camioneros, { larga_distancia: true, dias_trabajados: dias }), "2026-08");
      expect(r.hayErrores, String(dias)).toBe(false);
      expect(r.valores.dias_trabajados, String(dias)).toBe(0);
    }
  });

  it("sin la casilla tildada, la cantidad vale cero diga lo que diga, y no frena", () => {
    for (const km of [5000, "5000", 999999, -3, "muchos"]) {
      const r = normalizarEntradas(camioneros, base(camioneros, { larga_distancia: false, km_recorridos: km }), "2026-08");
      expect(r.hayErrores, String(km)).toBe(false);
      expect(r.valores.km_recorridos, String(km)).toBe(0);
    }
  });

  it("con la casilla tildada se revisa como siempre", () => {
    const bien = normalizarEntradas(camioneros, base(camioneros, { larga_distancia: true, km_recorridos: "8.000" }), "2026-08");
    expect(bien.hayErrores).toBe(false);
    expect(bien.valores.km_recorridos).toBe(8000);
    expect(normalizarEntradas(camioneros, base(camioneros, { larga_distancia: true, km_recorridos: "muchos" }), "2026-08").errores.km_recorridos).toMatch(/no es un número/);
  });
});

describe("los años de antigüedad van enteros (el dueño, 2/12/2026: 'sólo año entero')", () => {
  it("con decimales no se calcula, venga con coma o con punto", () => {
    for (const años of ["4,7", "4.7", 4.7, "0,5"]) {
      const r = normalizarEntradas(comercio, base(comercio, { antiguedad_años: años }), "2026-09");
      expect(r.errores.antiguedad_años, String(años)).toBe("Van años enteros.");
    }
  });

  it("enteros, como número o como texto, pasan", () => {
    for (const años of [0, 5, "5", "12", ""]) {
      expect(normalizarEntradas(comercio, base(comercio, { antiguedad_años: años }), "2026-09").hayErrores, String(años)).toBe(false);
    }
  });

  it("los campos enteros son los que la pantalla no deja escribir con decimales", () => {
    expect(CAMPOS_ENTEROS).toEqual(["antiguedad_años"]);
  });
});

describe("el bloque de lo que se paga por unidad (18/12/2026)", () => {
  const ids = (preguntas) => preguntas.map((i) => i.id);

  it("Camioneros: los renglones cambian con la casilla de larga distancia", () => {
    expect(ids(bloqueDePorUnidad(camioneros, { larga_distancia: false }).aLaVista)).toEqual(["larga_distancia", "dias_trabajados", "pernoctes"]);
    expect(ids(bloqueDePorUnidad(camioneros, { larga_distancia: true }).aLaVista)).toEqual(["larga_distancia", "km_recorridos", "dias_permanencia", "dias_control_descarga", "cruces_frontera", "viajes_automoviles"]);
  });

  it("las preguntas que el convenio marca `plegada` van aparte, en su orden", () => {
    const bloque = bloqueDePorUnidad(camioneros, {});
    expect(ids(bloque.plegadas)).toEqual(["viajes_asfalto", "pozos", "dias_servicio_eventual", "bitrenes"]);
    expect(ids(bloque.aLaVista)).toEqual(["larga_distancia", "dias_trabajados", "pernoctes"]);
    // Sin la marca van a la vista, con las demás, y no queda nada plegado.
    const sinPliegues = { ...camioneros, inputs_requeridos: camioneros.inputs_requeridos.map(({ plegada: _plegada, ...pregunta }) => pregunta) };
    expect(bloqueDePorUnidad(sinPliegues, {}).plegadas).toEqual([]);
    expect(ids(bloqueDePorUnidad(sinPliegues, {}).aLaVista)).toEqual(["larga_distancia", "dias_trabajados", "pernoctes", "viajes_asfalto", "pozos", "dias_servicio_eventual", "bitrenes"]);
  });

  it("un convenio sin nada por unidad no tiene bloque", () => {
    expect(bloqueDePorUnidad(comercio, {})).toEqual({ aLaVista: [], plegadas: [] });
    expect(bloqueDePorUnidad(undefined)).toEqual({ aLaVista: [], plegadas: [] });
  });

  it("el orden de la pantalla: la grilla del puesto con los feriados, el bloque y el resto", () => {
    const orden = ordenDePantalla(camioneros);
    expect(campoAntesDeLosFeriados(camioneros)).toBe("horas_extras_100");
    const lugar = (id) => orden.indexOf(id);
    expect(lugar("horas_extras_100")).toBeLessThan(lugar("feriados_trabajados"));
    expect(lugar("mudanzas")).toBeLessThan(lugar("dias_trabajados"));
    expect(lugar("km_recorridos")).toBeLessThan(lugar("dias_vacaciones"));
    expect(orden.filter((id) => ["dias_trabajados", "larga_distancia", "pernoctes", "km_recorridos"].includes(id))).toEqual(["larga_distancia", "dias_trabajados", "pernoctes", "km_recorridos"]);
    // Lo plegado va al final del bloque, antes de lo que sigue en la pantalla.
    expect(lugar("viajes_automoviles")).toBeLessThan(lugar("viajes_asfalto"));
    expect(lugar("bitrenes")).toBeLessThan(lugar("dias_vacaciones"));
    expect(new Set(orden).size).toBe(orden.length);
  });

  it("si lo único que pregunta el convenio va en el bloque, los feriados van solos", () => {
    const soloBloque = { inputs_requeridos: [{ id: "dias_trabajados", tipo: "number", label: "Días", default: 22, origen: "por_unidad" }] };
    expect(campoAntesDeLosFeriados(soloBloque)).toBeNull();
  });
});

describe("nombres y campos", () => {
  it("nombra los campos como los ve la persona", () => {
    expect(etiquetaDeCampo(camioneros, "km_recorridos")).toMatch(/Kilómetros/);
    expect(etiquetaDeCampo(comercio, "art_alicuota")).toBe("Alícuota de ART");
    expect(etiquetaDeCampo(comercio, "periodo")).toBe("Período a liquidar");
  });

  it("los numéricos son los del convenio más los universales, sin repetir", () => {
    const ids = camposNumericos(camioneros);
    expect(ids).toContain("km_recorridos");
    expect(ids).toContain("dias_vacaciones");
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("los topes son los que dice el criterio", () => {
    expect(TOPES.dias_mes).toBe(31);
    expect(TOPES.horas_semanales).toBeGreaterThanOrEqual(48);
  });
});

describe("lo que se pregunta al tildar el SAC (15/12/2026)", () => {
  const conSac = (extra, periodo = "2026-09") => normalizarEntradas(comercio, base(comercio, { incluir_sac: true, ...extra }), periodo);

  it("el mejor sueldo y los días pasan como números; vacíos valen cero", () => {
    const r = conSac({ sac_mejor_sueldo: "1.850.000,50", sac_dias_trabajados: "120" });
    expect(r.hayErrores, JSON.stringify(r.errores)).toBe(false);
    expect(r.valores.sac_mejor_sueldo).toBe(1850000.5);
    expect(r.valores.sac_dias_trabajados).toBe(120);
    expect(conSac({}).valores).toMatchObject({ sac_mejor_sueldo: 0, sac_dias_trabajados: 0 });
  });

  it("sin el SAC tildado no cuentan ni dan error, digan lo que digan", () => {
    const r = normalizarEntradas(comercio, base(comercio, { incluir_sac: false, sac_mejor_sueldo: "abc", sac_dias_trabajados: 999, solo_sac: true }), "2026-09");
    expect(r.hayErrores).toBe(false);
    expect(r.valores).toMatchObject({ sac_mejor_sueldo: 0, sac_dias_trabajados: 0, solo_sac: false });
  });

  it("los días van enteros y no pueden pasar los del semestre: 184 de julio a diciembre, 181 de enero a junio", () => {
    expect(conSac({ sac_dias_trabajados: 184 }).hayErrores).toBe(false);
    expect(conSac({ sac_dias_trabajados: 185 }).errores.sac_dias_trabajados).toBe("El semestre tiene 184 días.");
    expect(conSac({ sac_dias_trabajados: 182 }, "2026-06").errores.sac_dias_trabajados).toBe("El semestre tiene 181 días.");
    expect(conSac({ sac_dias_trabajados: "90,5" }).errores.sac_dias_trabajados).toBe("Van días enteros.");
    expect(conSac({ sac_dias_trabajados: -3 }).errores.sac_dias_trabajados).toBe("No puede ser negativo.");
  });

  it("un sueldo de varios millones se acepta; uno imposible, no", () => {
    expect(conSac({ sac_mejor_sueldo: 25000000 }).hayErrores).toBe(false);
    expect(conSac({ sac_mejor_sueldo: TOPES.sueldo + 1 }).errores.sac_mejor_sueldo).toMatch(/demasiado grande/);
  });

  it("los errores salen en el orden de la pantalla: lo del SAC, arriba de las vacaciones", () => {
    const r = conSac({ sac_dias_trabajados: 999, dias_vacaciones: 99, sac_mejor_sueldo: "x", sac_mejor_no_remunerativo: "y" });
    expect(Object.keys(r.errores)).toEqual(["sac_mejor_sueldo", "sac_mejor_no_remunerativo", "sac_dias_trabajados", "dias_vacaciones"]);
    expect(etiquetaDeCampo(comercio, "sac_mejor_sueldo")).toBe("Mejor sueldo bruto del semestre");
    expect(etiquetaDeCampo(comercio, "sac_mejor_no_remunerativo")).toBe("Mejor no remunerativo del semestre");
    expect(etiquetaDeCampo(comercio, "sac_dias_trabajados")).toBe("Días trabajados en el semestre");
  });

  it("el SAC de las sumas no remunerativas viene tildado: sólo un no explícito lo saca", () => {
    expect(conSac({}).valores.sac_sobre_no_remunerativo).toBe(true);
    expect(conSac({ sac_sobre_no_remunerativo: true }).valores.sac_sobre_no_remunerativo).toBe(true);
    expect(conSac({ sac_sobre_no_remunerativo: false }).valores.sac_sobre_no_remunerativo).toBe(false);
  });

  it("el recibo del aguinaldo solo es una opción del SAC", () => {
    expect(conSac({ solo_sac: true }).valores.solo_sac).toBe(true);
    expect(conSac({}).valores.solo_sac).toBe(false);
  });

  // 16/12/2026, el dueño: "¿y mejor sueldo no rem?".
  describe("el mejor no remunerativo del semestre", () => {
    const enGastronomicos = (extra) => normalizarEntradas(gastronomicos, base(gastronomicos, { incluir_sac: true, ...extra }), "2026-12");

    it("pasa como número, vacío vale cero y uno imposible no se acepta", () => {
      expect(enGastronomicos({ sac_mejor_no_remunerativo: "87.000,50" }).valores.sac_mejor_no_remunerativo).toBe(87000.5);
      expect(enGastronomicos({}).valores.sac_mejor_no_remunerativo).toBe(0);
      expect(enGastronomicos({ sac_mejor_no_remunerativo: -1 }).errores.sac_mejor_no_remunerativo).toBe("No puede ser negativo.");
      expect(enGastronomicos({ sac_mejor_no_remunerativo: TOPES.sueldo + 1 }).errores.sac_mejor_no_remunerativo).toMatch(/demasiado grande/);
      expect(enGastronomicos({ sac_mejor_no_remunerativo: 5000000 }).hayErrores).toBe(false);
    });

    it("sin el SAC, o con la casilla destildada, no cuenta ni da error: la pantalla no lo muestra", () => {
      const sinSac = normalizarEntradas(gastronomicos, base(gastronomicos, { incluir_sac: false, sac_mejor_no_remunerativo: "abc" }), "2026-12");
      expect(sinSac.hayErrores).toBe(false);
      expect(sinSac.valores.sac_mejor_no_remunerativo).toBe(0);
      const destildada = enGastronomicos({ sac_sobre_no_remunerativo: false, sac_mejor_no_remunerativo: "abc" });
      expect(destildada.hayErrores).toBe(false);
      expect(destildada.valores.sac_mejor_no_remunerativo).toBe(0);
      expect(enGastronomicos({ sac_sobre_no_remunerativo: false, sac_mejor_no_remunerativo: 87000 }).valores.sac_mejor_no_remunerativo).toBe(0);
    });

    it("donde el convenio declara ese aguinaldo (Comercio) cuenta siempre: no hay casilla que lo saque", () => {
      expect(elConvenioPagaSacNoRemunerativo(comercio)).toBe(true);
      expect(elConvenioPagaSacNoRemunerativo(gastronomicos)).toBe(false);
      expect(elConvenioPagaSacNoRemunerativo(camioneros)).toBe(false);
      expect(conSac({ sac_sobre_no_remunerativo: false, sac_mejor_no_remunerativo: 200000 }).valores.sac_mejor_no_remunerativo).toBe(200000);
      expect(pagaSacNoRemunerativo(comercio, { sac_sobre_no_remunerativo: false })).toBe(true);
      expect(pagaSacNoRemunerativo(gastronomicos, {})).toBe(true);
      expect(pagaSacNoRemunerativo(gastronomicos, { sac_sobre_no_remunerativo: false })).toBe(false);
    });
  });
});
