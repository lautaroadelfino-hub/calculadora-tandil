// scripts/cargarMes.mjs
// Publica en Firestore las escalas de uno o varios meses (y, si se pide, la
// tabla de contribuciones) desde una carpeta con los CSV y un carga.json que
// dice qué va a dónde (el formato está en lib/cargaDeMes.js). Escribe lo
// mismo que el panel (/admin → Escalas paritarias → Guardar y publicar) con
// las mismas revisiones, pero sin tipear nada: el nombre del período, el de
// la suma sin incidencia y los importes salen de los archivos.
//
//   node scripts/cargarMes.mjs <carpeta> [--aplicar]
//
//   <carpeta>   docs/acuerdos/comercio-2026-10-27 (tiene que tener carga.json)
//
// Sin --aplicar sólo muestra qué haría: qué documentos crea, cuáles reemplaza
// y los avisos de la revisión (cuánto sube cada categoría, qué se borra). Con
// --aplicar pide la contraseña de la cuenta de administrador (la de /admin),
// sin mostrarla, y escribe todo en UNA sola operación: entra todo o no entra
// nada. La contraseña también se puede pasar en la variable de entorno
// ADMIN_PASSWORD, sólo para esa corrida. Las claves de Firebase salen de
// .env.local, como en restaurar.mjs.
//
// Hacé un respaldo antes (respaldar.bat). Para volver atrás está restaurar.mjs.
//
// POR LA API (desde el 14/12/2026), sin la contraseña de admin y desde
// cualquier máquina:
//
//   node scripts/cargarMes.mjs <carpeta> --por-api [--aplicar] [--huella=…] [--aceptar-borrados]
//
// Manda la carpeta a https://liquidar.ar/api/cargas (lib/apiDeCargas.js), que
// arma el mismo plan en el servidor. Sin --aplicar es un ensayo y devuelve la
// huella del plan; con --aplicar se publica ese plan, y sólo ése: con
// --huella=<la del ensayo> se rechaza si la carga o la base cambiaron desde
// entonces. La clave de cargas va en la variable CARGAS_CLAVE, sólo para esa
// corrida (nunca en .env.local ni en el repo); en una sesión de Claude en la
// nube la pone sola la red del entorno y no hace falta, pero hay que correr
// el script con NODE_USE_ENV_PROXY=1 adelante: sin eso Node no pasa por esa
// red, la clave no viaja y la API contesta que falta. CARGAS_API cambia la
// dirección (para probar contra `npm run dev`). No hace falta .env.local. El
// respaldo de lo que reemplaza lo deja la propia API, en `cargas/<id>`.

import { readFileSync, existsSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createInterface } from "node:readline/promises";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");

function cargarEnv() {
  const archivo = join(raiz, ".env.local");
  if (!existsSync(archivo)) return;
  if (typeof process.loadEnvFile === "function") { process.loadEnvFile(archivo); return; }
  for (const linea of readFileSync(archivo, "utf8").split(/\r?\n/)) {
    const m = linea.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
cargarEnv();

const argumentos = process.argv.slice(2);
const aplicar = argumentos.includes("--aplicar");
const porApi = argumentos.includes("--por-api");
const valorDe = (bandera) => (argumentos.find((a) => a.startsWith(`${bandera}=`)) || "").slice(bandera.length + 1);
const carpetaArg = argumentos.find((a) => !a.startsWith("--"));
if (!carpetaArg) {
  console.error("Uso: node scripts/cargarMes.mjs <carpeta-con-carga.json> [--aplicar]");
  process.exit(1);
}
const carpeta = resolve(raiz, carpetaArg);
const rutaManifiesto = join(carpeta, "carga.json");
if (!existsSync(rutaManifiesto)) {
  console.error(`No existe ${rutaManifiesto}. La carpeta tiene que tener un carga.json (ver lib/cargaDeMes.js).`);
  process.exit(1);
}

const PROYECTO = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
const API_KEY = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
const ADMIN = process.env.ADMIN_EMAIL || "admin@liquidar.ar";
if (porApi) {
  await cargarPorApi();
  process.exit(0);
}
if (!PROYECTO) {
  console.error("Falta NEXT_PUBLIC_FIREBASE_PROJECT_ID en .env.local (ver README).");
  process.exit(1);
}
if (aplicar && !API_KEY) {
  console.error("Falta NEXT_PUBLIC_FIREBASE_API_KEY en .env.local: sin ella no se puede iniciar sesión para escribir (ver README).");
  process.exit(1);
}

// Se importa después de cargar .env.local porque firestoreRest.js lee el
// proyecto al cargarse.
const { leerDocumento, listarColeccion, camposARest, nombreDeDocumento, URL_COMMIT } = await import("../lib/firestoreRest.js");
const { planDeCarga } = await import("../lib/cargaDeMes.js");

const { manifiesto, csv } = leerCarpeta();

const porPeriodo = (docs) => Object.fromEntries(docs.map((d) => [d.id, d]));
const convenio = manifiesto.convenio ? await leerDocumento(`convenios/${manifiesto.convenio}`) : null;
const escalasVivas = manifiesto.convenio ? porPeriodo(await listarColeccion(`convenios/${manifiesto.convenio}/escalas`)) : {};
const contribucionesVivas = porPeriodo(await listarColeccion("parametros_contribuciones"));

const plan = planDeCarga({ manifiesto, csv, convenio, escalasVivas, contribucionesVivas });

console.log(`${aplicar ? "Se va a escribir" : "Ensayo: se escribiría"} desde ${carpetaArg} en el proyecto ${PROYECTO}:`);
for (const e of plan.escritos) console.log(`  ${e.reemplaza ? "reemplaza" : "crea     "}  ${e.ruta}  —  ${e.titulo}`);
if (plan.avisos.length) {
  console.log("\nAvisos (lo mismo que mostraría el panel antes de publicar):");
  for (const a of plan.avisos) console.log(`  • ${a}`);
}
if (plan.errores.length) {
  console.error("\nNo se puede publicar:");
  for (const e of plan.errores) console.error(`  • ${e}`);
  process.exit(1);
}
if (!aplicar) {
  console.log("\nNada se escribió. Para hacerlo de verdad, agregá --aplicar al final.");
  process.exit(0);
}

/** Lo que pide el carga.json de la carpeta: su contenido y el texto de cada CSV. */
function leerCarpeta() {
  const manifiesto = JSON.parse(readFileSync(rutaManifiesto, "utf8"));
  const csv = {};
  for (const [, entrada] of Object.entries(manifiesto.escalas || {}).filter(([k]) => !k.startsWith("_"))) {
    const nombre = entrada && entrada.csv;
    if (!nombre) continue;
    const ruta = join(carpeta, nombre);
    if (!existsSync(ruta)) {
      console.error(`No existe ${ruta}, que pide el carga.json.`);
      process.exit(1);
    }
    csv[nombre] = readFileSync(ruta, "utf8");
  }
  return { manifiesto, csv };
}

/** La carga por la API del sitio: ensayo, y con --aplicar, publicar ese mismo plan. */
async function cargarPorApi() {
  const url = process.env.CARGAS_API || "https://liquidar.ar/api/cargas";
  // Sin CARGAS_CLAVE viaja un relleno: donde la clave la pone la red (una
  // sesión de Claude en la nube) se reemplaza en el camino; en cualquier otro
  // lado la API contesta que falta la clave.
  const clave = process.env.CARGAS_CLAVE || "la-clave-la-pone-la-red-del-entorno";
  const carga = leerCarpeta();

  const pedir = async (extra) => {
    let r;
    try {
      r = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${clave}` },
        body: JSON.stringify({ ...carga, ...extra }),
      });
    } catch (e) {
      console.error(`No se pudo llegar a ${url}: ${e?.cause?.message || e.message}`);
      process.exit(1);
    }
    const cuerpo = await r.json().catch(() => null);
    if (!cuerpo) {
      console.error(`${url} contestó ${r.status} sin un cuerpo que se entienda. ¿Está desplegada la API de cargas?`);
      process.exit(1);
    }
    return { status: r.status, cuerpo };
  };
  const mostrar = (cuerpo, verbo) => {
    for (const e of cuerpo.escritos || []) console.log(`  ${e.reemplaza ? "reemplaza" : "crea     "}  ${e.ruta}  —  ${e.titulo}`);
    if ((cuerpo.avisos || []).length) {
      console.log("\nAvisos (lo mismo que mostraría el panel antes de publicar):");
      for (const a of cuerpo.avisos) console.log(`  • ${a}`);
    }
    for (const b of cuerpo.borra || []) console.log(`\n  ${verbo} ${b.categorias.length} categoría(s) de ${b.periodo}: ${b.categorias.join(", ")}`);
  };
  const frenar = ({ status, cuerpo }) => {
    console.error(`\n${cuerpo.error || `La API contestó ${status}.`}`);
    for (const e of cuerpo.errores || []) console.error(`  • ${e}`);
    process.exit(1);
  };

  const ensayo = await pedir({});
  if (ensayo.status !== 200) {
    if (ensayo.cuerpo.avisos) mostrar(ensayo.cuerpo, "BORRARÍA");
    frenar(ensayo);
  }
  console.log(`${aplicar ? "Se va a escribir" : "Ensayo: se escribiría"} desde ${carpetaArg}, por ${url}:`);
  mostrar(ensayo.cuerpo, aplicar ? "BORRA" : "BORRARÍA");
  console.log(`\nHuella del plan: ${ensayo.cuerpo.huella}`);
  if (!aplicar) {
    console.log("\nNada se escribió. Para hacerlo de verdad, agregá --aplicar --huella=" + ensayo.cuerpo.huella);
    return;
  }

  const huellaRevisada = valorDe("--huella");
  if (huellaRevisada && huellaRevisada !== ensayo.cuerpo.huella) {
    console.error("\nEl plan de ahora no es el de la huella que pasaste: la carpeta o la base cambiaron. No se escribió nada. Revisá el plan de arriba.");
    process.exit(1);
  }
  if ((ensayo.cuerpo.borra || []).length && !argumentos.includes("--aceptar-borrados")) {
    console.error("\nEsta carga borra categorías. No se escribió nada. Si es lo que querés, agregá --aceptar-borrados.");
    process.exit(1);
  }
  const hecho = await pedir({ aplicar: true, huella: ensayo.cuerpo.huella, aceptar_borrados: argumentos.includes("--aceptar-borrados") });
  if (hecho.status !== 200) frenar(hecho);
  console.log(`\nListo: ${hecho.cuerpo.escritos.length} documento(s) escritos. Lo que había antes quedó en cargas/${hecho.cuerpo.carga}.`);
  console.log("El sitio puede tardar hasta un minuto en reflejarlo.");
  console.log("Después: node scripts/capturarFixtures.mjs " + (carga.manifiesto.convenio || "<convenio>") + " para que los tests vean los meses nuevos.");
}

async function pedirContrasena(pregunta) {
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  const escribir = rl._writeToOutput;
  // Mientras se tipea la contraseña no se muestra nada; el Enter sí.
  rl._writeToOutput = (s) => { if (s.includes("\n") || s.includes("\r")) escribir.call(rl, s); };
  process.stdout.write(pregunta);
  const r = await rl.question("");
  rl.close();
  return r;
}

const password = process.env.ADMIN_PASSWORD || (await pedirContrasena(`Contraseña de ${ADMIN} (no se muestra): `));
const login = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${API_KEY}`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ email: ADMIN, password, returnSecureToken: true }),
});
if (!login.ok) {
  const e = await login.json().catch(() => ({}));
  console.error(`No se pudo iniciar sesión como ${ADMIN}: ${e?.error?.message || login.status}`);
  process.exit(1);
}
const { idToken } = await login.json();

// Una sola escritura con todos los documentos, como el lote del panel: si
// Firestore rechaza uno, no entra ninguno. Sin updateMask el documento se
// reemplaza entero; con ella sólo cambian esos campos (el convenio).
const writes = plan.escritos.map((e) => ({
  update: { name: nombreDeDocumento(e.ruta), fields: camposARest(e.campos) },
  ...(e.mascara ? { updateMask: { fieldPaths: e.mascara } } : {}),
}));
const r = await fetch(URL_COMMIT, {
  method: "POST",
  headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
  body: JSON.stringify({ writes }),
});
if (!r.ok) {
  const e = await r.json().catch(() => ({}));
  console.error(`\nFirestore no aceptó la escritura (${r.status}): ${e?.error?.message || "sin detalle"}. No se escribió nada.`);
  process.exit(1);
}
console.log(`\nListo: ${writes.length} documento(s) escritos. El sitio puede tardar hasta un minuto en reflejarlo.`);
console.log("Después: node scripts/capturarFixtures.mjs " + (manifiesto.convenio || "<convenio>") + " para que los tests vean los meses nuevos.");
