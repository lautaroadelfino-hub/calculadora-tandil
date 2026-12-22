// app/novedades/nota/[slug]/page.jsx
// La página de UNA nota: el artículo completo de una novedad, con su título,
// su copete, el texto, las tablas y la normativa (components/Nota.jsx).
//
// POR QUÉ EXISTE (21/12/2026): lo pidió el dueño, "algo piola tipo portal de
// noticias como Errepar, Ignacio Online… sobre todo para que aparezca en
// Google cuando la gente lo busque". Una tarjeta de /novedades no alcanza
// para eso: Google muestra una página que trate del tema, con su título, su
// descripción y su fecha.
//
// La nota es un campo de su novedad (lib/notas.js) y se publica por la API de
// cargas. El último tramo de la dirección es el id de la novedad. Va debajo
// de /novedades/nota/ y no de /novedades/ porque ahí están las páginas de
// cada convenio (/novedades/<convenio>).
//
// Mismo patrón que la página de un acuerdo: edge, sin loading.js, notFound()
// fuera del try y SinDatos si Firestore no responde. Una novedad sin nota, o
// en borrador, no tiene página: 404.
//
// Los dos recuadros del costado son un agregado: si la lista de novedades o
// la de convenios no se pueden leer, la nota sale igual, sin ellos.
import { cache } from "react";
import { notFound } from "next/navigation";
import { leerDocumento, listarColeccion } from "@/lib/firestoreRest";
import { jsonLdMigas, jsonLdNota } from "@/lib/jsonLd";
import { metadataDeNota } from "@/lib/metadataConvenio";
import { esIdDeNota, idDeNotaEnRuta, notaDeNovedad, rutaDeNota } from "@/lib/notas";
import { novedadesPublicadas, CAMPOS_DE_NOVEDAD, SECCION_GENERAL } from "@/lib/novedadesPublicadas";
import JsonLd from "@/components/JsonLd";
import Nota from "@/components/Nota";
import SinDatos from "@/components/SinDatos";
import { ANCHO_DE_PAGINA } from "@/components/piel";

export const runtime = "edge";

/** Cuántas novedades van en "Más novedades". */
const OTRAS = 3;

/** El documento de la novedad, leído una sola vez por pedido: lo usan la metadata y la página. */
const novedadCacheada = cache((id) => leerDocumento(`novedades/${id}`));

/** La nota de esa dirección, o null si no hay. Si Firestore no responde, lanza. */
async function notaDe(slug) {
  if (!esIdDeNota(slug)) return null;
  const novedad = await novedadCacheada(slug);
  return novedad ? notaDeNovedad({ ...novedad, id: slug }) : null;
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  try {
    const nota = await notaDe(slug);
    if (nota) return metadataDeNota(nota);
  } catch {
    // Sin red: queda el título general.
  }
  return { title: "Novedades" };
}

export default async function PaginaDeNota({ params }) {
  const { slug } = await params;
  let nota;
  let novedades;
  let convenios;
  try {
    [nota, novedades, convenios] = await Promise.all([
      notaDe(slug),
      listarColeccion("novedades", { campos: CAMPOS_DE_NOVEDAD }).catch(() => []),
      listarColeccion("convenios", { campos: ["nombre", "activo"] }).catch(() => []),
    ]);
  } catch (error) {
    console.error("No se pudo leer la nota:", error);
    return <SinDatos titulo="No pudimos traer la nota" destino={rutaDeNota(slug)} />;
  }
  if (!nota) notFound();

  const url = rutaDeNota(nota.id);
  const convenio = (id) => convenios.find((c) => c.id === id && c.nombre);
  // De un convenio, su nombre; general, "Todos los convenios". Si la nota es
  // de un convenio y no se pudo leer su nombre, va sin sección antes que con
  // otra.
  const seccion = nota.convenioId ? convenio(nota.convenioId)?.nombre || null : SECCION_GENERAL;
  const calculadoras = (nota.calcular ? nota.calcular.convenios : [])
    .map(convenio)
    .filter((c) => c && c.activo !== false)
    .map((c) => ({ id: c.id, nombre: c.nombre }));
  // Cada una lleva a su nota, si tiene; si no, a su tarjeta en la página de todas.
  const otras = novedadesPublicadas(novedades, OTRAS + 1)
    .filter((n) => n.id !== nota.id && n.title)
    .slice(0, OTRAS)
    .map((n) => ({ id: n.id, date: n.date, title: n.title, href: idDeNotaEnRuta(n.url) ? n.url : `/novedades#novedad-${n.id}` }));

  return (
    <div className={ANCHO_DE_PAGINA}>
      <JsonLd
        datos={jsonLdMigas([
          { nombre: "Inicio", url: "/" },
          { nombre: "Novedades", url: "/novedades" },
          { nombre: nota.titulo, url },
        ])}
      />
      <JsonLd datos={jsonLdNota({ nota, url })} />
      <Nota nota={nota} seccion={seccion} calculadoras={calculadoras} otras={otras} />
    </div>
  );
}
