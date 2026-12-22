// lib/novedades.js
// Lectura y escritura de novedades en Firestore (colección "novedades").
// Reemplaza a la vieja API /api/news (Cloudflare D1), que quedó inaccesible
// cuando la web pasó a next-on-pages.
//
// Documento: { date: "YYYY-MM-DD", title, detalle?: string|null, url|null, tag: "release"|"aviso",
//              published: boolean, convenioId?: string|null }
//
// `detalle` (desde el 27/11/2026): dos o tres líneas con lo que cambió, que se
// leen debajo del título. Es opcional; las novedades viejas no lo tienen.
//
// `convenioId` (desde el 10/10/2026): la novedad es de ese sindicato y se ve en
// /novedades/<convenio>. Sin el campo, es general: no es de un convenio solo
// (su chip dice SECCION_GENERAL, en lib/novedadesPublicadas.js). El tag "acuerdo"
// ya no se ofrece en el panel: los acuerdos tienen su propia colección, con el
// archivo (lib/acuerdos.js). Las novedades viejas con ese tag se siguen pintando.
//
// Desde el 21/12/2026, después de guardar, cambiar o borrar una novedad se le
// avisa al hub de Google que cambió el feed (lib/feedDeNovedades.js). El aviso
// no se espera y nunca falla: la novedad ya está guardada.

import {
  collection,
  getDocs,
  doc,
  setDoc,
  deleteDoc,
  addDoc,
} from "firebase/firestore";
import { db } from "./firebase";
import { avisarQueCambioElFeed } from "./feedDeNovedades.js";

/**
 * Trae novedades publicadas, ordenadas por fecha descendente.
 * Se filtra y ordena en el cliente para no requerir índices compuestos
 * (el volumen es chico: decenas de documentos).
 */
export async function getNovedades({ limit = 20, incluirNoPublicadas = false } = {}) {
  const snap = await getDocs(collection(db, "novedades"));
  const items = [];
  snap.forEach((d) => items.push({ id: d.id, ...d.data() }));

  const visibles = incluirNoPublicadas
    ? items
    : items.filter((n) => n.published !== false && n.published !== 0);

  visibles.sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
  return visibles.slice(0, limit);
}

/** Crea una novedad nueva (requiere sesión de admin por reglas de Firestore). */
export async function crearNovedad({ date, title, detalle = null, url = null, tag = "release", published = true, convenioId = null }) {
  if (!date || !title) throw new Error("Fecha y título son obligatorios.");
  const ref = await addDoc(collection(db, "novedades"), {
    date,
    title,
    detalle: String(detalle || "").trim() || null,
    url: url || null,
    tag,
    published: !!published,
    convenioId: convenioId || null,
  });
  void avisarQueCambioElFeed();
  return ref.id;
}

/** Escribe una novedad sin avisar: el historial avisa una sola vez, al final. */
async function escribirNovedad(id, data) {
  await setDoc(doc(db, "novedades", id), data, { merge: true });
}

/** Actualiza (o crea con ID fijo) una novedad. */
export async function guardarNovedad(id, data) {
  await escribirNovedad(id, data);
  void avisarQueCambioElFeed();
}

/** Elimina una novedad. */
export async function borrarNovedad(id) {
  await deleteDoc(doc(db, "novedades", id));
  void avisarQueCambioElFeed();
}

/**
 * Historial rescatado de la vieja base D1 de Cloudflare (2026-07-11).
 * Se usa una sola vez desde el panel admin ("Importar historial").
 */
export const HISTORIAL_D1 = [
  { id: "d1-14", date: "2025-11-16", title: "Nueva calculadora disponible costo total para empleador", url: null, tag: "release", published: true },
  { id: "d1-13", date: "2025-11-15", title: "Cargado acuerdo octubre 2025 a abril 2026 Hoteles y Gastronomía (UTGHRA–FEHGRA)", url: null, tag: "acuerdo", published: true },
  { id: "d1-12", date: "2025-11-12", title: "Nueva calculadora disponible Hoteles y Gastronomía (UTGHRA–FEHGRA)", url: null, tag: "release", published: true },
  { id: "d1-9",  date: "2025-11-03", title: "Cargado acuerdo octubre Empleados de Comercio", url: null, tag: "acuerdo", published: true },
];

/** Importa el historial D1 (idempotente: usa IDs fijos, se puede repetir sin duplicar). */
export async function importarHistorialD1() {
  for (const n of HISTORIAL_D1) {
    const { id, ...data } = n;
    await escribirNovedad(id, data);
  }
  void avisarQueCambioElFeed();
  return HISTORIAL_D1.length;
}
