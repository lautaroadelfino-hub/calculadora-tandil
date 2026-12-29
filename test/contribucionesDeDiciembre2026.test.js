// test/contribucionesDeDiciembre2026.test.js
// La carpeta docs/acuerdos/contribuciones-2026-12: la tabla del mes en que
// empieza el Fondo de Asistencia Laboral (FAL). Se controla contra el anexo de
// la Resolución General ARCA 5907/2026, fila por fila, y contra la tabla de
// noviembre que está publicada (leída el 15/12/2026): el FAL no encarece el
// costo del empleador, saca su parte de las otras cuatro contribuciones.
import { describe, it, expect } from "vitest";
import carga from "../docs/acuerdos/contribuciones-2026-12/carga.json";
import noviembre from "./fixtures/contribuciones/parametros_contribuciones-2026-11.json";
import { planDeCarga } from "../lib/cargaDeMes.js";
import { calcularContribuciones } from "../lib/calculoContribuciones.js";
import { regimenesEnOrden, tablaToForm, validarFormContribuciones } from "../lib/contribucionesForm.js";

// El anexo (IF-2026-03120430-ARCA-SGDADVCOAD#SDGINS), en %: SIPA, asignaciones
// familiares, Fondo Nacional de Empleo, INSSJP y FAL. Cada fila suma la
// alícuota del art. 19 de la Ley 27.541.
const ANEXO = {
  resto_mipyme: { sipa: 9.27, aaff: 4.05, fne: 0.81, inssjp: 1.37, fal: 2.5, total: 18 },
  resto_no_mipyme: { sipa: 10.17, aaff: 4.44, fne: 0.89, inssjp: 1.5, fal: 1, total: 18 },
  servicios_comercio_grande: { sipa: 11.74, aaff: 5.14, fne: 1.03, inssjp: 1.49, fal: 1, total: 20.4 },
  servicios_comercio_sin_fines_de_lucro: { sipa: 10.83, aaff: 4.74, fne: 0.95, inssjp: 1.38, fal: 2.5, total: 20.4 },
};
const NACIONALES = ["sipa", "aaff", "fne", "inssjp", "fal"];
const enPorCiento = (alicuota) => Math.round(alicuota * 1e6) / 1e4;

const plan = planDeCarga({ manifiesto: carga, contribucionesVivas: { "2026-11": noviembre } });
const diciembre = plan.escritos[0]?.campos;

describe("la tabla de contribuciones de diciembre 2026", () => {
  it("el plan crea sólo la tabla de diciembre, sin errores, y avisa cada régimen que cambia", () => {
    expect(plan.errores).toEqual([]);
    expect(plan.escritos.map((e) => e.ruta)).toEqual(["parametros_contribuciones/2026-12"]);
    expect(plan.escritos[0].titulo).toMatch(/regímenes: resto_mipyme, resto_no_mipyme, servicios_comercio_grande, servicios_comercio_sin_fines_de_lucro/);
    expect(plan.avisos.filter((a) => /cambia el régimen/.test(a))).toHaveLength(2);
    expect(plan.avisos.filter((a) => /régimen nuevo/.test(a))).toHaveLength(2);
    expect(validarFormContribuciones(tablaToForm(diciembre)).map((e) => e.mensaje)).toEqual([]);
  });

  it("las alícuotas son las del anexo de la RG ARCA 5907/2026, fila por fila", () => {
    expect(Object.keys(diciembre.regimenes).sort()).toEqual(Object.keys(ANEXO).sort());
    for (const [id, fila] of Object.entries(ANEXO)) {
      const conceptos = Object.fromEntries(diciembre.regimenes[id].conceptos.map((c) => [c.id, c]));
      for (const c of NACIONALES) expect(enPorCiento(conceptos[c].alicuota), `${id}: ${c}`).toBe(fila[c]);
      const suma = NACIONALES.reduce((s, c) => s + conceptos[c].alicuota, 0);
      expect(enPorCiento(suma), `${id}: suma`).toBe(fila.total);
      expect(Object.keys(conceptos).sort()).toEqual([...NACIONALES, "obra_social"].sort());
      expect(conceptos.obra_social.alicuota).toBe(0.06);
    }
  });

  it("el FAL va sobre la misma base que las contribuciones de las que sale, en el rubro Otros", () => {
    for (const r of Object.values(diciembre.regimenes)) {
      const fal = r.conceptos.find((c) => c.id === "fal");
      const sipa = r.conceptos.find((c) => c.id === "sipa");
      expect(fal).toMatchObject({ label: "FAL (Fondo de Asistencia Laboral)", unidad: "porcentaje", rubro: "otros" });
      expect({ base: fal.base, aplica_detraccion: fal.aplica_detraccion }).toEqual({ base: sipa.base, aplica_detraccion: sipa.aplica_detraccion });
    }
  });

  it("lo demás es la tabla de noviembre: detracción, seguro de vida, criterios; cambian las bases y el FFEP", () => {
    expect(diciembre.vigencia).toBe("Diciembre 2026");
    expect(diciembre.bases_art9).toEqual({ minima: 152838.61, maxima: 4967183.95 });
    expect(diciembre.universales.find((u) => u.id === "ffep").monto).toBe(2063); // Disposición SRT 12/2026
    expect(diciembre.detraccion).toEqual(noviembre.detraccion);
    expect(diciembre.criterios_contables).toEqual(noviembre.criterios_contables);
    expect(diciembre.universales.filter((u) => u.id !== "ffep")).toEqual(noviembre.universales.filter((u) => u.id !== "ffep"));
  });

  it("el empleador paga lo mismo que en noviembre: el FAL sale de las otras cuatro", () => {
    const parejas = [
      ["resto_mipyme", "resto_mipyme"], ["resto_mipyme", "resto_no_mipyme"],
      ["servicios_comercio_grande", "servicios_comercio_grande"], ["servicios_comercio_grande", "servicios_comercio_sin_fines_de_lucro"],
    ];
    // Con las bases de diciembre en las dos, para comparar sólo las alícuotas.
    const antes = { ...noviembre, bases_art9: diciembre.bases_art9, universales: diciembre.universales };
    for (const remunerativo of [100000, 1221799.57, 9000000]) {
      for (const [viejo, nuevo] of parejas) {
        const a = calcularContribuciones({ remunerativo, tabla: antes, regimenId: viejo });
        const d = calcularContribuciones({ remunerativo, tabla: diciembre, regimenId: nuevo });
        expect(Math.abs(d.total - a.total), `${nuevo} con ${remunerativo}`).toBeLessThanOrEqual(0.02);
        expect(d.lineas.find((l) => /^FAL/.test(l.concepto)).monto).toBeGreaterThan(0);
      }
    }
  });

  it("los links de noviembre siguen valiendo y el desplegable sale en el orden acordado", () => {
    for (const id of Object.keys(noviembre.regimenes)) expect(diciembre.regimenes[id], id).toBeTruthy();
    expect(regimenesEnOrden(diciembre).map(([id]) => id)).toEqual([
      "resto_mipyme", "resto_no_mipyme", "servicios_comercio_grande", "servicios_comercio_sin_fines_de_lucro",
    ]);
    const alReves = { regimenes: Object.fromEntries(Object.entries(diciembre.regimenes).reverse()) };
    expect(regimenesEnOrden(alReves).map(([id]) => id)).toEqual(regimenesEnOrden(diciembre).map(([id]) => id));
    expect(regimenesEnOrden(noviembre).map(([id]) => id)).toEqual(["resto_mipyme", "servicios_comercio_grande"]);
    expect(regimenesEnOrden(null)).toEqual([]);
  });
});
