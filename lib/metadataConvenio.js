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

import { rutaDeNota } from "./notas.js";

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
 * imagen va explícita en cada página.
 */
export function metadataDePagina({ title, description, canonical, tipo = "website" }) {
  const meta = {
    alternates: { canonical },
    openGraph: { type: tipo, locale: SITIO.locale, siteName: SITIO.nombre, url: canonical, images: [IMAGEN_PARA_COMPARTIR] },
  };
  if (title) meta.title = title;
  if (description) meta.description = description;
  return meta;
}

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

/** La calculadora: "Calculadora de sueldo de Camioneros (CCT 40/89)". */
export function metadataDeConvenio(convenio, convenioId) {
  const hay = convenio && convenio.nombre;
  let description;
  if (hay) {
    const escala = convenio.ultimo_periodo_nombre ? ` con la escala de ${convenio.ultimo_periodo_nombre}` : " con las escalas vigentes";
    description = `Simulá el recibo de sueldo de ${convenio.nombre}${escala}: básico por categoría, antigüedad, horas extras, aguinaldo, aportes y el costo laboral del empleador. Gratis y sin registro.`;
  }
  return metadataDePagina({
    title: hay ? `Calculadora de sueldo de ${tituloDeConvenio(convenio)}` : "Calculadora",
    description,
    canonical: `/calcular/${convenioId}`,
  });
}

/** "Acuerdos y escalas · Camioneros (CCT 40/89)"; sin convenio, "Acuerdos y escalas". */
export function metadataDeAcuerdos(convenio, convenioId) {
  const hay = convenio && convenio.nombre;
  return metadataDePagina({
    title: hay ? `Acuerdos y escalas · ${tituloDeConvenio(convenio)}` : "Acuerdos y escalas",
    description: hay
      ? `Acuerdos paritarios, escalas salariales y homologaciones de ${convenio.nombre}, con el documento de cada uno para descargar.`
      : undefined,
    canonical: `/acuerdos/${convenioId}`,
  });
}

/**
 * Un acuerdo: "Escala salarial septiembre 2026 · Camioneros (CCT 40/89)".
 * Si la página muestra la escala (`escalas`: cuántas categorías y de qué
 * meses), la descripción empieza por eso, que es lo que se busca: "Básico de
 * las 43 categorías de Camioneros (CCT 40/89) en noviembre de 2026."
 */
export function metadataDeAcuerdo(acuerdo, convenio, convenioId, { etiquetaDeTipo = (t) => t, fechaLarga = (f) => f, escalas = null } = {}) {
  const nombre = (convenio && convenio.nombre) || "";
  const conCct = `${nombre}${convenio && convenio.cct ? ` (CCT ${convenio.cct})` : ""}`;
  const tipo = etiquetaDeTipo(acuerdo.tipo);
  const vigencia = acuerdo.vigencia ? `, vigencia ${acuerdo.vigencia}` : "";
  const archivo = acuerdo.archivoUrl ? "Descargá el documento" : "Mirá la fuente";
  const queEs = escalas && escalas.categorias
    ? `Básico de las ${escalas.categorias} categorías de ${conCct} en ${escalas.meses}${escalas.variosMeses ? ", mes por mes" : ""}.`
    : `${tipo} de ${conCct} del ${fechaLarga(acuerdo.fecha)}${vigencia}.`;
  return metadataDePagina({
    title: `${acuerdo.titulo} · ${tituloDeConvenio(convenio, nombre)}`.trim(),
    description: `${queEs} ${archivo} y calculá el sueldo con la escala vigente.`,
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
  const meta = metadataDePagina({ title: nota.titulo, description: nota.copete, canonical: rutaDeNota(nota.id), tipo: "article" });
  meta.openGraph.publishedTime = `${nota.fecha}T00:00:00-03:00`;
  if (nota.actualizada) meta.openGraph.modifiedTime = `${nota.actualizada}T00:00:00-03:00`;
  return meta;
}

/** "Novedades · Camioneros (CCT 40/89)"; sin convenio, "Novedades". */
export function metadataDeNovedadesDeConvenio(convenio, convenioId) {
  const hay = convenio && convenio.nombre;
  return metadataDePagina({
    title: hay ? `Novedades · ${tituloDeConvenio(convenio)}` : "Novedades",
    description: hay ? `Novedades de ${convenio.nombre}: paritarias, escalas y avisos del convenio.` : undefined,
    canonical: `/novedades/${convenioId}`,
  });
}
