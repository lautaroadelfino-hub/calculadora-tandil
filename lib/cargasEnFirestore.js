// lib/cargasEnFirestore.js
// Con qué lee y con qué escribe la API de cargas (lib/apiDeCargas.js): la
// API REST de Firestore, como scripts/cargarMes.mjs.
//
// Lee sin sesión y sin caché (el plan se arma sobre lo que hay en la base en
// ese instante, no sobre la copia de un minuto del edge). Escribe con la
// sesión de la cuenta de cargas, una cuenta de Firebase Authentication aparte
// de la de admin: firestore.rules le deja escribir las escalas, los tres
// campos del convenio que toca una carga, las tablas de contribuciones y el
// respaldo de cada carga, y nada más.

import { leerDocumento, listarColeccion, camposARest, nombreDeDocumento, URL_COMMIT } from "./firestoreRest.js";

const SIN_CACHE = { revalidate: 0 };
const TOPE_MS = 10000;
const porId = (docs) => Object.fromEntries(docs.map((d) => [d.id, d]));

/** Lo que planDeCarga necesita de la base para este carga.json. */
export async function leerEstadoDeCarga(manifiesto) {
  const id = manifiesto && manifiesto.convenio;
  const [convenio, escalas, contribuciones] = await Promise.all([
    id ? leerDocumento(`convenios/${id}`, SIN_CACHE) : null,
    id ? listarColeccion(`convenios/${id}/escalas`, SIN_CACHE) : [],
    listarColeccion("parametros_contribuciones", SIN_CACHE),
  ]);
  return { convenio, escalasVivas: porId(escalas), contribucionesVivas: porId(contribuciones) };
}

/**
 * La función que escribe una carga con la cuenta de cargas, o null si faltan
 * sus datos. Todo va en un solo `commit`: si Firestore rechaza un documento,
 * no entra ninguno, tampoco el respaldo.
 */
export function escritorDeCargas({ apiKey, email, password } = {}) {
  if (!apiKey || !email || !password) return null;
  return async function escribir({ escritos, respaldo }) {
    const sesion = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(apiKey)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
      cache: "no-store",
      signal: AbortSignal.timeout(TOPE_MS),
    });
    if (!sesion.ok) {
      console.error(`[cargas] No se pudo iniciar sesión con la cuenta de cargas (HTTP ${sesion.status}).`);
      throw new Error("no se pudo iniciar sesión con la cuenta de cargas.");
    }
    const { idToken } = await sesion.json();

    const writes = [
      ...escritos.map((e) => ({
        update: { name: nombreDeDocumento(e.ruta), fields: camposARest(e.campos) },
        // Sin máscara el documento se reemplaza entero; con ella sólo cambian esos campos (el convenio).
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
  };
}
