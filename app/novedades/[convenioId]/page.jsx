// app/novedades/[convenioId]/page.jsx
// Las novedades de un convenio (las que el dueño cargó con ese convenio desde
// /admin). Se arma en el servidor por la API REST de Firestore. Misma
// estructura que /acuerdos/<convenio>: ver los comentarios de esa página sobre
// el 404 y el runtime.
//
// QUÉ CAMBIÓ Y POR QUÉ (30/11/2026): es la misma página que la de todas, con
// la píldora de este convenio marcada (components/EncabezadoNovedades.jsx):
// "Todas" queda siempre arriba para volver. Antes llevaba el encabezado del
// convenio (Calcular, Acuerdos, Novedades) y la vuelta era un link chico al
// pie; el dueño marcó que "nada me facilita volver atrás". Las tarjetas no
// repiten el convenio: ya lo dicen el título y la píldora.
import { notFound } from "next/navigation";
import { convenioCacheado, esIdDeConvenio } from "@/lib/datosCalculadora";
import { listarColeccion } from "@/lib/firestoreRest";
import { metadataDeNovedadesDeConvenio } from "@/lib/metadataConvenio";
import { novedadesPublicadas, seccionesDeNovedades, CAMPOS_DE_NOVEDAD } from "@/lib/novedadesPublicadas";
import EncabezadoNovedades, { ANCHO_DE_NOVEDADES } from "@/components/EncabezadoNovedades";
import ListaNovedades from "@/components/ListaNovedades";
import SinDatos from "@/components/SinDatos";

export const runtime = "edge";

export async function generateMetadata({ params }) {
  const { convenioId } = await params;
  let convenio = null;
  try {
    if (esIdDeConvenio(convenioId)) convenio = await convenioCacheado(convenioId);
  } catch {
    // Sin red: queda "Novedades", que es verdad igual.
  }
  return metadataDeNovedadesDeConvenio(convenio, convenioId);
}

export default async function PaginaNovedadesDeConvenio({ params }) {
  const { convenioId } = await params;
  if (!esIdDeConvenio(convenioId)) notFound();
  let convenio;
  let novedades;
  let convenios;
  try {
    [convenio, novedades, convenios] = await Promise.all([
      convenioCacheado(convenioId),
      listarColeccion("novedades", { campos: CAMPOS_DE_NOVEDAD }),
      // Sin la lista, la página sale igual: con la píldora de "Todas" y la de este convenio.
      listarColeccion("convenios", { campos: ["nombre"] }).catch(() => []),
    ]);
  } catch (error) {
    console.error("No se pudieron leer las novedades:", error);
    return <SinDatos titulo="No pudimos traer las novedades" destino={`/novedades/${encodeURIComponent(convenioId)}`} />;
  }
  if (!convenio) notFound();

  const publicadas = novedadesPublicadas(novedades, Infinity);
  const lista = novedadesPublicadas(novedades, 50, { convenioId });
  const conEste = convenios.some((c) => c.id === convenioId) ? convenios : [...convenios, { id: convenioId, nombre: convenio.nombre }];
  return (
    <div className={ANCHO_DE_NOVEDADES}>
      <EncabezadoNovedades
        titulo={`Novedades de ${convenio.nombre}`}
        secciones={seccionesDeNovedades(conEste, publicadas, convenioId)}
        activa={convenioId}
      />
      {lista.length === 0 ? (
        <>
          {/* Vacía no se indexa ni va al mapa del sitio: ver app/novedades/page.jsx. */}
          <meta name="robots" content="noindex, follow" />
          <p className="text-[15px] text-tinta-suave">Todavía no hay novedades de este convenio.</p>
        </>
      ) : (
        <ListaNovedades novedades={lista} />
      )}
    </div>
  );
}
