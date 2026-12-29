// lib/cargasEnFirestore.js
// Con qué lee y con qué escribe la API de cargas (lib/apiDeCargas.js): la
// API REST de Firestore, como scripts/cargarMes.mjs, y la de Storage para el
// archivo de un acuerdo.
//
// Lee sin sesión y sin caché (el plan se arma sobre lo que hay en la base en
// ese instante, no sobre la copia de un minuto del edge). Escribe con la
// sesión de la cuenta de cargas, una cuenta de Firebase Authentication aparte
// de la de admin: firestore.rules le deja escribir las escalas, los cuatro
// campos del convenio que toca una carga (los tres de publicar una escala y
// sus reglas), las tablas de contribuciones, los acuerdos, las novedades y el
// respaldo de cada carga, y storage.rules, subir el archivo de un acuerdo. No
// puede borrar nada. Con ella suma también el contador de visitas
// (lib/visitasEnFirestore.js).

import { leerDocumento, listarColeccion, camposARest, nombreDeDocumento, URL_COMMIT } from "./firestoreRest.js";
import { tieneNotas, tienePublicaciones } from "./cargaDePublicaciones.js";

const SIN_CACHE = { revalidate: 0 };
const TOPE_MS = 10000;
// Un PDF de 10 MB tarda más que un documento.
const TOPE_DE_SUBIDA_MS = 30000;
const porId = (docs) => Object.fromEntries(docs.map((d) => [d.id, d]));

/**
 * Lo que los dos planes necesitan de la base para este carga.json. Los
 * acuerdos y las novedades, sólo si los trae. Y si una novedad trae su nota,
 * qué convenios tienen la calculadora publicada: la nota puede llevar a
 * varias (lib/notas.js). Sin notas, `conveniosVivos` es null.
 */
export async function leerEstadoDeCarga(manifiesto) {
  const id = manifiesto && manifiesto.convenio;
  const conPublicaciones = tienePublicaciones(manifiesto);
  const [convenio, escalas, contribuciones, acuerdosVivos, novedadesVivas, conveniosVivos] = await Promise.all([
    id ? leerDocumento(`convenios/${id}`, SIN_CACHE) : null,
    id ? listarColeccion(`convenios/${id}/escalas`, SIN_CACHE) : [],
    listarColeccion("parametros_contribuciones", SIN_CACHE),
    conPublicaciones ? listarColeccion("acuerdos", SIN_CACHE) : [],
    conPublicaciones ? listarColeccion("novedades", SIN_CACHE) : [],
    tieneNotas(manifiesto) ? listarColeccion("convenios", { campos: ["activo"], ...SIN_CACHE }) : null,
  ]);
  return { convenio, escalasVivas: porId(escalas), contribucionesVivas: porId(contribuciones), acuerdosVivos, novedadesVivas, conveniosVivos };
}

/** La dirección de descarga de un archivo de Storage, como la arma el SDK (getDownloadURL). */
export const urlDeDescarga = (bucket, ruta, token) =>
  `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/${encodeURIComponent(ruta)}?alt=media${token ? `&token=${token}` : ""}`;

/** Inicia sesión con la cuenta de cargas. La usa también el contador de visitas (lib/visitasEnFirestore.js). */
export async function iniciarSesion({ apiKey, email, password }) {
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(apiKey)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
    cache: "no-store",
    signal: AbortSignal.timeout(TOPE_MS),
  });
  if (!r.ok) {
    console.error(`[cargas] No se pudo iniciar sesión con la cuenta de cargas (HTTP ${r.status}).`);
    throw new Error("no se pudo iniciar sesión con la cuenta de cargas.");
  }
  const { idToken, localId } = await r.json();
  return { idToken, uid: localId };
}

/**
 * La cuenta de cargas: con qué comprobar que anda, subir un archivo y
 * escribir una carga. null si faltan sus datos. La sesión se inicia una sola
 * vez por pedido, la primera vez que hace falta.
 */
export function cuentaDeCargas({ apiKey, email, password, bucket } = {}) {
  if (!apiKey || !email || !password) return null;

  let abierta = null;
  const sesion = () => (abierta ||= iniciarSesion({ apiKey, email, password }));

  /** Quién es la cuenta: su UID es el que va en firestore.rules y storage.rules. */
  async function comprobar() {
    const { uid } = await sesion();
    return { uid };
  }

  /**
   * Deja un archivo en Storage, en `ruta` (si ya había uno, lo pisa), y
   * devuelve su dirección de descarga: la misma que guarda el panel.
   */
  async function subir({ ruta, tipo, bytes }) {
    const { idToken } = await sesion();
    const r = await fetch(`https://firebasestorage.googleapis.com/v0/b/${bucket}/o?uploadType=media&name=${encodeURIComponent(ruta)}`, {
      method: "POST",
      headers: { "Content-Type": tipo, Authorization: `Firebase ${idToken}` },
      body: bytes,
      cache: "no-store",
      signal: AbortSignal.timeout(TOPE_DE_SUBIDA_MS),
    });
    if (!r.ok) {
      const detalle = await r.json().catch(() => ({}));
      console.error(`[cargas] Storage no aceptó ${ruta} (HTTP ${r.status}): ${detalle?.error?.message || "sin detalle"}`);
      throw new Error(`Storage no aceptó el archivo (HTTP ${r.status}).`);
    }
    const subido = await r.json();
    return { url: urlDeDescarga(bucket, ruta, String(subido.downloadTokens || "").split(",")[0]) };
  }

  /** Todo va en un solo `commit`: si Firestore rechaza un documento, no entra ninguno, tampoco el respaldo. */
  async function escribir({ escritos, respaldo }) {
    const { idToken } = await sesion();
    const writes = [
      ...escritos.map((e) => ({
        update: { name: nombreDeDocumento(e.ruta), fields: camposARest(e.campos) },
        // Sin máscara el documento se reemplaza entero; con ella sólo cambian esos campos (el convenio, un acuerdo que ya estaba).
        ...(e.mascara ? { updateMask: { fieldPaths: e.mascara } } : {}),
      })),
      // El respaldo es un documento nuevo: si ya existiera uno con ese id, no se pisa.
      { update: { name: nombreDeDocumento(respaldo.ruta), fields: camposARest(respaldo.campos) }, currentDocument: { exists: false } },
    ];
    const r = await fetch(URL_COMMIT, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
      body: JSON.stringify({ writes }),
      cache: "no-store",
      signal: AbortSignal.timeout(TOPE_MS),
    });
    if (!r.ok) {
      const detalle = await r.json().catch(() => ({}));
      console.error(`[cargas] Firestore no aceptó la carga (HTTP ${r.status}): ${detalle?.error?.message || "sin detalle"}`);
      throw new Error(`Firestore no aceptó la carga (HTTP ${r.status}).`);
    }
  }

  return { comprobar, escribir, subir: bucket ? subir : null };
}
