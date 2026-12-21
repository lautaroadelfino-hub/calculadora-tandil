// test/fechasYPermalink.test.js
import { describe, it, expect } from "vitest";
import { fechaLocal, fechaCorta, fechaLarga, fechaCompleta } from "../lib/fechas.js";
import { paramsDesdeEntradas, entradasDesdeParams } from "../lib/permalink.js";
import camioneros from "./fixtures/camioneros-cct-40-89.convenio.json";

describe("las fechas de las novedades", () => {
  it("no se corren un día por la zona horaria", () => {
    const d = fechaLocal("2026-09-13");
    expect(d.getDate()).toBe(13);
    expect(d.getMonth()).toBe(8);
    expect(d.getFullYear()).toBe(2026);
  });

  it("la corta lleva el año, la larga es la de es-AR", () => {
    expect(fechaCorta("2026-09-13")).toBe("13/09/26");
    expect(fechaLarga("2026-09-13")).toMatch(/13 sept?\.? 2026/);
    expect(fechaCorta("cualquier cosa")).toBe("");
    expect(fechaLarga(null)).toBe("");
  });

  it("la de una nota lleva el mes entero", () => {
    expect(fechaCompleta("2026-12-21")).toBe("21 de diciembre de 2026");
    expect(fechaCompleta("2026-09-01")).toBe("1 de septiembre de 2026");
    expect(fechaCompleta("diciembre")).toBe("");
    expect(fechaCompleta(null)).toBe("");
  });
});

describe("el link de una simulación", () => {
  const valores = {
    categoria: "Peón", carga_horaria: "44", antiguedad_años: "5", horas_extras_50: "", horas_extras_100: 0,
    afiliado_sindicato: true, larga_distancia: false, dias_trabajados: 20, pernoctes: 3, km_recorridos: 0,
    incluir_sac: true, dias_vacaciones: 0, art_alicuota: 5, regimen_contribuciones: "resto_mipyme", hijos: 2,
  };

  it("ida y vuelta: lo que se escribe en la URL se vuelve a leer igual", () => {
    const qs = paramsDesdeEntradas(camioneros, valores, "2026-08");
    expect(qs).toMatch(/^periodo=2026-08/);
    expect(qs).toContain("afiliado_sindicato=1");
    // Destildada viaja como 0: si se omitiera, el otro la abriría con su default.
    expect(qs).toContain("larga_distancia=0");
    expect(qs).not.toContain("horas_extras_50");
    const { valores: leidos, periodo } = entradasDesdeParams(camioneros, qs);
    expect(periodo).toBe("2026-08");
    expect(leidos.categoria).toBe("Peón");
    expect(leidos.afiliado_sindicato).toBe(true);
    expect(leidos.larga_distancia).toBe(false);
    expect(leidos.incluir_sac).toBe(true);
    expect(leidos.antiguedad_años).toBe("5");
    expect(leidos.pernoctes).toBe("3");
    expect(leidos.regimen_contribuciones).toBe("resto_mipyme");
  });

  it("sin período no hay link, y un período mal escrito se ignora", () => {
    expect(paramsDesdeEntradas(camioneros, valores, "")).toBe("");
    expect(entradasDesdeParams(camioneros, "periodo=agosto&categoria=Pe%C3%B3n").periodo).toBeNull();
  });

  it("no acepta una categoría que el convenio no tiene ni campos desconocidos", () => {
    const { valores: v } = entradasDesdeParams(camioneros, "periodo=2026-08&categoria=Astronauta&hackeo=1&km_recorridos=100");
    expect(v.categoria).toBeUndefined();
    expect(v.hackeo).toBeUndefined();
    expect(v.km_recorridos).toBe("100");
  });
});

describe("el link compartido y lo que viaja con 'Reportar error'", async () => {
  const { conMarcaDeLink, llegoPorLinkCompartido, urlSinDatosSensibles } = await import("../lib/permalink.js");

  it("el link de 'Copiar link' lleva la marca, la calculadora la reconoce y no la toma como dato", () => {
    const q = paramsDesdeEntradas(camioneros, { categoria: "Peón", afiliado_sindicato: true }, "2026-11");
    const link = conMarcaDeLink(q);
    expect(link).toBe(`${q}&via=link`);
    expect(llegoPorLinkCompartido(`?${link}`)).toBe(true);
    expect(llegoPorLinkCompartido(`?${q}`)).toBe(false);
    expect(llegoPorLinkCompartido("")).toBe(false);
    expect(entradasDesdeParams(camioneros, link).valores).toEqual(entradasDesdeParams(camioneros, q).valores);
    expect(conMarcaDeLink("")).toBe("");
  });

  it("'Reportar error' manda la página sin afiliación sindical, hijos con discapacidad, cónyuge ni hijos", () => {
    const url = "https://liquidar.ar/calcular/camioneros-cct-40-89?periodo=2026-11&categoria=Pe%C3%B3n&afiliado_sindicato=1&conyuge=1&hijos=2&hijos_incapacitados=1&antiguedad_a%C3%B1os=5&via=link";
    const limpia = urlSinDatosSensibles(url);
    expect(limpia).toBe("https://liquidar.ar/calcular/camioneros-cct-40-89?periodo=2026-11&categoria=Pe%C3%B3n&antiguedad_a%C3%B1os=5");
    for (const p of ["afiliado_sindicato", "conyuge", "hijos", "hijos_incapacitados", "via"]) expect(new URL(limpia).searchParams.has(p)).toBe(false);
    expect(urlSinDatosSensibles("no es una url")).toBe("");
  });
});

describe("el link de un aguinaldo (15/12/2026)", () => {
  it("lleva el mejor sueldo, el mejor no remunerativo, los días, el recibo aparte y la casilla de las sumas no remunerativas", () => {
    const valores = { categoria: "Peón", carga_horaria: "44", incluir_sac: true, solo_sac: true, sac_sobre_no_remunerativo: false, sac_mejor_sueldo: "1800000", sac_mejor_no_remunerativo: "600000", sac_dias_trabajados: "120" };
    const qs = paramsDesdeEntradas(camioneros, valores, "2026-12");
    for (const parte of ["incluir_sac=1", "solo_sac=1", "sac_sobre_no_remunerativo=0", "sac_mejor_sueldo=1800000", "sac_mejor_no_remunerativo=600000", "sac_dias_trabajados=120"]) expect(qs).toContain(parte);
    const { valores: leidos } = entradasDesdeParams(camioneros, qs);
    expect(leidos).toMatchObject({ incluir_sac: true, solo_sac: true, sac_sobre_no_remunerativo: false, sac_mejor_sueldo: "1800000", sac_mejor_no_remunerativo: "600000", sac_dias_trabajados: "120" });
  });

  it("lo que no se tocó no viaja: quien abre el link recibe la casilla tildada, como viene", () => {
    const qs = paramsDesdeEntradas(camioneros, { categoria: "Peón", incluir_sac: true }, "2026-12");
    expect(qs).not.toMatch(/sac_sobre_no_remunerativo|solo_sac|sac_mejor_sueldo|sac_mejor_no_remunerativo|sac_dias_trabajados/);
    expect(entradasDesdeParams(camioneros, qs).valores.sac_sobre_no_remunerativo).toBeUndefined();
  });
});
