// test/datosCalculadora.test.js
// Lo que el servidor le entrega a la calculadora tiene que ser lo mismo que
// antes armaba el navegador en cinco lecturas: el período en curso (o el
// último anterior a él; un mes publicado por adelantado queda para el
// desplegable) salvo que la URL pida otro, la tabla exacta o la anterior, y un
// formulario que arranca con los defaults del convenio, la ART típica y lo que
// traiga el link.
import { describe, it, expect, vi } from "vitest";
import { cargarDatosDeCalculadora, valoresDeArranque, busquedaDesdeSearchParams, esIdDeConvenio } from "../lib/datosCalculadora.js";
import { periodoDeTabla, tituloDePeriodo } from "../lib/periodos.js";
import { novedadesPublicadas, novedadesDeUnConvenio, EN_LA_TAPA, PROPIAS_DE_UN_CONVENIO } from "../lib/novedadesPublicadas.js";

const convenio = {
  nombre: "Convenio de prueba",
  cct: "1/26",
  inputs_requeridos: [
    { id: "categoria", tipo: "select", opciones: ["Nivel 1", "Nivel 2"], default: "Nivel 1" },
    { id: "carga_horaria", tipo: "numero", default: 48 },
    { id: "antiguedad_años", tipo: "numero", default: 0 },
  ],
  reglas_calculo: { art: { alicuota_tipica: 0.05 } },
};

const tablaContribuciones = {
  regimenes: { resto_mipyme: { nombre: "Resto", predeterminado: true }, servicios_grandes: { nombre: "Grandes" } },
};

/** Un Firestore de mentira: documentos por ruta y colecciones por ruta, con una escala por mes pedido. */
function ioFalso(meses = ["2026-07", "2026-08"]) {
  const escalas = meses.map((m, i) => ({ id: m, mes_vigencia: tituloDePeriodo(m), categorias: { "Nivel 1": 100 + 10 * i } }));
  const documentos = {
    "convenios/prueba": convenio,
    ...Object.fromEntries(escalas.map(({ id, ...e }) => [`convenios/prueba/escalas/${id}`, e])),
    "parametros_contribuciones/2026-06": { ...tablaContribuciones, mes: "2026-06" },
    "parametros_contribuciones/2026-08": { ...tablaContribuciones, mes: "2026-08" },
    "parametros_ganancias/2026-01": { tramos: [1] },
    "parametros_ganancias/2026-07": { tramos: [2] },
  };
  const pedidas = [];
  return {
    pedidas,
    leerDocumento: vi.fn(async (ruta) => {
      pedidas.push(ruta);
      return documentos[ruta] ?? null;
    }),
    listarColeccion: vi.fn(async (ruta) => {
      pedidas.push(`LISTA ${ruta}`);
      if (ruta === "convenios/prueba/escalas") return escalas.map(({ id, mes_vigencia }) => ({ id, mes_vigencia }));
      return [];
    }),
    listarIds: vi.fn(async (ruta) => {
      pedidas.push(`IDS ${ruta}`);
      if (ruta === "parametros_contribuciones") return ["2026-06", "2026-08"];
      if (ruta === "parametros_ganancias") return ["2026-01", "2026-07"];
      return [];
    }),
  };
}

describe("cargarDatosDeCalculadora", () => {
  it("sin URL arranca en el último período, con su escala y las tablas que le corresponden", async () => {
    const io = ioFalso();
    const d = await cargarDatosDeCalculadora("prueba", "", io);
    expect(d.convenio).toBe(convenio);
    expect(d.periodos).toEqual([
      { id: "2026-08", nombre: "Agosto 2026" },
      { id: "2026-07", nombre: "Julio 2026" },
    ]);
    expect(d.periodoInicial).toBe("2026-08");
    expect(d.autoCalcular).toBe(false);
    expect(Object.keys(d.escalas)).toEqual(["2026-08"]);
    // Contribuciones: agosto existe (exacta). Ganancias: no hay agosto, va la anterior (julio).
    expect(d.tablaContribuciones).toEqual({ periodo: "2026-08", datos: expect.objectContaining({ mes: "2026-08" }) });
    expect(d.contribuciones.periodos).toEqual(["2026-06", "2026-08"]);
    expect(Object.keys(d.ganancias.tablas)).toEqual(["2026-07"]);
    expect(d.ganancias.periodos).toEqual(["2026-01", "2026-07"]);
    // El formulario: defaults del convenio, ART típica en %, régimen predeterminado de la tabla.
    expect(d.valores).toEqual({
      categoria: "Nivel 1",
      carga_horaria: 48,
      antiguedad_años: 0,
      art_alicuota: 5,
      art_suma_fija: 0,
      regimen_contribuciones: "resto_mipyme",
    });
    // Nada se lee dos veces y nada de más: dos tandas de lecturas en paralelo.
    expect(io.pedidas).toEqual([
      "convenios/prueba",
      "LISTA convenios/prueba/escalas",
      "IDS parametros_contribuciones",
      "IDS parametros_ganancias",
      "convenios/prueba/escalas/2026-08",
      "parametros_contribuciones/2026-08",
      "parametros_ganancias/2026-07",
    ]);
  });

  it("con un link compartido usa ese período, sus valores y deja marcado que se calcule sola", async () => {
    const io = ioFalso();
    const d = await cargarDatosDeCalculadora(
      "prueba",
      "?periodo=2026-07&categoria=Nivel+2&carga_horaria=36&antiguedad_a%C3%B1os=5&regimen_contribuciones=servicios_grandes",
      io
    );
    expect(d.periodoInicial).toBe("2026-07");
    expect(d.autoCalcular).toBe(true);
    expect(Object.keys(d.escalas)).toEqual(["2026-07"]);
    // Julio no tiene tabla de contribuciones: se usa la de junio y se dice.
    expect(d.tablaContribuciones.periodo).toBe("2026-06");
    // Los números del link llegan como texto, igual que lo que la persona tipea: los convierte normalizarEntradas al calcular.
    expect(d.valores).toMatchObject({ categoria: "Nivel 2", carga_horaria: "36", antiguedad_años: "5", regimen_contribuciones: "servicios_grandes" });
  });

  it("si la URL pide un período que no está cargado, cae al de arranque y se calcula igual", async () => {
    const d = await cargarDatosDeCalculadora("prueba", "?periodo=2031-01", ioFalso(), "2026-10");
    expect(d.periodoInicial).toBe("2026-08");
    expect(d.autoCalcular).toBe(true); // la URL traía período: se recalcula igual con el de arranque, como antes
  });

  it("un mes publicado por adelantado queda en el desplegable, pero se arranca en el mes en curso", async () => {
    const io = ioFalso(["2026-09", "2026-10", "2026-11"]);
    const d = await cargarDatosDeCalculadora("prueba", "", io, "2026-10");
    expect(d.periodos.map((p) => p.id)).toEqual(["2026-11", "2026-10", "2026-09"]);
    expect(d.periodoInicial).toBe("2026-10");
    expect(Object.keys(d.escalas)).toEqual(["2026-10"]);
    // Las tablas se eligen para el mes de arranque, no para el futuro.
    expect(d.tablaContribuciones.periodo).toBe("2026-08");
    expect(io.pedidas).toContain("convenios/prueba/escalas/2026-10");
    expect(io.pedidas).not.toContain("convenios/prueba/escalas/2026-11");
  });

  it("quien pide el mes futuro en la URL lo tiene", async () => {
    const d = await cargarDatosDeCalculadora("prueba", "?periodo=2026-11", ioFalso(["2026-10", "2026-11"]), "2026-10");
    expect(d.periodoInicial).toBe("2026-11");
    expect(Object.keys(d.escalas)).toEqual(["2026-11"]);
  });

  it("cuando llega el mes, arranca ahí sin que nadie toque nada", async () => {
    const d = await cargarDatosDeCalculadora("prueba", "", ioFalso(["2026-10", "2026-11"]), "2026-11");
    expect(d.periodoInicial).toBe("2026-11");
  });

  it("si el mes en curso no está cargado, el último anterior; si todos son futuros, el más cercano", async () => {
    expect((await cargarDatosDeCalculadora("prueba", "", ioFalso(["2026-08", "2026-11"]), "2026-10")).periodoInicial).toBe("2026-08");
    expect((await cargarDatosDeCalculadora("prueba", "", ioFalso(["2026-11", "2026-12"]), "2026-10")).periodoInicial).toBe("2026-11");
  });

  it("si falla una tabla opcional (Ganancias, contribuciones), la calculadora igual arranca sin ella", async () => {
    const io = ioFalso();
    const listarIdsBien = io.listarIds;
    io.listarIds = vi.fn(async (ruta) => {
      if (ruta === "parametros_ganancias") throw new Error("HTTP 503");
      return listarIdsBien(ruta);
    });
    const leerBien = io.leerDocumento;
    io.leerDocumento = vi.fn(async (ruta) => {
      if (ruta.startsWith("parametros_contribuciones/")) throw new Error("HTTP 503");
      return leerBien(ruta);
    });
    const d = await cargarDatosDeCalculadora("prueba", "", io);
    expect(d.periodoInicial).toBe("2026-08");
    expect(Object.keys(d.escalas)).toEqual(["2026-08"]);
    expect(d.ganancias).toEqual({ periodos: [], tablas: {} });
    // La tabla se buscó y no llegó: queda como "no hay" y el navegador la vuelve a pedir.
    expect(d.tablaContribuciones).toEqual({ periodo: "2026-08", datos: null });
    expect(d.contribuciones.tablas).toEqual({});
    expect(d.valores.regimen_contribuciones).toBe("");
  });

  it("si falla el convenio o su escala, la carga falla entera (la página lo dice y ofrece recargar)", async () => {
    const io = ioFalso();
    io.leerDocumento = vi.fn(async (ruta) => {
      if (ruta === "convenios/prueba/escalas/2026-08") throw new Error("HTTP 503");
      return convenio;
    });
    await expect(cargarDatosDeCalculadora("prueba", "", io)).rejects.toThrow(/503/);
  });

  it("devuelve null si el convenio no existe (la página responde 404)", async () => {
    const io = ioFalso();
    expect(await cargarDatosDeCalculadora("no-existe", "", io)).toBeNull();
  });

  it("un convenio sin escalas ni tablas arranca vacío pero no rompe", async () => {
    const io = ioFalso();
    io.listarColeccion = vi.fn(async () => []);
    io.listarIds = vi.fn(async () => []);
    const d = await cargarDatosDeCalculadora("prueba", "", io);
    expect(d.periodos).toEqual([]);
    expect(d.periodoInicial).toBe("");
    expect(d.escalas).toEqual({});
    expect(d.tablaContribuciones).toEqual({ periodo: null, datos: null });
    expect(d.valores.regimen_contribuciones).toBe("");
  });
});

describe("valoresDeArranque", () => {
  it("sin ART típica la deja vacía, y un régimen de la URL que no existe en la tabla vuelve al predeterminado", () => {
    const sinArt = { ...convenio, reglas_calculo: {} };
    const v = valoresDeArranque(sinArt, { valores: { regimen_contribuciones: "inventado" } }, tablaContribuciones);
    expect(v.art_alicuota).toBe("");
    expect(v.regimen_contribuciones).toBe("resto_mipyme");
  });
});

describe("periodoDeTabla", () => {
  it("es la exacta si está, la anterior si no, y null si no hay ninguna anterior", () => {
    expect(periodoDeTabla(["2026-01", "2026-07"], "2026-07")).toEqual({ periodo: "2026-07", exacto: true });
    expect(periodoDeTabla(["2026-01", "2026-07"], "2026-09")).toEqual({ periodo: "2026-07", exacto: false });
    expect(periodoDeTabla(["2026-07"], "2026-03")).toEqual({ periodo: null, exacto: false });
    expect(periodoDeTabla([], "2026-03")).toEqual({ periodo: null, exacto: false });
  });
});

describe("busquedaDesdeSearchParams", () => {
  it("rearma la query string que leería el navegador", () => {
    expect(busquedaDesdeSearchParams({ periodo: "2026-08", categoria: "Vendedor B" })).toBe("?periodo=2026-08&categoria=Vendedor+B");
    expect(busquedaDesdeSearchParams({ x: ["1", "2"] })).toBe("?x=1&x=2");
    expect(busquedaDesdeSearchParams({})).toBe("");
    expect(busquedaDesdeSearchParams(undefined)).toBe("");
  });
});

describe("novedadesPublicadas", () => {
  it("deja sólo las publicadas, de la más nueva a la más vieja, hasta el límite", () => {
    const items = [
      { id: "a", date: "2026-08-01", published: true },
      { id: "b", date: "2026-09-10", published: false },
      { id: "c", date: "2026-09-13" },
      { id: "d", date: "2026-07-01", published: 0 },
      { id: "e", date: "2026-06-01", published: true },
    ];
    expect(novedadesPublicadas(items, 2).map((n) => n.id)).toEqual(["c", "a"]);
    expect(novedadesPublicadas(items, 10, { incluirNoPublicadas: true }).map((n) => n.id)).toEqual(["c", "b", "a", "d", "e"]);
    expect(novedadesPublicadas(undefined)).toEqual([]);
  });

  it("con convenioId quedan sólo las de ese sindicato; sin él, todas", () => {
    const items = [
      { id: "general", date: "2026-09-13" },
      { id: "cam1", date: "2026-08-03", convenioId: "camioneros" },
      { id: "cam2", date: "2026-09-01", convenioId: "camioneros", published: false },
      { id: "com", date: "2026-07-15", convenioId: "comercio" },
    ];
    expect(novedadesPublicadas(items, 20, { convenioId: "camioneros" }).map((n) => n.id)).toEqual(["cam1"]);
    expect(novedadesPublicadas(items, 20, { convenioId: "camioneros", incluirNoPublicadas: true }).map((n) => n.id)).toEqual(["cam2", "cam1"]);
    expect(novedadesPublicadas(items, 20).map((n) => n.id)).toEqual(["general", "cam1", "com"]);
  });

});

// Lo que muestra la página de un convenio desde el 22/12/2026: sus novedades
// y las generales. Lo pidió el dueño: en "Novedades de Camioneros" no estaban
// ni el FAL ni la versión de SICOSS.
describe("novedadesDeUnConvenio", () => {
  const ids = (lista) => lista.map((n) => n.id);

  it("a las del convenio se suman las generales, de la más nueva a la más vieja; las de otro convenio y los borradores, no", () => {
    const items = [
      { id: "general", date: "2026-09-13" },
      { id: "cam1", date: "2026-08-03", convenioId: "camioneros" },
      { id: "cam2", date: "2026-10-01", convenioId: "camioneros" },
      { id: "com", date: "2026-07-15", convenioId: "comercio" },
      { id: "borrador-general", date: "2026-10-02", published: false },
      { id: "borrador-propio", date: "2026-10-03", convenioId: "camioneros", published: false },
      // El panel guarda null; un "" de una carga vieja también es general.
      { id: "vacio", date: "2026-06-01", convenioId: "" },
      { id: "nulo", date: "2026-05-01", convenioId: null },
    ];
    expect(ids(novedadesDeUnConvenio(items, "camioneros"))).toEqual(["cam2", "general", "cam1", "vacio", "nulo"]);
    expect(ids(novedadesDeUnConvenio(items, "comercio"))).toEqual(["general", "com", "vacio", "nulo"]);
    // Un convenio sin ninguna propia: las generales solas.
    expect(ids(novedadesDeUnConvenio(items, "uocra"))).toEqual(["general", "vacio", "nulo"]);
    expect(novedadesDeUnConvenio(undefined, "camioneros")).toEqual([]);
    // Sin convenio no hay propias, y ninguna sale dos veces.
    expect(ids(novedadesDeUnConvenio(items, null))).toEqual(["general", "vacio", "nulo"]);
    // La regla de siempre no cambió: con convenio, sólo las suyas. Es lo que cuenta el mapa del sitio.
    expect(ids(novedadesPublicadas(items, 20, { convenioId: "camioneros" }))).toEqual(["cam2", "cam1"]);
  });

  it("con la misma fecha va primero la del convenio, llegue en el orden que llegue", () => {
    // La carga de cada mes publica el mismo día la escala y una novedad
    // general. Firestore las devuelve por id: sin esta regla, el mismo par
    // salía al derecho en un convenio y al revés en otro.
    const escala = { id: "camioneros-escala-2027-01", date: "2027-01-15", convenioId: "camioneros" };
    const contribuciones = { id: "contribuciones-2027-01", date: "2027-01-15" };
    const vieja = { id: "a-general-vieja", date: "2027-01-02" };
    for (const items of [[escala, contribuciones, vieja], [contribuciones, vieja, escala], [vieja, contribuciones, escala]]) {
      expect(ids(novedadesDeUnConvenio(items, "camioneros"))).toEqual(["camioneros-escala-2027-01", "contribuciones-2027-01", "a-general-vieja"]);
    }
  });

  it("cada clase tiene su tope: las generales no le sacan lugar a las del convenio", () => {
    // Una novedad de un convenio que sale de la tapa (EN_LA_TAPA) sólo se ve
    // en la página de su convenio: ahí tienen que seguir entrando las 50.
    const dia = (i) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
    // 52 propias en enero y febrero, y 23 generales más nuevas, de marzo en adelante.
    const propias = Array.from({ length: 52 }, (_, i) => ({ id: `p${i}`, date: dia(i), convenioId: "camioneros" }));
    const generales = Array.from({ length: 23 }, (_, i) => ({ id: `g${i}`, date: dia(60 + i) }));
    const lista = novedadesDeUnConvenio([...propias, ...generales], "camioneros");
    expect(PROPIAS_DE_UN_CONVENIO).toBe(50);
    expect(EN_LA_TAPA).toBe(20);
    expect(lista.filter((n) => n.convenioId)).toHaveLength(50);
    expect(lista.filter((n) => !n.convenioId)).toHaveLength(20);
    // De cada clase quedan las más nuevas.
    expect(ids(lista)).toContain("p2");
    expect(ids(lista)).not.toContain("p1");
    expect(ids(lista)).toContain("g3");
    expect(ids(lista)).not.toContain("g2");
    // Una sola propia, vieja, y muchas generales más nuevas: la propia sigue en la lista.
    const unaSola = novedadesDeUnConvenio([propias[0], ...generales], "camioneros");
    expect(ids(unaSola)).toContain("p0");
    expect(unaSola).toHaveLength(21);
  });
});

describe("esIdDeConvenio", () => {
  it("acepta los ids con forma de slug y rechaza lo que sólo puede venir de una URL armada a mano", () => {
    expect(esIdDeConvenio("camioneros-cct-40-89")).toBe(true);
    expect(esIdDeConvenio("Comercio_2026.v2")).toBe(true);
    expect(esIdDeConvenio("..")).toBe(false);
    expect(esIdDeConvenio(".")).toBe(false);
    expect(esIdDeConvenio("-empieza-con-guion")).toBe(false);
    expect(esIdDeConvenio("con espacio")).toBe(false);
    expect(esIdDeConvenio("")).toBe(false);
    expect(esIdDeConvenio(undefined)).toBe(false);
  });
});
