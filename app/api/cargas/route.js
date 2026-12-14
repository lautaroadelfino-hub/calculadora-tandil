// app/api/cargas/route.js
// POST /api/cargas: publicar escalas y contribuciones desde cualquier lado,
// con la clave de cargas. Toda la lógica está en lib/apiDeCargas.js (pura,
// con tests); acá sólo se lee el entorno y se arma la respuesta.
//
// Los tres secretos van en Cloudflare Pages (Settings → Variables and
// Secrets), sólo en Production: así una vista previa de una rama nunca puede
// escribir. Sin CARGAS_CLAVE la ruta contesta 503 y no hace nada.
//   CARGAS_CLAVE     la clave que manda quien llama (32 caracteres o más)
//   CARGAS_EMAIL     el mail de la cuenta de cargas de Firebase Authentication
//   CARGAS_PASSWORD  su contraseña
import { atenderCarga, TOPE_DEL_CUERPO } from "@/lib/apiDeCargas";
import { leerEstadoDeCarga, escritorDeCargas } from "@/lib/cargasEnFirestore";

// Como el resto del sitio: es lo que pide el adaptador de Cloudflare.
export const runtime = "edge";
export const dynamic = "force-dynamic";

const CABECERAS = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };

export async function POST(request) {
  // El entorno se lee en cada pedido, no al cargar el módulo: en Cloudflare
  // los secretos llegan con el pedido.
  const entorno = { clave: process.env.CARGAS_CLAVE };
  const leerCuerpo = async () => (Number(request.headers.get("content-length") || 0) > TOPE_DEL_CUERPO ? null : request.text());

  const { status, cuerpo } = await atenderCarga({
    autorizacion: request.headers.get("authorization"),
    leerCuerpo,
    entorno,
    base: {
      leer: leerEstadoDeCarga,
      escribir: escritorDeCargas({
        apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
        email: process.env.CARGAS_EMAIL,
        password: process.env.CARGAS_PASSWORD,
      }),
    },
  });
  return Response.json(cuerpo, { status, headers: CABECERAS });
}
