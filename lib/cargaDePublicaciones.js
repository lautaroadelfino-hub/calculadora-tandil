// lib/cargaDePublicaciones.js
// El plan de lo que acompaña a una escala cuando se publica: la entrada de
// Acuerdos, con su archivo, y la novedad que lo anuncia. Lo pidió el dueño el
// 15/12/2026, después de cargar diciembre de Camioneros por la API y ver que
// el acuerdo y la novedad seguían siendo a mano ("mi objetivo a largo plazo
// es automatizar esto").
//
// Es la otra mitad de lib/cargaDeMes.js y funciona igual: no lee ni escribe
// nada. Recibe el carga.json, lo que hay en la base y los datos de cada
// archivo, y devuelve los documentos que se escribirían con la misma forma
// que les da el panel (lib/acuerdos.js y lib/novedades.js), los avisos y los
// errores. La usa la API de cargas (lib/apiDeCargas.js).
//
// En el carga.json (las claves que empiezan con "_" se ignoran):
//
//   {
//     "convenio": "camioneros-cct-40-89",
//     "acuerdos": {
//       "escala-salarial-diciembre-2026": {
//         "titulo": "Escala salarial diciembre 2026", "tipo": "escala",
//         "fecha": "2026-12-01", "vigencia": "diciembre 2026",
//         "archivo": "camioneros-escala-2026-12.pdf",
//         "fuente_url": "https://…"
//       }
//     },
//     "novedades": {
//       "camioneros-escala-2026-12": {
//         "fecha": "2026-12-15", "titulo": "…", "detalle": "…",
//         "acuerdo": "escala-salarial-diciembre-2026"
//       }
//     }
//   }
//
// La clave de un acuerdo es el último tramo de su página
// (/acuerdos/<convenio>/<clave>) y lo identifica: si el convenio ya tiene uno
// con ese tramo, lo haya cargado el panel o la API, se actualiza ése; si no,
// se crea. `tipo` es escala, acuerdo, homologacion u otro. `archivo` es el
// nombre de un archivo de la carpeta; hace falta el archivo o `fuente_url`.
// `publicado: false` lo deja como borrador.
//
// La clave de una novedad es el id de su documento: publicar dos veces la
// misma carpeta no la duplica. Lleva a donde diga `url`, o a la página del
// acuerdo de `acuerdo` (un tramo, de este convenio). Es del convenio del
// carga.json salvo que diga `"general": true`. `tag` es release (lo normal) o
// aviso. `publicada: false` la deja como borrador.
//
// Desde el 21/12/2026 una novedad puede traer su `nota`: el artículo completo,
// que se lee en /novedades/nota/<clave> (cómo se escribe, en lib/notas.js).
// El botón de la tarjeta lleva ahí, así que no va con `url` ni con `acuerdo`.
// La novedad se guarda entera cada vez: si tenía una nota y la carga no la
// trae, la nota se va (y el plan lo avisa). El plan dice en `notas` de qué
// novedades leyó la nota: la API de antes del 21/12/2026 pasaba el campo por
// alto, y scripts/cargarMes.mjs no aplica una carga con nota si no las nombra.
//
// Lo que ya está publicado tal cual no se vuelve a escribir: sale en
// `sinCambios`. Repetir una carga no cambia nada.
//
// Un archivo que un acuerdo publicado enlaza no se pisa nunca: Storage no
// guarda la versión anterior, y el respaldo de la carga no la tendría. Si el
// lugar que le tocaría al archivo nuevo está ocupado, va al lado, con el
// comienzo de su huella en el nombre, y el anterior queda donde estaba.

import {
  acuerdosPublicados,
  esFechaValida,
  ES_SLUG,
  FORMATOS_PERMITIDOS,
  nombreDeArchivo,
  slugDeAcuerdo,
  tipoDeArchivo,
  TIPOS_DE_ACUERDO,
  validarAcuerdo,
  validarArchivo,
} from "./acuerdosPublicados.js";
import { mismaNota, revisarNota, rutaDeNota } from "./notas.js";

const entradas = (obj) => Object.entries(obj || {}).filter(([k]) => !k.startsWith("_")).sort(([a], [b]) => a.localeCompare(b));
const texto = (v) => String(v == null ? "" : v).trim();
const estaPublicado = (doc) => doc.published !== false && doc.published !== 0;
const TAGS_DE_NOVEDAD = ["release", "aviso"];
const LARGO_MAXIMO_DE_CLAVE = 120;

/** ¿El carga.json trae acuerdos o novedades? */
export const tienePublicaciones = (manifiesto) => entradas(manifiesto?.acuerdos).length + entradas(manifiesto?.novedades).length > 0;

/** ¿Alguna novedad del carga.json trae su nota? Con una, el plan necesita saber qué convenios tienen la calculadora publicada. */
export const tieneNotas = (manifiesto) => entradas(manifiesto?.novedades).some(([, n]) => Boolean(n) && n.nota !== undefined);

/** Los archivos que nombran los acuerdos del carga.json. */
export const archivosPedidos = (manifiesto) => [...new Set(entradas(manifiesto?.acuerdos).map(([, a]) => texto(a && a.archivo)).filter(Boolean))];

/** El id del documento de un acuerdo que crea la API: se lee y no se repite. */
export const idDeAcuerdo = (convenioId, slug) => `${convenioId}--${slug}`;

// Con qué bytes empieza cada formato. Un "PDF" que empieza con otra cosa es,
// casi siempre, la página de error del sitio del que se bajó.
const COMIENZOS = {
  "application/pdf": [[0x25, 0x50, 0x44, 0x46, 0x2d]],
  "image/jpeg": [[0xff, 0xd8, 0xff]],
  "image/png": [[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]],
  "application/msword": [[0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]],
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [[0x50, 0x4b, 0x03, 0x04]],
};

/** ¿Los primeros bytes son los de ese formato? */
export function empiezaComo(inicio, tipo) {
  const bytes = Array.from(inicio || []);
  return (COMIENZOS[tipo] || []).some((firma) => firma.every((b, i) => bytes[i] === b));
}

const enKB = (bytes) => `${Math.max(1, Math.round(bytes / 1024)).toLocaleString("es-AR")} KB`;

/**
 * @param {object} p
 * @param {object} p.manifiesto   el carga.json ya leído.
 * @param {Object<string,{tamano:number, sha256:string, inicio:number[]}>} p.archivos  lo que se sabe de cada archivo que llegó, por nombre.
 * @param {object|null} p.convenio          el documento del convenio, o null si no existe.
 * @param {object[]} p.acuerdosVivos        los documentos de `acuerdos`, con su id.
 * @param {object[]} p.novedadesVivas       los documentos de `novedades`, con su id.
 * @param {object[]|null} p.conveniosVivos  los convenios, con `id` y `activo`: contra ellos se revisan las
 *                                          calculadoras a las que lleva una nota. Sin la lista no se revisan.
 * @returns {{ errores:string[], avisos:string[], sinCambios:string[], notas:string[],
 *   escritos:Array<{ruta:string, campos:object, mascara?:string[], reemplaza:boolean, titulo:string,
 *     sello?:string, sube?:{nombre:string, ruta:string, tipo:string, tamano:number, sha256:string}}> }}
 *   `notas` son las claves de las novedades de esta carga cuya nota entró en el plan (se escriba o ya esté).
 *   `sube` es el archivo que hay que dejar en Storage antes de escribir el documento; `sello`, el
 *   campo que lleva la hora de la escritura (`creadoEl` o `actualizadoEl`). Ni la hora ni la
 *   dirección de descarga están en `campos`: se conocen recién al aplicar.
 */
export function planDePublicaciones({ manifiesto, archivos = {}, convenio, acuerdosVivos = [], novedadesVivas = [], conveniosVivos = null }) {
  const errores = [];
  const avisos = [];
  const escritos = [];
  const sinCambios = [];
  const notas = [];

  const acuerdos = entradas(manifiesto?.acuerdos);
  const novedades = entradas(manifiesto?.novedades);
  const convenioId = texto(manifiesto?.convenio);
  const delConvenio = acuerdos.length || novedades.some(([, n]) => !(n && n.general === true));
  let convenioListo = true;
  if (delConvenio && !convenioId) { errores.push('El carga.json no dice el "convenio" de los acuerdos y las novedades.'); convenioListo = false; }
  else if (delConvenio && !convenio) { errores.push(`El convenio "${convenioId}" no existe en la base.`); convenioListo = false; }

  // Cómo quedaría la lista de acuerdos: es contra lo que se revisan los links de las novedades.
  const acuerdosDespues = acuerdosVivos.map((a) => ({ ...a }));
  // Los de esta carga que no se pueden publicar: su falta ya está dicha, no se repite en la novedad que los enlaza.
  const acuerdosConFallas = new Set();
  const conveniosConCalculadora = conveniosVivos ? conveniosVivos.filter((c) => c.activo !== false).map((c) => c.id) : null;

  for (const [slug, cruda] of convenioListo ? acuerdos : []) {
    const entrada = cruda || {};
    const prefijo = `Acuerdo ${slug}`;
    const fallas = [];
    if (!ES_SLUG.test(slug) || slug.length > LARGO_MAXIMO_DE_CLAVE) {
      errores.push(`${prefijo}: la clave es el último tramo de la dirección de su página: minúsculas, números y guiones, hasta ${LARGO_MAXIMO_DE_CLAVE} caracteres.`);
      continue;
    }

    const titulo = texto(entrada.titulo);
    const fecha = texto(entrada.fecha);
    const tipo = texto(entrada.tipo);
    const fuenteUrl = texto(entrada.fuente_url) || null;
    if (!TIPOS_DE_ACUERDO.some((t) => t.value === tipo)) fallas.push(`"tipo" tiene que ser ${TIPOS_DE_ACUERDO.map((t) => t.value).join(", ")}.`);

    const candidatos = acuerdosVivos.filter((a) => a.convenioId === convenioId && slugDeAcuerdo(a) === slug);
    if (candidatos.length > 1) fallas.push(`hay ${candidatos.length} acuerdos de este convenio con ese tramo en la dirección (${candidatos.map((a) => a.id).join(", ")}). Hay que dejar uno solo desde el panel.`);
    const existente = candidatos[0] || null;

    let archivo = null;
    const nombre = texto(entrada.archivo);
    if (nombre) {
      const recibido = archivos[nombre];
      const tipoMime = tipoDeArchivo({ name: nombre });
      if (!recibido) fallas.push(`falta el archivo "${nombre}".`);
      else {
        const problema = validarArchivo({ name: nombre, size: recibido.tamano });
        if (problema) fallas.push(`"${nombre}": ${problema}`);
        else if (!(recibido.tamano > 0)) fallas.push(`"${nombre}" está vacío.`);
        else if (!empiezaComo(recibido.inicio, tipoMime)) fallas.push(`"${nombre}" no es un ${FORMATOS_PERMITIDOS[tipoMime].toUpperCase()}: empieza como otra cosa. Si se bajó de una página, puede ser el aviso de error de esa página.`);
        else if (esFechaValida(fecha) && titulo) {
          // Donde lo dejaría el panel; si ahí ya hay un archivo publicado, al lado.
          const lugar = nombreDeArchivo(convenioId, fecha, titulo, FORMATOS_PERMITIDOS[tipoMime]);
          const ocupado = acuerdosVivos.some((a) => a.archivoRuta === lugar);
          const ruta = ocupado ? lugar.replace(/(\.[a-z0-9]+)$/, `-${recibido.sha256.slice(0, 8)}$1`) : lugar;
          archivo = { nombre, tipo: tipoMime, ruta, tamano: recibido.tamano, sha256: recibido.sha256 };
        }
      }
    }
    // Las mismas faltas que marca el panel. Con el archivo nombrado, lo que haya que decir de él ya se dijo arriba.
    fallas.push(...validarAcuerdo({ convenioId, fecha, titulo, fuenteUrl, archivo: archivo || nombre || null, archivoUrl: existente && existente.archivoUrl }));
    if (fallas.length) { fallas.forEach((f) => errores.push(`${prefijo}: ${f}`)); acuerdosConFallas.add(slug); continue; }

    const datos = { convenioId, fecha, titulo, tipo, vigencia: texto(entrada.vigencia) || null, fuenteUrl, published: entrada.publicado !== false };
    const delArchivo = archivo ? { archivoNombre: archivo.nombre, archivoTipo: archivo.tipo, archivoRuta: archivo.ruta, archivoSha256: archivo.sha256 } : {};
    const rotulo = `acuerdo "${titulo}" (${tipo}, ${fecha}${datos.published ? "" : ", borrador"})`;

    if (!existente) {
      const id = idDeAcuerdo(convenioId, slug);
      escritos.push({
        ruta: `acuerdos/${id}`,
        // Los campos de crearAcuerdo (lib/acuerdos.js), más la huella del archivo.
        campos: { ...datos, archivoUrl: null, archivoNombre: null, archivoTipo: null, archivoRuta: null, ...delArchivo, slug },
        reemplaza: false,
        titulo: `${rotulo}${archivo ? `, con ${archivo.nombre} (${enKB(archivo.tamano)})` : ", sin archivo"}`,
        sello: "creadoEl",
        ...(archivo ? { sube: archivo } : {}),
      });
      acuerdosDespues.push({ id, ...datos, slug });
      continue;
    }

    const cambia = Object.keys(datos).filter((c) => (c === "published" ? estaPublicado(existente) : existente[c] ?? null) !== datos[c]);
    // El mismo contenido que ya tiene: se queda donde está, aunque hoy le tocara otro nombre.
    const mismoArchivo = !archivo || (Boolean(existente.archivoUrl) && existente.archivoSha256 === archivo.sha256);
    Object.assign(acuerdosDespues.find((a) => a.id === existente.id), datos, { slug });
    if (!cambia.length && mismoArchivo) { sinCambios.push(rotulo); continue; }

    if (!mismoArchivo && existente.archivoRuta) {
      avisos.push(`${prefijo}: cambia el archivo. El nuevo va a ${archivo.ruta}; el anterior (${existente.archivoRuta}) queda en Storage sin que nadie lo enlace. La API no borra ni pisa: se borra desde la consola.`);
    }
    // El tramo queda escrito aunque el acuerdo fuera anterior al campo: si después cambia el título, la dirección no se mueve.
    const campos = { ...datos, ...(mismoArchivo ? {} : delArchivo), slug };
    escritos.push({
      ruta: `acuerdos/${existente.id}`,
      campos,
      mascara: Object.keys(campos),
      reemplaza: true,
      titulo: `${rotulo}: cambia ${[...cambia, ...(mismoArchivo ? [] : [`el archivo, ${archivo.nombre} (${enKB(archivo.tamano)})`])].join(", ")}`,
      sello: "actualizadoEl",
      ...(mismoArchivo ? {} : { sube: archivo }),
    });
  }

  const pedidos = new Set(archivosPedidos(manifiesto));
  for (const nombre of Object.keys(archivos).sort()) {
    if (!pedidos.has(nombre)) errores.push(`Llegó el archivo "${nombre}" y ningún acuerdo del carga.json lo nombra.`);
  }

  for (const [id, cruda] of novedades) {
    const entrada = cruda || {};
    const prefijo = `Novedad ${id}`;
    const general = entrada.general === true;
    if (!general && !convenioListo) continue;
    if (!ES_SLUG.test(id) || id.length < 3 || id.length > LARGO_MAXIMO_DE_CLAVE) {
      errores.push(`${prefijo}: la clave es el id del documento: minúsculas, números y guiones, de 3 a ${LARGO_MAXIMO_DE_CLAVE} caracteres.`);
      continue;
    }

    const fallas = [];
    const date = texto(entrada.fecha);
    const title = texto(entrada.titulo);
    const tag = entrada.tag === undefined ? "release" : texto(entrada.tag);
    if (!esFechaValida(date)) fallas.push("la fecha tiene que tener la forma AAAA-MM-DD.");
    if (!title) fallas.push("falta el título.");
    if (!TAGS_DE_NOVEDAD.includes(tag)) fallas.push(`"tag" tiene que ser ${TAGS_DE_NOVEDAD.join(" o ")}.`);

    let url = texto(entrada.url) || null;
    const alAcuerdo = texto(entrada.acuerdo);
    const conNota = entrada.nota !== undefined;
    let nota = null;
    if (conNota) {
      const revisada = revisarNota(entrada.nota, { fecha: date, conveniosConCalculadora });
      fallas.push(...revisada.fallas);
      nota = revisada.nota;
    }
    if (conNota && (url || alAcuerdo)) fallas.push(`lleva "nota" y además "${url ? "url" : "acuerdo"}": con nota, el botón lleva a la nota.`);
    else if (conNota) url = rutaDeNota(id);
    else if (alAcuerdo && url) fallas.push('lleva "url" y "acuerdo": va uno solo.');
    else if (alAcuerdo && !convenioId) fallas.push('"acuerdo" es el tramo de un acuerdo del convenio, y el carga.json no dice el convenio.');
    else if (alAcuerdo) url = `/acuerdos/${convenioId}/${alAcuerdo}`;
    if (url && !/^https?:\/\/\S+$/i.test(url) && !/^\/(?!\/)\S*$/.test(url)) fallas.push(`el link "${url}" tiene que empezar con / (una página del sitio) o con http:// o https://.`);
    // Un botón que lleva a una página que no existe es peor que no tener botón.
    const pagina = /^\/acuerdos\/([^/?#]+)\/([^/?#]+)\/?$/.exec(url || "");
    const esDeEstaCarga = pagina && pagina[1] === convenioId && acuerdosConFallas.has(pagina[2]);
    if (pagina && !esDeEstaCarga && !acuerdosPublicados(acuerdosDespues, { convenioId: pagina[1] }).some((a) => a.slug === pagina[2])) {
      fallas.push(`lleva a ${url}, y ese acuerdo no está publicado ni viene en esta carga.`);
    }
    if (fallas.length) { fallas.forEach((f) => errores.push(`${prefijo}: ${f}`)); continue; }

    // Los campos de crearNovedad (lib/novedades.js) y, si la trae, la nota.
    const campos = { date, title, detalle: texto(entrada.detalle) || null, url, tag, published: entrada.publicada !== false, convenioId: general ? null : convenioId, ...(nota ? { nota } : {}) };
    const rotulo = `novedad "${title}" (${date}${general ? ", general" : ""}${nota ? ", con nota" : ""}${campos.published ? "" : ", borrador"})`;
    if (nota) notas.push(id);
    const existente = novedadesVivas.find((n) => n.id === id) || null;
    const teniaNota = Boolean(existente && existente.nota);
    const repetida = novedadesVivas.find((n) => n.id !== id && texto(n.title) === title && (n.convenioId || null) === campos.convenioId);
    if (repetida) avisos.push(`${prefijo}: ya hay otra novedad con ese título (${repetida.id}, del ${repetida.date}). Quedarían las dos.`);

    const igual = (c) => (c === "nota" ? mismaNota(existente.nota, nota) : (c === "published" ? estaPublicado(existente) : existente[c] ?? null) === campos[c]);
    if (existente && teniaNota === Boolean(nota) && Object.keys(campos).every(igual)) {
      sinCambios.push(rotulo);
      continue;
    }
    // La novedad se reemplaza entera: lo que la carga no trae, se va.
    if (teniaNota && !nota) avisos.push(`${prefijo}: hoy tiene una nota y esta carga no la trae. La página ${rutaDeNota(id)} dejaría de existir.`);
    escritos.push({ ruta: `novedades/${id}`, campos, reemplaza: Boolean(existente), titulo: rotulo });
  }

  return { errores, avisos, escritos: errores.length ? [] : escritos, sinCambios: errores.length ? [] : sinCambios, notas: errores.length ? [] : notas };
}
