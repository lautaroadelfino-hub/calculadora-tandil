// lib/mapaDelSitio.js
// Qué URLs lista el sitemap y con qué fecha de cambio. Es puro: recibe las
// colecciones ya leídas y devuelve lo que Next espera de app/sitemap.js.
//
// POR QUÉ EXISTE: el sitemap ponía como fecha de cambio "ahora" en todas las
// URLs, en cada pedido, con lo que Google no podía saber qué cambió de verdad.
// Ahora cada URL lleva la fecha real: la de la escala más nueva para la
// calculadora, la de cada acuerdo para su página, la del acuerdo más nuevo
// para las listas. Y los acuerdos tienen su propia URL (lib/acuerdosPublicados.js).
//
// Ninguna fecha pasa de hoy, y ninguna cambia de un pedido al siguiente. La
// de la calculadora es la de su escala más nueva; si esa escala es de un mes
// que todavía no llegó (diciembre publicado en octubre), va el primer día del
// mes en curso. Hasta el 27/11/2026 iba "ahora": la calculadora de Comercio
// le decía a Google que había cambiado recién cada vez que leía el mapa, que
// es justo lo que este archivo vino a sacar.
//
// Las páginas de novedades entran sólo si tienen alguna publicada. Vacías
// estuvieron en el mapa desde el 10/10/2026 y Google las visitó y las dejó
// afuera ("Rastreada: actualmente sin indexar").
//
// Desde el 22/12/2026 la página de novedades de un convenio muestra también
// las generales. Sigue entrando sólo si el convenio tiene alguna propia (con
// las generales solas es un recorte de /novedades), y su fecha es la de la
// más nueva de las que muestra, sea propia o general.
//
// La fecha de una lista de novedades es la más nueva de las que ya llegaron.
// Hasta el 22/12/2026 se miraba sólo la primera de la lista: una fechada por
// adelantado hacía retroceder la página al primer día del mes, y una con la
// fecha mal escrita la dejaba sin fecha. Desde ese día una general mueve
// también las páginas de los convenios.
//
// Desde el 21/12/2026 cada nota publicada (lib/notas.js) tiene su página en
// el mapa, con el día en que salió o el de su última corrección.

import { acuerdosPublicados, esFechaValida } from "./acuerdosPublicados.js";
import { escalasDeLaPagina } from "./escalasDeAcuerdo.js";
import { periodoActual, periodoPorDefecto } from "./periodos.js";
import { novedadesPublicadas, novedadesDeUnConvenio } from "./novedadesPublicadas.js";
import { rutaDeNota, tieneNota } from "./notas.js";
import { SITIO } from "./metadataConvenio.js";

/**
 * Desde este día la página de un acuerdo muestra la escala de sus meses, o
 * lleva a la página que la muestra (lib/escalasDeAcuerdo.js). Las páginas que
 * cambiaron por eso llevan por lo menos esta fecha: la del acuerdo en la base
 * no se movió, y sin esto Google no tendría por qué volver a leerlas.
 */
export const ESCALAS_EN_LA_PAGINA_DESDE = "2026-11-27";

/**
 * Desde este día la página de cada convenio (/acuerdos/<convenio>) muestra la
 * escala que rige, y la calculadora dice cuánto vale la hora y lleva a esa
 * escala. Las dos llevan por lo menos esta fecha. Después, la del convenio se
 * mueve sola: cambia con cada acuerdo y el primer día de cada mes con escala.
 */
export const ESCALA_VIGENTE_DESDE = "2026-12-21";

/**
 * Desde este día la página de novedades de cada convenio muestra también las
 * generales. Las que muestran alguna llevan por lo menos esta fecha: la de la
 * novedad más nueva puede ser de antes (ese día era del 21/12), y sin esto
 * Google no tendría por qué volver a leer una página que ya había leído.
 */
export const GENERALES_EN_CADA_CONVENIO_DESDE = "2026-12-22";

const fechaDe = (texto) => {
  const d = texto ? new Date(String(texto).length === 10 ? `${texto}T00:00:00Z` : texto) : null;
  return d && !isNaN(d) ? d : undefined;
};
const mayor = (fechas) => fechas.filter(Boolean).sort((a, b) => b - a)[0];
const primerDiaDelMes = (d) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
const entrada = (base, ruta, { lastModified, changeFrequency, priority }, hoy) => {
  const e = { url: `${base}${ruta}`, changeFrequency, priority };
  if (lastModified) e.lastModified = hoy && lastModified > hoy ? primerDiaDelMes(hoy) : lastModified;
  return e;
};

/**
 * @param convenios        [{ id, activo, ultimo_periodo }]
 * @param acuerdos         [{ convenioId, fecha, titulo, tipo, vigencia, slug, published, creadoEl, actualizadoEl }]
 * @param novedades        [{ id, date, convenioId, published, nota: { copete, actualizada } }]; de la nota
 *                         alcanza con eso: el copete dice que la tiene
 * @param periodosCargados { convenioId: ["2026-10", …] } los meses con escala en la base
 * @param hoy              la fecha de hoy: ninguna fecha de cambio la supera
 */
export function armarMapaDelSitio({ convenios = [], acuerdos = [], novedades = [], periodosCargados = {}, base = SITIO.base, hoy = new Date() } = {}) {
  const publicados = acuerdosPublicados(acuerdos);
  const fechaDeAcuerdo = (a) => fechaDe(a.actualizadoEl) || fechaDe(a.creadoEl) || fechaDe(a.fecha);
  const porConvenio = (id) => publicados.filter((a) => a.convenioId === id);
  // Una fecha que todavía no llegó vale el primer día del mes en curso, como en
  // entrada(). Va antes de comparar: si no, enero publicado en diciembre le
  // ganaba a la fecha del cambio y, recortado, la calculadora volvía al 1/12.
  const hastaHoy = (d) => (d && hoy && d > hoy ? primerDiaDelMes(hoy) : d);
  // La fecha de una lista de novedades: la más nueva, mirándolas todas.
  const masNueva = (lista) => mayor(lista.map((n) => hastaHoy(fechaDe(n.date))));
  const ultimaNovedad = (id) => masNueva(novedadesPublicadas(novedades, Infinity, { convenioId: id }));
  const hayNovedades = (id) => novedadesPublicadas(novedades, 1, { convenioId: id }).length > 0;
  const fila = (ruta, opciones) => entrada(base, ruta, opciones, hoy);
  // El mes que rige en un convenio, si tiene alguna escala cargada.
  const mesQueRige = (id) => periodoPorDefecto(periodosCargados[id], periodoActual(hoy));

  const fechaGeneral = mayor([...publicados.map(fechaDeAcuerdo), ultimaNovedad(null)]);
  const salida = [fila("", { lastModified: fechaGeneral, changeFrequency: "weekly", priority: 1 })];
  if (hayNovedades(null)) {
    salida.push(fila("/novedades", { lastModified: ultimaNovedad(null), changeFrequency: "weekly", priority: 0.5 }));
  }
  // Las notas, de la más nueva a la más vieja. Sin una fecha bien escrita la
  // nota no tiene página (notaDeNovedad, en lib/notas.js): tampoco va al mapa.
  for (const n of novedadesPublicadas(novedades, Infinity).filter((x) => tieneNota(x) && esFechaValida(x.date))) {
    const corregida = esFechaValida(n.nota.actualizada) ? fechaDe(n.nota.actualizada) : undefined;
    salida.push(fila(rutaDeNota(n.id), { lastModified: mayor([fechaDe(n.date), corregida]), changeFrequency: "yearly", priority: 0.7 }));
  }
  salida.push(fila("/acuerdos", { lastModified: mayor(publicados.map(fechaDeAcuerdo)), changeFrequency: "weekly", priority: 0.6 }));

  const ordenados = [...convenios].sort((a, b) => String(a.id).localeCompare(String(b.id)));
  for (const c of ordenados) {
    const id = encodeURIComponent(c.id);
    const suyos = porConvenio(c.id);
    const activo = c.activo !== false;
    if (!activo && suyos.length === 0) continue;
    const rige = mesQueRige(c.id);
    const conEscala = rige ? fechaDe(ESCALA_VIGENTE_DESDE) : undefined;
    if (activo) {
      const periodo = /^\d{4}-\d{2}$/.test(String(c.ultimo_periodo || "")) ? fechaDe(`${c.ultimo_periodo}-01`) : undefined;
      salida.push(fila(`/calcular/${id}`, { lastModified: mayor([periodo, conEscala].map(hastaHoy)), changeFrequency: "monthly", priority: 0.8 }));
    }
    const delMes = rige ? fechaDe(`${rige}-01`) : undefined;
    salida.push(fila(`/acuerdos/${id}`, { lastModified: mayor([...suyos.map(fechaDeAcuerdo), delMes, conEscala].map(hastaHoy)), changeFrequency: "monthly", priority: 0.8 }));
    for (const a of suyos) {
      const { periodos, enOtraPagina } = escalasDeLaPagina(a, suyos, periodosCargados[c.id]);
      const conEscalas = periodos.length || enOtraPagina.length ? fechaDe(ESCALAS_EN_LA_PAGINA_DESDE) : undefined;
      salida.push(fila(`/acuerdos/${id}/${a.slug}`, { lastModified: mayor([fechaDeAcuerdo(a), conEscalas]), changeFrequency: "yearly", priority: 0.7 }));
    }
    if (activo && hayNovedades(c.id)) {
      // Lo que muestra la página: las del convenio y las generales.
      const enLaPagina = novedadesDeUnConvenio(novedades, c.id);
      const conGenerales = enLaPagina.some((n) => !n.convenioId) ? fechaDe(GENERALES_EN_CADA_CONVENIO_DESDE) : undefined;
      salida.push(fila(`/novedades/${id}`, { lastModified: mayor([masNueva(enLaPagina), hastaHoy(conGenerales)]), changeFrequency: "monthly", priority: 0.4 }));
    }
  }
  return salida;
}
