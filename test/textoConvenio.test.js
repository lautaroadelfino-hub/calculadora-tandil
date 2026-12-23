// test/textoConvenio.test.js
// El texto de cada calculadora sale de los datos: lo que no está cargado no se
// afirma. Se prueba con la foto congelada de los tres convenios (test/fixtures/patron).

import { describe, it, expect } from "vitest";
import { categoriaDeReferencia, basicoDeReferencia, parrafoDeConvenio, preguntasFrecuentes, fraseDelBasico } from "../lib/textoConvenio.js";
import { vistaDeEscalas } from "../lib/escalasDeAcuerdo.js";
import camioneros from "./fixtures/patron/camioneros-cct-40-89.convenio.json";
import escalasCamioneros from "./fixtures/patron/camioneros-cct-40-89.escalas.json";
import comercio from "./fixtures/patron/comercio-cct-130-75.convenio.json";
import escalasComercio from "./fixtures/patron/comercio-cct-130-75.escalas.json";
import gastro from "./fixtures/patron/gastronomicos-cct-389-04.convenio.json";
import escalasGastro from "./fixtures/patron/gastronomicos-cct-389-04.escalas.json";

const ultimo = (escalas) => {
  const id = Object.keys(escalas).sort().pop();
  return { id, escala: escalas[id], nombre: escalas[id].mes_vigencia };
};
const ids = (preguntas) => preguntas.map((p) => p.id);

describe("categoría y básico de referencia", () => {
  it("toma la categoría por defecto del formulario y su básico en la escala", () => {
    expect(categoriaDeReferencia(camioneros)).toBe("Conductor de primera categoría");
    const { escala } = ultimo(escalasCamioneros);
    expect(basicoDeReferencia(escala, "Conductor de primera categoría")).toEqual({ clave: "Conductor de primera categoría", basico: 1075910.44, noRemunerativo: 0 });
  });

  it("con zonas encuentra la categoría dentro de la primera zona", () => {
    const { escala } = ultimo(escalasGastro);
    const categoria = categoriaDeReferencia(gastro);
    const ref = basicoDeReferencia(escala, categoria);
    expect(ref).not.toBeNull();
    expect(ref.clave.endsWith(`|${categoria}`) || ref.clave === categoria).toBe(true);
    expect(ref.basico).toBeGreaterThan(0);
  });

  it("sin escala, sin categoría o con básico inválido no inventa un número", () => {
    expect(basicoDeReferencia(null, "x")).toBeNull();
    expect(basicoDeReferencia({ categorias: { x: { basico: 0 } } }, "x")).toBeNull();
    expect(basicoDeReferencia({ categorias: { x: { basico: "texto" } } }, "x")).toBeNull();
    expect(basicoDeReferencia({ categorias: {} }, null)).toBeNull();
    expect(categoriaDeReferencia({})).toBeNull();
  });
});

describe("el párrafo", () => {
  it("nombra el convenio, la escala, el básico de referencia y el rango de meses cargados", () => {
    const { escala, nombre } = ultimo(escalasCamioneros);
    const periodos = [{ id: "2026-08", nombre: "Agosto 2026" }, { id: "2026-07", nombre: "Julio 2026" }];
    const p = parrafoDeConvenio({ convenio: camioneros, escala, periodoNombre: nombre, periodos, ultimoAcuerdo: { titulo: "Escala", slug: "escala", fecha: "2026-08-01" } });
    expect(p.texto).toBe(
      "Simulá el recibo de sueldo de Camioneros (CCT 40/89) con la escala de Agosto 2026: el básico de Conductor de primera categoría es $ 1.075.910,44. Escalas cargadas de Julio 2026 a Agosto 2026."
    );
    expect(p.ultimoAcuerdo.slug).toBe("escala");
  });

  it("sin escala ni períodos queda una sola frase, sin número", () => {
    const p = parrafoDeConvenio({ convenio: comercio, escala: null, periodoNombre: "", periodos: [] });
    expect(p.texto).toBe("Simulá el recibo de sueldo de Empleados de Comercio (CCT 130/75).");
    expect(p.ultimoAcuerdo).toBeNull();
  });
});

describe("las preguntas frecuentes", () => {
  it("Camioneros: básico, aguinaldo, antigüedad sobre básico más adicionales, horas extras con divisor 192 y descuentos; sin presentismo", () => {
    const { escala, nombre } = ultimo(escalasCamioneros);
    const preguntas = preguntasFrecuentes({ convenio: camioneros, escala, periodoNombre: nombre });
    expect(ids(preguntas)).toEqual(["basico", "valor_hora", "aguinaldo", "antiguedad", "horas_extras", "descuentos"]);
    const de = (id) => preguntas.find((p) => p.id === id);
    expect(de("basico").pregunta).toBe("¿Cuál es el sueldo básico de Camioneros en Agosto 2026?");
    expect(de("basico").respuesta).toContain("$ 1.075.910,44");
    expect(de("aguinaldo").respuesta).toContain("50 %");
    expect(de("aguinaldo").respuesta).toContain("$ 537.955,22");
    expect(de("antiguedad").pregunta).toBe("¿Cómo se calcula la antigüedad en el CCT 40/89?");
    expect(de("antiguedad").respuesta).toBe("Un 1 % del básico más los adicionales por cada año de servicio, según las reglas cargadas para Camioneros.");
    expect(de("horas_extras").respuesta).toContain("dividir el sueldo mensual por 192 (jornada completa de 44 horas semanales)");
    expect(de("horas_extras").respuesta).toContain("50 % de recargo");
    expect(de("horas_extras").respuesta).toContain("100 %");
    expect(de("descuentos").respuesta).toContain("jubilación (11%), pami (3%), obra social (3%)");
    expect(de("descuentos").respuesta).toContain("Cuota sindical (3%) (sólo afiliados)");
    expect(de("descuentos").respuesta).toContain("Seguro de sepelio (1,5%, ítem 8.1.6)");
  });

  it("Comercio: tiene presentismo 8,33 % y el aporte fijo de OSECAC con su importe", () => {
    const { escala, nombre } = ultimo(escalasComercio);
    const preguntas = preguntasFrecuentes({ convenio: comercio, escala, periodoNombre: nombre });
    expect(ids(preguntas)).toContain("presentismo");
    const de = (id) => preguntas.find((p) => p.id === id);
    expect(de("presentismo").respuesta).toContain("8,33 %");
    expect(de("presentismo").respuesta).toContain("el básico más la antigüedad");
    expect(de("descuentos").respuesta).toContain("Aporte Fijo OSECAC ($ 100,00)");
    expect(de("horas_extras").respuesta).toContain("por 200");
  });

  it("con no remunerativo en la escala, lo dice al lado del básico", () => {
    const escala = { mes_vigencia: "Mayo 2026", categorias: { "Administrativo A": { basico: 1000000, no_remunerativo: 120000 } } };
    const basico = preguntasFrecuentes({ convenio: comercio, escala, periodoNombre: "Mayo 2026" }).find((p) => p.id === "basico");
    expect(basico.respuesta).toContain("$ 1.000.000,00 por mes según la escala de Mayo 2026, más $ 120.000,00 no remunerativos");
  });

  it("cuenta todo lo no remunerativo del mes, también las sumas sin incidencia (22/12/2026)", () => {
    const S = "no_remunerativo_sin_incidencia";
    const escala = { mes_vigencia: "Diciembre 2026", categorias: { "Administrativo A": { basico: 1160584, no_remunerativo: 0, [S]: 54300, [`${S}_2`]: 54300, [`${S}_3`]: 41400, [`${S}_4`]: 20700 } } };
    const basico = preguntasFrecuentes({ convenio: comercio, escala, periodoNombre: "Diciembre 2026" }).find((p) => p.id === "basico");
    expect(basico.respuesta).toContain("más $ 170.700,00 no remunerativos");
    const vista = vistaDeEscalas({ convenio: comercio, periodos: ["2026-12"], escalas: { "2026-12": escala } });
    expect(fraseDelBasico(comercio, vista)).toBe("El básico de Administrativo A es $ 1.160.584 en diciembre de 2026, más $ 170.700 no remunerativos.");
  });

  it("sin escala no hay pregunta del básico ni cifra de aguinaldo, y el resto sigue", () => {
    const preguntas = preguntasFrecuentes({ convenio: comercio, escala: null, periodoNombre: "" });
    expect(ids(preguntas)).not.toContain("basico");
    expect(preguntas.find((p) => p.id === "aguinaldo").respuesta).not.toMatch(/\$/);
    expect(ids(preguntas)).toContain("descuentos");
  });

  it("ninguna respuesta queda con 'undefined' ni 'NaN'", () => {
    for (const [c, e] of [[camioneros, escalasCamioneros], [comercio, escalasComercio], [gastro, escalasGastro]]) {
      const { escala, nombre } = ultimo(e);
      for (const p of preguntasFrecuentes({ convenio: c, escala, periodoNombre: nombre })) {
        expect(p.pregunta + p.respuesta).not.toMatch(/undefined|NaN|null/);
      }
    }
  });
});

describe("cuánto vale la hora (21/12/2026)", () => {
  // En Search Console, "cuánto está la hora de empleado de comercio 2026" se
  // repetía de quince maneras y la página no daba el importe.
  const de = (convenio, escalas, id) => {
    const { escala, nombre } = ultimo(escalas);
    return preguntasFrecuentes({ convenio, escala, periodoNombre: nombre }).find((p) => p.id === id);
  };

  it("Camioneros: el básico de referencia dividido por 192, y la hora más baja y la más alta de la escala", () => {
    const hora = de(camioneros, escalasCamioneros, "valor_hora");
    expect(hora.pregunta).toBe("¿Cuánto vale la hora de Camioneros en Agosto 2026?");
    expect(hora.respuesta).toBe(
      "La hora de Conductor de primera categoría vale $ 5.603,70: es el básico de Agosto 2026 dividido por 192. La más baja es la de Ayudante mayor de 18 años, de $ 5.019,84, y la más alta es la de Conductor de grúas de más de 300 tn, de $ 10.214,13. Con antigüedad y adicionales, la hora vale más."
    );
  });

  it("Comercio divide por 200, el de ley, porque no declara otro", () => {
    expect(de(comercio, escalasComercio, "valor_hora").respuesta).toMatch(/^La hora de Administrativo A vale \$ 6\.228,16: es el básico de Julio 2026 dividido por 200\. La más baja es la de Personal Auxiliar B, de \$ 6\.111,58, /);
  });

  it("con zonas, la zona va entre comas al lado de la categoría", () => {
    expect(de(gastro, escalasGastro, "valor_hora").respuesta).toMatch(
      /^La hora de Nivel 1 \(Peón - Lavacopas\), Escala A, vale \$ 5\.171,04: es el básico de Junio 2026 dividido por 200\. La más baja es la de Nivel 1 \(Peón - Lavacopas\), Escala B, de \$ 4\.997,10, y la más alta es la de Nivel 7 \(Jefe Brigada - Recepción\), Escala A, de \$ 8\.861,30\./
    );
  });

  it("si varias categorías empatan en la más baja o en la más alta, las nombra a todas, en orden alfabético", () => {
    // Pasa en Comercio: Administrativo F y Vendedor D tienen el mismo básico.
    const escala = { categorias: { "Vendedor D": { basico: 1351804 }, "Maestranza A": { basico: 1278222 }, "Administrativo A": { basico: 1291680 }, "Administrativo F": { basico: 1351804 } } };
    expect(preguntasFrecuentes({ convenio: comercio, escala, periodoNombre: "Diciembre 2026" }).find((p) => p.id === "valor_hora").respuesta).toBe(
      "La hora de Administrativo A vale $ 6.458,40: es el básico de Diciembre 2026 dividido por 200. La más baja es la de Maestranza A, de $ 6.391,11, y las más altas son las de Administrativo F y Vendedor D, de $ 6.759,02. Con antigüedad y adicionales, la hora vale más."
    );
    const dosAbajo = { categorias: { "Cajero B": { basico: 1000000 }, "Administrativo A": { basico: 1100000 }, "Administrativo C": { basico: 1000000 } } };
    expect(preguntasFrecuentes({ convenio: comercio, escala: dosAbajo, periodoNombre: "Diciembre 2026" }).find((p) => p.id === "valor_hora").respuesta).toContain(
      "Las más bajas son las de Administrativo C y Cajero B, de $ 5.000,00, y la más alta es la de Administrativo A, de $ 5.500,00."
    );
  });

  it("va después del básico; sin escala no hay pregunta, y con una sola categoría no hay más baja ni más alta", () => {
    const { escala, nombre } = ultimo(escalasCamioneros);
    expect(ids(preguntasFrecuentes({ convenio: camioneros, escala, periodoNombre: nombre })).slice(0, 2)).toEqual(["basico", "valor_hora"]);
    expect(ids(preguntasFrecuentes({ convenio: comercio, escala: null, periodoNombre: "" }))).not.toContain("valor_hora");
    const una = { mes_vigencia: "Mayo 2026", categorias: { "Administrativo A": { basico: 1000000 } } };
    expect(preguntasFrecuentes({ convenio: comercio, escala: una, periodoNombre: "Mayo 2026" }).find((p) => p.id === "valor_hora").respuesta).toBe(
      "La hora de Administrativo A vale $ 5.000,00: es el básico de Mayo 2026 dividido por 200. Con antigüedad y adicionales, la hora vale más."
    );
  });

  it("las horas extras dicen cuánto vale cada una sobre el básico de referencia", () => {
    expect(de(camioneros, escalasCamioneros, "horas_extras").respuesta).toContain(
      "(art. 201 LCT). Sobre el básico de Conductor de primera categoría, la hora extra vale $ 8.405,55 al 50 % y $ 11.207,40 al 100 %. La calculadora usa la escala del mes que elegís."
    );
    expect(de(gastro, escalasGastro, "horas_extras").respuesta).toContain("Sobre el básico de Nivel 1 (Peón - Lavacopas), Escala A, la hora extra vale $ 7.756,55 al 50 % y $ 10.342,07 al 100 %.");
    // Sin escala no hay importe que dar.
    expect(preguntasFrecuentes({ convenio: comercio, escala: null, periodoNombre: "" }).find((p) => p.id === "horas_extras").respuesta).not.toMatch(/\$/);
  });
});

describe("el básico en una oración, para la descripción de una escala (21/12/2026)", () => {
  const vistaDe = (convenio, escalas, cuantos = 3) => {
    const periodos = Object.keys(escalas).sort().slice(-cuantos);
    return { periodos, vista: vistaDeEscalas({ convenio, periodos, escalas, hoy: periodos.at(-1) }) };
  };

  it("la categoría de referencia, su básico y el mes, sin centavos si no tiene", () => {
    const { vista } = vistaDe(camioneros, escalasCamioneros);
    expect(fraseDelBasico(camioneros, vista, "2026-08")).toBe("El básico de Conductor de primera categoría es $ 1.075.910,44 en agosto de 2026.");
    expect(fraseDelBasico(camioneros, vista, "2026-07")).toBe("El básico de Conductor de primera categoría es $ 1.060.010,29 en julio de 2026.");
    const deComercio = vistaDe(comercio, escalasComercio).vista;
    expect(fraseDelBasico(comercio, deComercio, "2026-07")).toBe("El básico de Administrativo A es $ 1.245.631 en julio de 2026.");
  });

  it("con suma no remunerativa la suma; con zonas, la zona entre comas", () => {
    const deComercio = vistaDe(comercio, escalasComercio).vista;
    expect(fraseDelBasico(comercio, deComercio, "2026-05")).toBe("El básico de Administrativo A es $ 1.108.122 en mayo de 2026, más $ 120.000 no remunerativos.");
    const deGastro = vistaDe(gastro, escalasGastro).vista;
    expect(fraseDelBasico(gastro, deGastro, "2026-06")).toBe("El básico de Nivel 1 (Peón - Lavacopas), Escala A, es $ 1.034.207 en junio de 2026, más $ 40.100 no remunerativos.");
  });

  it("un mes que no es de la tabla toma el último; sin la categoría o sin tabla, nada", () => {
    const { vista } = vistaDe(camioneros, escalasCamioneros);
    expect(fraseDelBasico(camioneros, vista, "2030-01")).toBe(fraseDelBasico(camioneros, vista, "2026-08"));
    expect(fraseDelBasico(camioneros, vista)).toBe(fraseDelBasico(camioneros, vista, "2026-08"));
    expect(fraseDelBasico({ ...camioneros, inputs_requeridos: [] }, vista, "2026-08")).toBe("");
    expect(fraseDelBasico(camioneros, null)).toBe("");
  });

  it("el párrafo de la calculadora sabe si hay escala que mostrar, para llevar a ella", () => {
    const { escala, nombre } = ultimo(escalasCamioneros);
    expect(parrafoDeConvenio({ convenio: camioneros, escala, periodoNombre: nombre }).hayEscala).toBe(true);
    expect(parrafoDeConvenio({ convenio: comercio, escala: null, periodoNombre: "" }).hayEscala).toBe(false);
  });
});
