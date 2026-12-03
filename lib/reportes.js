// lib/reportes.js
// Los reportes de "Reportar error / sugerencia" (components/ReportModal.jsx) y
// la lista de /admin donde se leen junto con los comentarios de las
// calificaciones (components/admin/MensajesTab.jsx).
//
// DÓNDE LLEGAN (3/12/2026): a Firestore, como las calificaciones, y el dueño
// los lee en /admin, en la pestaña Mensajes: "todo llega a /admin". Hasta ese
// día iban a Formspree, que los mandaba por mail a info@liquidar.ar. Era un
// programa externo más, y si fallaba, el reporte se perdía sin que quedara
// nada en el sitio.
//
// CÓMO SE GUARDA: igual que una calificación (lib/calificaciones.js). Va por la
// API REST, sin sesión y sin el SDK (la portada y la calculadora no lo
// descargan), con un id al azar y la hora que pone el servidor de Firestore.
// Las reglas (firestore.rules, reporteValido) dejan que cualquiera CREE un
// reporte con esta forma exacta. Nadie lo puede cambiar después, y sólo el
// administrador los lee y los borra. LOS LARGOS DE ABAJO SE REPITEN EN
// firestore.rules (un test controla que coincidan): si se cambia uno, se
// cambian los dos y se vuelven a pegar las reglas en la consola.
//
// QUÉ SE GUARDA: lo mismo que se mandaba a Formspree. Lo que escribe la persona
// (la descripción y, si quiere, su mail para que le contesten), la página sin
// los datos sensibles (lib/permalink.js) y el contexto con nombres legibles, el
// de "Datos que se envían". Lo que no tenga la forma esperada (un mail mal
// escrito, una página que no es una dirección web) no se manda: las reglas lo
// rechazarían y se perdería el reporte entero por un dato accesorio.
//
// LO QUE LAS REGLAS NO PUEDEN EVITAR: como con las calificaciones, que alguien
// con un programa cree reportes falsos, porque no hay sesión con la que
// limitarlo. El panel los borra.

import { nuevoIdDeCalificacion, ENTORNOS, SITIOS_DE_PRODUCCION, aFecha, esPrueba } from "@/lib/calificaciones";

export const COLECCION = "reportes";
/** Largos máximos de lo que se guarda. Iguales en firestore.rules. */
export const MAX_DESCRIPCION = 2000;
export const MAX_EMAIL = 254;
export const MAX_PAGINA = 2000;
export const MAX_CONTEXTO = 2000;
/** Cuánto se espera a Firestore antes de dar el envío por perdido. */
export const TOPE_ENVIO_MS = 15000;

const PROYECTO = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
const DOCUMENTOS = `projects/${PROYECTO}/databases/(default)/documents`;
const URL_COMMIT = `https://firestore.googleapis.com/v1/${DOCUMENTOS}:commit`;

/** Un mail con la forma mínima: algo, una arroba y algo, sin espacios. Las reglas no piden más que esto. */
const MAIL = /^[^@\s]+@[^@\s]+$/;
/** Una dirección web. */
const DIRECCION = /^https?:\/\/\S+$/;

/** Un id al azar para el reporte nuevo (20 caracteres, como los de Firestore). */
export const nuevoIdDeReporte = (azar) => nuevoIdDeCalificacion(azar);

/** Un texto como se guarda: con saltos \n, sin espacios en las puntas y cortado al máximo. Vacío = null. */
export function limpiarTexto(texto, max) {
  const t = String(texto ?? "").replace(/\r\n?/g, "\n").trim();
  return t ? t.slice(0, max) : null;
}

/**
 * Lo que se guarda de un reporte, ya validado. Sin descripción no hay reporte
 * (lanza); lo demás, si no tiene la forma esperada, no va. `entorno` sólo
 * puede ser "prueba" (lib/calificaciones.js, entornoDe).
 */
export function datosDelReporte({ descripcion, email, pagina, contexto, entorno } = {}) {
  const texto = limpiarTexto(descripcion, MAX_DESCRIPCION);
  if (!texto) throw new Error("Reporte sin descripción.");
  const datos = { descripcion: texto };
  const mail = String(email ?? "").trim();
  if (mail.length <= MAX_EMAIL && MAIL.test(mail)) datos.email = mail;
  const direccion = String(pagina ?? "").trim();
  if (DIRECCION.test(direccion)) datos.pagina = direccion.slice(0, MAX_PAGINA);
  const ctx = limpiarTexto(contexto, MAX_CONTEXTO);
  if (ctx) datos.contexto = ctx;
  if (ENTORNOS.includes(entorno)) datos.entorno = entorno;
  return datos;
}

/**
 * La escritura que crea el reporte. `currentDocument.exists: false` hace que
 * Firestore la rechace si el id ya existiera, y la hora (`creadoEl`) la pone
 * el servidor: las reglas exigen que sea la del pedido.
 */
export function escrituraDeReporte({ id, ...campos }) {
  if (!/^[A-Za-z0-9]{20}$/.test(String(id ?? ""))) throw new Error("Reporte sin id.");
  const fields = Object.fromEntries(Object.entries(datosDelReporte(campos)).map(([k, v]) => [k, { stringValue: v }]));
  return {
    writes: [
      {
        update: { name: `${DOCUMENTOS}/${COLECCION}/${id}`, fields },
        updateTransforms: [{ fieldPath: "creadoEl", setToServerValue: "REQUEST_TIME" }],
        currentDocument: { exists: false },
      },
    ],
  };
}

/**
 * Manda la escritura a Firestore. Si no se guardó, lanza un Error con
 * `status` (lo que respondió Firestore) o `sinRespuesta` (no hubo respuesta).
 * A la persona, el cartel le dice siempre lo mismo, en castellano.
 */
export async function enviarReporte(cuerpo, { fetchFn = fetch, topeMs = TOPE_ENVIO_MS } = {}) {
  let r;
  try {
    r = await fetchFn(URL_COMMIT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cuerpo),
      signal: typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(topeMs) : undefined,
    });
  } catch {
    const e = new Error("Firestore no respondió.");
    e.sinRespuesta = true;
    throw e;
  }
  if (!r.ok) {
    // El detalle queda en la consola, para quien lo esté revisando.
    let detalle = "";
    try {
      detalle = JSON.stringify(await r.json());
    } catch {
      /* sin cuerpo */
    }
    console.error(`[reportes] Firestore respondió ${r.status}: ${detalle}`);
    const e = new Error(`Firestore respondió ${r.status}.`);
    e.status = r.status;
    throw e;
  }
}

// --- Para el panel ---------------------------------------------------------

/**
 * Lo que escribe la gente, en una sola lista y lo más nuevo primero: los
 * reportes y las calificaciones que traen comentario (sin comentario, una
 * calificación son estrellas, y eso se mira en la pestaña Calificaciones).
 * Cada uno lleva `tipo` ("reporte" o "calificacion"), `fecha` y `texto`. La
 * fecha de una calificación es la de su último cambio: el comentario se
 * escribe después de las estrellas, hasta un día más tarde. Los de prueba (la
 * PC, una preview) quedan afuera salvo `incluirPruebas`.
 */
export function mensajesDeLaGente({ reportes = [], calificaciones = [], incluirPruebas = false } = {}) {
  const lista = [
    ...reportes.map((r) => ({ ...r, tipo: "reporte", fecha: aFecha(r.creadoEl), texto: String(r.descripcion ?? "") })),
    ...calificaciones
      .filter((c) => limpiarTexto(c.comentario, Infinity))
      .map((c) => ({ ...c, tipo: "calificacion", fecha: aFecha(c.actualizadoEl) || aFecha(c.creadoEl), texto: String(c.comentario) })),
  ];
  return lista
    .filter((m) => incluirPruebas || !esPrueba(m))
    .sort((a, b) => (b.fecha?.getTime() || 0) - (a.fecha?.getTime() || 0));
}

/**
 * ¿Llegó después de la última vez que se miró la lista? Sin esa fecha (la
 * primera vez en este navegador), todo es nuevo.
 */
export function esNuevo(mensaje, vistosHasta) {
  if (!vistosHasta) return true;
  return Boolean(mensaje?.fecha && mensaje.fecha > vistosHasta);
}

/** ¿La página del reporte es de liquidar.ar? Sólo esas se abren con un clic desde el panel: la dirección la escribe cualquiera. */
export function esPaginaDelSitio(direccion) {
  try {
    const u = new URL(String(direccion ?? ""));
    return u.protocol === "https:" && SITIOS_DE_PRODUCCION.includes(u.hostname);
  } catch {
    return false;
  }
}
