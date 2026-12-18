// test/cargaDeReglas.test.js
// Las reglas de un convenio por la API de cargas (18/12/2026): el dueño
// preguntó por qué las de Camioneros no iban por la API como las escalas y
// eligió ampliarla. Acá se prueba que por ese camino se publica lo mismo que
// guardaría el panel con "Cargar reglas desde una copia", que lo que el panel
// no guardaría no pasa, y que de un convenio se escriben sólo sus reglas y
// las preguntas que nacen de ellas.
//
// La copia es la de verdad: docs/acuerdos/camioneros-2026-12-conceptos. El
// convenio "publicado" se arma acá, sacándole dos conceptos a esa copia: los
// fixtures de producción se recapturan después de cada carga y dejarían de
// ser "lo de antes".

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { revisarCopiaDeReglas, revisarReglasContraEscalas, CAMPOS_DEL_CONVENIO_CON_REGLAS } from "../lib/cargaDeReglas.js";
import { planDeCarga } from "../lib/cargaDeMes.js";
import { atenderCarga, CAMPOS_DEL_CONVENIO_QUE_ESCRIBE } from "../lib/apiDeCargas.js";
import { aplicarCopiaDeReglas, formToConvenio, cambiosDeReglas } from "../lib/convenioForm.js";
import { CAMPOS_DEL_CONVENIO_AL_PUBLICAR } from "../lib/publicarEscala.js";
import { generarCsvEscala } from "../lib/escalaCsv.js";
import { procesarRecibo } from "../lib/motorLiquidacion.js";
import { valoresIniciales } from "../lib/inputsIniciales.js";
import copia from "../docs/acuerdos/camioneros-2026-12-conceptos/convenio.json";
import carga from "../docs/acuerdos/camioneros-2026-12-conceptos/carga.json";
import escalasDeProduccion from "./fixtures/camioneros-cct-40-89.escalas.json";

const ID = "camioneros-cct-40-89";
const ARCHIVO = "convenio.json";
const MESES = ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"];
const VALOR_NUEVO = "servicio_eventual_larga_distancia";
const ordenado = (x) => (Array.isArray(x) ? x.map(ordenado) : x && typeof x === "object" ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, ordenado(x[k])])) : x);
const fijas = (doc) => doc.inputs_requeridos.filter((i) => !i.origen);
const queNacen = (doc) => doc.inputs_requeridos.filter((i) => i.origen);

/** Lo publicado antes de la carga: la copia sin los bitrenes ni la limpieza de pozos, y con mudanzas en el 10 %. */
function publicado() {
  const doc = structuredClone(copia);
  delete doc.reglas_calculo.adicionales_por_unidad.bitrenes;
  delete doc.reglas_calculo.adicionales_por_unidad.limpieza_pozos;
  doc.reglas_calculo.adicionales_remunerativos.mudanzas.porcentaje = 0.1;
  doc.inputs_requeridos = doc.inputs_requeridos.filter((i) => !["bitrenes", "pozos"].includes(i.id));
  return { ...doc, ultimo_periodo: "2026-12", ultimo_periodo_nombre: "Diciembre 2026" };
}

// Las seis escalas publicadas, con y sin el valor que la carga de la carpeta les suma.
const sinElValor = Object.fromEntries(MESES.map((p) => {
  const { [VALOR_NUEVO]: _ya, ...otros } = escalasDeProduccion[p].valores_del_periodo;
  return [p, { ...escalasDeProduccion[p], valores_del_periodo: otros }];
}));
const conElValor = Object.fromEntries(MESES.map((p) => [p, { ...sinElValor[p], valores_del_periodo: { ...sinElValor[p].valores_del_periodo, ...carga.escalas[p].valores_del_periodo } }]));

const revisar = (laCopia, convenio = publicado()) => revisarCopiaDeReglas({ convenio, copia: laCopia, nombre: ARCHIVO });
/** La copia de la carpeta con un cambio. */
const conCambio = (cambiar) => { const doc = structuredClone(copia); cambiar(doc); return doc; };

describe("la copia de un convenio, por el camino del panel", () => {
  it("lo publicado de estos tests es un convenio que el panel guardaría tal cual", () => {
    const r = revisar(publicado());
    expect(r.errores).toEqual([]);
    expect(r.avisos).toEqual([]);
    expect(r.cambia).toBe(false);
  });

  it("deja las reglas de la copia y las preguntas que nacen de ellas, y nada más", () => {
    const antes = publicado();
    const r = revisar(copia, antes);
    expect(r.errores).toEqual([]);
    expect(r.cambia).toBe(true);
    expect(ordenado(r.convenio.reglas_calculo)).toEqual(ordenado(copia.reglas_calculo));
    expect(r.convenio.inputs_requeridos).toEqual(copia.inputs_requeridos);
    const { reglas_calculo: _r, inputs_requeridos: _i, ...loDemas } = r.convenio;
    const { reglas_calculo: _r2, inputs_requeridos: _i2, ...loDemasDeAntes } = antes;
    expect(loDemas).toEqual(loDemasDeAntes);
  });

  it("es lo mismo que guarda el panel con \"Cargar reglas desde una copia\"", () => {
    const antes = publicado();
    const { original, form } = aplicarCopiaDeReglas(antes, copia);
    const delPanel = formToConvenio(form, original);
    const r = revisar(copia, antes);
    expect(ordenado(r.convenio.reglas_calculo)).toEqual(ordenado(delPanel.reglas_calculo));
    expect(r.convenio.inputs_requeridos).toEqual(delPanel.inputs_requeridos);
    // Y dice lo que cambia con los mismos renglones.
    expect(r.avisos).toEqual(cambiosDeReglas(antes, delPanel));
    expect(r.avisos).toEqual([
      "Adicionales, cambian (1): Adicional expresos, mudanzas y encomiendas (16%, ítem 5.10.4).",
      "Por día, km, viaje, vez o mes, nuevos (2): Adicional bitrenes; Limpieza de pozos, depósitos o tanques (ítem 6.2.1).",
      "Preguntas nuevas (2): Limpieza de pozos, depósitos o tanques; Adicional bitrenes.",
    ]);
  });

  it("las preguntas fijas quedan como están publicadas, con sus categorías", () => {
    const antes = publicado();
    antes.inputs_requeridos = antes.inputs_requeridos.map((i) => (i.id === "categoria" ? { ...i, opciones: [...i.opciones, "Categoría de enero"], default: "Categoría de enero" } : i));
    const r = revisar(copia, antes);
    expect(r.errores).toEqual([]);
    expect(r.avisos.filter((a) => a.includes("fija"))).toEqual([]);
    expect(fijas(r.convenio)).toEqual(fijas(antes));
    expect(r.convenio.inputs_requeridos.find((i) => i.id === "categoria").opciones).toContain("Categoría de enero");
  });

  it("si la copia trae distinta una pregunta fija, queda la publicada y lo avisa", () => {
    const otra = conCambio((doc) => { doc.inputs_requeridos.find((i) => i.id === "antiguedad_años").label = "Antigüedad"; });
    const antes = publicado();
    const r = revisar(otra, antes);
    expect(r.errores).toEqual([]);
    expect(r.avisos).toContain('"convenio.json" trae distinta la pregunta fija "antiguedad_años": queda como está publicada. Las preguntas fijas no se cambian por acá.');
    expect(fijas(r.convenio)).toEqual(fijas(antes));
  });

  it("con lo que ya está publicado no cambia nada", () => {
    const r = revisar(copia, { ...structuredClone(copia), ultimo_periodo: "2026-12" });
    expect(r.errores).toEqual([]);
    expect(r.avisos).toEqual([]);
    expect(r.cambia).toBe(false);
  });
});

describe("lo que el panel no guardaría, no pasa", () => {
  const unError = (laCopia, patron) => {
    const r = revisar(laCopia);
    expect(r.errores, JSON.stringify(r.errores)).toHaveLength(1);
    expect(r.errores[0]).toMatch(patron);
    expect(r.convenio).toBeNull();
    expect(r.cambia).toBe(false);
  };

  it("un archivo que no es la copia de un convenio, o que es la de otro", () => {
    unError([], /no es la copia de un convenio/);
    unError({ id: ID, reglas_calculo: {} }, /tiene que traer "reglas_calculo" y "inputs_requeridos"/);
    unError({ id: ID, reglas_calculo: [], inputs_requeridos: [] }, /no es la copia de un convenio/);
    unError(conCambio((doc) => { doc.id = "comercio-cct-130-75"; }), /es la copia de "comercio-cct-130-75" y la carga es de "camioneros-cct-40-89"/);
    unError(conCambio((doc) => { delete doc.id; }), /es la copia de "un convenio sin id"/);
  });

  it("una pregunta sin id, o dos veces la misma", () => {
    unError(conCambio((doc) => { doc.inputs_requeridos.push({ tipo: "boolean", label: "Sin id" }); }), /hay una pregunta sin "id"/);
    unError(conCambio((doc) => { doc.inputs_requeridos.push({ ...doc.inputs_requeridos[0] }); }), /trae dos veces la pregunta "categoria"/);
  });

  it("una regla que el modelo no tiene", () => {
    unError(conCambio((doc) => { doc.reglas_calculo.plus_inventado = { porcentaje: 0.5 }; }), /la regla "plus_inventado" no existe en el modelo/);
  });

  it("un nombre que en JavaScript ya es otra cosa no pasa por regla ni se pierde callado", () => {
    // Con un objeto escrito a mano la clave "__proto__" no queda como propia: hay que leerla de un texto, como llega el archivo.
    const deTexto = (buscar, poner) => JSON.parse(JSON.stringify(copia).replace(buscar, poner));
    unError(deTexto('"jornada":', '"__proto__":'), /la regla "__proto__" no existe en el modelo/);
    unError(deTexto('"jornada":', '"constructor":'), /la regla "constructor" no existe en el modelo/);
    // Un adicional con ese nombre: el formulario no lo puede guardar, y se dice en vez de publicar el convenio sin él.
    const sinCaudales = revisar(deTexto('"caudales":', '"__proto__":'));
    expect(sinCaudales.errores.length).toBeGreaterThan(0);
    expect(sinCaudales.convenio).toBeNull();
    expect({}.label).toBeUndefined();
    expect({}.porcentaje).toBeUndefined();
  });

  it("una opción que no es ninguna de las del modelo: en el panel sale de un desplegable, en un archivo se escribe", () => {
    const con = (cambiar) => revisar(conCambio(cambiar)).errores;
    expect(con((doc) => { doc.reglas_calculo.adicionales_por_unidad.comida.unidad = "hora"; })).toEqual([
      'adicionales_por_unidad.comida.unidad dice "hora", que no es una de sus opciones (dia, km, viaje, vez, mes).',
    ]);
    expect(con((doc) => { doc.reglas_calculo.adicionales_remunerativos.caudales.aplica_sobre = "todo"; })[0]).toMatch(/adicionales_remunerativos\.caudales\.aplica_sobre dice "todo"/);
    expect(con((doc) => { Object.values(doc.reglas_calculo.retenciones_sindicales)[0].base = "bruto"; })[0]).toMatch(/\.base dice "bruto", que no es una de sus opciones \(remunerativo, remunerativo_habitual/);
    expect(con((doc) => { Object.values(doc.reglas_calculo.contribuciones_convenio)[0].rubro = "impuestos"; })[0]).toMatch(/\.rubro dice "impuestos", que no es una de sus opciones \(sindical, seguridad_social/);
    expect(con((doc) => { doc.reglas_calculo.antiguedad.aplica_sobre = "remunerativo"; })[0]).toMatch(/antiguedad\.aplica_sobre dice "remunerativo"/);
  });

  it("un campo que el panel no guarda, y dice cuál", () => {
    unError(
      conCambio((doc) => { doc.reglas_calculo.adicionales_remunerativos.caudales.tope = 5; }),
      /no es lo que el panel guardaría: reglas_calculo\.adicionales_remunerativos\.caudales\.tope \(el panel no lo guarda\)\. Partí de la copia que descarga el panel\./
    );
    // El modelo lo tiene y el motor lo lee, pero el panel todavía no lo guarda (docs/criterio.md): por acá tampoco.
    unError(
      conCambio((doc) => { Object.values(doc.reglas_calculo.retenciones_sindicales)[0].depende_de = "afiliado_sindicato"; }),
      /retenciones_sindicales\.[a-z0-9_]+\.depende_de \(el panel no lo guarda\)/
    );
    unError(conCambio((doc) => { doc.reglas_calculo.no_remunerativo_genera_sac = false; }), /reglas_calculo\.no_remunerativo_genera_sac \(el panel no lo guarda\)/);
  });

  it("un número que el panel guardaría distinto", () => {
    unError(
      conCambio((doc) => { doc.reglas_calculo.adicionales_remunerativos.caudales.porcentaje = 0.20000004; }),
      /reglas_calculo\.adicionales_remunerativos\.caudales\.porcentaje \(dice 0\.20000004 y el panel guardaría 0\.2\)/
    );
  });

  it("una pregunta que no nace de ninguna regla, una que falta, o una con un campo de más", () => {
    unError(
      conCambio((doc) => { doc.inputs_requeridos.push({ id: "suelta", tipo: "boolean", label: "¿Suelta?", default: false, origen: "adicional" }); }),
      /la pregunta "suelta" \(no nace de ninguna regla de la copia\)/
    );
    unError(
      conCambio((doc) => { doc.inputs_requeridos.find((i) => i.id === "pernoctes").maximo = 31; }),
      /la pregunta "pernoctes"\.maximo \(el panel no lo guarda\)/
    );
    // Sin la pregunta de la cantidad, el formulario no tiene qué preguntar: frena con su propio mensaje.
    const sinPregunta = revisar(conCambio((doc) => { doc.inputs_requeridos = doc.inputs_requeridos.filter((i) => i.id !== "pozos"); }));
    expect(sinPregunta.errores.join(" ")).toMatch(/Limpieza de pozos, depósitos o tanques \(ítem 6\.2\.1\)": escribí la pregunta que pide la cantidad/);
  });

  it("un adicional colgado de una pregunta que el convenio no hace", () => {
    const r = revisar(conCambio((doc) => { doc.reglas_calculo.adicionales_remunerativos.caudales.depende_de = "no_existe"; }));
    expect(r.errores.join(" ")).toMatch(/depende de la pregunta "no_existe", que este convenio no hace/);
  });

  it("un jornal de una categoría que el convenio no tiene", () => {
    const r = revisar(conCambio((doc) => { doc.reglas_calculo.adicionales_por_unidad.control_descarga.jornal_de = "Chofer de otra planilla"; }));
    expect(r.errores.join(" ")).toMatch(/el jornal es de "Chofer de otra planilla", que no es una categoría de este convenio/);
  });

  it("las preguntas fijas no se agregan ni se sacan por acá", () => {
    unError(
      conCambio((doc) => { doc.inputs_requeridos.unshift({ id: "zona", tipo: "select", label: "Zona", default: "A", opciones: ["A", "B"] }); }),
      /trae la pregunta fija "zona", que el convenio publicado no tiene/
    );
    unError(
      conCambio((doc) => { doc.inputs_requeridos = doc.inputs_requeridos.filter((i) => i.id !== "horas_extras_100"); }),
      /le falta la pregunta fija "horas_extras_100", que el convenio publicado tiene/
    );
  });

  it("ni la que el formulario agrega solo: si las reglas piden la afiliación y el convenio no la pregunta, va desde /admin", () => {
    const sinAfiliacion = (doc) => ({ ...doc, inputs_requeridos: doc.inputs_requeridos.filter((i) => i.id !== "afiliado_sindicato") });
    const laCopia = sinAfiliacion(conCambio((doc) => { Object.values(doc.reglas_calculo.retenciones_sindicales)[0].condicion = "solo_afiliado"; }));
    const r = revisar(laCopia, sinAfiliacion(publicado()));
    expect(r.errores).toEqual(['las reglas de "convenio.json" necesitan la pregunta fija "afiliado_sindicato", que el convenio no tiene. Guardalas desde /admin, que la agrega.']);
  });

  it("muchas diferencias se nombran de a seis", () => {
    const r = revisar(conCambio((doc) => { for (const regla of Object.values(doc.reglas_calculo.adicionales_remunerativos)) regla.sobra = 1; }));
    expect(r.errores).toHaveLength(1);
    expect(r.errores[0]).toMatch(/; y 2 más\. Partí de la copia/);
  });
});

describe("las reglas nuevas, contra las escalas publicadas", () => {
  const contra = (escalas, convenio = copia, antes = publicado()) => revisarReglasContraEscalas({ convenio, publicado: antes, escalas });
  const sinValorEn = (clave, meses) => Object.fromEntries(MESES.map((p) => {
    if (!meses.includes(p)) return [p, conElValor[p]];
    const { [clave]: _fuera, ...otros } = conElValor[p].valores_del_periodo;
    return [p, { ...conElValor[p], valores_del_periodo: otros }];
  }));

  it("con las seis escalas completas, pasan sin avisos", () => {
    expect(contra(conElValor)).toEqual({ errores: [], avisos: [] });
  });

  it("si al último mes le falta un valor que las reglas usan, frena y dice cómo sumarlo", () => {
    const r = contra(sinElValor);
    expect(r.errores).toEqual([
      'la escala de 2026-12 no trae el valor "servicio_eventual_larga_distancia", que usa "Viático por servicio eventual de larga distancia (ítem 5.1.15)". Sumáselo en esta misma carga: una entrada de "escalas" sin "csv", con "valores_del_periodo".',
    ]);
    expect(r.avisos).toEqual([
      '2026-07, 2026-08, 2026-09, 2026-10 y 2026-11 no traen el valor "servicio_eventual_larga_distancia", que usa "Viático por servicio eventual de larga distancia (ítem 5.1.15)": quien cargue ese concepto en esos meses no va a ver el recibo.',
    ]);
  });

  it("si le falta a un mes anterior, avisa y no frena: un concepto nuevo puede no tener importe en los meses de antes", () => {
    const r = contra(sinValorEn(VALOR_NUEVO, ["2026-07"]));
    expect(r.errores).toEqual([]);
    expect(r.avisos).toEqual([
      '2026-07 no trae el valor "servicio_eventual_larga_distancia", que usa "Viático por servicio eventual de larga distancia (ítem 5.1.15)": quien cargue ese concepto en ese mes no va a ver el recibo.',
    ]);
  });

  it("la categoría de la que sale un jornal tiene que estar, con su básico, en el último mes", () => {
    const sinPrimera = (meses) => Object.fromEntries(MESES.map((p) => {
      if (!meses.includes(p)) return [p, conElValor[p]];
      const { "Conductor de primera categoría": _fuera, ...otras } = conElValor[p].categorias;
      return [p, { ...conElValor[p], categorias: otras }];
    }));
    const enElUltimo = contra(sinPrimera(["2026-12"]));
    expect(enElUltimo.errores).toHaveLength(1);
    expect(enElUltimo.errores[0]).toMatch(/^la escala de 2026-12 no trae la categoría "Conductor de primera categoría" con su básico: de ahí sale el jornal de "/);
    const enUnoDeAntes = contra(sinPrimera(["2026-08"]));
    expect(enUnoDeAntes.errores).toEqual([]);
    expect(enUnoDeAntes.avisos).toHaveLength(1);
    expect(enUnoDeAntes.avisos[0]).toMatch(/^2026-08 no trae la categoría "Conductor de primera categoría" con su básico, que usa "/);
  });

  it("un mes anterior al que le falta el importe de algo que se cobra sin tocar nada: ahí el recibo no sale, y frena", () => {
    // El servicio eventual, con cinco días ya cargados al abrir la calculadora.
    const conDiasPuestos = conCambio((doc) => { doc.inputs_requeridos.find((i) => i.id === "dias_servicio_eventual").default = 5; });
    const r = contra(sinValorEn(VALOR_NUEVO, ["2026-07", "2026-08"]), conDiasPuestos);
    expect(r.errores).toHaveLength(1);
    expect(r.errores[0]).toMatch(/^con las reglas nuevas, el recibo de 2026-07 y 2026-08 \(".+", sin tocar nada\) no sale: El adicional "Viático por servicio eventual de larga distancia \(ítem 5\.1\.15\)" usa el valor "servicio_eventual_larga_distancia" y la escala de este período no lo trae/);
    // Con los días en cero, que es como va, esos dos meses sólo se avisan.
    expect(contra(sinValorEn(VALOR_NUEVO, ["2026-07", "2026-08"])).errores).toEqual([]);
  });

  it("lo que ya no salía con las reglas publicadas no es de esta carga: se avisa", () => {
    // A julio le falta la comida, que las reglas de antes también usan con 22 días puestos.
    const r = contra(sinValorEn("comida", ["2026-07"]));
    expect(r.errores).toEqual([]);
    expect(r.avisos).toHaveLength(2);
    expect(r.avisos[0]).toMatch(/^2026-07 no trae el valor "comida"/);
    expect(r.avisos[1]).toMatch(/^el recibo de 2026-07 \(".+", sin tocar nada\) ya no salía antes de esta carga: El adicional "Comida \(ítem 4\.1\.12\)" usa el valor "comida"/);
  });

  it("en el último mes las reglas corren enteras: lo que frena recién al tildar una casilla también se ve", () => {
    // Pasa por el modelo y por el formulario del panel: las dos bases existen. Pero en Camioneros la
    // antigüedad va sobre básico más adicionales, y un adicional sobre básico más antigüedad es circular.
    const circular = conCambio((doc) => { doc.reglas_calculo.adicionales_remunerativos.caudales.aplica_sobre = "basico_mas_antiguedad"; });
    expect(revisar(circular).errores).toEqual([]);
    expect(contra(conElValor, circular).errores).toEqual([
      'con las reglas nuevas, el recibo de 2026-12 ("Conductor de primera categoría", con todas las casillas tildadas y una unidad de cada concepto) no sale: ' +
        'El adicional "Adicional transporte de caudales (20%, ítem 5.1.13)" se calcula sobre básico más antigüedad, pero en este convenio la antigüedad se calcula sobre básico más adicionales: es circular. Revisalo en el panel de administración.',
    ]);
    // Sin tocar nada, ese recibo sale: por eso no alcanza con probarlo como se abre.
    expect(() => procesarRecibo(circular, conElValor["2026-12"], valoresIniciales(circular.inputs_requeridos), null, { periodo: "2026-12" })).not.toThrow();
  });

  it("un convenio sin escalas no se puede probar, y lo dice", () => {
    expect(contra({})).toEqual({ errores: [], avisos: ["el convenio no tiene escalas publicadas: las reglas no se probaron con ningún mes."] });
  });
});

describe("planDeCarga: las reglas de un convenio", () => {
  const json = { [ARCHIVO]: JSON.stringify(copia) };
  const planear = ({ manifiesto = { convenio: ID, reglas: ARCHIVO }, convenio = publicado(), escalasVivas = conElValor, ...resto } = {}) =>
    planDeCarga({ manifiesto, json, convenio, escalasVivas, ...resto });

  it("escribe del convenio sólo las reglas y las preguntas, y dice qué cambia", () => {
    const plan = planear();
    expect(plan.errores).toEqual([]);
    expect(plan.escritos).toHaveLength(1);
    const [escrito] = plan.escritos;
    expect(escrito.ruta).toBe(`convenios/${ID}`);
    expect(escrito.mascara).toEqual(CAMPOS_DEL_CONVENIO_CON_REGLAS);
    expect(Object.keys(escrito.campos)).toEqual(CAMPOS_DEL_CONVENIO_CON_REGLAS);
    expect(escrito.reemplaza).toBe(true);
    expect(escrito.titulo).toBe(`convenio ${ID}: las reglas de "convenio.json"`);
    expect(ordenado(escrito.campos.reglas_calculo)).toEqual(ordenado(copia.reglas_calculo));
    expect(escrito.campos.inputs_requeridos).toEqual(copia.inputs_requeridos);
    expect(plan.avisos).toEqual([
      "Reglas: Adicionales, cambian (1): Adicional expresos, mudanzas y encomiendas (16%, ítem 5.10.4).",
      "Reglas: Por día, km, viaje, vez o mes, nuevos (2): Adicional bitrenes; Limpieza de pozos, depósitos o tanques (ítem 6.2.1).",
      "Reglas: Preguntas nuevas (2): Limpieza de pozos, depósitos o tanques; Adicional bitrenes.",
    ]);
  });

  it("la carga de la carpeta, entera: los valores que suma cuentan para las reglas que los usan", () => {
    const manifiesto = { ...carga, reglas: ARCHIVO };
    const plan = planear({ manifiesto, escalasVivas: sinElValor });
    expect(plan.errores).toEqual([]);
    expect(plan.escritos.map((e) => [e.ruta, e.mascara])).toEqual([
      ...MESES.map((p) => [`convenios/${ID}/escalas/${p}`, ["valores_del_periodo"]]),
      [`convenios/${ID}`, CAMPOS_DEL_CONVENIO_CON_REGLAS],
    ]);
    // Sin los valores, las mismas reglas no pasan.
    const sinLosValores = planear({ escalasVivas: sinElValor });
    expect(sinLosValores.escritos).toEqual([]);
    expect(sinLosValores.errores).toHaveLength(1);
    expect(sinLosValores.errores[0]).toMatch(/^Reglas: la escala de 2026-12 no trae el valor "servicio_eventual_larga_distancia"/);
  });

  it("con los valores ya publicados, la carga de la carpeta escribe sólo el convenio", () => {
    const plan = planear({ manifiesto: { ...carga, reglas: ARCHIVO } });
    expect(plan.errores).toEqual([]);
    expect(plan.escritos.map((e) => e.ruta)).toEqual([`convenios/${ID}`]);
    expect(plan.avisos.filter((a) => a.startsWith("Escala "))).toEqual(MESES.map((p) => `Escala ${p}: los valores ya están publicados tal cual; no se toca.`));
  });

  it("si las reglas ya están publicadas, no escribe nada y lo dice", () => {
    const plan = planear({ convenio: { ...structuredClone(copia), ultimo_periodo: "2026-12" } });
    expect(plan.errores).toEqual([]);
    expect(plan.escritos).toEqual([]);
    expect(plan.avisos).toEqual(['Reglas: "convenio.json" trae las reglas que ya están publicadas; no se toca.']);
  });

  it("en la misma carga que un mes nuevo: el mes se revisa contra las reglas nuevas, y del convenio hay una sola escritura", () => {
    const diciembre = conElValor["2026-12"];
    const csv = { "enero.csv": generarCsvEscala(Object.keys(diciembre.categorias), diciembre.categorias) };
    const enero = (valores) => ({ convenio: ID, reglas: ARCHIVO, escalas: { "2027-01": { csv: "enero.csv", valores_del_periodo: valores } } });

    const plan = planear({ manifiesto: enero(diciembre.valores_del_periodo), csv });
    expect(plan.errores).toEqual([]);
    expect(plan.escritos.map((e) => e.ruta)).toEqual([`convenios/${ID}/escalas/2027-01`, `convenios/${ID}`]);
    const delConvenio = plan.escritos[1];
    expect(delConvenio.mascara).toEqual(["reglas_calculo", ...CAMPOS_DEL_CONVENIO_AL_PUBLICAR]);
    expect(Object.keys(delConvenio.campos)).toEqual(delConvenio.mascara);
    expect(delConvenio.titulo).toBe(`convenio ${ID}: las reglas de "convenio.json"; escalas hasta 2027-01 "Enero 2027"`);
    expect(delConvenio.campos.ultimo_periodo).toBe("2027-01");
    expect(ordenado(delConvenio.campos.reglas_calculo)).toEqual(ordenado(copia.reglas_calculo));
    // Las preguntas nuevas, con las categorías que trae el mes nuevo.
    expect(queNacen({ inputs_requeridos: delConvenio.campos.inputs_requeridos })).toEqual(queNacen(copia));
    expect([...delConvenio.campos.inputs_requeridos.find((i) => i.id === "categoria").opciones].sort()).toEqual(Object.keys(diciembre.categorias).sort());

    // Enero sin el importe de los bitrenes, que las reglas de antes no usaban: lo piden las nuevas.
    const { adicional_bitrenes: _fuera, ...sinBitrenes } = diciembre.valores_del_periodo;
    const incompleto = planear({ manifiesto: enero(sinBitrenes), csv });
    expect(incompleto.escritos).toEqual([]);
    expect(incompleto.errores).toEqual(['Escala 2027-01: Falta el valor del período "adicional_bitrenes", que usa el adicional "Adicional bitrenes". Sin él la calculadora de este mes no funciona.']);
    // Sin las reglas nuevas, ese mismo enero se publicaba.
    expect(planear({ manifiesto: { convenio: ID, escalas: enero(sinBitrenes).escalas }, csv }).errores).toEqual([]);
  });

  it("frena si no dice el archivo, si falta, si no es JSON o si el convenio no existe", () => {
    const errores = (cambios) => planear(cambios).errores;
    expect(errores({ manifiesto: { convenio: ID, reglas: "" } })).toEqual(['Reglas: "reglas" tiene que ser el nombre del archivo con la copia del convenio, por ejemplo "convenio.json".']);
    expect(errores({ manifiesto: { convenio: ID, reglas: { reglas_calculo: {} } } })).toEqual(['Reglas: "reglas" tiene que ser el nombre del archivo con la copia del convenio, por ejemplo "convenio.json".']);
    expect(errores({ manifiesto: { convenio: ID, reglas: "otro.json" } })).toEqual(['Reglas: falta el archivo "otro.json".']);
    expect(planDeCarga({ manifiesto: { convenio: ID, reglas: ARCHIVO }, json: { [ARCHIVO]: "{ esto no cierra" }, convenio: publicado(), escalasVivas: conElValor }).errores).toEqual(['Reglas: "convenio.json" no es un JSON que se pueda leer.']);
    expect(errores({ manifiesto: { reglas: ARCHIVO } })).toEqual(['El carga.json no dice el "convenio" al que pertenecen las reglas.']);
    expect(errores({ convenio: null })).toEqual([`El convenio "${ID}" no existe en la base.`]);
  });

  it("los errores de la copia llegan con su nombre adelante y no se escribe nada, tampoco lo demás de la carga", () => {
    const rota = conCambio((doc) => { doc.reglas_calculo.adicionales_por_unidad.comida.unidad = "hora"; });
    const plan = planDeCarga({ manifiesto: { ...carga, reglas: ARCHIVO }, json: { [ARCHIVO]: JSON.stringify(rota) }, convenio: publicado(), escalasVivas: sinElValor });
    expect(plan.errores).toEqual(['Reglas: adicionales_por_unidad.comida.unidad dice "hora", que no es una de sus opciones (dia, km, viaje, vez, mes).']);
    expect(plan.escritos).toEqual([]);
  });

  it("un archivo guardado con la marca de orden de bytes se lee igual", () => {
    const plan = planDeCarga({ manifiesto: { convenio: ID, reglas: ARCHIVO }, json: { [ARCHIVO]: `\uFEFF${JSON.stringify(copia)}` }, convenio: publicado(), escalasVivas: conElValor });
    expect(plan.errores).toEqual([]);
    expect(plan.escritos).toHaveLength(1);
  });

  it("el id del convenio es el del documento, aunque el campo no esté guardado adentro", () => {
    const { id: _id, ...sinId } = publicado();
    const plan = planear({ convenio: sinId });
    expect(plan.errores).toEqual([]);
    expect(Object.keys(plan.escritos[0].campos)).toEqual(CAMPOS_DEL_CONVENIO_CON_REGLAS);
  });

  it("una carga sin reglas sigue igual: del convenio, los tres campos de siempre", () => {
    const diciembre = conElValor["2026-12"];
    const plan = planDeCarga({
      manifiesto: { convenio: ID, escalas: { "2027-01": { csv: "enero.csv", valores_del_periodo: diciembre.valores_del_periodo } } },
      csv: { "enero.csv": generarCsvEscala(Object.keys(diciembre.categorias), diciembre.categorias) },
      convenio: publicado(),
      escalasVivas: conElValor,
    });
    expect(plan.errores).toEqual([]);
    expect(plan.escritos[1].mascara).toEqual(CAMPOS_DEL_CONVENIO_AL_PUBLICAR);
    expect(plan.escritos[1].titulo).toBe(`convenio ${ID}: escalas hasta 2027-01 "Enero 2027"`);
  });
});

describe("API de cargas: las reglas de un convenio", () => {
  const CLAVE = "k".repeat(48);
  const AHORA = new Date("2026-12-18T22:10:00.000Z");
  const json = { [ARCHIVO]: JSON.stringify(copia) };
  const manifiesto = { convenio: ID, reglas: ARCHIVO };

  function armar(convenio = publicado()) {
    const escrituras = [];
    const lecturas = [];
    const estado = { convenio, escalasVivas: Object.fromEntries(MESES.map((p) => [p, { id: p, ...conElValor[p] }])), contribucionesVivas: {} };
    const pedir = (cuerpo) => atenderCarga({
      autorizacion: `Bearer ${CLAVE}`,
      leerCuerpo: async () => JSON.stringify(cuerpo),
      entorno: { clave: CLAVE },
      base: { leer: async (m) => { lecturas.push(m); return estado; }, escribir: async (c) => { escrituras.push(c); } },
      ahora: AHORA,
    });
    return { pedir, escrituras, lecturas };
  }

  it("el ensayo devuelve el plan con su huella y no escribe", async () => {
    const { pedir, escrituras } = armar();
    const r = await pedir({ manifiesto, json });
    expect(r.status).toBe(200);
    expect(r.cuerpo.modo).toBe("ensayo");
    expect(r.cuerpo.escritos).toEqual([{ ruta: `convenios/${ID}`, reemplaza: true, titulo: `convenio ${ID}: las reglas de "convenio.json"` }]);
    expect(r.cuerpo.avisos).toEqual(planDeCarga({ manifiesto, json, convenio: publicado(), escalasVivas: conElValor }).avisos);
    expect(r.cuerpo.borra).toEqual([]);
    expect(r.cuerpo.huella).toMatch(/^[0-9a-f]{64}$/);
    expect(escrituras).toEqual([]);
  });

  it("aplicar escribe los dos campos y deja en el respaldo las reglas y las preguntas de antes", async () => {
    const antes = publicado();
    const { pedir, escrituras } = armar(antes);
    const { huella } = (await pedir({ manifiesto, json })).cuerpo;
    const r = await pedir({ manifiesto, json, aplicar: true, huella });
    expect(r.status).toBe(200);
    expect(r.cuerpo.modo).toBe("aplicado");
    expect(escrituras).toHaveLength(1);
    const [{ escritos, respaldo }] = escrituras;
    expect(escritos).toHaveLength(1);
    expect(escritos[0].ruta).toBe(`convenios/${ID}`);
    expect(escritos[0].mascara).toEqual(CAMPOS_DEL_CONVENIO_CON_REGLAS);
    expect(Object.keys(escritos[0].campos)).toEqual(CAMPOS_DEL_CONVENIO_CON_REGLAS);
    expect(respaldo.ruta).toBe(`cargas/${r.cuerpo.carga}`);
    expect(respaldo.campos.convenio).toBe(ID);
    expect(JSON.parse(respaldo.campos.antes)).toEqual({
      [`convenios/${ID}`]: { reglas_calculo: antes.reglas_calculo, inputs_requeridos: antes.inputs_requeridos },
    });
  });

  it("la huella es del plan: con otra copia, o con otras reglas en la base, no sirve", async () => {
    const { huella } = (await armar().pedir({ manifiesto, json })).cuerpo;
    const otraCopia = { [ARCHIVO]: JSON.stringify(conCambio((doc) => { doc.reglas_calculo.adicionales_remunerativos.caudales.porcentaje = 0.21; })) };
    const conOtraCopia = armar();
    expect((await conOtraCopia.pedir({ manifiesto, json: otraCopia, aplicar: true, huella })).status).toBe(409);
    expect(conOtraCopia.escrituras).toEqual([]);

    const cambiado = publicado();
    cambiado.reglas_calculo.adicionales_remunerativos.residuos.porcentaje = 0.16;
    const conOtraBase = armar(cambiado);
    expect((await conOtraBase.pedir({ manifiesto, json, aplicar: true, huella })).status).toBe(409);
    expect(conOtraBase.escrituras).toEqual([]);
  });

  it("una copia que no pasa da 422 con sus errores, y no escribe", async () => {
    const { pedir, escrituras } = armar();
    const rota = { [ARCHIVO]: JSON.stringify(conCambio((doc) => { doc.reglas_calculo.plus_inventado = {}; })) };
    const r = await pedir({ manifiesto, json: rota, aplicar: true, huella: "x" });
    expect(r.status).toBe(422);
    expect(r.cuerpo.errores).toEqual(['Reglas: la regla "plus_inventado" no existe en el modelo de un convenio.']);
    expect(r.cuerpo.huella).toBeUndefined();
    expect(escrituras).toEqual([]);
  });

  it("lo que ya está publicado no se vuelve a escribir", async () => {
    const { pedir, escrituras } = armar({ ...structuredClone(copia), ultimo_periodo: "2026-12" });
    const ensayo = await pedir({ manifiesto, json });
    expect(ensayo.cuerpo.escritos).toEqual([]);
    const r = await pedir({ manifiesto, json, aplicar: true, huella: ensayo.cuerpo.huella });
    expect(r.status).toBe(200);
    expect(r.cuerpo.modo).toBe("sin_cambios");
    expect(escrituras).toEqual([]);
  });

  it("\"json\" son textos por nombre de archivo, como los CSV", async () => {
    const { pedir, lecturas } = armar();
    for (const mal of [["a"], { "../convenio.json": "{}" }, { [ARCHIVO]: copia }, "convenio.json"]) {
      const r = await pedir({ manifiesto, json: mal });
      expect(r.status, JSON.stringify(mal).slice(0, 40)).toBe(400);
      expect(r.cuerpo.error).toBe('"json" tiene que ser un objeto con el texto de cada archivo, por nombre.');
    }
    expect(lecturas).toEqual([]);
  });

  it("sin el archivo en el pedido, 422: no se publica una carga a medias", async () => {
    const { pedir, escrituras } = armar();
    const r = await pedir({ manifiesto: { ...carga, reglas: ARCHIVO } });
    expect(r.status).toBe(422);
    expect(r.cuerpo.errores).toEqual(['Reglas: falta el archivo "convenio.json".']);
    expect(escrituras).toEqual([]);
  });
});

describe("lo que la cuenta de cargas puede tocar de un convenio", () => {
  const reglas = readFileSync(new URL("../firestore.rules", import.meta.url), "utf8");
  const bloque = reglas.slice(reglas.indexOf("match /convenios/{convenioId}"), reglas.indexOf("match /escalas/{periodo}"));

  it("la API escribe los tres campos de publicar una escala y las reglas, y nada más", () => {
    expect([...CAMPOS_DEL_CONVENIO_QUE_ESCRIBE].sort()).toEqual(["inputs_requeridos", "reglas_calculo", "ultimo_periodo", "ultimo_periodo_nombre"]);
    for (const campo of [...CAMPOS_DEL_CONVENIO_AL_PUBLICAR, ...CAMPOS_DEL_CONVENIO_CON_REGLAS]) expect(CAMPOS_DEL_CONVENIO_QUE_ESCRIBE).toContain(campo);
  });

  it("firestore.rules le deja cambiar esos mismos campos, y sólo cambiar: no crea ni borra un convenio", () => {
    const lista = /allow update: if esCargas\(\)[\s\S]*?hasOnly\(\[([^\]]*)\]\)/.exec(bloque);
    expect(lista, "no se encontró la regla de la cuenta de cargas para los convenios").not.toBeNull();
    const campos = lista[1].split(",").map((c) => c.trim().replace(/^'|'$/g, ""));
    expect(campos.sort()).toEqual([...CAMPOS_DEL_CONVENIO_QUE_ESCRIBE].sort());
    expect(bloque.match(/esCargas\(\)/g)).toHaveLength(1);
    expect(bloque).toMatch(/allow write: if esAdmin\(\);/);
  });
});
