// app/api/visitas/route.js
// POST /api/visitas: el navegador avisa que alguien entró al sitio o que vio
// un recibo (lib/avisoDeVisita.js). Qué se cuenta y cómo está en
// lib/visitas.js (pura, con tests); acá sólo se lee el entorno y el pedido, y
// se arma la respuesta.
//
// Escribe con la cuenta de cargas, cuyos datos están sólo en la Production de
// Cloudflare (ver app/api/cargas/route.js): en la PC y en una vista previa no
// se cuenta nada.
import { atenderVisita, COOKIE, TOPE_DEL_AVISO } from "@/lib/visitas";
import { sumadorDeVisitas } from "@/lib/visitasEnFirestore";
import { leerDocumento } from "@/lib/firestoreRest";

// Como el resto del sitio: es lo que pide el adaptador de Cloudflare.
export const runtime = "edge";
export const dynamic = "force-dynamic";

export async function POST(request) {
  const { status, cookie } = await atenderVisita({
    origen: request.headers.get("origin"),
    navegador: request.headers.get("user-agent"),
    cookie: request.cookies.get(COOKIE)?.value,
    leerAviso: async () => (Number(request.headers.get("content-length") || 0) > TOPE_DEL_AVISO ? null : request.text()),
    // La misma lectura que hace la calculadora, con el mismo minuto de caché.
    existeConvenio: async (id) => {
      const convenio = await leerDocumento(`convenios/${id}`);
      return Boolean(convenio) && convenio.activo !== false;
    },
    // El entorno se lee en cada pedido: en Cloudflare los secretos llegan con él.
    sumar: sumadorDeVisitas({
      apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
      email: process.env.CARGAS_EMAIL,
      password: process.env.CARGAS_PASSWORD,
    }),
  });
  const headers = new Headers({ "Cache-Control": "no-store", "X-Robots-Tag": "noindex" });
  if (cookie) headers.append("Set-Cookie", cookie);
  return new Response(null, { status, headers });
}
