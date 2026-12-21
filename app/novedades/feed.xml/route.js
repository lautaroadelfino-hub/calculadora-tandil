// app/novedades/feed.xml/route.js
// GET /novedades/feed.xml: el feed de las novedades, en Atom. Lo arma
// lib/feedDeNovedades.js (puro, con tests); acá sólo se lee Firestore.
//
// Las novedades se leen sin caché: el feed se vuelve a leer apenas se le
// avisa al hub de Google que cambió (después de escribir una novedad), y con
// la caché de 60 s de las páginas el hub podía encontrar el de antes. Los
// nombres de los convenios, que casi no cambian, sí van con caché.
//
// Si Firestore no contesta, 503: un feed vacío le diría al que lo lee que ya
// no hay novedades. Google vuelve a pedirlo más tarde.
import { listarColeccion } from "@/lib/firestoreRest";
import { CAMPOS_DE_NOVEDAD } from "@/lib/novedadesPublicadas";
import { armarFeed, CACHE_DEL_FEED } from "@/lib/feedDeNovedades";

// Como el resto del sitio: es lo que pide el adaptador de Cloudflare.
export const runtime = "edge";
export const dynamic = "force-dynamic";

export async function GET() {
  let novedades;
  let convenios;
  try {
    [novedades, convenios] = await Promise.all([
      listarColeccion("novedades", { campos: [...CAMPOS_DE_NOVEDAD, "nota.copete", "nota.actualizada"], revalidate: 0 }),
      listarColeccion("convenios", { campos: ["nombre"] }).catch(() => []),
    ]);
  } catch (error) {
    console.error("El feed no pudo leer las novedades:", error);
    return new Response("No pudimos traer las novedades.", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Retry-After": "300", "Cache-Control": "no-store" },
    });
  }
  const nombresDeConvenio = Object.fromEntries(convenios.filter((c) => c.nombre).map((c) => [c.id, c.nombre]));
  return new Response(armarFeed({ novedades, nombresDeConvenio }), {
    headers: { "Content-Type": "application/atom+xml; charset=utf-8", "Cache-Control": CACHE_DEL_FEED },
  });
}
