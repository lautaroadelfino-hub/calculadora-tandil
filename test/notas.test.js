// test/notas.test.js
// La nota de una novedad (lib/notas.js): cómo se escribe en el carga.json,
// qué se frena antes de publicarla, cómo entra en el plan de la API de cargas
// (lib/cargaDePublicaciones.js) y qué lee de la base la página.
//
// La nota de ejemplo es la primera que se publicó: la de la versión 48 de
// SICOSS (docs/acuerdos/sicoss-48-2026-12), tal cual está en su carga.json.

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { esIdDeNota, idDeNotaEnRuta, mismaNota, notaDeNovedad, revisarNota, rutaDeNota, tieneNota } from "../lib/notas.js";
import { planDePublicaciones, tieneNotas } from "../lib/cargaDePublicaciones.js";
import { camposARest } from "../lib/firestoreValores.js";
import { camposDesdeRest } from "../lib/firestoreRest.js";

const manifiesto = JSON.parse(readFileSync(new URL("../docs/acuerdos/sicoss-48-2026-12/carga.json", import.meta.url), "utf8"));
const ID = "sicoss-48-fal-2026-12";
const entrada = manifiesto.novedades[ID];
const cruda = () => structuredClone(entrada.nota);
const CONVENIOS = [
  { id: "camioneros-cct-40-89", activo: true },
  { id: "comercio-cct-130-75", activo: true },
  { id: "gastronomicos-cct-389-04", activo: true },
  { id: "uocra-cct-76-75", activo: false },
];
const revisar = (cambios = {}, opciones = { fecha: "2026-12-21" }) => revisarNota({ ...cruda(), ...cambios }, opciones);

describe("la dirección de una nota", () => {
  it("es /novedades/nota/<id de la novedad>, ida y vuelta", () => {
    expect(rutaDeNota(ID)).toBe("/novedades/nota/sicoss-48-fal-2026-12");
    expect(idDeNotaEnRuta(rutaDeNota(ID))).toBe(ID);
    expect(idDeNotaEnRuta("/novedades/nota/sicoss-48-fal-2026-12/")).toBe(ID);
    expect(idDeNotaEnRuta("/novedades/nota/sicoss-48-fal-2026-12#empleadores-agrarios")).toBe(ID);
  });

  it.each([[""], [null], ["/novedades"], ["/novedades/nota"], ["/novedades/nota/"], ["/novedades/camioneros-cct-40-89"], ["/novedades/nota/a/b"], ["/novedades/nota/Con-Mayusculas"], ["https://liquidar.ar/novedades/nota/x-y-z"], ["/acuerdos/nota/abc"]])(
    "%s no es la dirección de una nota",
    (url) => {
      expect(idDeNotaEnRuta(url)).toBeNull();
    }
  );

  it("el id es el de una novedad cargada por la API: minúsculas, números y guiones, de 3 a 120", () => {
    expect(esIdDeNota(ID)).toBe(true);
    // Las que crea el panel llevan un id al azar, con mayúsculas: no tienen nota.
    expect(esIdDeNota("e8LPsYuWS9mfZolTDTGj")).toBe(false);
    expect(esIdDeNota("ab")).toBe(false);
    expect(esIdDeNota("a".repeat(121))).toBe(false);
    expect(esIdDeNota("..")).toBe(false);
    expect(esIdDeNota(undefined)).toBe(false);
  });
});

describe("la nota de SICOSS 48, como está en su carga.json", () => {
  const { nota, fallas } = revisar({}, { fecha: entrada.fecha, conveniosConCalculadora: CONVENIOS.filter((c) => c.activo).map((c) => c.id) });

  it("no tiene nada que corregir, y se guarda como está escrita", () => {
    expect(fallas).toEqual([]);
    expect(nota).toEqual(entrada.nota);
  });

  it("trae las cuatro filas del anexo con sus seis valores, y cada fila suma su total", () => {
    const tabla = nota.cuerpo.find((b) => b.tabla && b.tabla.columnas).tabla;
    expect(tabla.columnas).toEqual(["Tipo de empleador", "SIPA", "Asignaciones familiares", "Fondo Nacional de Empleo", "INSSJP", "FAL", "Total"]);
    expect(tabla.filas).toHaveLength(4);
    const numero = (v) => Number(v.replace(" %", "").replace(",", "."));
    for (const f of tabla.filas) {
      const [total, ...partes] = f.valores.map(numero).reverse();
      expect(partes.reduce((a, b) => a + b, 0), f.nombre).toBeCloseTo(total, 2);
    }
    expect(tabla.filas.map((f) => f.valores.at(-1))).toEqual(["18,00 %", "18,00 %", "20,40 %", "20,40 %"]);
  });

  it("las alícuotas del agro suman 17,06", () => {
    const tabla = nota.cuerpo.find((b) => b.tabla && !b.tabla.columnas).tabla;
    const numero = (v) => Number(v.replace(" %", "").replace(",", "."));
    const [total, ...partes] = tabla.filas.map((f) => numero(f.valores[0])).reverse();
    expect(partes.reduce((a, b) => a + b, 0)).toBeCloseTo(total, 4);
    expect(total).toBe(17.06);
  });

  it("no cuenta de dónde salieron los datos ni trae nada del empleador que los aportó", () => {
    const todo = JSON.stringify(manifiesto.novedades);
    expect(todo).not.toMatch(/F\.?\s?931 (real|de un)|nómina|CUIT \d|razón social/i);
  });

  it("Firestore la puede guardar: ninguna lista va directamente adentro de otra", () => {
    const listaEnLista = (v) => Array.isArray(v)
      ? v.some((x) => Array.isArray(x) || listaEnLista(x))
      : Boolean(v) && typeof v === "object" && Object.values(v).some(listaEnLista);
    expect(listaEnLista(nota)).toBe(false);
    // Y vuelve igual de la API REST.
    expect(camposDesdeRest(camposARest({ nota })).nota).toEqual(nota);
  });
});

describe("lo que se guarda de una nota", () => {
  it("sin los espacios de las puntas ni los apuntes del carga.json", () => {
    const { nota, fallas } = revisarNota({
      _apunte: "esto no se guarda",
      copete: "  Un copete.  ",
      cuerpo: [{ parrafo: " Un párrafo. " }, { _apunte: "tampoco", subtitulo: "Un subtítulo" }, { lista: [" uno ", "dos"] }],
    });
    expect(fallas).toEqual([]);
    expect(nota).toEqual({ copete: "Un copete.", cuerpo: [{ parrafo: "Un párrafo." }, { subtitulo: "Un subtítulo" }, { lista: ["uno", "dos"] }] });
  });

  it("una norma puede ir sin dirección: no todas se pueden leer en internet", () => {
    const { nota, fallas } = revisar({ normativa: [{ texto: "Ley 25.191, art. 14" }, { texto: "Decreto 408/2026", url: "https://ejemplo.gob.ar/408" }] });
    expect(fallas).toEqual([]);
    expect(nota.normativa).toEqual([{ texto: "Ley 25.191, art. 14" }, { texto: "Decreto 408/2026", url: "https://ejemplo.gob.ar/408" }]);
  });

  it("mismaNota compara lo que dicen, sin importar el orden de las claves", () => {
    const { nota } = revisar();
    const alReves = JSON.parse(JSON.stringify(nota, Object.keys(nota).reverse().concat(["parrafo", "subtitulo", "lista", "tabla", "columnas", "filas", "nombre", "valores", "destacada", "total", "pie", "texto", "url", "titulo", "convenios"])));
    expect(Object.keys(alReves)).not.toEqual(Object.keys(nota));
    expect(mismaNota(nota, alReves)).toBe(true);
    const otra = structuredClone(nota);
    otra.cuerpo.find((b) => b.tabla).tabla.filas[0].valores[0] = "9,28 %";
    expect(mismaNota(nota, otra)).toBe(false);
    expect(mismaNota(nota, { ...nota, actualizada: "2026-12-28" })).toBe(false);
    expect(mismaNota(nota, undefined)).toBe(false);
  });
});

describe("lo que no se publica", () => {
  const fallasDe = (cambios, opciones) => revisar(cambios, opciones).fallas;
  const conTabla = (cambios) => {
    const nota = cruda();
    Object.assign(nota.cuerpo.find((b) => b.tabla && b.tabla.columnas).tabla, cambios);
    return revisarNota(nota).fallas;
  };

  it("una nota que no es un objeto, o sin copete o sin cuerpo", () => {
    expect(revisarNota("un texto").fallas).toEqual(['"nota" tiene que ser un objeto, con "copete" y "cuerpo".']);
    expect(revisarNota([]).fallas).toHaveLength(1);
    expect(fallasDe({ copete: "  " })).toEqual(['a la nota le falta el "copete".']);
    expect(fallasDe({ cuerpo: [] })).toEqual(['a la nota le falta el "cuerpo": la lista de sus bloques (parrafo, subtitulo, lista, tabla).']);
    expect(fallasDe({ titulo: "" })).toEqual(['el "titulo" de la nota está vacío.']);
  });

  it("una clave que no existe: casi siempre es un error de tipeo", () => {
    expect(fallasDe({ copette: "x" })).toEqual(['la nota no lleva "copette": lleva titulo, copete, cuerpo, normativa, calcular, actualizada.']);
  });

  it("un bloque sin su clave, con dos, vacío o de una clase que no existe", () => {
    expect(fallasDe({ cuerpo: [{ parrafo: "Uno." }, { imagen: "x.png" }] })).toEqual(["el bloque 2 de la nota tiene que llevar una sola de estas claves: parrafo, subtitulo, lista, tabla."]);
    expect(fallasDe({ cuerpo: [{ parrafo: "Uno.", subtitulo: "Dos" }] })).toHaveLength(1);
    expect(fallasDe({ cuerpo: ["un texto suelto"] })).toHaveLength(1);
    expect(fallasDe({ cuerpo: [{ parrafo: "" }] })).toEqual(["el bloque 1 de la nota (parrafo) está vacío."]);
    expect(fallasDe({ cuerpo: [{ subtitulo: 48 }] })).toEqual(["el bloque 1 de la nota (subtitulo) está vacío."]);
    expect(fallasDe({ cuerpo: [{ lista: ["uno", ""] }] })).toEqual(["el bloque 1 de la nota (lista) es una lista de textos, y ninguno vacío."]);
    expect(fallasDe({ cuerpo: [{ lista: "uno" }] })).toHaveLength(1);
  });

  it("una tabla con una fila de más o de menos valores que columnas", () => {
    const filas = cruda().cuerpo.find((b) => b.tabla && b.tabla.columnas).tabla.filas;
    filas[1].valores.pop();
    expect(conTabla({ filas })).toEqual(['el bloque 9 de la nota (tabla): cada fila tiene que llevar 6 valores, y "Resto de actividades, empresas grandes" lleva 5.']);
  });

  it("una tabla con los valores como números: van como se leen, con su coma y su signo", () => {
    expect(conTabla({ filas: [{ nombre: "MiPyME", valores: [9.27, 4.05, 0.81, 1.37, 2.5, 18] }] })).toEqual([
      'el bloque 9 de la nota (tabla): la fila 1 lleva "nombre" y "valores", y los valores van como texto, tal como se leen ("9,27 %").',
    ]);
  });

  it("una tabla sin filas, con columnas repetidas o con una sola, o con claves de más", () => {
    expect(conTabla({ filas: [] })).toEqual(['el bloque 9 de la nota (tabla): no tiene "filas".']);
    expect(conTabla({ columnas: ["Tipo", "SIPA", "SIPA", "INSSJP", "FAL", "A", "B"] })[0]).toMatch(/"columnas" repite un título/);
    expect(conTabla({ columnas: ["Tipo"] })[0]).toMatch(/dos o más/);
    expect(conTabla({ titulo: "Alícuotas" })).toEqual(['el bloque 9 de la nota (tabla): no lleva "titulo": lleva columnas, filas, destacada, total, pie.']);
    expect(revisarNota({ copete: "x", cuerpo: [{ tabla: "9,27" }] }).fallas).toEqual(['el bloque 1 de la nota (tabla): tiene que ser un objeto con sus "filas".']);
  });

  it("una columna destacada que no está, o un total que no es columna ni fila", () => {
    expect(conTabla({ destacada: "Fal" })).toEqual(['el bloque 9 de la nota (tabla): "destacada" es el título de una de las "columnas" (no el de la primera).']);
    expect(conTabla({ destacada: "Tipo de empleador" })).toHaveLength(1);
    expect(conTabla({ total: "ultima" })).toEqual(['el bloque 9 de la nota (tabla): "total" es "columna", "fila": lo que va en negrita.']);
    expect(conTabla({ pie: " " })).toEqual(['el bloque 9 de la nota (tabla): el "pie" está vacío.']);
  });

  it("una tabla sin columnas con filas de distinto largo, o con una columna destacada", () => {
    const fallas = revisarNota({ copete: "x", cuerpo: [{ tabla: { filas: [{ nombre: "SIPA", valores: ["9 %"] }, { nombre: "FAL", valores: ["2 %", "1 %"] }], destacada: "FAL" } }] }).fallas;
    expect(fallas).toEqual([
      'el bloque 1 de la nota (tabla): cada fila tiene que llevar 1 valor, y "FAL" lleva 2.',
      'el bloque 1 de la nota (tabla): "destacada" es el título de una de las "columnas" (no el de la primera).',
    ]);
  });

  it("una norma sin texto o con una dirección que no es completa", () => {
    const falla = '"normativa" es una lista de normas: cada una con su "texto" y, si se puede leer en internet, la "url" completa (https://…).';
    expect(fallasDe({ normativa: [{ texto: "Ley 27.802", url: "biblioteca.arca.gob.ar/ley" }] })).toEqual([falla]);
    expect(fallasDe({ normativa: [{ url: "https://ejemplo.gob.ar" }] })).toEqual([falla]);
    expect(fallasDe({ normativa: [] })).toEqual([falla]);
    expect(fallasDe({ normativa: "Ley 27.802" })).toEqual([falla]);
  });

  it("un recuadro de calculadoras sin título, sin convenios, con uno repetido o con uno que no tiene calculadora", () => {
    const falla = '"calcular" lleva el "titulo" del recuadro y los "convenios" a cuya calculadora lleva: sus ids, sin repetir.';
    expect(fallasDe({ calcular: { convenios: ["comercio-cct-130-75"] } })).toEqual([falla]);
    expect(fallasDe({ calcular: { titulo: "Calculá", convenios: [] } })).toEqual([falla]);
    expect(fallasDe({ calcular: { titulo: "Calculá", convenios: ["comercio-cct-130-75", "comercio-cct-130-75"] } })).toEqual([falla]);
    expect(fallasDe({ calcular: { titulo: "Calculá", convenios: ["Comercio"] } })).toEqual([falla]);
    const activos = CONVENIOS.filter((c) => c.activo).map((c) => c.id);
    expect(fallasDe({ calcular: { titulo: "Calculá", convenios: ["comercio-cct-130-75", "uocra-cct-76-75"] } }, { conveniosConCalculadora: activos })).toEqual([
      '"calcular" nombra uocra-cct-76-75, y ese convenio no tiene la calculadora publicada.',
    ]);
    expect(fallasDe({ calcular: { titulo: "Calculá", convenios: ["comerico-cct-130-75", "uocra-cct-76-75"] } }, { conveniosConCalculadora: activos })).toEqual([
      '"calcular" nombra comerico-cct-130-75, uocra-cct-76-75, y esos convenios no tienen la calculadora publicada.',
    ]);
    // Sin la lista de convenios no se puede saber: no se revisa.
    expect(fallasDe({ calcular: { titulo: "Calculá", convenios: ["uocra-cct-76-75"] } })).toEqual([]);
  });

  it("una fecha de corrección mal escrita o anterior a la de la novedad", () => {
    expect(fallasDe({ actualizada: "28/12/2026" })).toEqual(['"actualizada" es una fecha con la forma AAAA-MM-DD.']);
    expect(fallasDe({ actualizada: "2026-12-20" })).toEqual(['"actualizada" no puede ser anterior a la fecha de la novedad.']);
    expect(revisar({ actualizada: "2026-12-28" }).nota.actualizada).toBe("2026-12-28");
  });
});

describe("la nota en el plan de una carga", () => {
  // Como está en producción desde el 21/12/2026: la tarjeta, con el botón a la resolución.
  const publicada = () => ({
    id: ID, date: "2026-12-21", title: entrada.titulo, detalle: entrada.detalle,
    url: "https://www.argentina.gob.ar/normativa/nacional/norma-430768/actualizacion", tag: "release", published: true, convenioId: null,
  });
  const agro = () => {
    const e = manifiesto.novedades["sicoss-48-fal-agro-2026-12"];
    return { id: "sicoss-48-fal-agro-2026-12", date: e.fecha, title: e.titulo, detalle: e.detalle, url: null, tag: "release", published: true, convenioId: null };
  };
  const planear = (m = manifiesto, novedadesVivas = [publicada(), agro()]) => planDePublicaciones({ manifiesto: m, convenio: null, novedadesVivas, conveniosVivos: CONVENIOS });
  const soloLaNota = (cambios) => ({ novedades: { [ID]: { ...entrada, ...cambios } } });

  it("tieneNotas dice si el carga.json trae alguna: con una, la API lee qué convenios tienen calculadora", () => {
    expect(tieneNotas(manifiesto)).toBe(true);
    expect(tieneNotas({ novedades: { "sin-nota": { fecha: "2026-12-15", titulo: "Escala de diciembre" } } })).toBe(false);
    // Una clave que empieza con "_" es un apunte del carga.json: no cuenta.
    expect(tieneNotas({ novedades: { _apunte: { nota: {} } } })).toBe(false);
    expect(tieneNotas({ acuerdos: {} })).toBe(false);
    expect(tieneNotas(null)).toBe(false);
  });

  it("la tarjeta que ya está publicada pasa a llevar a su nota; la del agro no se toca", () => {
    const plan = planear();
    expect(plan.errores).toEqual([]);
    expect(plan.avisos).toEqual([]);
    expect(plan.sinCambios).toEqual(['novedad "Las contribuciones del agro con el FAL" (2026-12-21, general)']);
    // El plan nombra las novedades de las que leyó la nota (la del agro no tiene).
    expect(plan.notas).toEqual([ID]);
    expect(plan.escritos).toHaveLength(1);
    const [escrito] = plan.escritos;
    expect(escrito.ruta).toBe(`novedades/${ID}`);
    expect(escrito.reemplaza).toBe(true);
    expect(escrito.titulo).toBe('novedad "Salió la versión 48 de SICOSS, que calcula el FAL" (2026-12-21, general, con nota)');
    // Sin máscara: el documento se guarda entero.
    expect(escrito.mascara).toBeUndefined();
    expect(escrito.campos).toEqual({
      date: "2026-12-21",
      title: entrada.titulo,
      detalle: entrada.detalle,
      url: "/novedades/nota/sicoss-48-fal-2026-12",
      tag: "release",
      published: true,
      convenioId: null,
      nota: entrada.nota,
    });
  });

  it("una vez escrita, la página la encuentra y repetir la carga no escribe nada", () => {
    const [escrito] = planear().escritos;
    // Como vuelve de Firestore.
    const guardada = { id: ID, ...camposDesdeRest(camposARest(escrito.campos)) };
    expect(notaDeNovedad(guardada).titulo).toBe("SICOSS versión 48: cómo quedan las contribuciones patronales con el FAL");
    const otraVez = planear(manifiesto, [guardada, agro()]);
    expect(otraVez.escritos).toEqual([]);
    expect(otraVez.sinCambios).toHaveLength(2);
    // Aunque no haya nada que escribir, la nota se leyó.
    expect(otraVez.notas).toEqual([ID]);
  });

  it("si cambia una sola alícuota de la nota, se vuelve a escribir", () => {
    const [escrito] = planear().escritos;
    const guardada = { id: ID, ...structuredClone(escrito.campos) };
    guardada.nota.cuerpo.find((b) => b.tabla).tabla.filas[0].valores[0] = "9,28 %";
    expect(planear(manifiesto, [guardada, agro()]).escritos.map((e) => e.ruta)).toEqual([`novedades/${ID}`]);
  });

  it("con nota, el botón es el de la nota: no va con url ni con acuerdo", () => {
    expect(planear(soloLaNota({ url: "https://ejemplo.gob.ar" })).errores).toEqual([`Novedad ${ID}: lleva "nota" y además "url": con nota, el botón lleva a la nota.`]);
    expect(planear({ convenio: "camioneros-cct-40-89", ...soloLaNota({ acuerdo: "escala-salarial-diciembre-2026" }) }).errores).toContain(
      `Novedad ${ID}: lleva "nota" y además "acuerdo": con nota, el botón lleva a la nota.`
    );
  });

  it("las fallas de la nota frenan la carga, con el nombre de la novedad adelante", () => {
    const plan = planear(soloLaNota({ nota: { ...cruda(), copete: "", calcular: { titulo: "Calculá", convenios: ["uocra-cct-76-75"] } } }));
    expect(plan.errores).toEqual([
      `Novedad ${ID}: a la nota le falta el "copete".`,
      `Novedad ${ID}: "calcular" nombra uocra-cct-76-75, y ese convenio no tiene la calculadora publicada.`,
    ]);
    expect(plan.escritos).toEqual([]);
    expect(plan.notas).toEqual([]);
  });

  it("si la novedad tenía una nota y la carga no la trae, la nota se va y el plan lo avisa", () => {
    const [escrito] = planear().escritos;
    const guardada = { id: ID, ...structuredClone(escrito.campos) };
    const { nota: _nota, ...sinNota } = entrada;
    const plan = planear({ novedades: { [ID]: sinNota } }, [guardada]);
    expect(plan.errores).toEqual([]);
    expect(plan.avisos).toEqual([`Novedad ${ID}: hoy tiene una nota y esta carga no la trae. La página /novedades/nota/${ID} dejaría de existir.`]);
    expect(plan.escritos[0].campos.nota).toBeUndefined();
    expect(plan.escritos[0].campos.url).toBeNull();
  });

  it("una nota en borrador se guarda entera, sin página", () => {
    const plan = planear(soloLaNota({ publicada: false }), []);
    expect(plan.errores).toEqual([]);
    expect(plan.escritos[0].titulo).toMatch(/con nota, borrador\)$/);
    expect(notaDeNovedad({ id: ID, ...plan.escritos[0].campos })).toBeNull();
  });
});

describe("lo que la página lee de la base", () => {
  const guardada = (cambios = {}) => ({ id: ID, date: "2026-12-21", title: entrada.titulo, detalle: entrada.detalle, url: rutaDeNota(ID), tag: "release", published: true, convenioId: null, nota: cruda(), ...cambios });

  it("la nota lista para pintar: su título (o el de la novedad), el copete, el cuerpo y la fecha", () => {
    const nota = notaDeNovedad(guardada());
    expect(nota).toMatchObject({ id: ID, titulo: entrada.nota.titulo, copete: entrada.nota.copete, fecha: "2026-12-21", actualizada: null, convenioId: null });
    expect(nota.cuerpo).toEqual(entrada.nota.cuerpo);
    expect(nota.normativa).toHaveLength(3);
    expect(nota.calcular.convenios).toEqual(["comercio-cct-130-75", "camioneros-cct-40-89", "gastronomicos-cct-389-04"]);
    const { titulo: _titulo, ...sinTitulo } = cruda();
    expect(notaDeNovedad(guardada({ nota: sinTitulo })).titulo).toBe(entrada.titulo);
  });

  it("sin nota, en borrador, sin fecha o con un id que no es de la API: no hay página", () => {
    const { nota: _nota, ...sinNota } = guardada();
    expect(notaDeNovedad(sinNota)).toBeNull();
    expect(notaDeNovedad(guardada({ published: false }))).toBeNull();
    expect(notaDeNovedad(guardada({ date: "ayer" }))).toBeNull();
    expect(notaDeNovedad(guardada({ id: "e8LPsYuWS9mfZolTDTGj" }))).toBeNull();
    expect(notaDeNovedad(guardada({ nota: { copete: "Sólo el copete." } }))).toBeNull();
    expect(notaDeNovedad(null)).toBeNull();
  });

  it("un bloque que esta versión no conoce no se muestra, y el resto de la nota sale igual", () => {
    const nota = cruda();
    nota.cuerpo.splice(1, 0, { video: "https://ejemplo.com/v" });
    const lista = notaDeNovedad(guardada({ nota }));
    expect(lista.cuerpo).toEqual(entrada.nota.cuerpo);
  });

  it("la fecha de corrección cuenta sólo si es posterior a la de la novedad", () => {
    expect(notaDeNovedad(guardada({ nota: { ...cruda(), actualizada: "2026-12-28" } })).actualizada).toBe("2026-12-28");
    expect(notaDeNovedad(guardada({ nota: { ...cruda(), actualizada: "2026-12-21" } })).actualizada).toBeNull();
  });

  it("tieneNota alcanza con el copete: es lo único que pide el mapa del sitio", () => {
    expect(tieneNota({ id: ID, nota: { copete: "Un copete." } })).toBe(true);
    expect(tieneNota({ id: ID, nota: { copete: " " } })).toBe(false);
    expect(tieneNota({ id: ID })).toBe(false);
    expect(tieneNota({ id: "e8LPsYuWS9mfZolTDTGj", nota: { copete: "Un copete." } })).toBe(false);
  });
});
