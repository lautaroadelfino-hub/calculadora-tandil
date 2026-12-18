// test/convenioForm.test.js
// Garantiza que editar un convenio por el formulario del admin NO cambia cómo
// calcula el motor: la ida y vuelta (doc -> form -> doc) preserva reglas_calculo,
// y el neto del recibo queda idéntico.

import { describe, it, expect } from "vitest";
import { convenioToForm, formToConvenio, idsDeLista, ErrorDeFormulario } from "../lib/convenioForm.js";
import { procesarRecibo } from "../lib/motorLiquidacion.js";
import convenioComercio from "./fixtures/patron/comercio-cct-130-75.convenio.json";
import escalasComercio from "./fixtures/patron/comercio-cct-130-75.escalas.json";
import camionerosVivo from "./fixtures/camioneros-cct-40-89.convenio.json";
import gastronomicosVivo from "./fixtures/gastronomicos-cct-389-04.convenio.json";
import comercioVivo from "./fixtures/comercio-cct-130-75.convenio.json";

const money = (n) => Math.round(n * 100) / 100;
const sortDeep = (x) => {
  if (Array.isArray(x)) return x.map(sortDeep);
  if (x && typeof x === "object") {
    return Object.keys(x).sort().reduce((o, k) => ((o[k] = sortDeep(x[k])), o), {});
  }
  return x;
};

describe("Editor de convenios por formulario", () => {
  const form = convenioToForm(convenioComercio);
  const reconstruido = formToConvenio(form, convenioComercio);

  it("lee bien los porcentajes (antigüedad 1%, presentismo 8,333%)", () => {
    expect(form.antiguedadPct).toBe(1);
    expect(form.presentismoPct).toBe(8.333);
    expect(form.retenciones).toHaveLength(4);
  });

  it("la ida y vuelta preserva todo lo que el motor lee", () => {
    // Antes esta prueba exigía que el documento volviera IDÉNTICO. Dejó de
    // exigirlo a propósito, por una sola diferencia: la antigüedad se venía
    // guardando con `aplica_sobre: "basico"` y el motor NUNCA leyó ese campo
    // (usa siempre el básico). Era un campo escrito que nadie lee, que es
    // exactamente el error que ya costó dos veces en este proyecto. Ahora el
    // formulario lo limpia al guardar.
    //
    // Lo que sí se sigue exigiendo, que es lo que importa: que no se pierda ni
    // se invente nada de lo que el motor usa de verdad.
    const esperado = sortDeep(convenioComercio.reglas_calculo);
    delete esperado.antiguedad.aplica_sobre;
    expect(sortDeep(reconstruido.reglas_calculo)).toEqual(esperado);
  });

  it("guardar dos veces seguidas da lo mismo que guardar una", () => {
    // La propiedad de fondo: el documento se estabiliza. Si cada guardado lo
    // fuera cambiando un poco, la limpieza de arriba sería una fuga lenta.
    const segundaVuelta = formToConvenio(convenioToForm(reconstruido), reconstruido);
    expect(sortDeep(segundaVuelta.reglas_calculo)).toEqual(sortDeep(reconstruido.reglas_calculo));
  });

  it("limpiar ese campo no mueve un solo peso del recibo", () => {
    const entradas = { categoria: "Vendedor B", carga_horaria: 48, antiguedad_años: 5,
      horas_extras_50: 0, horas_extras_100: 0, afiliado_sindicato: false };
    const antes = procesarRecibo(convenioComercio, escalasComercio["2026-07"], entradas);
    const despues = procesarRecibo(reconstruido, escalasComercio["2026-07"], entradas);
    expect(money(despues.totales.neto)).toBe(money(antes.totales.neto));
    expect(money(despues.totales.neto)).toBe(1166249.7);
  });

  it("preserva inputs_requeridos y datos generales", () => {
    expect(reconstruido.inputs_requeridos).toHaveLength(convenioComercio.inputs_requeridos.length);
    expect(reconstruido.nombre).toBe("Empleados de Comercio");
    expect(reconstruido.cct).toBe("130/75");
    expect(reconstruido.activo).toBe(true);
  });

  it("el recibo da el mismo neto usando el convenio reconstruido", () => {
    const entrada = {
      categoria: "Vendedor B",
      carga_horaria: 48,
      antiguedad_años: 5,
      horas_extras_50: 0,
      horas_extras_100: 0,
      afiliado_sindicato: false,
    };
    const original = procesarRecibo(convenioComercio, escalasComercio["2026-07"], entrada);
    const viaForm = procesarRecibo(reconstruido, escalasComercio["2026-07"], entrada);
    expect(money(viaForm.totales.neto)).toBe(money(original.totales.neto));
    expect(money(viaForm.totales.neto)).toBe(1166249.7);
  });

  it("un convenio nuevo genera inputs estándar y respeta afiliación", () => {
    const nuevo = formToConvenio(
      {
        id: "prueba-nuevo",
        nombre: "Gremio de Prueba",
        cct: "999/99",
        activo: true,
        antiguedadPct: 2,
        presentismoPct: "",
        retenciones: [
          { label: "Cuota afiliado", tipoValor: "porcentaje", valor: 2.5, base: "remunerativo", condicion: "solo_afiliado" },
        ],
      },
      null
    );
    expect(nuevo.reglas_calculo.antiguedad.porcentaje_por_año).toBe(0.02);
    expect(nuevo.reglas_calculo.presentismo).toBeUndefined(); // presentismo vacío -> no se incluye
    expect(nuevo.reglas_calculo.retenciones_sindicales["cuota_afiliado"].porcentaje).toBe(0.025);
    // Como hay una retención "solo_afiliado", debe existir el input de afiliación.
    expect(nuevo.inputs_requeridos.some((i) => i.id === "afiliado_sindicato")).toBe(true);
  });
});

describe("abrir y guardar sin tocar nada, con los convenios de producción", () => {
  // La red antes de sumarle campos al convenio (plan de A11–A14, 15/10/2026):
  // al guardar, el formulario vuelve a armar varias reglas sólo con los campos
  // que conoce, así que lo que no conoce se pierde. Hasta acá la ida y vuelta
  // se probaba sólo con la foto congelada de Comercio.
  //
  // Las reglas se comparan con las claves ordenadas: son mapas, y Firestore los
  // devuelve en otro orden cada vez. Las preguntas no: son una lista, y su orden
  // es el de la pantalla de la calculadora. Hasta el 2/12/2026 el formulario
  // las volvía a armar en el orden de los mapas, y Camioneros salía de /admin
  // con las preguntas en otro orden que el cargado.
  const comparable = (doc) => sortDeep(doc);
  const ids = (doc) => doc.inputs_requeridos.map((i) => i.id);
  /** El mismo documento como lo devolvería Firestore otro día: los mapas de reglas, al revés. */
  const conLosMapasAlReves = (doc) => {
    const alReves = (mapa) => mapa && Object.fromEntries(Object.entries(mapa).reverse());
    const r = doc.reglas_calculo;
    return {
      ...doc,
      reglas_calculo: {
        ...r,
        ...(r.adicionales_remunerativos ? { adicionales_remunerativos: alReves(r.adicionales_remunerativos) } : {}),
        ...(r.adicionales_por_unidad ? { adicionales_por_unidad: alReves(r.adicionales_por_unidad) } : {}),
      },
    };
  };

  it.each([
    ["Camioneros", camionerosVivo],
    ["Gastronómicos", gastronomicosVivo],
    ["Comercio", comercioVivo],
  ])("%s: el documento guardado es el mismo que se abrió, con las preguntas en el mismo orden", (_, doc) => {
    const guardado = formToConvenio(convenioToForm(doc), doc);
    expect(comparable(guardado)).toEqual(comparable(doc));
    expect(ids(guardado)).toEqual(ids(doc));
  });

  it.each([
    ["Camioneros", camionerosVivo],
    ["Gastronómicos", gastronomicosVivo],
    ["Comercio", comercioVivo],
  ])("%s: aunque Firestore devuelva las reglas en otro orden, las preguntas quedan donde estaban", (_, doc) => {
    const otroDia = conLosMapasAlReves(doc);
    const guardado = formToConvenio(convenioToForm(otroDia), otroDia);
    expect(ids(guardado)).toEqual(ids(doc));
    expect(comparable(guardado)).toEqual(comparable(doc));
  });

  it("Camioneros tiene las preguntas de sus adicionales en un orden que no es el de los mapas: el caso que se rompía", () => {
    const regeneradas = camionerosVivo.inputs_requeridos.filter((i) => i.origen === "adicional" || i.origen === "por_unidad").map((i) => i.id);
    expect(regeneradas.length).toBeGreaterThan(5);
    // Las preguntas están en el orden en que se cargaron, que no es el de los nombres de sus adicionales.
    const porNombre = convenioToForm(camionerosVivo).adicionales.map((a) => a.id);
    expect(regeneradas.filter((id) => porNombre.includes(id))).not.toEqual(porNombre);
  });

  it("las listas del panel salen siempre en el mismo orden, por nombre, venga el mapa como venga (2/12/2026)", () => {
    const otroDia = conLosMapasAlReves(camionerosVivo);
    for (const lista of ["adicionales", "porUnidad", "retenciones", "contribuciones"]) {
      const hoy = convenioToForm(camionerosVivo)[lista].map((x) => x.label);
      expect(convenioToForm(otroDia)[lista].map((x) => x.label), lista).toEqual(hoy);
      expect(hoy, lista).toEqual([...hoy].sort((a, b) => a.localeCompare(b, "es", { numeric: true })));
    }
  });

  it("cargar un dato del convenio (el divisor de días) no mueve ninguna pregunta", () => {
    const sinDivisor = JSON.parse(JSON.stringify(camionerosVivo));
    delete sinDivisor.reglas_calculo.jornada.divisor_dias_mensuales;
    const otroDia = conLosMapasAlReves(sinDivisor);
    const guardado = formToConvenio({ ...convenioToForm(otroDia), jornadaDivisorDias: "24" }, otroDia);
    expect(guardado.reglas_calculo.jornada.divisor_dias_mensuales).toBe(24);
    expect(ids(guardado)).toEqual(ids(camionerosVivo));
    expect(comparable(guardado)).toEqual(comparable(camionerosVivo));
  });

  it("una pregunta nueva va al final; la que deja de existir se va; las demás no se mueven", () => {
    const form = convenioToForm(camionerosVivo);
    const [primero, ...resto] = form.adicionales;
    expect(primero.condicional).toBe(true);
    const nuevo = { label: "Adicional de prueba", valorPct: 5, base: "basico", condicional: true, pregunta: "¿Adicional de prueba?", preguntaPorDefecto: false };
    // Desde el 18/12/2026 la profesionalidad de larga distancia dice con qué
    // casillas no va: la que se va hay que sacarla también de ahí, o el
    // formulario no guarda.
    expect(() => formToConvenio({ ...form, adicionales: [nuevo, ...resto] }, camionerosVivo)).toThrow(ErrorDeFormulario);
    const sinNombrarla = resto.map((a) => ({ ...a, salvoCon: idsDeLista(a.salvoCon).filter((id) => id !== primero.id).join(", ") }));
    const guardado = formToConvenio({ ...form, adicionales: [nuevo, ...sinNombrarla] }, camionerosVivo);
    const esperado = ids(camionerosVivo).filter((id) => id !== primero.id);
    expect(ids(guardado).slice(0, -1)).toEqual(esperado);
    expect(guardado.inputs_requeridos.at(-1)).toMatchObject({ tipo: "boolean", label: "¿Adicional de prueba?", origen: "adicional", default: false });
  });

  it("cambiarle el texto a una pregunta no la mueve de lugar", () => {
    const form = convenioToForm(camionerosVivo);
    const adicionales = form.adicionales.map((a, n) => (n === 0 ? { ...a, pregunta: "¿Texto nuevo?" } : a));
    const guardado = formToConvenio({ ...form, adicionales }, camionerosVivo);
    expect(ids(guardado)).toEqual(ids(camionerosVivo));
    expect(guardado.inputs_requeridos.find((i) => i.id === form.adicionales[0].id).label).toBe("¿Texto nuevo?");
  });
});

describe("la aclaración abajo de los años (Camioneros, ítem 6.1.5; 3/12/2026)", () => {
  // El campo de los años va en años enteros, y Camioneros los cuenta al 31/12
  // del año anterior, con más de seis meses como un año: la calculadora lo dice
  // abajo del campo. El texto se carga desde /admin y vive en la pregunta de
  // los años (`ayuda`).
  const AYUDA = "Al 31/12 del año anterior. Más de 6 meses, un año más de antigüedad.";
  const antiguedad = (doc) => doc.inputs_requeridos.find((i) => i.id === "antiguedad_años");
  const sinAclaracion = () => {
    const doc = JSON.parse(JSON.stringify(camionerosVivo));
    delete antiguedad(doc).ayuda;
    return doc;
  };

  it("el panel la lee de la pregunta de los años", () => {
    expect(convenioToForm(camionerosVivo).antiguedadAclaracion).toBe(AYUDA);
    expect(convenioToForm(comercioVivo).antiguedadAclaracion).toBe("");
  });

  it("cargarla cambia sólo eso, y la pregunta no se mueve de lugar", () => {
    const antes = sinAclaracion();
    const guardado = formToConvenio({ ...convenioToForm(antes), antiguedadAclaracion: `  ${AYUDA} ` }, antes);
    expect(antiguedad(guardado).ayuda).toBe(AYUDA);
    expect(sortDeep(guardado)).toEqual(sortDeep(camionerosVivo));
    expect(guardado.inputs_requeridos.map((i) => i.id)).toEqual(antes.inputs_requeridos.map((i) => i.id));
  });

  it("vaciarla deja la pregunta como estaba antes, sin `ayuda`", () => {
    const guardado = formToConvenio({ ...convenioToForm(camionerosVivo), antiguedadAclaracion: "   " }, camionerosVivo);
    expect("ayuda" in antiguedad(guardado)).toBe(false);
    expect(sortDeep(guardado)).toEqual(sortDeep(sinAclaracion()));
  });

  it("un formulario que no la trae no la toca", () => {
    const form = convenioToForm(camionerosVivo);
    delete form.antiguedadAclaracion;
    expect(antiguedad(formToConvenio(form, camionerosVivo)).ayuda).toBe(AYUDA);
  });
});
