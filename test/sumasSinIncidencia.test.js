// test/sumasSinIncidencia.test.js
// Cómo se llaman y dónde van las sumas no remunerativas sin incidencia de un
// mes. La primera queda donde estuvo siempre: las escalas de Comercio que ya
// estaban publicadas no se tocan.

import { describe, it, expect } from "vitest";
import {
  TOPE_DE_SUMAS, NUMEROS_DE_SUMA, campoDeSuma, campoDeNombre, esCampoDeSuma,
  nombresDeSumas, nombreDeSuma, sumasConImporte, totalSinIncidencia, importesDeSumas,
} from "../lib/sumasSinIncidencia.js";
import escalasComercio from "./fixtures/comercio-cct-130-75.escalas.json";

describe("los campos de las sumas sin incidencia", () => {
  it("la primera no lleva número y las demás sí", () => {
    expect([1, 2, 3].map(campoDeSuma)).toEqual(["no_remunerativo_sin_incidencia", "no_remunerativo_sin_incidencia_2", "no_remunerativo_sin_incidencia_3"]);
    expect([1, 2, 3].map(campoDeNombre)).toEqual(["nombre_sin_incidencia", "nombre_sin_incidencia_2", "nombre_sin_incidencia_3"]);
    expect(NUMEROS_DE_SUMA).toHaveLength(TOPE_DE_SUMAS);
    expect(NUMEROS_DE_SUMA.map(campoDeSuma).every(esCampoDeSuma)).toBe(true);
    expect(["no_remunerativo", "basico", "no_remunerativo_sin_incidencia_", "nombre_sin_incidencia", "", undefined].some(esCampoDeSuma)).toBe(false);
  });

  it("los nombres vienen en orden, con el hueco del que falta", () => {
    expect(nombresDeSumas({ nombre_sin_incidencia: " Suma I ", nombre_sin_incidencia_3: "Suma III" })).toEqual(["Suma I", "", "Suma III"]);
    expect(nombresDeSumas({ mes_vigencia: "Octubre 2026" })).toEqual([]);
    expect(nombresDeSumas(null)).toEqual([]);
    expect(nombreDeSuma({ nombre_sin_incidencia_2: "Suma II" }, 2)).toBe("Suma II");
    expect(nombreDeSuma({}, 1)).toBe("Suma no remunerativa sin incidencia");
    expect(nombreDeSuma({}, 2)).toBe("Suma no remunerativa sin incidencia 2");
  });

  it("dice qué sumas se pagan, cuánto dan y qué hay que copiar de una categoría", () => {
    const a = { basico: 100, no_remunerativo: 10, no_remunerativo_sin_incidencia: 5, no_remunerativo_sin_incidencia_3: 7 };
    const b = { basico: 100, no_remunerativo: 10, no_remunerativo_sin_incidencia: 0 };
    expect(sumasConImporte([a, b])).toEqual([1, 3]);
    expect(sumasConImporte([b, undefined])).toEqual([]);
    expect(totalSinIncidencia(a)).toBe(12);
    expect(totalSinIncidencia(b)).toBe(0);
    expect(totalSinIncidencia(undefined)).toBe(0);
    expect(importesDeSumas(a)).toEqual({ no_remunerativo_sin_incidencia: 5, no_remunerativo_sin_incidencia_3: 7 });
    expect(importesDeSumas(b)).toEqual({});
  });

  it("la asignación extraordinaria de Comercio, de julio, se lee como la primera", () => {
    const julio = escalasComercio["2026-07"];
    expect(nombresDeSumas(julio)).toEqual(["Asignación Extraordinaria por Única Vez – Revisión 2026"]);
    expect(sumasConImporte(Object.values(julio.categorias))).toEqual([1]);
    expect(totalSinIncidencia(julio.categorias["Vendedor B"])).toBe(25000);
  });
});
