// test/reportes.test.js
// Los reportes de "Reportar error / sugerencia" (lib/reportes.js): lo que se
// guarda en Firestore, la lista de /admin que los junta con los comentarios
// de las calificaciones, y que los largos y las claves del código sigan
// siendo los que valida firestore.rules (están escritos en los dos lados: si
// se separan, los reportes se rechazan y se pierden).

import { describe, it, expect, vi, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import {
  COLECCION,
  MAX_DESCRIPCION,
  MAX_EMAIL,
  MAX_PAGINA,
  MAX_CONTEXTO,
  nuevoIdDeReporte,
  limpiarTexto,
  datosDelReporte,
  escrituraDeReporte,
  enviarReporte,
  mensajesDeLaGente,
  esNuevo,
  esPaginaDelSitio,
} from "../lib/reportes.js";
import { ENTORNOS } from "../lib/calificaciones.js";

const ID = "Ab3dEf6hIj9lMn2pQr5t";
const COMPLETO = {
  descripcion: "  La antigüedad no me coincide.\r\nCon 5 años da otra cosa.  ",
  email: " alguien@ejemplo.com ",
  pagina: "https://liquidar.ar/calcular/comercio-cct-130-75?periodo=2026-09&categoria=Vendedor+B",
  contexto: "Pantalla: Calculadora Empleados de Comercio\nConvenio: Empleados de Comercio (CCT 130/75)",
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe("lo que se guarda de un reporte", () => {
  it("la descripción, el mail, la página y el contexto, limpios", () => {
    expect(datosDelReporte(COMPLETO)).toEqual({
      descripcion: "La antigüedad no me coincide.\nCon 5 años da otra cosa.",
      email: "alguien@ejemplo.com",
      pagina: COMPLETO.pagina,
      contexto: COMPLETO.contexto,
    });
  });

  it("sin descripción no hay reporte", () => {
    expect(() => datosDelReporte({ ...COMPLETO, descripcion: "   " })).toThrow();
    expect(() => datosDelReporte({})).toThrow();
  });

  it("lo accesorio que no tiene la forma esperada no va, y el reporte sale igual", () => {
    const datos = datosDelReporte({ descripcion: "Algo no anda.", email: "alguien en ejemplo.com", pagina: "javascript:alert(1)", contexto: "  " });
    expect(datos).toEqual({ descripcion: "Algo no anda." });
    expect(datosDelReporte({ descripcion: "x", email: "a@b" + "c".repeat(MAX_EMAIL) }).email).toBeUndefined();
  });

  it("desde la portada (sin contexto) guarda la descripción y la página", () => {
    expect(datosDelReporte({ descripcion: "Falta Camioneros de Córdoba.", pagina: "https://liquidar.ar/", contexto: "" })).toEqual({
      descripcion: "Falta Camioneros de Córdoba.",
      pagina: "https://liquidar.ar/",
    });
  });

  it("corta lo largo al máximo que aceptan las reglas", () => {
    const datos = datosDelReporte({
      descripcion: "a".repeat(MAX_DESCRIPCION + 50),
      pagina: "https://liquidar.ar/?" + "p".repeat(MAX_PAGINA),
      contexto: "c".repeat(MAX_CONTEXTO + 1),
    });
    expect(datos.descripcion).toHaveLength(MAX_DESCRIPCION);
    expect(datos.pagina).toHaveLength(MAX_PAGINA);
    expect(datos.contexto).toHaveLength(MAX_CONTEXTO);
  });

  it("el entorno sólo puede ser 'prueba'", () => {
    expect(datosDelReporte({ descripcion: "x", entorno: "prueba" }).entorno).toBe("prueba");
    expect(datosDelReporte({ descripcion: "x", entorno: null })).not.toHaveProperty("entorno");
    expect(datosDelReporte({ descripcion: "x", entorno: "produccion" })).not.toHaveProperty("entorno");
  });

  it("limpiarTexto deja los saltos en \\n, saca los espacios de las puntas y lo vacío es null", () => {
    expect(limpiarTexto(" a\r\nb\rc ", 100)).toBe("a\nb\nc");
    expect(limpiarTexto("   ", 100)).toBeNull();
    expect(limpiarTexto(undefined, 100)).toBeNull();
    expect(limpiarTexto("abcdef", 3)).toBe("abc");
  });

  it("el id es al azar, de 20 letras y números, como los de Firestore", () => {
    const id = nuevoIdDeReporte();
    expect(id).toMatch(/^[A-Za-z0-9]{20}$/);
    expect(nuevoIdDeReporte()).not.toBe(id);
  });
});

describe("la escritura que crea el reporte", () => {
  it("crea el documento en la colección, sin pisar otro, con la hora del servidor", () => {
    const { writes } = escrituraDeReporte({ id: ID, ...COMPLETO, entorno: "prueba" });
    expect(writes).toHaveLength(1);
    const [w] = writes;
    expect(w.update.name).toMatch(new RegExp(`/databases/\\(default\\)/documents/${COLECCION}/${ID}$`));
    expect(w.update.fields).toEqual({
      descripcion: { stringValue: "La antigüedad no me coincide.\nCon 5 años da otra cosa." },
      email: { stringValue: "alguien@ejemplo.com" },
      pagina: { stringValue: COMPLETO.pagina },
      contexto: { stringValue: COMPLETO.contexto },
      entorno: { stringValue: "prueba" },
    });
    expect(w.updateTransforms).toEqual([{ fieldPath: "creadoEl", setToServerValue: "REQUEST_TIME" }]);
    expect(w.currentDocument).toEqual({ exists: false });
  });

  it("sin un id válido no arma nada", () => {
    expect(() => escrituraDeReporte({ id: "corto", ...COMPLETO })).toThrow();
    expect(() => escrituraDeReporte({ ...COMPLETO })).toThrow();
  });
});

describe("enviarReporte", () => {
  const cuerpo = () => escrituraDeReporte({ id: ID, descripcion: "x" });

  it("manda un commit a la API REST de Firestore", async () => {
    const fetchFn = vi.fn(async () => ({ ok: true }));
    await enviarReporte(cuerpo(), { fetchFn });
    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [url, pedido] = fetchFn.mock.calls[0];
    expect(url).toMatch(/^https:\/\/firestore\.googleapis\.com\/v1\/projects\/[^/]+\/databases\/\(default\)\/documents:commit$/);
    expect(pedido.method).toBe("POST");
    expect(JSON.parse(pedido.body)).toEqual(cuerpo());
  });

  it("si Firestore lo rechaza, lanza con lo que respondió", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fetchFn = vi.fn(async () => ({ ok: false, status: 403, json: async () => ({ error: { status: "PERMISSION_DENIED" } }) }));
    await expect(enviarReporte(cuerpo(), { fetchFn })).rejects.toMatchObject({ status: 403 });
  });

  it("sin conexión, lanza marcado sin respuesta", async () => {
    const fetchFn = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    await expect(enviarReporte(cuerpo(), { fetchFn })).rejects.toMatchObject({ sinRespuesta: true });
  });
});

describe("la lista de /admin", () => {
  const hace = (horas) => new Date(Date.now() - horas * 3600_000);
  const reportes = [
    { id: "r1", descripcion: "No me cierra el SAC", creadoEl: hace(1) },
    { id: "r2", descripcion: "Prueba desde la PC", entorno: "prueba", creadoEl: hace(2) },
  ];
  const calificaciones = [
    // El comentario se escribió media hora atrás, horas después de las estrellas: cuenta esa hora.
    { id: "c1", estrellas: 2, comentario: "El presentismo da mal", creadoEl: hace(5), actualizadoEl: hace(0.5) },
    { id: "c2", estrellas: 5, creadoEl: hace(3) },
    { id: "c3", estrellas: 4, comentario: "   ", creadoEl: hace(4) },
    { id: "c4", estrellas: 3, comentario: "Le falta mi categoría", creadoEl: hace(30) },
  ];

  it("junta los reportes con las calificaciones que traen comentario, lo más nuevo arriba", () => {
    const lista = mensajesDeLaGente({ reportes, calificaciones });
    expect(lista.map((m) => `${m.tipo}:${m.id}`)).toEqual(["calificacion:c1", "reporte:r1", "calificacion:c4"]);
    expect(lista.map((m) => m.texto)).toEqual(["El presentismo da mal", "No me cierra el SAC", "Le falta mi categoría"]);
    expect(lista[0].fecha).toEqual(calificaciones[0].actualizadoEl);
  });

  it("los de prueba, sólo si se piden", () => {
    const lista = mensajesDeLaGente({ reportes, calificaciones, incluirPruebas: true });
    expect(lista.map((m) => m.id)).toEqual(["c1", "r1", "r2", "c4"]);
  });

  it("lee las fechas como las guarda Firestore (Timestamp del SDK)", () => {
    const ts = (d) => ({ toDate: () => d });
    const lista = mensajesDeLaGente({ reportes: [{ id: "r", descripcion: "x", creadoEl: ts(hace(1)) }] });
    expect(lista[0].fecha).toBeInstanceOf(Date);
  });

  it("es nuevo lo que llegó después de la última vez que se miró; la primera vez, todo", () => {
    const [m] = mensajesDeLaGente({ reportes: [reportes[0]] });
    expect(esNuevo(m, hace(2))).toBe(true);
    expect(esNuevo(m, hace(0))).toBe(false);
    expect(esNuevo(m, null)).toBe(true);
  });

  it("la página se abre con un clic sólo si es de liquidar.ar", () => {
    expect(esPaginaDelSitio("https://liquidar.ar/calcular/x?a=1")).toBe(true);
    expect(esPaginaDelSitio("https://www.liquidar.ar/")).toBe(true);
    expect(esPaginaDelSitio("http://liquidar.ar/")).toBe(false);
    expect(esPaginaDelSitio("https://liquidar.ar.otro-sitio.com/")).toBe(false);
    expect(esPaginaDelSitio("http://localhost:3001/")).toBe(false);
    expect(esPaginaDelSitio("no es una dirección")).toBe(false);
  });
});

describe("firestore.rules valida lo mismo que manda el código", () => {
  const reglas = readFileSync(new URL("../firestore.rules", import.meta.url), "utf8");
  const bloque = reglas.slice(reglas.indexOf("function reporteValido"), reglas.indexOf("// --- Todo lo demás está cerrado"));

  it("el bloque de los reportes existe", () => {
    expect(reglas.indexOf("function reporteValido")).toBeGreaterThan(0);
    expect(bloque).toMatch(/match \/reportes\/\{reporteId\}/);
  });

  it("los largos", () => {
    expect(bloque).toContain(`d.descripcion.size() <= ${MAX_DESCRIPCION}`);
    expect(bloque).toContain(`d.email.size() <= ${MAX_EMAIL}`);
    expect(bloque).toContain(`d.pagina.size() <= ${MAX_PAGINA}`);
    expect(bloque).toContain(`d.contexto.size() <= ${MAX_CONTEXTO}`);
  });

  it("el entorno", () => {
    const m = bloque.match(/d\.entorno in \[([^\]]+)\]/);
    expect(m[1].split(",").map((s) => s.trim().replace(/'/g, ""))).toEqual(ENTORNOS);
  });

  it("todo lo que el código puede mandar está entre las claves permitidas", () => {
    const permitidas = bloque.match(/d\.keys\(\)\.hasOnly\(\[([^\]]+)\]\)/)[1].split(",").map((s) => s.trim().replace(/'/g, ""));
    const mandadas = [...Object.keys(escrituraDeReporte({ id: ID, ...COMPLETO, entorno: "prueba" }).writes[0].update.fields), "creadoEl"];
    expect(mandadas).toHaveLength(6);
    for (const k of mandadas) expect(permitidas).toContain(k);
  });

  it("se crea con el id al azar y la hora del servidor; nadie lo cambia; leer y borrar, sólo el administrador", () => {
    expect(bloque).toContain("reporteId.matches('^[A-Za-z0-9]{20}$')");
    expect(bloque).toContain("request.resource.data.creadoEl == request.time");
    expect(bloque).toContain("allow read, delete: if esAdmin();");
    expect(bloque).not.toMatch(/allow[^:]*\b(update|write)\b/);
  });
});
