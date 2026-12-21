// lib/notas.js
// La nota de una novedad: el artículo que se lee en su propia página
// (/novedades/nota/<id>), con título, copete, texto, tablas y normativa.
//
// POR QUÉ EXISTE (21/12/2026): una novedad era una tarjeta de tres renglones,
// y lo que la gente busca en Google ("alícuotas FAL", "SICOSS versión 48")
// necesita una página que trate de eso. Lo pidió el dueño: "armaría algo
// piola tipo portal de noticias como Errepar, Ignacio Online… si lo armás
// bien nos puede traer gente a la web, sobre todo para que aparezca en Google
// cuando la gente lo busque".
//
// La nota vive adentro del documento de su novedad, en el campo `nota`: la
// tarjeta de /novedades es su anuncio y el botón "Leer la nota" lleva a la
// página. No es una colección aparte: las novedades ya se leen sin sesión y
// la cuenta de cargas ya las escribe (firestore.rules no cambia).
//
// Se escribe en el carga.json, adentro de la novedad, y se publica por la API
// de cargas (lib/cargaDePublicaciones.js). El panel no la edita.
//
//   "nota": {
//     "titulo": "…",                 el de la página; sin él, el de la novedad
//     "copete": "…",
//     "cuerpo": [
//       { "parrafo": "…" },
//       { "subtitulo": "…" },
//       { "lista": ["…", "…"] },
//       { "tabla": {
//           "columnas": ["Tipo de empleador", "SIPA", "FAL", "Total"],
//           "filas": [{ "nombre": "MiPyME", "valores": ["9,27 %", "2,50 %", "18,00 %"] }],
//           "destacada": "FAL", "total": "columna", "pie": "Fuente: …" } }
//     ],
//     "normativa": [{ "texto": "Ley 27.802, Título II", "url": "https://…" }],
//     "calcular": { "titulo": "Calculá con estas alícuotas", "convenios": ["…"] },
//     "actualizada": "2026-12-28"
//   }
//
// Cada bloque del cuerpo lleva una sola clave, que dice qué es. Una tabla con
// `columnas` lleva el título de cada columna (el primero es el de los nombres
// de las filas) y en el celular se lee de a una fila, con cada valor al lado
// del título de su columna; sin `columnas` es una lista de nombre y valor.
// `destacada` es la columna que va sobre el verde de los chips; `total`, si
// lo que va en negrita es la última "columna" o la última "fila". Los valores
// van como texto, tal como se leen ("9,27 %").
//
// Así como se escribe se guarda en Firestore, sin los espacios de las puntas
// ni lo que venga vacío. Las filas son objetos y no listas porque Firestore no
// guarda una lista adentro de otra.

import { esFechaValida, ES_SLUG } from "./acuerdosPublicados.js";

const BLOQUES = ["parrafo", "subtitulo", "lista", "tabla"];
const CLAVES_DE_NOTA = ["titulo", "copete", "cuerpo", "normativa", "calcular", "actualizada"];
const CLAVES_DE_TABLA = ["columnas", "filas", "destacada", "total", "pie"];
const TOTALES = ["columna", "fila"];
const ES_DIRECCION = /^https?:\/\/\S+$/i;
const ES_ID_DE_CONVENIO = /^[a-z0-9-]{1,60}$/;

const texto = (v) => (typeof v === "string" ? v.trim() : "");
const esObjeto = (x) => Boolean(x) && typeof x === "object" && !Array.isArray(x);
// Las claves que empiezan con "_" son apuntes del carga.json: no se guardan.
const claves = (obj) => Object.keys(obj).filter((k) => !k.startsWith("_"));
const entreComillas = (lista) => lista.map((k) => `"${k}"`).join(", ");

/** El id de una nota es el de su novedad y el último tramo de su página. */
export const esIdDeNota = (id) => typeof id === "string" && ES_SLUG.test(id) && id.length >= 3 && id.length <= 120;

/** La página de la nota de una novedad. */
export const rutaDeNota = (id) => `/novedades/nota/${id}`;

/** De la dirección de una nota ("/novedades/nota/x", con o sin lo que venga detrás de ? o #), su id; null si es otra cosa. */
export function idDeNotaEnRuta(url) {
  const partes = String(url || "").trim().split(/[?#]/)[0].split("/");
  // ["", "novedades", "nota", "<id>"], y nada más (o una barra al final).
  const bien = partes.length >= 4 && partes[0] === "" && partes[1] === "novedades" && partes[2] === "nota" && partes.slice(4).every((p) => p === "");
  return bien && esIdDeNota(partes[3]) ? partes[3] : null;
}

/** ¿Son la misma nota? Compara lo que dicen, sin importar el orden de las claves. */
export function mismaNota(a, b) {
  if (a === b) return true;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((v, i) => mismaNota(v, b[i]));
  if (esObjeto(a) && esObjeto(b)) {
    const deA = Object.keys(a);
    return deA.length === Object.keys(b).length && deA.every((k) => Object.hasOwn(b, k) && mismaNota(a[k], b[k]));
  }
  return false;
}

function revisarTabla(cruda) {
  const fallas = [];
  if (!esObjeto(cruda)) return { tabla: null, fallas: ['tiene que ser un objeto con sus "filas".'] };
  const sobran = claves(cruda).filter((k) => !CLAVES_DE_TABLA.includes(k));
  if (sobran.length) fallas.push(`no lleva ${entreComillas(sobran)}: lleva ${CLAVES_DE_TABLA.join(", ")}.`);

  const tabla = {};
  if (cruda.columnas !== undefined) {
    const columnas = Array.isArray(cruda.columnas) ? cruda.columnas.map(texto) : [];
    if (columnas.length < 2 || columnas.some((c) => !c)) fallas.push('"columnas" son los títulos de las columnas, con el de los nombres primero: dos o más, y ninguno vacío.');
    else if (new Set(columnas).size !== columnas.length) fallas.push('"columnas" repite un título.');
    else tabla.columnas = columnas;
  }

  const crudas = Array.isArray(cruda.filas) ? cruda.filas : [];
  if (!crudas.length) fallas.push('no tiene "filas".');
  const filas = [];
  crudas.forEach((f, i) => {
    const nombre = esObjeto(f) ? texto(f.nombre) : "";
    const valores = esObjeto(f) && Array.isArray(f.valores) ? f.valores.map(texto) : [];
    if (!nombre || !valores.length || valores.some((v) => !v)) fallas.push(`la fila ${i + 1} lleva "nombre" y "valores", y los valores van como texto, tal como se leen ("9,27 %").`);
    else filas.push({ nombre, valores });
  });
  // Cuántos valores lleva cada fila: uno por columna, sin contar la de los nombres.
  const ancho = tabla.columnas ? tabla.columnas.length - 1 : filas[0]?.valores.length;
  const desparejas = filas.filter((f) => f.valores.length !== ancho);
  if (desparejas.length) fallas.push(`cada fila tiene que llevar ${ancho} ${ancho === 1 ? "valor" : "valores"}, y "${desparejas[0].nombre}" lleva ${desparejas[0].valores.length}.`);
  tabla.filas = filas;

  if (cruda.destacada !== undefined) {
    const destacada = texto(cruda.destacada);
    if (!tabla.columnas || !tabla.columnas.slice(1).includes(destacada)) fallas.push('"destacada" es el título de una de las "columnas" (no el de la primera).');
    else tabla.destacada = destacada;
  }
  if (cruda.total !== undefined) {
    if (!TOTALES.includes(cruda.total)) fallas.push(`"total" es ${entreComillas(TOTALES)}: lo que va en negrita.`);
    else tabla.total = cruda.total;
  }
  if (cruda.pie !== undefined) {
    const pie = texto(cruda.pie);
    if (!pie) fallas.push('el "pie" está vacío.');
    else tabla.pie = pie;
  }
  return { tabla, fallas };
}

/**
 * Revisa la nota de un carga.json y la deja como se guarda.
 * @param cruda   lo que dice "nota" en la novedad
 * @param fecha   la de la novedad: `actualizada` no puede ser anterior
 * @param conveniosConCalculadora los ids de los convenios activos, para revisar
 *                `calcular`; sin la lista (null) no se revisa
 * @returns {{ nota: object, fallas: string[] }} `nota` trae lo que está bien
 *          escrito; con alguna falla, no se publica.
 */
export function revisarNota(cruda, { fecha = "", conveniosConCalculadora = null } = {}) {
  const fallas = [];
  if (!esObjeto(cruda)) return { nota: { cuerpo: [] }, fallas: ['"nota" tiene que ser un objeto, con "copete" y "cuerpo".'] };
  const sobran = claves(cruda).filter((k) => !CLAVES_DE_NOTA.includes(k));
  if (sobran.length) fallas.push(`la nota no lleva ${entreComillas(sobran)}: lleva ${CLAVES_DE_NOTA.join(", ")}.`);

  const nota = {};
  if (cruda.titulo !== undefined) {
    const titulo = texto(cruda.titulo);
    if (!titulo) fallas.push('el "titulo" de la nota está vacío.');
    else nota.titulo = titulo;
  }
  const copete = texto(cruda.copete);
  if (!copete) fallas.push('a la nota le falta el "copete".');
  else nota.copete = copete;

  nota.cuerpo = [];
  const bloques = Array.isArray(cruda.cuerpo) ? cruda.cuerpo : [];
  if (!bloques.length) fallas.push(`a la nota le falta el "cuerpo": la lista de sus bloques (${BLOQUES.join(", ")}).`);
  bloques.forEach((bloque, i) => {
    const donde = `el bloque ${i + 1} de la nota`;
    const suyas = esObjeto(bloque) ? claves(bloque) : [];
    if (suyas.length !== 1 || !BLOQUES.includes(suyas[0])) {
      fallas.push(`${donde} tiene que llevar una sola de estas claves: ${BLOQUES.join(", ")}.`);
      return;
    }
    const tipo = suyas[0];
    const valor = bloque[tipo];
    if (tipo === "tabla") {
      const revisada = revisarTabla(valor);
      if (revisada.fallas.length) revisada.fallas.forEach((f) => fallas.push(`${donde} (tabla): ${f}`));
      else nota.cuerpo.push({ tabla: revisada.tabla });
    } else if (tipo === "lista") {
      const items = Array.isArray(valor) ? valor.map(texto) : [];
      if (!items.length || items.some((t) => !t)) fallas.push(`${donde} (lista) es una lista de textos, y ninguno vacío.`);
      else nota.cuerpo.push({ lista: items });
    } else if (!texto(valor)) fallas.push(`${donde} (${tipo}) está vacío.`);
    else nota.cuerpo.push({ [tipo]: texto(valor) });
  });

  if (cruda.normativa !== undefined) {
    const normas = (Array.isArray(cruda.normativa) ? cruda.normativa : []).map((n) => {
      const norma = { texto: esObjeto(n) ? texto(n.texto) : "" };
      if (esObjeto(n) && n.url !== undefined) norma.url = texto(n.url);
      return norma;
    });
    if (!normas.length || normas.some((n) => !n.texto || (n.url !== undefined && !ES_DIRECCION.test(n.url)))) {
      fallas.push('"normativa" es una lista de normas: cada una con su "texto" y, si se puede leer en internet, la "url" completa (https://…).');
    } else nota.normativa = normas;
  }

  if (cruda.calcular !== undefined) {
    const titulo = esObjeto(cruda.calcular) ? texto(cruda.calcular.titulo) : "";
    const convenios = esObjeto(cruda.calcular) && Array.isArray(cruda.calcular.convenios) ? cruda.calcular.convenios.map(texto) : [];
    const sinCalculadora = conveniosConCalculadora ? convenios.filter((id) => !conveniosConCalculadora.includes(id)) : [];
    if (!titulo || !convenios.length || convenios.some((id) => !ES_ID_DE_CONVENIO.test(id)) || new Set(convenios).size !== convenios.length) {
      fallas.push('"calcular" lleva el "titulo" del recuadro y los "convenios" a cuya calculadora lleva: sus ids, sin repetir.');
    } else if (sinCalculadora.length) {
      fallas.push(`"calcular" nombra ${sinCalculadora.join(", ")}, y ${sinCalculadora.length === 1 ? "ese convenio no tiene" : "esos convenios no tienen"} la calculadora publicada.`);
    } else nota.calcular = { titulo, convenios };
  }

  if (cruda.actualizada !== undefined) {
    const actualizada = texto(cruda.actualizada);
    if (!esFechaValida(actualizada)) fallas.push('"actualizada" es una fecha con la forma AAAA-MM-DD.');
    else if (esFechaValida(fecha) && actualizada < fecha) fallas.push('"actualizada" no puede ser anterior a la fecha de la novedad.');
    else nota.actualizada = actualizada;
  }

  return { nota, fallas };
}

/** ¿El documento de una novedad trae una nota que se pueda leer? Alcanza con el copete: es lo que pide el mapa del sitio. */
export const tieneNota = (novedad) => Boolean(novedad && esIdDeNota(novedad.id) && esObjeto(novedad.nota) && texto(novedad.nota.copete));

/**
 * La nota de una novedad, lista para la página: null si la novedad no tiene
 * nota o es un borrador. Lo que esté mal escrito en la base no se muestra (un
 * bloque de una clase que esta versión no conoce, por ejemplo) y el resto de
 * la nota sale igual.
 * @param novedad el documento de `novedades`, con su `id`
 */
export function notaDeNovedad(novedad) {
  if (!novedad || novedad.published === false || novedad.published === 0 || !tieneNota(novedad)) return null;
  const fecha = esFechaValida(novedad.date) ? novedad.date : "";
  const { nota } = revisarNota(novedad.nota, { fecha });
  const titulo = nota.titulo || texto(novedad.title);
  if (!nota.copete || !nota.cuerpo.length || !titulo || !fecha) return null;
  return {
    id: novedad.id,
    titulo,
    copete: nota.copete,
    cuerpo: nota.cuerpo,
    normativa: nota.normativa || [],
    calcular: nota.calcular || null,
    fecha,
    actualizada: nota.actualizada && nota.actualizada > fecha ? nota.actualizada : null,
    convenioId: novedad.convenioId || null,
  };
}
