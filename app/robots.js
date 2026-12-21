// app/robots.js
// Le dice a Google qué puede recorrer. /admin y /login ya no se bloquean acá:
// llevan un noindex en su layout, y para que Google lo lea tiene que poder
// entrar. Con el bloqueo, si alguien enlazaba /admin, Google podía mostrar la
// URL pelada en los resultados igual.
//
// Desde el 21/12/2026 nombra dos mapas: el sitemap, con todas las páginas, y
// el feed de las novedades (lib/feedDeNovedades.js), con lo último. Google y
// Bing leen un feed como un sitemap.
import { SITIO } from "@/lib/metadataConvenio";
import { URL_DEL_FEED } from "@/lib/feedDeNovedades";

export default function robots() {
  return {
    rules: [{ userAgent: "*", allow: "/" }],
    sitemap: [`${SITIO.base}/sitemap.xml`, URL_DEL_FEED],
  };
}
