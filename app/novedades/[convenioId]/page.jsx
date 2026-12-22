// app/novedades/[convenioId]/page.jsx
// Las novedades de un convenio: las que se cargaron con ese convenio y las
// generales, que son para todos. Se arma en el servidor por la API REST de
// Firestore. Misma estructura que /acuerdos/<convenio>: ver los comentarios
// de esa página sobre el 404 y el runtime.
//
// QUÉ CAMBIÓ Y POR QUÉ (22/12/2026): hasta ese día mostraba sólo las del
// convenio. El dueño pidió sumar las generales ("Sumarlas"): su chip acababa
// de pasar a decir "Todos los convenios", y en "Novedades de Camioneros" no
// estaban ni el FAL ni la versión de SICOSS. Van mezcladas por fecha, con su
// chip; las del convenio siguen sin chip (novedadesDeUnConvenio, en
// lib/novedadesPublicadas.js). La página se indexa sólo si el convenio tiene
// alguna propia: con las generales solas es un recorte de /novedades.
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
import { novedadesPublicadas, novedadesDeUnConvenio, seccionesDeNovedades, CAMPOS_DE_NOVEDAD } from "@/lib/novedadesPublicadas";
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
  const lista = novedadesDeUnConvenio(novedades, convenioId);
  // Es lo que mira el mapa del sitio para listar la página (lib/mapaDelSitio.js),
  // que además pide que el convenio esté activo.
  const tienePropias = lista.some((n) => n.convenioId === convenioId);
  const conEste = convenios.some((c) => c.id === convenioId) ? convenios : [...convenios, { id: convenioId, nombre: convenio.nombre }];
  return (
    <div className={ANCHO_DE_NOVEDADES}>
      <EncabezadoNovedades
        titulo={`Novedades de ${convenio.nombre}`}
        secciones={seccionesDeNovedades(conEste, publicadas, convenioId)}
        activa={convenioId}
      />
      {/* Sin ninguna propia no se indexa ni va al mapa del sitio (ver
          app/novedades/page.jsx), aunque muestre las generales. */}
      {tienePropias ? null : <meta name="robots" content="noindex, follow" />}
      {lista.length === 0 ? (
        <p className="text-[15px] text-tinta-suave">Todavía no hay novedades de este convenio.</p>
      ) : (
        <ListaNovedades novedades={lista} deUnConvenio />
      )}
    </div>
  );
}
