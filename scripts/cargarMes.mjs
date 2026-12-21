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
//
// Las reglas de un convenio (desde el 18/12/2026): si el carga.json dice
// "reglas": "convenio.json", se publican las reglas de esa copia del convenio,
// que tiene que estar en la carpeta (el formato y las revisiones están en
// lib/cargaDeReglas.js). Es la copia que descarga /admin → Convenios.
//
// Por la API se publican también los acuerdos y las novedades del carga.json
// (el formato está en lib/cargaDePublicaciones.js), con el archivo de cada
// acuerdo, que se lee de la carpeta. Sin --por-api no se publican: este
// script, con la contraseña de admin, sólo escribe escalas y contribuciones.
// Una novedad puede traer su nota (desde el 21/12/2026; el formato está en
// lib/notas.js). Si el sitio al que se manda no publica notas todavía, el
// script lo dice y no sigue.
//
//   node scripts/cargarMes.mjs --por-api --comprobar
//
// No carga nada: dice si la clave y la cuenta de cargas andan, y el UID de la
// cuenta (el que va en firestore.rules y storage.rules).

import { readFileSync, existsSync } from "node:fs";
import { join, dirname, resolve, basename } from "node:path";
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
if (porApi && argumentos.includes("--comprobar")) {
  await comprobarLaApi();
  process.exit(0);
}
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

const { manifiesto, csv, json } = leerCarpeta();
const conEntradas = (obj) => Object.keys(obj || {}).some((k) => !k.startsWith("_"));
if (conEntradas(manifiesto.acuerdos) || conEntradas(manifiesto.novedades)) {
  console.log("Los acuerdos y las novedades de este carga.json no se publican así: van por la API (agregá --por-api).\n");
}

const porPeriodo = (docs) => Object.fromEntries(docs.map((d) => [d.id, d]));
const convenio = manifiesto.convenio ? await leerDocumento(`convenios/${manifiesto.convenio}`) : null;
const escalasVivas = manifiesto.convenio ? porPeriodo(await listarColeccion(`convenios/${manifiesto.convenio}/escalas`)) : {};
const contribucionesVivas = porPeriodo(await listarColeccion("parametros_contribuciones"));

const plan = planDeCarga({ manifiesto, csv, json, convenio, escalasVivas, contribucionesVivas });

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

/** Lo que pide el carga.json de la carpeta: su contenido, el texto de cada CSV, el de la copia del convenio y el archivo de cada acuerdo. */
function leerCarpeta() {
  const manifiesto = JSON.parse(readFileSync(rutaManifiesto, "utf8"));
  const sinNotas = (obj) => Object.entries(obj || {}).filter(([k]) => !k.startsWith("_")).map(([, entrada]) => entrada || {});
  const leer = (nombre, codificacion) => {
    // Los archivos de una carga están en su carpeta, no en otra.
    const ruta = join(carpeta, nombre);
    if (basename(nombre) !== nombre || !existsSync(ruta)) {
      console.error(`No existe ${ruta}, que pide el carga.json.`);
      process.exit(1);
    }
    return readFileSync(ruta, codificacion);
  };
  const csv = {};
  for (const { csv: nombre } of sinNotas(manifiesto.escalas)) if (nombre) csv[nombre] = leer(nombre, "utf8");
  const json = {};
  if (typeof manifiesto.reglas === "string" && manifiesto.reglas) json[manifiesto.reglas] = leer(manifiesto.reglas, "utf8");
  const archivos = {};
  for (const { archivo: nombre } of sinNotas(manifiesto.acuerdos)) if (nombre) archivos[nombre] = leer(nombre);
  return { manifiesto, csv, json, archivos };
}

/** Un pedido a la API de cargas: JSON o, si lleva archivos, un formulario con el JSON y los archivos. */
async function pedirALaApi(pedido, archivos = {}) {
  const url = process.env.CARGAS_API || "https://liquidar.ar/api/cargas";
  // Sin CARGAS_CLAVE viaja un relleno: donde la clave la pone la red (una
  // sesión de Claude en la nube) se reemplaza en el camino; en cualquier otro
  // lado la API contesta que falta la clave.
  const clave = process.env.CARGAS_CLAVE || "la-clave-la-pone-la-red-del-entorno";
  const cabeceras = { Authorization: `Bearer ${clave}` };
  let cuerpo = JSON.stringify(pedido);
  if (Object.keys(archivos).length) {
    const formulario = new FormData();
    formulario.set("carga", cuerpo);
    for (const [nombre, contenido] of Object.entries(archivos)) formulario.append("archivo", new Blob([contenido]), nombre);
    cuerpo = formulario;
  } else cabeceras["Content-Type"] = "application/json";

  let r;
  try {
    r = await fetch(url, { method: "POST", headers: cabeceras, body: cuerpo });
  } catch (e) {
    console.error(`No se pudo llegar a ${url}: ${e?.cause?.message || e.message}`);
    process.exit(1);
  }
  const texto = await r.text().catch(() => "");
  let respuesta = null;
  try { respuesta = JSON.parse(texto); } catch { /* no es JSON: abajo se muestra como llegó */ }
  if (!respuesta || typeof respuesta !== "object") {
    console.error(`${url} contestó ${r.status} sin un cuerpo que se entienda. ¿Está desplegada la API de cargas?`);
    // La API contesta siempre JSON: esto lo armó alguien del camino (Cloudflare, un proxy). Se muestra para saber quién.
    const rayo = r.headers.get("cf-ray");
    console.error(`Lo que llegó${rayo ? ` (cf-ray ${rayo})` : ""}: ${texto.replace(/\s+/g, " ").trim().slice(0, 300) || "nada"}`);
    if (pedido.aplicar) {
      console.error("No se sabe si la carga llegó a escribirse. Corré el ensayo de nuevo, sin --aplicar: si el plan y la huella son los mismos, no se escribió nada y se puede volver a aplicar; si dice que ya está publicado, se escribió.");
    }
    process.exit(1);
  }
  return { status: r.status, cuerpo: respuesta, url };
}

/** --comprobar: la clave y la cuenta de cargas, sin cargar nada. */
async function comprobarLaApi() {
  const { status, cuerpo, url } = await pedirALaApi({ comprobar: true });
  if (status !== 200) {
    console.error(cuerpo.error || `${url} contestó ${status}.`);
    process.exit(1);
  }
  console.log(`${url} anda: la clave es la correcta y la cuenta de cargas inicia sesión.`);
  console.log(`UID de la cuenta de cargas: ${cuerpo.cuenta.uid}`);
  console.log(cuerpo.archivos ? "Puede subir archivos de acuerdos." : "No puede subir archivos: al sitio le falta NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET.");
}

/** La carga por la API del sitio: ensayo, y con --aplicar, publicar ese mismo plan. */
async function cargarPorApi() {
  const { archivos, ...carga } = leerCarpeta();
  const pedir = (extra) => pedirALaApi({ ...carga, ...extra }, archivos);
  const mostrar = (cuerpo, verbo) => {
    for (const e of cuerpo.escritos || []) console.log(`  ${e.reemplaza ? "reemplaza" : "crea     "}  ${e.ruta}  —  ${e.titulo}`);
    for (const a of cuerpo.sube || []) console.log(`  sube       ${a.ruta}  —  ${a.archivo}, ${a.bytes.toLocaleString("es-AR")} bytes`);
    for (const t of cuerpo.sin_cambios || []) console.log(`  ya está    ${t}`);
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
  console.log(`${aplicar ? "Se va a escribir" : "Ensayo: se escribiría"} desde ${carpetaArg}, por ${ensayo.url}:`);
  mostrar(ensayo.cuerpo, aplicar ? "BORRA" : "BORRARÍA");
  // Una novedad puede traer su nota (lib/notas.js). La API de antes del
  // 21/12/2026 no la conoce: pasa el campo por alto y dejaría la tarjeta sin
  // nota y sin botón. La de ahora nombra en `notas` las que leyó.
  const conNota = Object.entries(carga.manifiesto.novedades || {}).filter(([clave, n]) => !clave.startsWith("_") && n && n.nota !== undefined).map(([clave]) => clave);
  const sinLeer = conNota.filter((clave) => !(ensayo.cuerpo.notas || []).includes(clave));
  if (sinLeer.length) {
    console.error(`\nEste sitio todavía no publica notas: su API pasó por alto la de ${sinLeer.join(", ")}, y la novedad saldría sin ella. No se escribió nada. Primero hay que desplegar la versión que trae la página de notas.`);
    process.exit(1);
  }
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
  if (hecho.cuerpo.modo === "sin_cambios") {
    console.log("\nNo había nada que escribir: todo lo de la carpeta ya está publicado tal cual.");
    return;
  }
  console.log(`\nListo: ${hecho.cuerpo.escritos.length} documento(s) escritos${hecho.cuerpo.sube.length ? ` y ${hecho.cuerpo.sube.length} archivo(s) subidos` : ""}. Lo que había antes quedó en cargas/${hecho.cuerpo.carga}.`);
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
