// test/metadataConvenio.test.js
// El título y la descripción que Google muestra de cada página.
//
// Desde el 21/12/2026 los títulos de las páginas de un convenio van como se
// busca ("escala salarial camioneros noviembre 2026", "calculadora sueldo
// gastronómico 2026") y sin " — LiquidAR" atrás: Google ya muestra el nombre
// del sitio arriba del título. Por eso llegan como { absolute }.
import { describe, it, expect } from "vitest";
import {
  convenioDesdeRest,
  tituloDeConvenio,
  metadataDePagina,
  metadataDeConvenio,
  metadataDeAcuerdos,
  metadataDeAcuerdo,
  metadataDeNota,
  metadataDeNovedadesDeConvenio,
} from "../lib/metadataConvenio.js";

const camioneros = { nombre: "Camioneros", cct: "40/89", ultimo_periodo_nombre: "Septiembre 2026" };
const comercio = { nombre: "Empleados de Comercio", cct: "130/75" };
const gastronomicos = { nombre: "Gastronómicos (UTHGRA)", cct: "389/04" };
/** El título como sale en la pestaña: uno suelto lleva atrás el nombre del sitio (app/layout.js). */
const titulo = (m) => (typeof m.title === "object" ? m.title.absolute : `${m.title} — LiquidAR`);

describe("el título de la pestaña de cada calculadora", () => {
  it("lee nombre y cct del formato REST de Firestore", () => {
    const rest = { fields: { nombre: { stringValue: "Camioneros" }, cct: { stringValue: "40/89" }, activo: { booleanValue: true } } };
    expect(convenioDesdeRest(rest)).toEqual({ nombre: "Camioneros", cct: "40/89" });
    expect(convenioDesdeRest({})).toBeNull();
    expect(convenioDesdeRest(null)).toBeNull();
  });

  it("arma el título con el CCT, y sin nombre dice 'Calculadora'", () => {
    expect(tituloDeConvenio({ nombre: "Camioneros", cct: "40/89" })).toBe("Camioneros (CCT 40/89)");
    expect(tituloDeConvenio({ nombre: "Empleados de Comercio" })).toBe("Empleados de Comercio");
    expect(tituloDeConvenio(null)).toBe("Calculadora");
  });

  it("la calculadora: 'Calculadora de sueldo', el convenio, el mes que rige y el CCT, sin el nombre del sitio atrás", () => {
    const m = metadataDeConvenio(camioneros, "camioneros-cct-40-89", { periodo: "2026-12" });
    expect(m.title).toEqual({ absolute: "Calculadora de sueldo Camioneros diciembre 2026 (CCT 40/89)" });
    expect(m.alternates.canonical).toBe("/calcular/camioneros-cct-40-89");
    expect(m.openGraph.url).toBe("/calcular/camioneros-cct-40-89");
    // Nombra el mes que rige, no el último cargado: ése puede estar publicado por adelantado.
    expect(m.description).toMatch(/^Simulá el recibo de sueldo de Camioneros con la escala de diciembre de 2026: /);
    expect(m.description).not.toMatch(/Septiembre/);
    // Los paréntesis del nombre no se suman a los del CCT.
    expect(titulo(metadataDeConvenio(gastronomicos, "g", { periodo: "2026-12" }))).toBe("Calculadora de sueldo Gastronómicos UTHGRA diciembre 2026 (CCT 389/04)");
  });

  it("sin el mes que rige (no se pudieron leer los meses), el título va sin mes y la descripción habla de las escalas vigentes", () => {
    expect(titulo(metadataDeConvenio(comercio, "c"))).toBe("Calculadora de sueldo Empleados de Comercio (CCT 130/75)");
    expect(metadataDeConvenio(comercio, "c").description).toMatch(/con las escalas vigentes:/);
    expect(titulo(metadataDeConvenio(comercio, "c", { periodo: "diciembre" }))).toBe("Calculadora de sueldo Empleados de Comercio (CCT 130/75)");
    expect(metadataDeConvenio(null, "x").description).toBeUndefined();
    expect(metadataDeConvenio(null, "x").title).toBe("Calculadora");
  });
});

describe("metadataDePagina", () => {
  it("no repite título ni descripción en openGraph: los completa Next desde la página", () => {
    const m = metadataDePagina({ title: "Novedades", description: "d", canonical: "/novedades" });
    expect(m.openGraph).toMatchObject({ type: "website", locale: "es_AR", siteName: "LiquidAR", url: "/novedades" });
    expect(m.openGraph.images[0].url).toBe("/brand/compartir.png");
    expect(m.openGraph.title).toBeUndefined();
    expect(m.alternates.canonical).toBe("/novedades");
    expect(metadataDePagina({ title: "x", canonical: "/x" }).description).toBeUndefined();
  });
});

describe("la página de un convenio: la escala que rige y sus acuerdos (21/12/2026)", () => {
  it("con escala: 'Escala salarial', el convenio y el mes, y la descripción empieza por el básico", () => {
    const basico = "El básico de Conductor de primera categoría es $ 1.163.618,64 en diciembre de 2026.";
    const m = metadataDeAcuerdos(camioneros, "camioneros-cct-40-89", { periodo: "2026-12", basico });
    expect(m.title).toEqual({ absolute: "Escala salarial Camioneros diciembre 2026 y acuerdos (CCT 40/89)" });
    expect(m.description).toBe(`${basico} La escala salarial completa de Camioneros (CCT 40/89) y los acuerdos para descargar.`);
    expect(m.alternates.canonical).toBe("/acuerdos/camioneros-cct-40-89");
    expect(m.openGraph.url).toBe("/acuerdos/camioneros-cct-40-89");
    // Sin la oración del básico (la categoría de referencia no está en la tabla), el mes va en la descripción.
    expect(metadataDeAcuerdos(comercio, "c", { periodo: "2026-12" }).description).toBe(
      "La escala salarial completa de Empleados de Comercio (CCT 130/75) en diciembre de 2026 y los acuerdos para descargar."
    );
  });

  it("sin escala que mostrar, 'Acuerdos y escalas de…'; sin convenio, 'Acuerdos y escalas'", () => {
    const m = metadataDeAcuerdos(camioneros, "camioneros-cct-40-89");
    expect(m.title).toEqual({ absolute: "Acuerdos y escalas de Camioneros (CCT 40/89)" });
    expect(m.description).toBe("Acuerdos paritarios, escalas salariales y homologaciones de Camioneros, con el documento de cada uno para descargar.");
    expect(titulo(metadataDeAcuerdos(gastronomicos, "g"))).toBe("Acuerdos y escalas de Gastronómicos UTHGRA (CCT 389/04)");
    expect(metadataDeAcuerdos(null, "x").title).toBe("Acuerdos y escalas");
    expect(metadataDeAcuerdos(null, "x").description).toBeUndefined();
  });
});

describe("la página de un acuerdo", () => {
  const opciones = { etiquetaDeTipo: () => "Escala salarial", fechaLarga: () => "1 sept 2026" };
  const acuerdo = { titulo: "Escala salarial septiembre 2026", tipo: "escala", fecha: "2026-09-01", vigencia: "septiembre 2026", archivoUrl: "https://x/a.pdf", slug: "escala-salarial-septiembre-2026" };
  const tituloDe = (t, convenio = camioneros) => titulo(metadataDeAcuerdo({ ...acuerdo, titulo: t }, convenio, "c", opciones));

  it("una escala: el convenio va después de 'Escala salarial', que es como se busca; canonical con el slug, tipo article", () => {
    const m = metadataDeAcuerdo(acuerdo, camioneros, "camioneros-cct-40-89", opciones);
    expect(m.title).toEqual({ absolute: "Escala salarial Camioneros septiembre 2026 (CCT 40/89)" });
    expect(m.alternates.canonical).toBe("/acuerdos/camioneros-cct-40-89/escala-salarial-septiembre-2026");
    expect(m.openGraph.type).toBe("article");
    expect(tituloDe("Escalas salariales octubre 2026 a mayo 2027", comercio)).toBe("Escalas salariales Empleados de Comercio octubre 2026 a mayo 2027 (CCT 130/75)");
  });

  it("un acuerdo o una homologación: el convenio adelante, donde Google no lo corta", () => {
    expect(tituloDe("Acuerdo paritario del 27 de octubre de 2026 (octubre, noviembre y diciembre 2026)", comercio)).toBe(
      "Empleados de Comercio: acuerdo paritario del 27 de octubre de 2026 (octubre, noviembre y diciembre 2026)"
    );
    expect(tituloDe("Homologación de los acuerdos del 18 de septiembre de 2026")).toBe("Camioneros: homologación de los acuerdos del 18 de septiembre de 2026");
    // Si el título ya trae la sigla del convenio, no se repite.
    expect(tituloDe("Acuerdo salarial UTHGRA-FEHGRA 2026-2027, primer tramo: julio a septiembre 2026", gastronomicos)).toBe(
      "Gastronómicos: acuerdo salarial UTHGRA-FEHGRA 2026-2027, primer tramo: julio a septiembre 2026"
    );
    // Ni el nombre, si el título ya lo dice.
    expect(tituloDe("Escala UOCRA julio 2026", { nombre: "UOCRA", cct: "76/75" })).toBe("Escala UOCRA julio 2026 (CCT 76/75)");
    // Una sigla al principio sigue en mayúsculas.
    expect(tituloDe("ANEXO de la escala de octubre")).toBe("Camioneros: ANEXO de la escala de octubre");
  });

  it("sin escala a la vista, la descripción dice qué es, de quién y de cuándo", () => {
    expect(metadataDeAcuerdo(acuerdo, camioneros, "c", opciones).description).toBe(
      "Escala salarial de Camioneros (CCT 40/89) del 1 sept 2026, vigencia septiembre 2026. Descargá el documento y calculá el sueldo con la escala vigente."
    );
    const sinArchivo = metadataDeAcuerdo({ ...acuerdo, archivoUrl: null, vigencia: null }, camioneros, "c", { fechaLarga: () => "f" });
    expect(sinArchivo.description).toMatch(/^escala de Camioneros \(CCT 40\/89\) del f\. Mirá la fuente/);
  });

  it("con la escala a la vista, la descripción empieza por el básico y dice que la escala está entera", () => {
    const basico = "El básico de Conductor de primera categoría es $ 1.145.293,94 en noviembre de 2026.";
    const unMes = metadataDeAcuerdo(acuerdo, camioneros, "c", { ...opciones, escalas: { categorias: 43, meses: "noviembre de 2026", variosMeses: false, basico } });
    expect(unMes.description).toBe(`${basico} La escala completa de Camioneros (CCT 40/89), con sus 43 categorías, y el documento para descargar.`);
    const deComercio = "El básico de Administrativo A es $ 1.291.680 en diciembre de 2026, más $ 100.000 no remunerativos.";
    const variosMeses = metadataDeAcuerdo(acuerdo, comercio, "c", { ...opciones, escalas: { categorias: 21, meses: "octubre a diciembre de 2026", variosMeses: true, basico: deComercio } });
    expect(variosMeses.description).toBe(
      `${deComercio} La escala completa de Empleados de Comercio (CCT 130/75) de octubre a diciembre de 2026, con sus 21 categorías, y el documento para descargar.`
    );
    // Sin la oración del básico, el mes va en la otra; sin archivo, se nombra la fuente.
    const sinBasico = metadataDeAcuerdo({ ...acuerdo, archivoUrl: null }, camioneros, "c", { ...opciones, escalas: { categorias: 43, meses: "noviembre de 2026", variosMeses: false } });
    expect(sinBasico.description).toBe("La escala completa de Camioneros (CCT 40/89) de noviembre de 2026, con sus 43 categorías, y el enlace a la fuente.");
    // El título no depende de la escala.
    expect(titulo(unMes)).toBe("Escala salarial Camioneros septiembre 2026 (CCT 40/89)");
    // Sin escala que mostrar, la descripción de siempre.
    expect(metadataDeAcuerdo(acuerdo, comercio, "c", { ...opciones, escalas: null }).description).toMatch(/^Escala salarial de Empleados de Comercio \(CCT 130\/75\) del 1 sept 2026/);
  });
});

describe("las novedades de un convenio", () => {
  it("'Paritarias y novedades de…', canonical en /novedades", () => {
    const m = metadataDeNovedadesDeConvenio(camioneros, "camioneros-cct-40-89");
    expect(m.title).toEqual({ absolute: "Paritarias y novedades de Camioneros (CCT 40/89)" });
    expect(m.alternates.canonical).toBe("/novedades/camioneros-cct-40-89");
    expect(metadataDeNovedadesDeConvenio(null, "x").title).toBe("Novedades");
  });
});

describe("la nota de una novedad (21/12/2026)", () => {
  const nota = { id: "sicoss-48-fal-2026-12", titulo: "SICOSS versión 48: cómo quedan las contribuciones", copete: "ARCA habilitó la versión.", fecha: "2026-12-21", actualizada: null };

  it("el título y el copete de la nota, su dirección propia y tipo article con el día en que salió", () => {
    const m = metadataDeNota(nota);
    // El título de la nota va tal cual: es el que se buscó escribir.
    expect(m.title).toEqual({ absolute: "SICOSS versión 48: cómo quedan las contribuciones" });
    expect(m.description).toBe("ARCA habilitó la versión.");
    expect(m.alternates.canonical).toBe("/novedades/nota/sicoss-48-fal-2026-12");
    expect(m.openGraph).toMatchObject({ type: "article", url: "/novedades/nota/sicoss-48-fal-2026-12", siteName: "LiquidAR", publishedTime: "2026-12-21T00:00:00-03:00" });
    expect("modifiedTime" in m.openGraph).toBe(false);
    // Como en las demás páginas: Next completa el título de openGraph desde el de la página.
    expect(m.openGraph.title).toBeUndefined();
  });

  it("si se corrigió, dice cuándo", () => {
    expect(metadataDeNota({ ...nota, actualizada: "2026-12-28" }).openGraph.modifiedTime).toBe("2026-12-28T00:00:00-03:00");
  });
});
