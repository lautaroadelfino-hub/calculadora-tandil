// test/contribucionesDelMes.test.js
// La tabla del mes nuevo a partir de la anterior. El patrón de oro son las
// tablas reales de producción (respaldo del 15/10/2026): agosto 2026 más las
// bases de la Res. ANSES 257/2026 y el FFEP $1.935 tienen que dar exactamente
// la tabla de septiembre 2026 que el dueño cargó a mano.
import { describe, it, expect } from "vitest";
import agosto from "./fixtures/contribuciones/parametros_contribuciones-2026-08.json";
import septiembre from "./fixtures/contribuciones/parametros_contribuciones-2026-09.json";
import semilla from "../data/contribuciones.seed.json";
import { ffepDe, conFfep, armarTablaDelMes, copiarDelMesAnterior, lineasParaConfirmar } from "../lib/contribucionesDelMes.js";
import { tablaToForm, validarFormContribuciones } from "../lib/contribucionesForm.js";

/** Los errores que el formulario de /admin le encontraría a la tabla; vacío si está bien. */
const erroresDeTabla = (tabla) => validarFormContribuciones(tablaToForm(tabla)).map((e) => e.mensaje);

describe("armar la tabla del mes", () => {
  it("patrón de oro: agosto 2026 + Boletín Oficial = septiembre 2026 al centavo", () => {
    const armada = armarTablaDelMes(agosto, { periodo: "2026-09", bases: { minima: 144363.55, maxima: 4691748.47 }, ffep: 1935 });
    expect(armada).toEqual(septiembre);
    expect(erroresDeTabla(armada)).toEqual([]);
  });

  it("copiar del mes anterior cambia sólo el nombre del mes", () => {
    const copiada = copiarDelMesAnterior(septiembre, "2026-10");
    expect(copiada.vigencia).toBe("Octubre 2026");
    expect({ ...copiada, vigencia: septiembre.vigencia }).toEqual(septiembre);
    expect(copiada).not.toBe(septiembre);
  });

  it("no toca la tabla que recibe ni arrastra las notas de la semilla", () => {
    const antes = JSON.stringify(semilla);
    const armada = armarTablaDelMes(semilla, { periodo: "2026-11", ffep: 2000 });
    expect(JSON.stringify(semilla)).toBe(antes);
    expect(Object.keys(armada).some((k) => k.startsWith("_"))).toBe(false);
    expect(ffepDe(armada)).toBe(2000);
    expect(ffepDe(semilla)).toBe(1839);
  });

  it("frena con bases que no cierran o un FFEP sin sentido", () => {
    expect(() => armarTablaDelMes(agosto, { periodo: "2026-09", bases: { minima: 10, maxima: 5 } })).toThrow(/máxima/);
    expect(() => armarTablaDelMes(agosto, { periodo: "2026-09", ffep: 0 })).toThrow(/FFEP/);
    expect(() => armarTablaDelMes(null, { periodo: "2026-09" })).toThrow(/Falta/);
  });

  it("si la tabla no tenía FFEP, lo agrega como suma fija universal", () => {
    const sin = { ...agosto, universales: agosto.universales.filter((u) => u.id !== "ffep") };
    expect(ffepDe(sin)).toBeNull();
    const con = conFfep(sin, 1935);
    expect(con.universales[0]).toMatchObject({ id: "ffep", unidad: "suma_fija", monto: 1935, rubro: "art" });
    expect(erroresDeTabla(con)).toEqual([]);
  });
});

describe("lo que dice el confirm antes de guardar", () => {
  it("las bases y el FFEP de la tabla", () => {
    expect(lineasParaConfirmar({ datos: septiembre })).toEqual(["bases $144.363,55 / $4.691.748,47", "FFEP $1.935,00"]);
    expect(lineasParaConfirmar({ datos: { ...septiembre, universales: [] } })[1]).toBe("sin FFEP");
  });
});
