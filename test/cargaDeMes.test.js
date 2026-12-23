// test/cargaDeMes.test.js
// El plan de una carga desde archivos (scripts/cargarMes.mjs) tiene que
// publicar lo mismo que el panel y frenar donde frena el panel. Se prueba
// sobre los fixtures de producción y sobre CSV chicos escritos acá.

import { describe, it, expect } from "vitest";
import { planDeCarga } from "../lib/cargaDeMes.js";
import { generarCsvEscala } from "../lib/escalaCsv.js";
import { documentoDeEscala } from "../lib/publicarEscala.js";
import comercio from "./fixtures/comercio-cct-130-75.convenio.json";
import escalasComercio from "./fixtures/comercio-cct-130-75.escalas.json";
import camioneros from "./fixtures/camioneros-cct-40-89.convenio.json";
import escalasCamioneros from "./fixtures/camioneros-cct-40-89.escalas.json";
import semilla from "../data/contribuciones.seed.json";

const sep = escalasComercio["2026-09"];
const clavesSep = Object.keys(sep.categorias).sort((a, b) => a.localeCompare(b));

/** La escala de septiembre con los básicos multiplicados por `factor`, como CSV. */
const csvDesdeSep = (factor, extra = {}) => {
  const sueldos = {};
  for (const c of clavesSep) sueldos[c] = { ...sep.categorias[c], basico: Math.round(sep.categorias[c].basico * factor), ...extra };
  return generarCsvEscala(clavesSep, sueldos);
};

const tablaSep = {
  ...semilla,
  vigencia: "Septiembre 2026",
  universales: semilla.universales.map((u) => (u.id === "ffep" ? { ...u, monto: 1935 } : u)),
};

describe("planDeCarga: escalas", () => {
  it("un mes nuevo escribe la escala y los tres campos del convenio, y avisa cuánto sube", () => {
    const plan = planDeCarga({
      manifiesto: { convenio: comercio.id, escalas: { "2026-10": { csv: "oct.csv" } } },
      csv: { "oct.csv": csvDesdeSep(1.02) },
      convenio: comercio,
      escalasVivas: escalasComercio,
    });
    expect(plan.errores).toEqual([]);
    expect(plan.escritos.map((e) => [e.ruta, e.reemplaza])).toEqual([
      [`convenios/${comercio.id}/escalas/2026-10`, false],
      [`convenios/${comercio.id}`, true],
    ]);
    const [escala, convenio] = plan.escritos;
    expect(escala.campos.mes_vigencia).toBe("Octubre 2026"); // sale del período
    expect(Object.keys(escala.campos.categorias)).toHaveLength(21);
    expect(convenio.mascara).toEqual(["inputs_requeridos", "ultimo_periodo", "ultimo_periodo_nombre"]);
    expect(Object.keys(convenio.campos).sort()).toEqual([...convenio.mascara].sort());
    expect(convenio.campos).toMatchObject({ ultimo_periodo: "2026-10", ultimo_periodo_nombre: "Octubre 2026" });
    expect(plan.avisos).toEqual(["Escala 2026-10: Respecto de el período 2026-09: 21 categoría(s) suben entre 2.0% y 2.0%."]);
  });

  it("varios meses se comparan en cadena: noviembre contra el octubre que se está publicando", () => {
    const plan = planDeCarga({
      manifiesto: {
        convenio: comercio.id,
        escalas: { "2026-11": { csv: "nov.csv", mes_vigencia: "Noviembre 2026" }, "2026-10": { csv: "oct.csv" } },
      },
      csv: { "oct.csv": csvDesdeSep(1.02), "nov.csv": csvDesdeSep(1.04) },
      convenio: comercio,
      escalasVivas: escalasComercio,
    });
    expect(plan.errores).toEqual([]);
    expect(plan.escritos.map((e) => e.ruta.split("/").pop())).toEqual(["2026-10", "2026-11", comercio.id]);
    expect(plan.avisos[1]).toMatch(/^Escala 2026-11: Respecto de el período 2026-10: 21 categoría\(s\) suben entre 2\.0% y 2\.0%/);
    expect(plan.escritos[2].campos).toMatchObject({ ultimo_periodo: "2026-11", ultimo_periodo_nombre: "Noviembre 2026" });
  });

  it("escribe exactamente lo que escribiría el panel con el mismo CSV", () => {
    const plan = planDeCarga({
      manifiesto: { convenio: comercio.id, escalas: { "2026-10": { csv: "oct.csv", nombre_sin_incidencia: "Bono" } } },
      csv: { "oct.csv": csvDesdeSep(1, { no_remunerativo_sin_incidencia: 25000 }) },
      convenio: comercio,
      escalasVivas: escalasComercio,
    });
    const sueldos = {};
    for (const c of clavesSep) sueldos[c] = { ...sep.categorias[c], no_remunerativo_sin_incidencia: 25000 };
    expect(plan.escritos[0].campos).toEqual(documentoDeEscala({ claves: clavesSep, sueldos, mesVigencia: "Octubre 2026", nombresSinIncidencia: ["Bono"] }));
    expect(plan.escritos[0].titulo).toBe('escala 2026-10 "Octubre 2026" (21 categorías, con suma sin incidencia)');
  });

  it("un mes que ya existe se reemplaza, y avisa qué categorías se borrarían", () => {
    const plan = planDeCarga({
      manifiesto: { convenio: comercio.id, escalas: { "2026-09": { csv: "sep.csv" } } },
      csv: { "sep.csv": "categoria,basico,no_remunerativo\nVendedor B,1226349,120000" },
      convenio: comercio,
      escalasVivas: escalasComercio,
    });
    expect(plan.errores).toEqual([]);
    expect(plan.escritos[0].reemplaza).toBe(true);
    expect(plan.avisos.some((a) => a.includes("Se van a borrar 20 categoría(s)"))).toBe(true);
  });

  it("frena, sin escribir nada, con un CSV roto, un archivo que falta o un período mal escrito", () => {
    const base = { convenio: comercio, escalasVivas: escalasComercio };
    const roto = planDeCarga({
      ...base,
      manifiesto: { convenio: comercio.id, escalas: { "2026-10": { csv: "x.csv" } } },
      csv: { "x.csv": "categoria,basico,no_remunerativo\nVendedor B,,120000" },
    });
    expect(roto.errores).toHaveLength(1);
    expect(roto.errores[0]).toMatch(/^Escala 2026-10: Fila 2 \("Vendedor B"\)/);
    expect(roto.escritos).toEqual([]);

    const falta = planDeCarga({ ...base, manifiesto: { convenio: comercio.id, escalas: { "2026-10": { csv: "x.csv" } } }, csv: {} });
    expect(falta.errores).toEqual(['Escala 2026-10: falta el archivo "x.csv".']);

    const mal = planDeCarga({ ...base, manifiesto: { convenio: comercio.id, escalas: { "2026-9": { csv: "x.csv" } } }, csv: { "x.csv": csvDesdeSep(1) } });
    expect(mal.errores[0]).toMatch(/no tiene el formato AAAA-MM/);
    expect(mal.escritos).toEqual([]);
  });

  it("la suma sin incidencia necesita su nombre; un nombre sin suma sólo avisa", () => {
    const base = { convenio: comercio, escalasVivas: escalasComercio };
    const sinNombre = planDeCarga({
      ...base,
      manifiesto: { convenio: comercio.id, escalas: { "2026-10": { csv: "o.csv" } } },
      csv: { "o.csv": csvDesdeSep(1, { no_remunerativo_sin_incidencia: 25000 }) },
    });
    expect(sinNombre.errores[0]).toMatch(/no dice "nombre_sin_incidencia"/);
    expect(sinNombre.escritos).toEqual([]);

    const sinSuma = planDeCarga({
      ...base,
      manifiesto: { convenio: comercio.id, escalas: { "2026-10": { csv: "o.csv", nombre_sin_incidencia: "Bono" } } },
      csv: { "o.csv": csvDesdeSep(1) },
    });
    expect(sinSuma.errores).toEqual([]);
    expect(sinSuma.avisos.some((a) => a.includes("ninguna categoría trae esa suma"))).toBe(true);
  });

  it("con varias sumas sin incidencia, cada una necesita su nombre", () => {
    const S = "no_remunerativo_sin_incidencia";
    const carga = (nombres) => planDeCarga({
      convenio: comercio, escalasVivas: escalasComercio,
      manifiesto: { convenio: comercio.id, escalas: { "2026-10": { csv: "o.csv", ...nombres } } },
      csv: { "o.csv": csvDesdeSep(1, { [S]: 25000, [`${S}_2`]: 15000, [`${S}_3`]: 5000 }) },
    });
    const faltan = carga({ nombre_sin_incidencia: "Suma I" });
    expect(faltan.errores).toEqual([
      `Escala 2026-10: el CSV trae importes en ${S}_2 pero el carga.json no dice "nombre_sin_incidencia_2" (es como aparece en el recibo).`,
      `Escala 2026-10: el CSV trae importes en ${S}_3 pero el carga.json no dice "nombre_sin_incidencia_3" (es como aparece en el recibo).`,
    ]);
    expect(faltan.escritos).toEqual([]);

    const plan = carga({ nombre_sin_incidencia: "Suma I", nombre_sin_incidencia_2: "Suma II", nombre_sin_incidencia_3: "Suma III", nombre_sin_incidencia_4: "Suma IV" });
    expect(plan.errores).toEqual([]);
    expect(plan.avisos).toContain('Escala 2026-10: tiene "nombre_sin_incidencia_4" pero ninguna categoría trae esa suma; el nombre se guarda igual y no se muestra.');
    expect(plan.escritos[0].titulo).toBe('escala 2026-10 "Octubre 2026" (21 categorías, con 3 sumas sin incidencia)');
    expect(plan.escritos[0].campos).toMatchObject({ nombre_sin_incidencia: "Suma I", nombre_sin_incidencia_2: "Suma II", nombre_sin_incidencia_3: "Suma III" });
    expect(plan.escritos[0].campos.categorias["Vendedor B"]).toMatchObject({ no_remunerativo: 120000, [S]: 25000, [`${S}_2`]: 15000, [`${S}_3`]: 5000 });
  });

  it("un convenio con adicionales por unidad no se publica sin los valores del período", () => {
    const periodos = Object.keys(escalasCamioneros).sort();
    const ultimo = escalasCamioneros[periodos[periodos.length - 1]];
    const texto = generarCsvEscala(Object.keys(ultimo.categorias), ultimo.categorias);
    const base = { csv: { "c.csv": texto }, convenio: camioneros, escalasVivas: escalasCamioneros };

    const sinValores = planDeCarga({ ...base, manifiesto: { convenio: camioneros.id, escalas: { "2027-01": { csv: "c.csv" } } } });
    expect(sinValores.errores.length).toBeGreaterThan(0);
    expect(sinValores.errores[0]).toMatch(/Falta el valor del período/);

    const conValores = planDeCarga({
      ...base,
      manifiesto: { convenio: camioneros.id, escalas: { "2027-01": { csv: "c.csv", valores_del_periodo: ultimo.valores_del_periodo } } },
    });
    expect(conValores.errores).toEqual([]);
    expect(conValores.escritos[0].campos.valores_del_periodo).toEqual(ultimo.valores_del_periodo);
  });

  it("sin convenio en la base, o sin nada que publicar, no hay plan", () => {
    const sinConvenio = planDeCarga({
      manifiesto: { convenio: "no-existe", escalas: { "2026-10": { csv: "o.csv" } } }, csv: { "o.csv": csvDesdeSep(1) }, convenio: null,
    });
    expect(sinConvenio.errores).toEqual(['El convenio "no-existe" no existe en la base.']);
    expect(sinConvenio.escritos).toEqual([]);
    expect(planDeCarga({ manifiesto: { convenio: comercio.id }, convenio: comercio }).errores).toEqual([
      "El carga.json no tiene ni escalas ni contribuciones para publicar.",
    ]);
  });
});

// Decisión del 18/12/2026: el convenio de Camioneros empieza a usar un valor
// de la planilla (el viático del ítem 5.1.15) que los meses ya cargados no
// tienen. Se les suma sin volver a publicar la escala: una entrada sin "csv".
describe("planDeCarga: sumar valores a una escala ya publicada", () => {
  const CLAVE = "servicio_eventual_larga_distancia";
  // Las escalas como estaban ese día: el fixture ya trae el valor, desde que se cargó.
  const sinElValor = Object.fromEntries(Object.entries(escalasCamioneros).map(([periodo, escala]) => {
    const { [CLAVE]: _yaCargado, ...otros } = escala.valores_del_periodo;
    return [periodo, { ...escala, valores_del_periodo: otros }];
  }));
  const sumar = (escalas, vivas = sinElValor) =>
    planDeCarga({ manifiesto: { convenio: camioneros.id, escalas }, convenio: camioneros, escalasVivas: vivas });

  it("escribe sólo el campo de los valores, con los que había más el nuevo, y no toca el convenio", () => {
    const plan = sumar({
      "2026-11": { valores_del_periodo: { [CLAVE]: 29808.74 } },
      "2026-12": { _fuente: "planilla 249", valores_del_periodo: { [CLAVE]: 30285.68, _nota: "zona general" } },
    });
    expect(plan.errores).toEqual([]);
    expect(plan.avisos).toEqual([]);
    expect(plan.escritos.map((e) => [e.ruta, e.reemplaza, e.mascara])).toEqual([
      [`convenios/${camioneros.id}/escalas/2026-11`, true, ["valores_del_periodo"]],
      [`convenios/${camioneros.id}/escalas/2026-12`, true, ["valores_del_periodo"]],
    ]);
    const [, dic] = plan.escritos;
    // Ni las categorías ni el nombre del mes viajan: con la máscara, Firestore los deja como están.
    expect(Object.keys(dic.campos)).toEqual(["valores_del_periodo"]);
    expect(dic.campos.valores_del_periodo).toEqual({ ...sinElValor["2026-12"].valores_del_periodo, [CLAVE]: 30285.68 });
    expect(Object.keys(dic.campos.valores_del_periodo)).toHaveLength(13);
    expect(dic.titulo).toBe('escala 2026-12: suma el valor "servicio_eventual_larga_distancia" (30.285,68); los básicos y los otros 12 valores no se tocan');
  });

  it("si la escala de ese mes no está publicada, frena: primero va con su CSV", () => {
    const plan = sumar({ "2027-01": { valores_del_periodo: { [CLAVE]: 31000 } } });
    expect(plan.errores).toEqual(["Escala 2027-01: no está publicada, así que no hay a qué sumarle valores. Publicala primero con su CSV."]);
    expect(plan.escritos).toEqual([]);
  });

  it("sin CSV no se puede cambiar nada más de la escala", () => {
    const plan = sumar({ "2026-12": { mes_vigencia: "Diciembre", valores_del_periodo: { [CLAVE]: 30285.68 } } });
    expect(plan.errores).toEqual(['Escala 2026-12: sin "csv" sólo se pueden sumar "valores_del_periodo", y trae además "mes_vigencia".']);
    expect(plan.escritos).toEqual([]);
  });

  it("un valor que no es un número mayor que cero, una clave mal escrita o ninguna: no pasa", () => {
    for (const valor of ["30285.68", 0, -1, null, Number.NaN, {}]) {
      const plan = sumar({ "2026-12": { valores_del_periodo: { [CLAVE]: valor } } });
      expect(plan.errores).toHaveLength(1);
      expect(plan.errores[0]).toContain(`el valor del período "${CLAVE}" tiene que ser un número mayor que cero`);
      expect(plan.escritos).toEqual([]);
    }
    expect(sumar({ "2026-12": { valores_del_periodo: { "Servicio eventual": 30285.68 } } }).errores).toEqual([
      'Escala 2026-12: la clave "Servicio eventual" tiene que ser de minúsculas, números y guiones bajos.',
    ]);
    for (const vacio of [{}, { _nota: "nada" }, [], "x"]) {
      expect(sumar({ "2026-12": { valores_del_periodo: vacio } }).errores).toEqual(['Escala 2026-12: "valores_del_periodo" no trae ningún valor.']);
    }
  });

  it("un error en un mes frena los demás: no queda la carga a medias", () => {
    const plan = sumar({
      "2026-11": { valores_del_periodo: { [CLAVE]: 29808.74 } },
      "2026-12": { valores_del_periodo: { [CLAVE]: "mucho" } },
    });
    expect(plan.errores).toHaveLength(1);
    expect(plan.escritos).toEqual([]);
  });

  it("lo que ya está publicado tal cual no se vuelve a escribir, y lo dice", () => {
    const yaCargado = structuredClone(sinElValor);
    yaCargado["2026-12"].valores_del_periodo[CLAVE] = 30285.68;
    const plan = sumar({
      "2026-11": { valores_del_periodo: { [CLAVE]: 29808.74 } },
      "2026-12": { valores_del_periodo: { [CLAVE]: 30285.68 } },
    }, yaCargado);
    expect(plan.errores).toEqual([]);
    expect(plan.avisos).toEqual(["Escala 2026-12: los valores ya están publicados tal cual; no se toca."]);
    expect(plan.escritos.map((e) => e.ruta)).toEqual([`convenios/${camioneros.id}/escalas/2026-11`]);
  });

  it("cambiar un valor que ya estaba publicado se puede, y avisa de cuánto a cuánto", () => {
    const plan = sumar({ "2026-12": { valores_del_periodo: { comida: 17900.5, [CLAVE]: 30285.68 } } });
    expect(plan.errores).toEqual([]);
    expect(plan.avisos).toEqual(['Escala 2026-12: cambia el valor "comida", que ya estaba publicado: de 17.805,23 a 17.900,5.']);
    expect(plan.escritos[0].campos.valores_del_periodo).toMatchObject({ comida: 17900.5, [CLAVE]: 30285.68, pernoctada: 20738.14 });
    expect(plan.escritos[0].titulo).toContain("suma los valores");
    expect(plan.escritos[0].titulo).toContain("los otros 11 valores no se tocan");
  });

  it("en la misma carga que un mes nuevo: el mes nuevo sale con su CSV y recién ahí se toca el convenio", () => {
    const dic = sinElValor["2026-12"];
    const plan = planDeCarga({
      manifiesto: {
        convenio: camioneros.id,
        escalas: {
          "2026-12": { valores_del_periodo: { [CLAVE]: 30285.68 } },
          "2027-01": { csv: "ene.csv", valores_del_periodo: { ...dic.valores_del_periodo, [CLAVE]: 30285.68 } },
        },
      },
      csv: { "ene.csv": generarCsvEscala(Object.keys(dic.categorias), dic.categorias) },
      convenio: camioneros,
      escalasVivas: sinElValor,
    });
    expect(plan.errores).toEqual([]);
    expect(plan.escritos.map((e) => [e.ruta, e.mascara || null])).toEqual([
      [`convenios/${camioneros.id}/escalas/2026-12`, ["valores_del_periodo"]],
      [`convenios/${camioneros.id}/escalas/2027-01`, null],
      [`convenios/${camioneros.id}`, ["inputs_requeridos", "ultimo_periodo", "ultimo_periodo_nombre"]],
    ]);
    expect(plan.escritos[2].campos.ultimo_periodo).toBe("2027-01");
  });
});

describe("planDeCarga: contribuciones", () => {
  const vivas = { "2026-09": { id: "2026-09", ...tablaSep } };

  it("parte de la última tabla anterior y cambia el FFEP, las bases del art. 9 y la vigencia", () => {
    const plan = planDeCarga({
      manifiesto: { contribuciones: { "2026-10": { ffep: 1971, bases_art9: { minima: 146759.98, maxima: 4769631.49 } } } },
      contribucionesVivas: vivas,
    });
    expect(plan.errores).toEqual([]);
    expect(plan.avisos).toEqual([]);
    const [e] = plan.escritos;
    expect(e.ruta).toBe("parametros_contribuciones/2026-10");
    expect(e.reemplaza).toBe(false);
    expect(e.campos).not.toHaveProperty("id");
    expect(e.campos.vigencia).toBe("Octubre 2026");
    expect(e.campos.universales.find((u) => u.id === "ffep").monto).toBe(1971);
    expect(e.campos.bases_art9).toEqual({ ...tablaSep.bases_art9, minima: 146759.98, maxima: 4769631.49 });
    expect(e.campos.regimenes).toEqual(tablaSep.regimenes);
    expect(e.campos.criterios_contables).toEqual(tablaSep.criterios_contables);
    expect(e.campos.detraccion).toEqual(tablaSep.detraccion);
  });

  it("sin bases nuevas repite las anteriores y lo avisa; sin FFEP o sin tabla anterior, frena", () => {
    const sinBases = planDeCarga({ manifiesto: { contribuciones: { "2026-10": { ffep: 1971 } } }, contribucionesVivas: vivas });
    expect(sinBases.errores).toEqual([]);
    expect(sinBases.avisos[0]).toMatch(/se repiten las bases del art\. 9 de 2026-09/);
    expect(sinBases.escritos[0].campos.bases_art9).toEqual(tablaSep.bases_art9);

    expect(planDeCarga({ manifiesto: { contribuciones: { "2026-10": {} } }, contribucionesVivas: vivas }).errores[0]).toMatch(/falta el "ffep"/);
    expect(planDeCarga({ manifiesto: { contribuciones: { "2026-05": { ffep: 1765 } } }, contribucionesVivas: vivas }).errores[0]).toMatch(
      /no hay ninguna tabla de contribuciones anterior/
    );
  });

  describe("el mes que cambian las alícuotas: regímenes nuevos", () => {
    const entrada = (regimenes) => ({ contribuciones: { "2026-10": { ffep: 1971, bases_art9: { minima: 146759.98, maxima: 4769631.49 }, regimenes } } });
    const copia = (x) => structuredClone(x);
    // Los de septiembre con el SIPA del primero un punto más bajo, y un tercero nuevo.
    const nuevos = () => {
      const r = copia(tablaSep.regimenes);
      r.resto_mipyme.conceptos.find((c) => c.id === "sipa").alicuota = 0.0977;
      r.resto_mipyme.label = "MiPyME (17%)";
      r.otro_regimen = { label: "Otro régimen", predeterminado: false, conceptos: copia(tablaSep.regimenes.resto_mipyme.conceptos) };
      return r;
    };
    const plan = (regimenes) => planDeCarga({ manifiesto: entrada(regimenes), contribucionesVivas: vivas });

    it("reemplazan a los de la tabla anterior; lo demás se copia igual", () => {
      const p = plan(nuevos());
      expect(p.errores).toEqual([]);
      const [e] = p.escritos;
      expect(e.campos.regimenes).toEqual(nuevos());
      expect(e.campos.universales.find((u) => u.id === "scvo")).toEqual(tablaSep.universales.find((u) => u.id === "scvo"));
      expect(e.campos.detraccion).toEqual(tablaSep.detraccion);
      expect(e.campos.criterios_contables).toEqual(tablaSep.criterios_contables);
      expect(e.titulo).toContain("regímenes: resto_mipyme, servicios_comercio_grande, otro_regimen (antes: resto_mipyme, servicios_comercio_grande)");
    });

    it("avisa qué régimen cambia, con sus alícuotas de antes y de ahora, y cuál es nuevo", () => {
      const avisos = plan(nuevos()).avisos.join("\n");
      expect(avisos).toContain('cambia el régimen "MiPyME (17%)" (resto_mipyme), que se llamaba "Resto de actividades y MiPyME (18%)"');
      expect(avisos).toContain("sipa 9,77 %");
      expect(avisos).toContain("suman 23,00 % (antes: sipa 10,77 %");
      expect(avisos).toContain("sumaban 24,00 %");
      expect(avisos).toContain('régimen nuevo "Otro régimen" (otro_regimen)');
      // El que no cambia no se nombra.
      expect(avisos).not.toContain("servicios_comercio_grande");
    });

    it("avisa si desaparece un régimen o cambia el predeterminado", () => {
      const r = nuevos();
      delete r.servicios_comercio_grande;
      r.resto_mipyme.predeterminado = false;
      r.otro_regimen.predeterminado = true;
      const avisos = plan(r).avisos.join("\n");
      expect(avisos).toContain('desaparece el régimen "Servicios y comercio, empresas grandes (20,40%)" (servicios_comercio_grande)');
      expect(avisos).toContain('el régimen predeterminado pasa de "resto_mipyme" a "otro_regimen"');
    });

    it("las notas (claves con _) no viajan a la base", () => {
      const r = nuevos();
      r._fuente = "Anexo de una resolución";
      r.otro_regimen._nota = "caso raro";
      r.otro_regimen.conceptos[0]._nota = "x";
      const p = plan(r);
      expect(p.errores).toEqual([]);
      expect(p.escritos[0].campos.regimenes).toEqual(nuevos());
    });

    it("si son los mismos de la tabla anterior, lo dice y no los cuenta como cambio", () => {
      const p = plan(copia(tablaSep.regimenes));
      expect(p.errores).toEqual([]);
      expect(p.avisos.join(" ")).toContain('trae "regimenes" y son los mismos de 2026-09');
      expect(p.escritos[0].titulo).not.toContain("regímenes");
    });

    it("pasan por las revisiones del panel: un predeterminado, rubros y bases conocidos, números que se entiendan", () => {
      const con = (cambio) => { const r = nuevos(); cambio(r); return plan(r); };
      const errores = (cambio) => { const p = con(cambio); expect(p.escritos).toEqual([]); return p.errores.join(" | "); };
      expect(errores((r) => { r.otro_regimen.predeterminado = true; })).toContain("más de un régimen predeterminado");
      expect(errores((r) => { r.resto_mipyme.predeterminado = false; })).toContain("Marcá un régimen como predeterminado");
      expect(errores((r) => { r.otro_regimen.conceptos[0].rubro = "fal"; })).toContain("siete rubros");
      expect(errores((r) => { r.otro_regimen.conceptos[0].base = "bruto"; })).toContain('la base "bruto"');
      expect(errores((r) => { r.otro_regimen.conceptos[0].alicuota = "mucho"; })).toContain("no se entiende el número");
      expect(errores((r) => { r.otro_regimen.conceptos = []; })).toContain("no tiene ningún concepto");
      expect(errores((r) => { r.otro_regimen.label = ""; })).toContain('al régimen "otro_regimen" le falta el nombre');
      expect(errores((r) => { r.otro_regimen.conceptos[0].label = " "; })).toContain("hay un concepto al que le falta el nombre");
    });

    it("y tienen que tener la forma que guarda el panel", () => {
      const errores = (cambio) => { const r = nuevos(); cambio(r); const p = plan(r); expect(p.escritos).toEqual([]); return p.errores.join(" | "); };
      const FORMA = "no tienen la forma que guarda el panel";
      expect(errores((r) => { delete r.otro_regimen.conceptos[0].id; })).toContain(FORMA);
      expect(errores((r) => { r.otro_regimen.conceptos[1].id = r.otro_regimen.conceptos[0].id; })).toContain(FORMA);
      expect(errores((r) => { r.otro_regimen.conceptos[0].alicuota = 0.10771234; })).toContain(FORMA); // más de seis decimales
      expect(errores((r) => { r.otro_regimen.conceptos[0].alicuota = 10.77; })).toContain("entre 0 y 100"); // puntos en vez de fracción
      expect(errores((r) => { r.otro_regimen.conceptos[0].norma = "RG 5907"; })).toContain(FORMA);
      expect(errores((r) => { r["Otro Régimen"] = r.otro_regimen; delete r.otro_regimen; })).toContain("minúsculas, números y guiones bajos");
      expect(errores((r) => { r.otro_regimen = "lo mismo que el otro"; })).toContain('"label" y la lista de "conceptos"');
      expect(plan({}).errores.join(" ")).toContain("al menos un régimen");
      expect(plan([]).errores.join(" ")).toContain("al menos un régimen");
    });
  });

  it("las escalas van antes que el convenio, y el convenio antes que las contribuciones", () => {
    const plan = planDeCarga({
      manifiesto: {
        convenio: comercio.id,
        escalas: { "2026-10": { csv: "o.csv" } },
        contribuciones: { "2026-10": { ffep: 1971, bases_art9: { minima: 1, maxima: 2 } } },
      },
      csv: { "o.csv": csvDesdeSep(1.02) },
      convenio: comercio,
      escalasVivas: escalasComercio,
      contribucionesVivas: vivas,
    });
    expect(plan.errores).toEqual([]);
    expect(plan.escritos.map((e) => e.ruta.split("/")[0])).toEqual(["convenios", "convenios", "parametros_contribuciones"]);
  });
});
