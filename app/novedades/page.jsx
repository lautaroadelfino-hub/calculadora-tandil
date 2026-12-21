// app/novedades/page.jsx
// Todas las novedades, del sitio y de cada convenio, armadas en el servidor
// por la API REST de Firestore (antes se pedían desde el navegador con el SDK
// y Google no veía ninguna).
//
// QUÉ CAMBIÓ Y POR QUÉ (30/11/2026): con la piel del rediseño, la página es el
// título, las píldoras de los convenios (components/EncabezadoNovedades.jsx) y
// la grilla de tarjetas (components/ListaNovedades.jsx), a todo el ancho: el
// mismo que la barra de arriba. El dueño marcó que la tapa anterior "no
// aprovecha todo el espacio de la pantalla, queda todo en el medio" (iba en
// 1024 px). Se fueron el subtítulo y la fecha de la última novedad: la
// propuesta que aprobó no los lleva.
//
// Sin ninguna novedad publicada, la página no se indexa (y lib/mapaDelSitio.js
// no la lista): vacía estuvo en Google desde el 10/10/2026, que la visitó y la
// dejó afuera. El noindex va en el cuerpo, como en SinDatos: React lo sube al
// <head>, y entre este y el "index" general Google toma el más restrictivo.
import { listarColeccion } from "@/lib/firestoreRest";
import {
  novedadesPublicadas,
  seccionesDeNovedades,
  CAMPOS_DE_NOVEDAD,
  EN_LA_TAPA,
  TITULO_DE_NOVEDADES,
  DESCRIPCION_DE_NOVEDADES,
} from "@/lib/novedadesPublicadas";
import { metadataDePagina } from "@/lib/metadataConvenio";
import EncabezadoNovedades, { ANCHO_DE_NOVEDADES } from "@/components/EncabezadoNovedades";
import ListaNovedades from "@/components/ListaNovedades";
import SinDatos from "@/components/SinDatos";

export const runtime = "edge";

// Cuántas entran (EN_LA_TAPA), el título y la descripción son los mismos que
// los del feed (lib/feedDeNovedades.js), que la página anuncia en el <head>.
export const metadata = metadataDePagina({
  title: TITULO_DE_NOVEDADES,
  description: DESCRIPCION_DE_NOVEDADES,
  canonical: "/novedades",
  feed: true,
});

export default async function PaginaNovedades() {
  let novedades;
  let convenios;
  try {
    [novedades, convenios] = await Promise.all([
      listarColeccion("novedades", { campos: CAMPOS_DE_NOVEDAD }),
      listarColeccion("convenios", { campos: ["nombre"] }).catch(() => []),
    ]);
  } catch (error) {
    console.error("No se pudieron leer las novedades:", error);
    return <SinDatos titulo="No pudimos traer las novedades" destino="/novedades" />;
  }
  const publicadas = novedadesPublicadas(novedades, Infinity);
  const lista = publicadas.slice(0, EN_LA_TAPA);
  const nombresDeConvenio = Object.fromEntries(convenios.map((c) => [c.id, c.nombre]));
  return (
    <div className={ANCHO_DE_NOVEDADES}>
      <EncabezadoNovedades titulo="Novedades" secciones={seccionesDeNovedades(convenios, publicadas)} />
      {lista.length === 0 ? (
        <>
          <meta name="robots" content="noindex, follow" />
          <p className="text-[15px] text-tinta-suave">Todavía no hay novedades publicadas.</p>
        </>
      ) : (
        <ListaNovedades novedades={lista} nombresDeConvenio={nombresDeConvenio} />
      )}
    </div>
  );
}
