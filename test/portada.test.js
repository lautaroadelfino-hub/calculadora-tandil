// test/portada.test.js
// Lo que arma la portada con lo que hay en la base (lib/portada.js) y las
// lecturas que hace para eso (lib/datosPortada.js), con un Firestore de
// mentira. Cómo se dibuja está en test/ui/portada.test.jsx.

import { describe, it, expect, vi } from "vitest";
import { novedadesDeLaPortada, resumenDeEscala, valoresParaLiquidar, NOVEDADES_EN_LA_PORTADA } from "../lib/portada.js";
import { cargarPortada } from "../lib/datosPortada.js";

/** Un importe o un porcentaje llevan un espacio que no se corta: acá se comparan con el común. */
const liso = (texto) => (typeof texto === "string" ? texto.replace(/[\s]/g, " ") : texto);
const lisos = (objeto) => (objeto ? Object.fromEntries(Object.entries(objeto).map(([k, v]) => [k, liso(v)])) : objeto);

/** Una escala como la guarda la base: { "Nivel 1": [básico, no remunerativo] }. */
const escala = (categorias) => ({
  categorias: Object.fromEntries(Object.entries(categorias).map(([c, [basico, no_remunerativo = 0]]) => [c, { basico, no_remunerativo }])),
});

describe("las novedades de la portada", () => {
  const ITEMS = [
    { id: "a", title: "La vieja", date: "2026-10-01", published: true, detalle: "Vieja." },
    { id: "sicoss", title: "La nota", date: "2026-12-21", published: true, detalle: "Primer párrafo con $ 100.\nSegundo párrafo.", url: "/novedades/nota/sicoss" },
    { id: "c", title: "La escala", date: "2026-12-15", published: true, detalle: "Suben 1,6 %.", convenioId: "camioneros", url: "/acuerdos/camioneros/escala-diciembre-2026" },
    { id: "d", title: "Borrador", date: "2026-12-22", published: false },
    { id: "e", title: "Sin destino", date: "2026-12-10", published: true, detalle: "" },
    { id: "f", title: "De un convenio que no se leyó", date: "2026-12-09", published: true, convenioId: "otro" },
  ];
  const lista = novedadesDeLaPortada(ITEMS, { camioneros: "Camioneros" });

  it("van de la más nueva a la más vieja, sin los borradores", () => {
    expect(lista.map((n) => n.id)).toEqual(["sicoss", "c", "e", "f", "a"]);
  });

  it("cada una dice de qué convenio es; la general, \"Todos los convenios\"; y si no se sabe, nada", () => {
    expect(lista.map((n) => n.seccion)).toEqual(["Todos los convenios", "Camioneros", "Todos los convenios", null, "Todos los convenios"]);
  });

  it("lleva adonde lleva su botón; la que no tiene, a su tarjeta en la página de todas", () => {
    const por = Object.fromEntries(lista.map((n) => [n.id, n]));
    expect(por.sicoss).toMatchObject({ destino: "/novedades/nota/sicoss", boton: "Leer la nota" });
    expect(por.c).toMatchObject({ destino: "/acuerdos/camioneros/escala-diciembre-2026", boton: "Ver la escala" });
    expect(por.e).toMatchObject({ destino: "/novedades#novedad-e", boton: null });
  });

  it("el detalle es sólo el primer párrafo, y el importe no se separa de su signo", () => {
    expect(lista[0].detalle).toBe("Primer párrafo con $" + String.fromCharCode(160) + "100.");
  });

  it("manda las que la portada puede llegar a mostrar, y no más", () => {
    const muchas = Array.from({ length: 30 }, (_, i) => ({ id: `n${i}`, title: `Novedad ${i}`, date: "2026-12-01", published: true }));
    expect(novedadesDeLaPortada(muchas)).toHaveLength(NOVEDADES_EN_LA_PORTADA);
  });
});

describe("la escala que rige, resumida", () => {
  it("dice de qué básico a qué básico va, cuánto cambió y lo no remunerativo", () => {
    const noviembre = escala({ "Nivel 1": [1000000], "Nivel 2": [2000000] });
    const diciembre = escala({ "Nivel 1": [1050000, 165000], "Nivel 2": [2100000, 292350] });
    expect(lisos(resumenDeEscala("2026-12", diciembre, noviembre))).toEqual({
      mes: "diciembre",
      basicos: "$ 1.050.000 a $ 2.100.000",
      cambio: "5 % más que en noviembre",
      noRemunerativo: "$ 165.000 a $ 292.350",
    });
  });

  it("si no todas suben lo mismo, dice entre cuánto y cuánto; si no cambió, que son los mismos", () => {
    const antes = escala({ "Nivel 1": [1000000], "Nivel 2": [2000000] });
    expect(liso(resumenDeEscala("2026-12", escala({ "Nivel 1": [1020000], "Nivel 2": [2060000] }), antes).cambio)).toBe("Entre 2 % y 3 % más que en noviembre");
    expect(resumenDeEscala("2026-12", antes, antes).cambio).toBe("Los mismos que en noviembre");
    expect(liso(resumenDeEscala("2027-01", escala({ "Nivel 1": [900000], "Nivel 2": [1800000] }), antes).cambio)).toBe("10 % menos que en diciembre");
  });

  it("si unos básicos suben y otros bajan, no dice nada de cuánto cambió", () => {
    const antes = escala({ "Nivel 1": [1000000], "Nivel 2": [2000000] });
    expect(resumenDeEscala("2026-12", escala({ "Nivel 1": [1100000], "Nivel 2": [1900000] }), antes).cambio).toBeNull();
  });

  it("sin el mes anterior no dice cuánto cambió, y sin no remunerativo no dice que es cero", () => {
    const resumen = resumenDeEscala("2026-12", escala({ Única: [1351804] }));
    expect(lisos(resumen)).toEqual({ mes: "diciembre", basicos: "$ 1.351.804", cambio: null, noRemunerativo: null });
  });

  it("cuando un mes paga varias sumas sin incidencia (Gastronómicos), lo no remunerativo es lo que suman", () => {
    const diciembre = {
      categorias: {
        "Escala B|Nivel 1": { basico: 1121490, no_remunerativo: 0, no_remunerativo_sin_incidencia: 52500, no_remunerativo_sin_incidencia_2: 52500, no_remunerativo_sin_incidencia_3: 40000, no_remunerativo_sin_incidencia_4: 20000 },
        "Escala B|Nivel 6": { basico: 1495891, no_remunerativo: 0, no_remunerativo_sin_incidencia: 69900, no_remunerativo_sin_incidencia_2: 69900, no_remunerativo_sin_incidencia_3: 53300, no_remunerativo_sin_incidencia_4: 26650 },
      },
    };
    expect(liso(resumenDeEscala("2026-12", diciembre).noRemunerativo)).toBe("$ 165.000 a $ 219.750");
  });

  it("una suma que no cobran todas las categorías dice \"hasta\"", () => {
    expect(liso(resumenDeEscala("2026-12", escala({ "Nivel 1": [1000000, 0], "Nivel 2": [2000000, 50000] })).noRemunerativo)).toBe("hasta $ 50.000");
  });

  it("sin escala, o con una sin básicos, no hay resumen", () => {
    expect(resumenDeEscala("2026-12", null)).toBeNull();
    expect(resumenDeEscala("2026-12", { categorias: {} })).toBeNull();
  });
});

// La tabla de diciembre de 2026, con lo que mira la portada.
const DICIEMBRE = {
  bases_art9: { minima: 152838.61, maxima: 4967183.95 },
  detraccion: { monto: 7003.68, prorratea_por_jornada: true },
  universales: [
    { id: "ffep", label: "FFEP", unidad: "suma_fija", monto: 2010 },
    { id: "scvo", label: "Seguro Colectivo de Vida Obligatorio", unidad: "suma_fija", monto: 424.62 },
  ],
  regimenes: {
    resto_no_mipyme: { conceptos: [{ id: "sipa", alicuota: 0.1017 }, { id: "fal", alicuota: 0.01 }] },
    resto_mipyme: { conceptos: [{ id: "sipa", alicuota: 0.0927 }, { id: "fal", alicuota: 0.025 }] },
  },
};
const enPares = (valores) => valores.filas.map((f) => [f.nombre, liso(f.valor)]);

describe("los valores del mes para liquidar", () => {
  it("son los de la tabla de contribuciones que usa la calculadora", () => {
    const valores = valoresParaLiquidar("2026-12", DICIEMBRE);
    expect(valores.mes).toBe("diciembre");
    expect(enPares(valores)).toEqual([
      ["Base imponible máxima", "$ 4.967.183,95"],
      ["Base imponible mínima", "$ 152.838,61"],
      ["Detracción por trabajador", "$ 7.003,68"],
      ["FAL para MiPyME y sin fines de lucro", "2,5 %"],
      ["FAL para los demás", "1 %"],
      ["Seguro de vida obligatorio", "$ 424,62"],
    ]);
  });

  it("no está el FFEP: hasta fin de mes la tabla lleva el del mes anterior", () => {
    expect(JSON.stringify(valoresParaLiquidar("2026-12", DICIEMBRE))).not.toMatch(/FFEP|2\.010/);
  });

  it("lo que no está cargado no aparece: antes de diciembre de 2026 no había FAL", () => {
    const noviembre = { ...DICIEMBRE, regimenes: { resto_mipyme: { conceptos: [{ id: "sipa", alicuota: 0.1077 }] } }, universales: [] };
    expect(enPares(valoresParaLiquidar("2026-11", noviembre)).map(([nombre]) => nombre)).toEqual(["Base imponible máxima", "Base imponible mínima", "Detracción por trabajador"]);
    expect(valoresParaLiquidar("2026-11", {})).toBeNull();
    expect(valoresParaLiquidar("2026-11", null)).toBeNull();
  });
});

describe("las lecturas de la portada", () => {
  const CONVENIOS = [
    { id: "camioneros", nombre: "Camioneros", ultimo_periodo: "2026-12" },
    { id: "gastronomicos", nombre: "Gastronómicos", ultimo_periodo: "2027-03" },
    { id: "nuevo", nombre: "Nuevo" },
    { id: "apagado", nombre: "Apagado", activo: false, ultimo_periodo: "2026-12" },
  ];
  const DOCUMENTOS = {
    "convenios/camioneros/escalas/2026-12": escala({ Única: [1016000] }),
    "convenios/camioneros/escalas/2026-11": escala({ Única: [1000000] }),
    "convenios/gastronomicos/escalas/2026-12": escala({ Única: [1121490, 165000] }),
    "parametros_contribuciones/2026-12": DICIEMBRE,
  };
  const COLECCIONES = {
    acuerdos: [{ id: "x", convenioId: "camioneros", fecha: "2026-12-01", published: true }],
    novedades: [{ id: "n", title: "Una", date: "2026-12-22", published: true, convenioId: "gastronomicos" }],
  };
  const io = ({ documentos = DOCUMENTOS, falla = () => false } = {}) => ({
    leerDocumento: vi.fn(async (ruta) => {
      if (falla(ruta)) throw new Error("sin red");
      return documentos[ruta] || null;
    }),
    listarColeccion: vi.fn(async (ruta) => {
      if (falla(ruta)) throw new Error("sin red");
      return COLECCIONES[ruta];
    }),
  });

  it("trae todo junto: los convenios, sus acuerdos, sus escalas, las novedades y los valores", async () => {
    const datos = await cargarPortada(async () => CONVENIOS, io(), "2026-12");
    expect(datos.convenios.map((c) => c.id)).toEqual(["camioneros", "gastronomicos", "nuevo"]);
    expect(datos.ultimosAcuerdos).toEqual({ camioneros: "2026-12-01" });
    expect(datos.novedades).toMatchObject([{ id: "n", seccion: "Gastronómicos" }]);
    expect(datos.valores.mes).toBe("diciembre");
    // Sin escala cargada, el convenio no lleva resumen.
    expect(Object.keys(datos.escalas)).toEqual(["camioneros", "gastronomicos"]);
    expect(liso(datos.escalas.camioneros.cambio)).toBe("1,6 % más que en noviembre");
  });

  it("con meses cargados por adelantado muestra el de hoy, no el último", async () => {
    const datos = await cargarPortada(async () => CONVENIOS, io(), "2026-12");
    expect(lisos(datos.escalas.gastronomicos)).toMatchObject({ mes: "diciembre", basicos: "$ 1.121.490" });
  });

  it("si el mes en curso todavía no está cargado, la escala es la última que hay", async () => {
    const datos = await cargarPortada(async () => CONVENIOS, io(), "2027-01");
    expect(datos.escalas.camioneros.mes).toBe("diciembre");
    // Y los valores para liquidar, los del mes anterior, con su nombre.
    expect(datos.valores.mes).toBe("diciembre");
  });

  it("por convenio hace dos lecturas, y no lista qué meses hay", async () => {
    const falso = io();
    await cargarPortada(async () => CONVENIOS, falso, "2026-12");
    expect(falso.leerDocumento.mock.calls.map(([ruta]) => ruta).filter((r) => r.startsWith("convenios/")).sort()).toEqual([
      "convenios/camioneros/escalas/2026-11",
      "convenios/camioneros/escalas/2026-12",
      "convenios/gastronomicos/escalas/2026-11",
      "convenios/gastronomicos/escalas/2026-12",
    ]);
    expect(falso.listarColeccion.mock.calls.map(([ruta]) => ruta).sort()).toEqual(["acuerdos", "novedades"]);
  });

  it("si falla cualquiera de esas lecturas, la portada sale igual sin esa parte", async () => {
    const todas = await cargarPortada(async () => CONVENIOS, io({ falla: () => true }), "2026-12");
    expect(todas.convenios).toHaveLength(3);
    expect(todas).toMatchObject({ ultimosAcuerdos: {}, novedades: [], escalas: {}, valores: null });
    const sinNoviembre = await cargarPortada(async () => CONVENIOS, io({ falla: (ruta) => ruta.endsWith("2026-11") }), "2026-12");
    expect(sinNoviembre.escalas.camioneros).toMatchObject({ mes: "diciembre", cambio: null });
  });

  it("si fallan los convenios, lanza: la página avisa que no los pudo leer", async () => {
    const sinRed = async () => {
      throw new Error("sin red");
    };
    await expect(cargarPortada(sinRed, io(), "2026-12")).rejects.toThrow("sin red");
  });
});
