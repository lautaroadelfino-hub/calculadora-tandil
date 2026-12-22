// lib/feedDeNovedades.js
// El feed de las novedades (/novedades/feed.xml, en formato Atom) y el aviso
// a Google cada vez que cambia.
//
// POR QUÉ EXISTE (21/12/2026): después de pedir once páginas a mano en Search
// Console, que es lo que Google deja por día, el dueño dijo "es un embole
// indexar a mano y con un límite de 11 por día". Para Google, además del
// sitemap, lo que hay es un feed: recomienda tener los dos, el sitemap con
// todas las páginas y el feed con lo último, y el feed se puede avisar en el
// momento con WebSub (el hub de Google). Lo aprobó con un "dale". El "ping"
// del sitemap, que hacía lo mismo, Google lo apagó en 2023; la API de
// indexación es sólo para avisos de empleo y transmisiones en vivo.
//
// Lo que lleva:
// - Las mismas novedades que /novedades: las publicadas, de la más nueva a la
//   más vieja, hasta EN_LA_TAPA. El título y el detalle son los de la
//   tarjeta: el feed no tiene texto propio. El suyo es el de /novedades.
// - El enlace de cada una es adonde lleva su botón ("Ver la escala", "Leer
//   la nota"): es la página que Google tiene que conocer. Si la tarjeta no
//   tiene botón, o lleva a otro sitio, el enlace es la tarjeta misma en
//   /novedades: un feed que Google lee como sitemap no puede nombrar páginas
//   de otro sitio.
// - El hub, para que quien lo lea se entere apenas cambia.
//
// Lo avisan el panel (lib/novedades.js) y la API de cargas (lib/apiDeCargas.js)
// después de escribir una novedad. El aviso nunca frena nada: si el hub no
// contesta, la novedad ya está escrita y Google lee el feed igual, más tarde.
import { SITIO } from "./metadataConvenio.js";
import { esFechaValida } from "./acuerdosPublicados.js";
import {
  novedadesPublicadas,
  textoDelBoton,
  EN_LA_TAPA,
  SECCION_GENERAL,
  TITULO_DE_NOVEDADES,
  DESCRIPCION_DE_NOVEDADES,
  RUTA_DEL_FEED,
} from "./novedadesPublicadas.js";

export { RUTA_DEL_FEED };
export const URL_DEL_FEED = `${SITIO.base}${RUTA_DEL_FEED}`;
/** El hub de WebSub de Google. Es al que le avisa el feed (`<link rel="hub">`). */
export const HUB_DE_GOOGLE = "https://pubsubhubbub.appspot.com/";
/** Lo que espera el servidor la respuesta del hub antes de seguir sin ella. */
export const TOPE_DEL_AVISO_MS = 4000;
/** Lo que se puede guardar el feed un lector: poco, para que el hub vea lo último apenas se le avisa. */
export const CACHE_DEL_FEED = "public, max-age=0, must-revalidate";

/**
 * El `term` de la categoría de una novedad que no es de un convenio solo. El
 * de las demás es el id de su convenio. Es un nombre de máquina: no cambia
 * aunque cambie lo que dice el chip (hasta el 22/12/2026 era "sitio", por el
 * chip de entonces, "El sitio").
 */
export const CATEGORIA_GENERAL = "general";

/** El ancla de la tarjeta de una novedad en /novedades (components/ListaNovedades.jsx). */
export const anclaDeNovedad = (id, base = SITIO.base) => `${base}/novedades#novedad-${id}`;

/**
 * Adónde lleva una novedad en el feed: la página de su botón, si es de este
 * sitio; si no, su tarjeta en /novedades.
 */
export function enlaceDeNovedad(novedad, base = SITIO.base) {
  const destino = String((novedad && novedad.url) || "").trim();
  const propio = destino.startsWith("/") && !destino.startsWith("//");
  return propio && textoDelBoton(destino) ? `${base}${destino}` : anclaDeNovedad(novedad.id, base);
}

/** "2026-12-21" -> "2026-12-21T00:00:00-03:00": la medianoche de la Argentina, como en la metadata de una nota. */
const instante = (ymd) => `${ymd}T00:00:00-03:00`;

/** Sin los caracteres de control que no entran en un XML (tabulación y saltos de línea sí). */
const sinControl = (texto) =>
  Array.from(String(texto)).filter((c) => {
    const k = c.codePointAt(0);
    return k === 9 || k === 10 || k === 13 || k >= 32;
  }).join("");

/** Texto para un XML, tanto adentro de un elemento como de un atributo. */
export const escaparXml = (texto) =>
  sinControl(texto).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

/**
 * El feed entero, como texto.
 * @param novedades         los documentos de `novedades` (con su id), como vienen de Firestore
 * @param nombresDeConvenio { convenioId: nombre }: la categoría de cada novedad, como el chip de su tarjeta
 *                          (sin convenio, SECCION_GENERAL)
 * @param ahora             la fecha del feed si no hay ninguna novedad
 */
export function armarFeed({ novedades = [], nombresDeConvenio = {}, base = SITIO.base, ahora = new Date() } = {}) {
  const entradas = novedadesPublicadas(novedades, EN_LA_TAPA)
    .filter((n) => n && n.id && esFechaValida(n.date) && String(n.title || "").trim())
    .map((n) => {
      const corregida = n.nota && esFechaValida(n.nota.actualizada) && n.nota.actualizada > n.date ? n.nota.actualizada : null;
      const resumen = String(n.detalle || (n.nota && n.nota.copete) || "").trim();
      const categoria = n.convenioId
        ? { term: n.convenioId, label: nombresDeConvenio[n.convenioId] || n.convenioId }
        : { term: CATEGORIA_GENERAL, label: SECCION_GENERAL };
      return {
        id: anclaDeNovedad(n.id, base),
        titulo: String(n.title).trim(),
        enlace: enlaceDeNovedad(n, base),
        publicada: instante(n.date),
        actualizada: instante(corregida || n.date),
        categoria,
        resumen,
      };
    });
  const ultima = entradas.reduce((max, e) => (e.actualizada > max ? e.actualizada : max), "");
  const lineas = [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="es-AR">',
    `  <title>${escaparXml(TITULO_DE_NOVEDADES)}</title>`,
    `  <subtitle>${escaparXml(DESCRIPCION_DE_NOVEDADES)}</subtitle>`,
    `  <id>${escaparXml(`${base}/novedades`)}</id>`,
    `  <link rel="self" type="application/atom+xml" href="${escaparXml(`${base}${RUTA_DEL_FEED}`)}"/>`,
    `  <link rel="alternate" type="text/html" href="${escaparXml(`${base}/novedades`)}"/>`,
    `  <link rel="hub" href="${HUB_DE_GOOGLE}"/>`,
    `  <updated>${ultima || ahora.toISOString().replace(/\.\d+Z$/, "Z")}</updated>`,
    `  <author><name>${escaparXml(SITIO.nombre)}</name><uri>${escaparXml(base)}</uri></author>`,
  ];
  for (const e of entradas) {
    lineas.push(
      "  <entry>",
      `    <id>${escaparXml(e.id)}</id>`,
      `    <title>${escaparXml(e.titulo)}</title>`,
      `    <link rel="alternate" type="text/html" href="${escaparXml(e.enlace)}"/>`,
      `    <published>${e.publicada}</published>`,
      `    <updated>${e.actualizada}</updated>`,
      `    <category term="${escaparXml(e.categoria.term)}" label="${escaparXml(e.categoria.label)}"/>`,
      ...(e.resumen ? [`    <summary>${escaparXml(e.resumen)}</summary>`] : []),
      "  </entry>",
    );
  }
  lineas.push("</feed>", "");
  return lineas.join("\n");
}

/**
 * Le avisa al hub de Google que el feed cambió (WebSub: `hub.mode=publish`).
 * El hub lo vuelve a leer en el momento y se lo pasa a quien lo sigue. Nunca
 * tira error: devuelve si el aviso salió.
 *
 * En el navegador (el panel) va sin CORS: el hub no lo permite, y un
 * formulario simple se puede mandar igual, sin leer la respuesta. `keepalive`
 * lo deja terminar aunque la página se recargue. En el servidor (la API de
 * cargas) se espera la respuesta, con tope.
 */
export async function avisarQueCambioElFeed({ pedir = globalThis.fetch, enElNavegador = typeof window !== "undefined" } = {}) {
  try {
    const cuerpo = new URLSearchParams({ "hub.mode": "publish", "hub.url": URL_DEL_FEED });
    const opciones = enElNavegador
      ? { method: "POST", mode: "no-cors", keepalive: true, body: cuerpo }
      : { method: "POST", body: cuerpo, signal: AbortSignal.timeout(TOPE_DEL_AVISO_MS) };
    const respuesta = await pedir(HUB_DE_GOOGLE, opciones);
    if (enElNavegador) return true;
    if (respuesta && respuesta.ok) return true;
    console.warn(`El hub no tomó el aviso del feed (HTTP ${respuesta ? respuesta.status : "sin respuesta"}).`);
    return false;
  } catch (error) {
    console.warn("No se pudo avisar al hub que cambió el feed:", (error && error.message) || error);
    return false;
  }
}
