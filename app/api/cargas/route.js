// app/api/cargas/route.js
// POST /api/cargas: publicar escalas, contribuciones, acuerdos, novedades y
// las reglas de un convenio desde cualquier lado, con la clave de cargas.
// Toda la lógica está en lib/apiDeCargas.js (pura, con tests); acá sólo se
// lee el entorno y el pedido, y se arma la respuesta.
//
// El pedido es JSON ({ manifiesto, csv, json, aplicar, huella }) o, si la
// carga trae el archivo de un acuerdo, multipart/form-data: ese mismo JSON en
// el campo `carga` y cada archivo en un campo `archivo`, con su nombre.
//
// Los tres secretos van en Cloudflare Pages (Settings → Variables and
// Secrets), sólo en Production: así una vista previa de una rama nunca puede
// escribir. Sin CARGAS_CLAVE la ruta contesta 503 y no hace nada.
//   CARGAS_CLAVE     la clave que manda quien llama (32 caracteres o más)
//   CARGAS_EMAIL     el mail de la cuenta de cargas de Firebase Authentication
//   CARGAS_PASSWORD  su contraseña
import { atenderCarga, TOPE_DEL_CUERPO, TOPE_CON_ARCHIVOS } from "@/lib/apiDeCargas";
import { leerEstadoDeCarga, cuentaDeCargas } from "@/lib/cargasEnFirestore";
import { avisarQueCambioElFeed } from "@/lib/feedDeNovedades";

// Como el resto del sitio: es lo que pide el adaptador de Cloudflare.
export const runtime = "edge";
export const dynamic = "force-dynamic";

const CABECERAS = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

/** El cuerpo sin interpretar: el texto o, si es un formulario, el texto y los archivos. null si es demasiado grande. */
async function cuerpoDe(request) {
  const largo = Number(request.headers.get("content-length") || 0);
  if (!/^multipart\/form-data\b/i.test(request.headers.get("content-type") || "")) {
    return largo > TOPE_DEL_CUERPO ? null : request.text();
  }
  if (largo > TOPE_CON_ARCHIVOS) return null;
  const formulario = await request.formData();
  const carga = formulario.get("carga");
  const archivos = {};
  let peso = 0;
  for (const archivo of formulario.getAll("archivo")) {
    if (typeof archivo === "string") continue;
    peso += archivo.size;
    if (peso > TOPE_CON_ARCHIVOS) return null;
    archivos[archivo.name] = { bytes: new Uint8Array(await archivo.arrayBuffer()) };
  }
  return { texto: typeof carga === "string" ? carga : carga ? await carga.text() : null, archivos };
}

export async function POST(request) {
  // El entorno se lee en cada pedido, no al cargar el módulo: en Cloudflare
  // los secretos llegan con el pedido.
  const entorno = { clave: process.env.CARGAS_CLAVE };
  const cuenta = cuentaDeCargas({
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    email: process.env.CARGAS_EMAIL,
    password: process.env.CARGAS_PASSWORD,
    bucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  });

  const { status, cuerpo } = await atenderCarga({
    autorizacion: request.headers.get("authorization"),
    leerCuerpo: () => cuerpoDe(request),
    entorno,
    base: {
      leer: leerEstadoDeCarga,
      escribir: cuenta && cuenta.escribir,
      subir: cuenta && cuenta.subir,
      comprobar: cuenta && cuenta.comprobar,
      // Si la carga trae novedades, el feed cambió: se le avisa a Google (lib/feedDeNovedades.js).
      avisarFeed: () => avisarQueCambioElFeed({ enElNavegador: false }),
    },
  });
  return Response.json(cuerpo, { status, headers: CABECERAS });
}
