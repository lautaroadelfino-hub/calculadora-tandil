// test/directorio.test.js
// El directorio de la portada: orden, búsqueda y tamaño de la grilla.
//
// Lo que protege: que la home se lea igual de bien con 3 convenios que con 40,
// y que NINGÚN convenio desaparezca por culpa de estas funciones. Un convenio
// invisible es indistinguible de uno que no cargamos, y nadie se entera hasta
// que alguien pregunta.
//
// QUÉ CAMBIÓ Y POR QUÉ (28/11/2026): se fueron los tests de la agrupación por
// sector junto con las funciones (la portada es una sola grilla alfabética,
// por decisión del dueño). Los reemplazan los de la grilla compacta, los del
// cajón por defecto que ya no se busca y el que frena el intento distraído de
// volver a agrupar.

import { describe, it, expect } from "vitest";
import * as directorio from "../lib/directorio.js";
import {
  UMBRAL_BUSCADOR,
  UMBRAL_COMPACTA,
  debeBuscar,
  esGrillaCompacta,
  normalizarBusqueda,
  ordenarConvenios,
  textoBuscable,
  filtrarConvenios,
} from "../lib/directorio.js";
import { SECTORES } from "../lib/herramientas.js";

// Los tres convenios que hay hoy en producción.
const HOY = [
  {
    id: "gastronomicos-cct-389-04",
    nombre: "Gastronómicos (UTHGRA)",
    cct: "389/04",
    sector: "gastronomico",
    ultimo_periodo_nombre: "Agosto 2026",
  },
  {
    id: "empleados-comercio-cct-130-75",
    nombre: "Empleados de Comercio",
    cct: "130/75",
    sector: "privado",
    ultimo_periodo_nombre: "Agosto 2026",
  },
  {
    id: "camioneros-cct-40-89",
    nombre: "Camioneros",
    cct: "40/89",
    sector: "transporte",
    ultimo_periodo_nombre: "Agosto 2026",
  },
];

const nombres = (lista) => lista.map((c) => c.nombre);

/** Arma n convenios de un sector, con nombres distintos. */
function muchos(sector, n, prefijo) {
  return Array.from({ length: n }, (_, i) => ({
    id: `${prefijo}-${i}`,
    nombre: `${prefijo} ${String(i).padStart(2, "0")}`,
    cct: `${100 + i}/99`,
    sector,
  }));
}

describe("normalización", () => {
  it("saca acentos, mayúsculas y signos", () => {
    expect(normalizarBusqueda("Gastronómicos (UTHGRA)")).toBe("gastronomicos uthgra");
    expect(normalizarBusqueda("  CCT 40/89 ")).toBe("cct 40 89");
  });

  it("no rompe con null ni undefined", () => {
    expect(normalizarBusqueda(null)).toBe("");
    expect(normalizarBusqueda(undefined)).toBe("");
  });
});

describe("orden alfabético", () => {
  it("no depende del orden en que Firestore devuelve los documentos", () => {
    expect(nombres(ordenarConvenios(HOY))).toEqual([
      "Camioneros",
      "Empleados de Comercio",
      "Gastronómicos (UTHGRA)",
    ]);
  });

  it("los acentos y las mayúsculas no mandan al fondo de la lista", () => {
    const lista = [{ nombre: "Ñandú" }, { nombre: "alfa" }, { nombre: "Ácido" }];
    expect(nombres(ordenarConvenios(lista))).toEqual(["Ácido", "alfa", "Ñandú"]);
  });

  it("no muta la lista que recibe (es el estado de React)", () => {
    const original = [...HOY];
    ordenarConvenios(HOY);
    expect(HOY).toEqual(original);
  });

  it("aguanta una lista vacía o un convenio sin nombre", () => {
    expect(ordenarConvenios(undefined)).toEqual([]);
    expect(ordenarConvenios([])).toEqual([]);
    expect(() => ordenarConvenios([{ id: "x" }, { nombre: "A" }])).not.toThrow();
  });
});

describe("buscador", () => {
  it("sin consulta devuelve todo", () => {
    expect(filtrarConvenios(HOY, "")).toHaveLength(3);
    expect(filtrarConvenios(HOY, "   ")).toHaveLength(3);
  });

  it("encuentra por nombre, sin importar acentos ni mayúsculas", () => {
    expect(nombres(filtrarConvenios(HOY, "camioneros"))).toEqual(["Camioneros"]);
    expect(nombres(filtrarConvenios(HOY, "CAMIONEROS"))).toEqual(["Camioneros"]);
    expect(nombres(filtrarConvenios(HOY, "gastronomicos"))).toEqual(["Gastronómicos (UTHGRA)"]);
    expect(nombres(filtrarConvenios(HOY, "gastronómicos"))).toEqual(["Gastronómicos (UTHGRA)"]);
    expect(nombres(filtrarConvenios(HOY, "uthgra"))).toEqual(["Gastronómicos (UTHGRA)"]);
  });

  it("encuentra por número de CCT, se escriba como se escriba", () => {
    expect(nombres(filtrarConvenios(HOY, "40/89"))).toEqual(["Camioneros"]);
    expect(nombres(filtrarConvenios(HOY, "4089"))).toEqual(["Camioneros"]);
    expect(nombres(filtrarConvenios(HOY, "cct 130/75"))).toEqual(["Empleados de Comercio"]);
  });

  it("encuentra por sector, aunque el sector ya no se imprima en la tarjeta", () => {
    // El dueño pidió sacar el rótulo "TRANSPORTE Y LOGÍSTICA" de la tarjeta.
    // Que no se muestre no quiere decir que no se pueda buscar por ahí.
    expect(nombres(filtrarConvenios(HOY, "transporte"))).toEqual(["Camioneros"]);
    // El cajón por defecto ya no entra en lo que se busca (28/11/2026): todo
    // el sitio es del sector privado, así que ese rótulo no distingue nada.
    expect(textoBuscable({ nombre: "X" })).not.toContain("Sector privado");
  });

  it("con varias palabras exige todas, en cualquier orden", () => {
    expect(filtrarConvenios(HOY, "comercio 130")).toHaveLength(1);
    expect(filtrarConvenios(HOY, "130 comercio")).toHaveLength(1);
    expect(filtrarConvenios(HOY, "comercio 389")).toHaveLength(0);
  });

  it("sin coincidencias devuelve una lista vacía, no la lista entera", () => {
    expect(filtrarConvenios(HOY, "peluqueros")).toEqual([]);
  });

  it("no muta la lista que recibe", () => {
    const original = [...HOY];
    filtrarConvenios(HOY, "camioneros");
    expect(HOY).toEqual(original);
  });
});

describe("el cajón por defecto no se busca", () => {
  it("buscar \"privado\" no devuelve nada: antes traía todo convenio sin rubro propio", () => {
    expect(filtrarConvenios(HOY, "privado")).toEqual([]);
    expect(filtrarConvenios(HOY, "sector privado")).toEqual([]);
    expect(filtrarConvenios(HOY, "Sector")).toEqual([]);
  });

  it("un convenio sin sector, o con uno que no existe, tampoco aparece por \"privado\"", () => {
    const lista = [
      { id: "a", nombre: "Sin sector" },
      { id: "b", nombre: "Sector inventado", sector: "marciano" },
    ];
    expect(filtrarConvenios(lista, "privado")).toEqual([]);
    // ...pero ninguno desaparece: sin consulta siguen los dos, y por nombre se encuentran.
    expect(filtrarConvenios(lista, "")).toHaveLength(2);
    expect(nombres(filtrarConvenios(lista, "inventado"))).toEqual(["Sector inventado"]);
  });

  it("el rubro sí se busca: \"transporte\" encuentra Camioneros y \"gastronomía\", Gastronómicos", () => {
    expect(nombres(filtrarConvenios(HOY, "transporte"))).toEqual(["Camioneros"]);
    expect(nombres(filtrarConvenios(HOY, "logística"))).toEqual(["Camioneros"]);
    expect(nombres(filtrarConvenios(HOY, "gastronomía"))).toEqual(["Gastronómicos (UTHGRA)"]);
    expect(nombres(filtrarConvenios(HOY, "hoteleria"))).toEqual(["Gastronómicos (UTHGRA)"]);
  });

  it("todos los rubros de SECTORES se pueden buscar, menos el cajón por defecto", () => {
    const [porDefecto, ...rubros] = SECTORES;
    expect(textoBuscable({ nombre: "X", sector: porDefecto.value })).toBe("X");
    for (const rubro of rubros) {
      expect(textoBuscable({ nombre: "X", sector: rubro.value })).toContain(rubro.label);
    }
  });
});

describe("grilla compacta", () => {
  it("con los 3 convenios de hoy las tarjetas van grandes", () => {
    expect(esGrillaCompacta(HOY.length)).toBe(false);
  });

  it("el umbral es inclusivo: con 6 van grandes y desde 7, compactas", () => {
    expect(UMBRAL_COMPACTA).toBe(7);
    expect(esGrillaCompacta(UMBRAL_COMPACTA - 1)).toBe(false);
    expect(esGrillaCompacta(UMBRAL_COMPACTA)).toBe(true);
  });

  it("con 30 es compacta", () => {
    expect(esGrillaCompacta(30)).toBe(true);
  });

  it("sin cantidad, o con algo que no es un número, no es compacta", () => {
    expect(esGrillaCompacta(undefined)).toBe(false);
    expect(esGrillaCompacta(null)).toBe(false);
    expect(esGrillaCompacta("muchos")).toBe(false);
    expect(esGrillaCompacta(0)).toBe(false);
  });
});

describe("umbrales de la portada", () => {
  it("con los 3 convenios de hoy no aparece el buscador ni se achican las tarjetas", () => {
    expect(debeBuscar(HOY.length)).toBe(false);
    expect(esGrillaCompacta(HOY.length)).toBe(false);
  });

  it("con 30 pasan las dos cosas", () => {
    expect(debeBuscar(30)).toBe(true);
    expect(esGrillaCompacta(30)).toBe(true);
  });

  it("los umbrales son inclusivos", () => {
    expect(debeBuscar(UMBRAL_BUSCADOR)).toBe(true);
    expect(debeBuscar(UMBRAL_BUSCADOR - 1)).toBe(false);
    expect(esGrillaCompacta(UMBRAL_COMPACTA)).toBe(true);
    expect(esGrillaCompacta(UMBRAL_COMPACTA - 1)).toBe(false);
  });

  it("el buscador llega después de la grilla compacta, o junto con ella", () => {
    // Si el buscador llegara antes, habría un momento con el buscador de 54 px
    // sobre tarjetas grandes: la fila de "Elegí tu convenio" se dibujó para
    // las compactas.
    expect(UMBRAL_COMPACTA).toBeLessThanOrEqual(UMBRAL_BUSCADOR);
  });
});

describe("la portada no agrupa por sector", () => {
  it("el módulo ya no exporta agruparPorSector ni debeAgrupar", () => {
    // Decisión del dueño del 28/11/2026, no un olvido: todos los convenios del
    // sitio son del sector privado y ese rótulo no distingue nada. La portada
    // es una sola grilla en orden alfabético, con buscador. Si alguien vuelve
    // a agregar la agrupación sin hablarlo, esto lo frena.
    expect(directorio).not.toHaveProperty("agruparPorSector");
    expect(directorio).not.toHaveProperty("debeAgrupar");
    expect(directorio).not.toHaveProperty("claveDeSector");
    expect(directorio).not.toHaveProperty("UMBRAL_AGRUPAR");
  });

  it("muchos convenios de varios rubros siguen saliendo en una sola lista alfabética", () => {
    const lista = [
      ...muchos("transporte", 6, "Transporte"),
      ...muchos("privado", 12, "Privado"),
      ...muchos("construccion", 4, "Construccion"),
      { id: "huerfano", nombre: "Sin sector" },
    ];
    const ordenada = ordenarConvenios(lista);
    // Ninguno se pierde ni se duplica.
    expect(ordenada).toHaveLength(lista.length);
    expect(new Set(ordenada.map((c) => c.id)).size).toBe(lista.length);
    // El orden es el del nombre, no el del rubro: los de Construcción van
    // primero y "Sin sector" queda entre los Privado y los Transporte.
    expect(nombres(ordenada).slice(0, 4)).toEqual(["Construccion 00", "Construccion 01", "Construccion 02", "Construccion 03"]);
    expect(nombres(ordenada).indexOf("Sin sector")).toBe(16);
    expect(nombres(ordenada).at(-1)).toBe("Transporte 05");
  });
});

