// lib/visitasEnFirestore.js
// Con qué escribe el contador de visitas (lib/visitas.js): la API REST de
// Firestore, con la sesión de la cuenta de cargas (lib/cargasEnFirestore.js).
//
// POR QUÉ CON ESA CUENTA Y NO SIN SESIÓN, como las calificaciones: una visita
// cambia el total del día. Para que cualquier navegador pudiera sumar, las
// reglas tendrían que dejarlo escribir en ese total, y cualquiera podría poner
// el número que quisiera. Así escribe sólo el servidor.

import { URL_COMMIT, nombreDeDocumento } from "./firestoreRest.js";
import { iniciarSesion } from "./cargasEnFirestore.js";
import { COLECCION } from "./visitas.js";

const TOPE_MS = 5000;
/** Cuánto se usa una sesión. La de Firebase dura una hora. */
const DURACION_MS = 50 * 60 * 1000;

// La sesión queda para los pedidos que siguen: sin esto, cada visita iniciaría
// una. Se guarda ya abierta y no la promesa, porque en Cloudflare un pedido no
// puede esperar lo que empezó otro.
let sesion = null;

async function fichaDe(datos) {
  if (!sesion || Date.now() > sesion.hasta) {
    const { idToken } = await iniciarSesion(datos);
    sesion = { idToken, hasta: Date.now() + DURACION_MS };
  }
  return sesion.idToken;
}

/** Una ruta adentro del documento, como la escribe Firestore: un id con guiones va entre acentos graves. */
const campo = (ruta) => ruta.map((parte) => (/^[a-z]+$/.test(parte) ? parte : `\`${parte}\``)).join(".");

/**
 * La escritura que suma uno en cada campo de `sumas` (lib/visitas.js,
 * sumasDeVisita). Suma Firestore, y no quien escribe: dos visitas a la vez
 * cuentan las dos. El documento del día y los campos que falten los crea.
 */
export const escrituraDeVisita = (dia, sumas) => ({
  writes: [
    {
      update: { name: nombreDeDocumento(`${COLECCION}/${dia}`), fields: { dia: { stringValue: dia } } },
      updateMask: { fieldPaths: ["dia"] },
      updateTransforms: sumas.map((ruta) => ({ fieldPath: campo(ruta), increment: { integerValue: "1" } })),
    },
  ],
});

/** Con qué sumar una visita: `(dia, sumas) => Promise`. null si faltan los datos de la cuenta. */
export function sumadorDeVisitas({ apiKey, email, password } = {}) {
  if (!apiKey || !email || !password) return null;
  return async (dia, sumas) => {
    const mandar = async () =>
      fetch(URL_COMMIT, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${await fichaDe({ apiKey, email, password })}` },
        body: JSON.stringify(escrituraDeVisita(dia, sumas)),
        cache: "no-store",
        signal: AbortSignal.timeout(TOPE_MS),
      });
    let r = await mandar();
    if (r.status === 401) {
      // La sesión guardada dejó de valer antes de tiempo (por ejemplo, se cambió la contraseña de la cuenta).
      sesion = null;
      r = await mandar();
    }
    if (!r.ok) {
      const detalle = await r.json().catch(() => ({}));
      throw new Error(`Firestore no aceptó la suma (HTTP ${r.status}): ${detalle?.error?.message || "sin detalle"}`);
    }
  };
}
