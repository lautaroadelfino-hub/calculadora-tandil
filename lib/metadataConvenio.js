// lib/metadataConvenio.js
// El título, la descripción y los datos para compartir de cada página.
//
// POR QUÉ EXISTE: las tres calculadoras compartían el mismo título que la
// portada ("LiquidAR — Calculadora de sueldos por convenio colectivo"). Un
// lector de pantalla anuncia el título al cargar cada página, así que al pasar
// de la portada a Comercio y de ahí a Camioneros se oía siempre lo mismo; y
// con varias pestañas abiertas no se distinguían. Para Google tampoco ayudaba.
// Es puro: recibe lo que devuelve Firestore y arma el título.
//
// Desde el 10/10/2026 cada convenio tiene cuatro clases de página: la
// calculadora (/calcular), sus acuerdos y escalas (/acuerdos), cada acuerdo
// (/acuerdos/<convenio>/<slug>) y sus novedades (/novedades). Y toda página
// declara su canonical y su openGraph.url PROPIOS: antes heredaban los de la
// portada desde app/layout.js, con lo que Google tomaba /novedades como una
// copia de la portada y al compartir cualquier página salía el título general.
//
// Desde el 21/12/2026 hay una clase más: la nota de una novedad
// (/novedades/nota/<id>, lib/notas.js).
//
// QUÉ CAMBIÓ Y POR QUÉ (21/12/2026): los títulos se arman como se busca. La
// gente escribe "escala salarial camioneros noviembre 2026" y "calculadora
// sueldo gastronómico 2026", y nuestro título decía "Escala salarial noviembre
// 2026 · Camioneros (CCT 40/89) — LiquidAR": con 1.776 apariciones en Google en
// un mes, en la posición 4,8, entraba el 2 %. Ahora:
//   - El convenio va al lado de la escala y no al final, donde Google corta.
//   - La calculadora y la página del convenio llevan el mes que rige.
//   - Van sin " — LiquidAR" atrás: Google ya pone el nombre del sitio arriba
//     del título, y son once letras de las sesenta que muestra.
//   - La descripción empieza por el básico, con su importe.

import { rutaDeNota } from "./notas.js";
import { RUTA_DEL_FEED, TITULO_DE_NOVEDADES } from "./novedadesPublicadas.js";
import { esPeriodoValido, nombreDePeriodo, tituloDePeriodo } from "./periodos.js";

export const SITIO = { nombre: "LiquidAR", base: "https://liquidar.ar", locale: "es_AR" };

/**
 * La imagen que sale al compartir cualquier página. Vive en public/brand/ y no
 * en app/opengraph-image.png: el adaptador de Cloudflare toma ese archivo
 * como una ruta sin runtime edge y el despliegue falla (10/10/2026).
 */
export const IMAGEN_PARA_COMPARTIR = {
  url: "/brand/compartir.png",
  width: 1200,
  height: 630,
  alt: "LiquidAR: calculadora de sueldo por convenio colectivo, con las escalas y acuerdos de cada sindicato",
};

/**
 * La metadata completa de una página. `title` y `description` los completa
 * Next en openGraph/twitter a partir de los de la página (no se repiten acá a
 * propósito); lo que hay que dar por página es el canonical y la url. La
 * imagen va explícita en cada página. Un `title` suelto lleva atrás el nombre
 * del sitio (app/layout.js); con `entero(…)` va tal cual.
 */
export function metadataDePagina({ title, description, canonical, tipo = "website", feed = false }) {
  const meta = {
    alternates: { canonical },
    openGraph: { type: tipo, locale: SITIO.locale, siteName: SITIO.nombre, url: canonical, images: [IMAGEN_PARA_COMPARTIR] },
  };
  // Las páginas de novedades anuncian el feed (lib/feedDeNovedades.js) en el
  // <head>, que es donde lo busca un lector de feeds. Desde el 21/12/2026.
  if (feed) meta.alternates.types = { "application/atom+xml": [{ url: RUTA_DEL_FEED, title: TITULO_DE_NOVEDADES }] };
  if (title) meta.title = title;
  if (description) meta.description = description;
  return meta;
}

/** Un título que va como está, sin " — LiquidAR" atrás. */
const entero = (titulo) => ({ absolute: titulo });

/** "Gastronómicos (UTHGRA)" -> "Gastronómicos UTHGRA": en un título, los paréntesis son los del CCT. */
const nombreEnTitulo = (convenio) => String((convenio && convenio.nombre) || "").replace(/\s*\(([^()]*)\)/g, " $1").trim();
const cctEnTitulo = (convenio) => (convenio && convenio.cct ? ` (CCT ${convenio.cct})` : "");
/** "2026-12" -> " diciembre 2026", para pegar en un título. Sin mes, nada. */
const mesEnTitulo = (periodo) => (esPeriodoValido(periodo) ? ` ${tituloDePeriodo(periodo).toLowerCase()}` : "");

/** Los campos de un documento de Firestore (formato REST) a un objeto plano con nombre y cct. */
export function convenioDesdeRest(json) {
  const f = json && json.fields;
  if (!f) return null;
  return {
    nombre: f.nombre && f.nombre.stringValue ? f.nombre.stringValue : null,
    cct: f.cct && f.cct.stringValue ? f.cct.stringValue : null,
  };
}

/** "Camioneros (CCT 40/89)" o, si no hay nombre, "Calculadora". */
export function tituloDeConvenio(convenio, siNoHay = "Calculadora") {
  if (!convenio || !convenio.nombre) return siNoHay;
  return convenio.cct ? `${convenio.nombre} (CCT ${convenio.cct})` : convenio.nombre;
}

/**
 * La calculadora: "Calculadora de sueldo Camioneros diciembre 2026 (CCT 40/89)".
 * @param periodo el mes que rige (lib/datosCalculadora.js, periodoVigente), que
 *   es con el que arranca. No es `ultimo_periodo` del convenio: ése puede ser
 *   un mes publicado por adelantado.
 */
export function metadataDeConvenio(convenio, convenioId, { periodo = null } = {}) {
  const hay = convenio && convenio.nombre;
  let description;
  if (hay) {
    const escala = esPeriodoValido(periodo) ? ` con la escala de ${nombreDePeriodo(periodo)}` : " con las escalas vigentes";
    description = `Simulá el recibo de sueldo de ${convenio.nombre}${escala}: básico por categoría, antigüedad, horas extras, aguinaldo, aportes y el costo laboral del empleador. Gratis y sin registro.`;
  }
  return metadataDePagina({
    title: hay ? entero(`Calculadora de sueldo ${nombreEnTitulo(convenio)}${mesEnTitulo(periodo)}${cctEnTitulo(convenio)}`) : "Calculadora",
    description,
    canonical: `/calcular/${convenioId}`,
  });
}

/**
 * La página de un convenio, que muestra la escala que rige y sus acuerdos:
 * "Escala salarial Camioneros diciembre 2026 y acuerdos (CCT 40/89)". Sin
 * ninguna escala cargada, "Acuerdos y escalas de Camioneros (CCT 40/89)"; sin
 * convenio, "Acuerdos y escalas".
 * @param periodo el mes que rige, si la página muestra la escala
 * @param basico  la oración de fraseDelBasico() (lib/textoConvenio.js)
 */
export function metadataDeAcuerdos(convenio, convenioId, { periodo = null, basico = "" } = {}) {
  const canonical = `/acuerdos/${convenioId}`;
  if (!convenio || !convenio.nombre) return metadataDePagina({ title: "Acuerdos y escalas", canonical });
  if (!esPeriodoValido(periodo)) {
    return metadataDePagina({
      title: entero(`Acuerdos y escalas de ${nombreEnTitulo(convenio)}${cctEnTitulo(convenio)}`),
      description: `Acuerdos paritarios, escalas salariales y homologaciones de ${convenio.nombre}, con el documento de cada uno para descargar.`,
      canonical,
    });
  }
  const completa = `La escala salarial completa de ${nombreEnTitulo(convenio)}${cctEnTitulo(convenio)}`;
  return metadataDePagina({
    title: entero(`Escala salarial ${nombreEnTitulo(convenio)}${mesEnTitulo(periodo)} y acuerdos${cctEnTitulo(convenio)}`),
    description: basico
      ? `${basico} ${completa} y los acuerdos para descargar.`
      : `${completa} en ${nombreDePeriodo(periodo)} y los acuerdos para descargar.`,
    canonical,
  });
}

/**
 * El título de un acuerdo, con las palabras en el orden en que se buscan:
 *   "Escala salarial noviembre 2026"  -> "Escala salarial Camioneros noviembre 2026 (CCT 40/89)"
 *   "Acuerdo paritario del 27 de…"    -> "Empleados de Comercio: acuerdo paritario del 27 de…"
 * El convenio al final, que es donde iba, quedaba cortado en Google: el del
 * acuerdo del 27/10 no decía de quién era.
 */
function tituloDeAcuerdo(acuerdo, convenio) {
  const titulo = String(acuerdo.titulo || "").trim();
  const nombre = nombreEnTitulo(convenio);
  if (!nombre || titulo.toLowerCase().includes(nombre.toLowerCase())) return `${titulo}${cctEnTitulo(convenio)}`;
  const escala = /^(escalas? salarial(?:es)?)\s+(.+)$/i.exec(titulo);
  if (escala) return `${escala[1]} ${nombre} ${escala[2]}${cctEnTitulo(convenio)}`;
  // "Gastronómicos: acuerdo salarial UTHGRA-FEHGRA…", sin repetir la sigla que el título ya trae.
  const sigla = (/\(([^()]+)\)/.exec(convenio.nombre) || [])[1];
  const quien = sigla && titulo.includes(sigla) ? convenio.nombre.replace(/\s*\([^()]*\)/, "") : nombre;
  const enMinuscula = /^\p{Lu}\p{Ll}/u.test(titulo) ? `${titulo[0].toLowerCase()}${titulo.slice(1)}` : titulo;
  return `${quien}: ${enMinuscula}`;
}

/**
 * Un acuerdo: "Escala salarial Camioneros septiembre 2026 (CCT 40/89)".
 * Si la página muestra la escala (`escalas`: cuántas categorías, de qué meses
 * y la oración del básico), la descripción empieza por eso, que es lo que se
 * busca: "El básico de Conductor de primera categoría es $ 1.151.945,99 en
 * noviembre de 2026."
 */
export function metadataDeAcuerdo(acuerdo, convenio, convenioId, { etiquetaDeTipo = (t) => t, fechaLarga = (f) => f, escalas = null } = {}) {
  const conCct = `${nombreEnTitulo(convenio)}${cctEnTitulo(convenio)}`;
  let description;
  if (escalas && escalas.categorias) {
    const basico = escalas.basico ? `${escalas.basico} ` : "";
    // Con un solo mes, la oración del básico ya dijo cuál.
    const meses = basico && !escalas.variosMeses ? "" : ` de ${escalas.meses}`;
    const documento = acuerdo.archivoUrl ? "el documento para descargar" : "el enlace a la fuente";
    description = `${basico}La escala completa de ${conCct}${meses}, con sus ${escalas.categorias} categorías, y ${documento}.`;
  } else {
    const vigencia = acuerdo.vigencia ? `, vigencia ${acuerdo.vigencia}` : "";
    const archivo = acuerdo.archivoUrl ? "Descargá el documento" : "Mirá la fuente";
    description = `${etiquetaDeTipo(acuerdo.tipo)} de ${conCct} del ${fechaLarga(acuerdo.fecha)}${vigencia}. ${archivo} y calculá el sueldo con la escala vigente.`;
  }
  return metadataDePagina({
    title: entero(tituloDeAcuerdo(acuerdo, convenio)),
    description,
    canonical: `/acuerdos/${convenioId}/${acuerdo.slug}`,
    tipo: "article",
  });
}

/**
 * La nota de una novedad: su título y su copete, como artículo, con el día en
 * que salió (y el de la última corrección, si la hubo) en hora de Argentina.
 * @param nota lo que arma notaDeNovedad() en lib/notas.js
 */
export function metadataDeNota(nota) {
  const meta = metadataDePagina({ title: entero(nota.titulo), description: nota.copete, canonical: rutaDeNota(nota.id), tipo: "article", feed: true });
  meta.openGraph.publishedTime = `${nota.fecha}T00:00:00-03:00`;
  if (nota.actualizada) meta.openGraph.modifiedTime = `${nota.actualizada}T00:00:00-03:00`;
  return meta;
}

/** "Paritarias y novedades de Camioneros (CCT 40/89)"; sin convenio, "Novedades". */
export function metadataDeNovedadesDeConvenio(convenio, convenioId) {
  const hay = convenio && convenio.nombre;
  return metadataDePagina({
    title: hay ? entero(`Paritarias y novedades de ${nombreEnTitulo(convenio)}${cctEnTitulo(convenio)}`) : "Novedades",
    description: hay ? `Novedades de ${convenio.nombre}: paritarias, escalas y avisos del convenio.` : undefined,
    canonical: `/novedades/${convenioId}`,
    feed: true,
  });
}
