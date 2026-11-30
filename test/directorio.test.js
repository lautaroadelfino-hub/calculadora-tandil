// test/directorio.test.js
// El directorio de la portada: el orden y el tamaño de las tarjetas.
//
// Lo que protege: que la home se lea igual de bien con 3 convenios que con 40,
// y que NINGÚN convenio desaparezca por culpa de estas funciones. Un convenio
// invisible es indistinguible de uno que no cargamos, y nadie se entera hasta
// que alguien pregunta.
//
// QUÉ CAMBIÓ Y POR QUÉ (29/11/2026): se fueron los tests del buscador junto
// con el buscador. El dueño decidió que la portada muestra todos los convenios
// siempre, sin barra de búsqueda. Queda el test que frena el intento distraído
// de volver a agregarlo.
//
// QUÉ CAMBIÓ Y POR QUÉ (28/11/2026): se fueron los tests de la agrupación por
// sector junto con las funciones (la portada es una sola grilla alfabética,
// por decisión del dueño). Los reemplazan los de la grilla compacta y el que
// frena el intento distraído de volver a agrupar.

import { describe, it, expect } from "vitest";
import * as directorio from "../lib/directorio.js";
import { UMBRAL_COMPACTA, esGrillaCompacta, ordenarConvenios } from "../lib/directorio.js";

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

  it("los números del nombre se ordenan como números, no letra por letra", () => {
    const lista = [{ nombre: "Rama 10" }, { nombre: "Rama 9" }, { nombre: "Rama 2" }];
    expect(nombres(ordenarConvenios(lista))).toEqual(["Rama 2", "Rama 9", "Rama 10"]);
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

describe("la portada no tiene buscador", () => {
  it("el módulo ya no exporta nada para buscar ni para decidir cuándo buscar", () => {
    // Decisión del dueño del 29/11/2026, no un olvido: "sin barra de búsqueda
    // de convenio, se muestran todos siempre". Si alguien vuelve a agregar el
    // buscador sin hablarlo, esto lo frena.
    for (const nombre of ["filtrarConvenios", "textoBuscable", "normalizarBusqueda", "debeBuscar", "UMBRAL_BUSCADOR"]) {
      expect(directorio, nombre).not.toHaveProperty(nombre);
    }
  });

  it("lo único que hace con la lista es ordenarla: con 40 convenios siguen los 40", () => {
    const lista = [...muchos("privado", 25, "Privado"), ...muchos("transporte", 15, "Transporte")];
    const ordenada = ordenarConvenios(lista);
    expect(ordenada).toHaveLength(40);
    expect(new Set(ordenada.map((c) => c.id)).size).toBe(40);
  });
});

describe("la portada no agrupa por sector", () => {
  it("el módulo ya no exporta agruparPorSector ni debeAgrupar", () => {
    // Decisión del dueño del 28/11/2026, no un olvido: todos los convenios del
    // sitio son del sector privado y ese rótulo no distingue nada. La portada
    // es una sola grilla en orden alfabético. Si alguien vuelve a agregar la
    // agrupación sin hablarlo, esto lo frena.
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
