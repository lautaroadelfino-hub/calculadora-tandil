// app/acuerdos/[convenioId]/[slug]/page.jsx
// La página de UN acuerdo o escala: título, fecha, vigencia, descarga, fuente,
// la escala de sus meses (los básicos por categoría, si están en la base), el
// anterior y el siguiente del mismo convenio y el paso a la calculadora.
//
// POR QUÉ EXISTE: lo que la gente busca en Google es "escala salarial
// camioneros septiembre 2026", y Google sólo puede mostrar una URL que trate
// de eso. Hasta ahora cada acuerdo era una fila dentro de la página del
// convenio. Las URLs se generan solas de lo que el dueño carga en /admin
// (slug en lib/acuerdosPublicados.js).
//
// Mismo patrón que la página del convenio: edge, sin loading.js, notFound()
// fuera del try y SinDatos si Firestore no responde.
//
// La escala es un agregado: si su lectura falla, la página sale igual, con el
// documento y sin la tabla. Lo imprescindible sigue siendo el acuerdo.
//
// QUÉ CAMBIÓ Y POR QUÉ (1/12/2026): la piel del rediseño "Portada D" (Fase 4
// del plan, docs/diseno.md). La página va al ancho de la barra de arriba, como
// la calculadora. La tarjeta del documento lleva el tipo en un chip y, en la
// compu, los botones a la derecha: "Descargar" es el lleno y los otros dos van
// con borde. Se fueron las flechas escritas en los botones ("→" pegado a un
// link es de lo que no va); en "anterior y siguiente" quedan dibujadas, porque
// ahí dicen para qué lado se va, y un lector de pantalla oye "Anterior" y
// "Siguiente" en vez de "flecha izquierda".
import { notFound } from "next/navigation";
import Link from "@/components/Link";
import { convenioCacheado, acuerdosCacheados, cargarEscalasDeAcuerdo, esIdDeConvenio } from "@/lib/datosCalculadora";
import { metadataDeAcuerdo, tituloDeConvenio } from "@/lib/metadataConvenio";
import { fraseDelBasico } from "@/lib/textoConvenio";
import { acuerdosPublicados, acuerdoPorSlug, vecinosDe, etiquetaDeTipo, etiquetaDeFormato, ES_SLUG } from "@/lib/acuerdosPublicados";
import { fechaLarga } from "@/lib/fechas";
import { jsonLdMigas, jsonLdAcuerdo } from "@/lib/jsonLd";
import EncabezadoConvenio from "@/components/EncabezadoConvenio";
import EscalaDeAcuerdo from "@/components/EscalaDeAcuerdo";
import JsonLd from "@/components/JsonLd";
import SinDatos from "@/components/SinDatos";
import { ANCHO_DE_PAGINA, TARJETA, CHIP, BOTON_PRINCIPAL, BOTON_SUAVE, FOCO } from "@/components/piel";

export const runtime = "edge";

const esRutaValida = (convenioId, slug) => esIdDeConvenio(convenioId) && ES_SLUG.test(String(slug || ""));

/**
 * El paso al acuerdo anterior o al siguiente: el título puede ocupar varios
 * renglones, así que no es una píldora. En el celular van uno debajo del
 * otro, a todo el ancho; en la compu, cada uno en su punta.
 */
const VECINO =
  "flex min-h-11 w-full max-w-full items-center gap-2 rounded-[18px] border-[1.5px] border-borde-pildora bg-papel px-4 py-2.5 text-[15px] font-semibold leading-snug text-tinta transition-[background-color,border-color] duration-[180ms] hover:border-borde-hover hover:bg-hoja-hover motion-reduce:transition-none sm:w-auto [overflow-wrap:anywhere]";

/** La punta de flecha de "anterior" y "siguiente": dice para qué lado se va. */
function Punta({ hacia }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 text-tinta-suave">
      <path d={hacia === "atras" ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} />
    </svg>
  );
}

/** Las escalas de la página, o nada si no se pudieron leer: no tumban la página del acuerdo. */
async function escalasDe(convenio, convenioId, acuerdo, acuerdos) {
  try {
    return await cargarEscalasDeAcuerdo(convenio, convenioId, acuerdo, acuerdosPublicados(acuerdos, { convenioId }));
  } catch (error) {
    console.error("El acuerdo sale sin su escala:", error);
    return { vista: null, enOtraPagina: [] };
  }
}

export async function generateMetadata({ params }) {
  const { convenioId, slug } = await params;
  try {
    if (esRutaValida(convenioId, slug)) {
      const [convenio, acuerdos] = await Promise.all([convenioCacheado(convenioId), acuerdosCacheados()]);
      const acuerdo = acuerdoPorSlug(acuerdos, convenioId, slug);
      if (convenio && acuerdo) {
        const { vista } = await escalasDe(convenio, convenioId, acuerdo, acuerdos);
        const escalas = vista
          ? {
              categorias: vista.tabla.categorias,
              meses: vista.meses,
              variosMeses: vista.tabla.periodos.length > 1,
              basico: fraseDelBasico(convenio, vista, vista.periodoEnCurso),
            }
          : null;
        return metadataDeAcuerdo(acuerdo, convenio, convenioId, { etiquetaDeTipo, fechaLarga, escalas });
      }
    }
  } catch {
    // Sin red: queda el título general.
  }
  return { title: "Acuerdos y escalas" };
}

/** "Escala salarial de Camioneros (CCT 40/89) del 1 sept 2026, vigente para septiembre 2026." */
function descripcionDe(acuerdo, convenio) {
  const vigencia = acuerdo.vigencia ? `, vigente para ${acuerdo.vigencia}` : "";
  return `${etiquetaDeTipo(acuerdo.tipo)} de ${tituloDeConvenio(convenio, "")} del ${fechaLarga(acuerdo.fecha)}${vigencia}.`;
}

export default async function PaginaAcuerdo({ params }) {
  const { convenioId, slug } = await params;
  if (!esRutaValida(convenioId, slug)) notFound();
  let convenio;
  let acuerdos;
  try {
    [convenio, acuerdos] = await Promise.all([convenioCacheado(convenioId), acuerdosCacheados()]);
  } catch (error) {
    console.error("No se pudo leer el acuerdo:", error);
    return <SinDatos titulo="No pudimos traer el acuerdo" destino={`/acuerdos/${encodeURIComponent(convenioId)}/${slug}`} />;
  }
  if (!convenio) notFound();
  const acuerdo = acuerdoPorSlug(acuerdos, convenioId, slug);
  if (!acuerdo) notFound();

  const delConvenio = acuerdosPublicados(acuerdos, { convenioId });
  const { anterior, siguiente } = vecinosDe(delConvenio, acuerdo.id);
  const id = encodeURIComponent(convenioId);
  const url = `/acuerdos/${id}/${acuerdo.slug}`;
  const formato = etiquetaDeFormato(acuerdo.archivoTipo);
  const descripcion = descripcionDe(acuerdo, convenio);
  const activo = convenio.activo !== false;
  const { vista, enOtraPagina } = await escalasDe(convenio, convenioId, acuerdo, acuerdos);

  return (
    <div className={ANCHO_DE_PAGINA}>
      <JsonLd
        datos={jsonLdMigas([
          { nombre: "Inicio", url: "/" },
          { nombre: "Acuerdos y escalas", url: "/acuerdos" },
          { nombre: convenio.nombre, url: `/acuerdos/${id}` },
          { nombre: acuerdo.titulo, url },
        ])}
      />
      <JsonLd datos={jsonLdAcuerdo({ acuerdo, convenio, url, descripcion })} />

      <EncabezadoConvenio
        convenio={convenio}
        convenioId={convenioId}
        seccion={`Acuerdos y escalas · ${convenio.nombre}`}
        activa="acuerdos"
        titulo={acuerdo.titulo}
      />

      {/* En la compu, lo que dice el documento a la izquierda y sus botones a
          la derecha; en el celular, uno debajo del otro. */}
      <article className={`p-[22px] sm:p-7 lg:flex lg:items-center lg:justify-between lg:gap-8 ${TARJETA}`}>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[14px] text-tinta-suave">
            <span className={CHIP}>{etiquetaDeTipo(acuerdo.tipo)}</span>
            <span>{fechaLarga(acuerdo.fecha)}</span>
            {acuerdo.vigencia ? <span>Vigencia: {acuerdo.vigencia}</span> : null}
          </div>
          <p className="mt-3 max-w-prose text-[15px] leading-normal text-tinta-suave">{descripcion}</p>
        </div>
        <div className="mt-4 flex flex-wrap gap-2 lg:mt-0 lg:shrink-0 lg:justify-end">
          {acuerdo.archivoUrl ? (
            <a href={acuerdo.archivoUrl} target="_blank" rel="noopener" className={`${BOTON_PRINCIPAL} ${FOCO}`}>
              Descargar{formato ? ` ${formato}` : ""}
            </a>
          ) : null}
          {acuerdo.fuenteUrl ? (
            <a href={acuerdo.fuenteUrl} target="_blank" rel="noopener noreferrer" className={`${BOTON_SUAVE} ${FOCO}`}>
              Fuente
            </a>
          ) : null}
          {activo ? (
            <Link href={`/calcular/${id}`} className={`${BOTON_SUAVE} ${FOCO}`}>
              Calcular el sueldo con esta escala
            </Link>
          ) : null}
        </div>
      </article>

      <EscalaDeAcuerdo vista={vista} enOtraPagina={enOtraPagina} convenio={convenio} convenioId={convenioId} />

      {anterior || siguiente ? (
        <nav aria-label="Otros acuerdos del convenio" className="mt-8 flex flex-wrap justify-between gap-2.5">
          {anterior ? (
            <Link href={`/acuerdos/${id}/${anterior.slug}`} className={`${VECINO} ${FOCO}`}>
              <Punta hacia="atras" />
              <span>
                <span className="sr-only">Anterior: </span>
                {anterior.titulo}
              </span>
            </Link>
          ) : <span />}
          {siguiente ? (
            <Link href={`/acuerdos/${id}/${siguiente.slug}`} className={`${VECINO} justify-between sm:text-right ${FOCO}`}>
              <span>
                <span className="sr-only">Siguiente: </span>
                {siguiente.titulo}
              </span>
              <Punta hacia="adelante" />
            </Link>
          ) : null}
        </nav>
      ) : null}
    </div>
  );
}
