// app/acuerdos/page.jsx
// Todos los acuerdos y escalas, una tarjeta por convenio en grilla (tres por
// fila, como la portada): cada una lista sus tres más nuevos con la descarga
// a un toque y un link a la página completa del convenio. Se arma en el
// servidor por la API REST de Firestore, como la portada.
//
// POR QUÉ UNA GRILLA Y NO UNA LISTA: la primera versión apilaba un bloque por
// convenio hacia abajo, y quien buscaba el suyo tenía que bajar hasta
// encontrarlo (dueño, 10/10/2026). Con las tarjetas lado a lado todos quedan
// a la vista. Un convenio inactivo (sin calculadora todavía) aparece igual si
// tiene acuerdos: la información sirve aunque la calculadora no esté.
//
// QUÉ CAMBIÓ Y POR QUÉ (1/12/2026): la piel del rediseño "Portada D" (Fase 4
// del plan, docs/diseno.md). Las tarjetas son las del resto del sitio y ya no
// llevan el borde del color del sector, como en la portada: un solo color de
// marca. El CCT va en un chip, la descarga es un botón redondo de 44 px (medía
// 32) y "Ver los N acuerdos" es un botón en píldora, sin la flecha. La página
// va al ancho de la barra de arriba. No cambian los textos ni adónde lleva
// cada cosa.
import Link from "@/components/Link";
import { listarColeccion } from "@/lib/firestoreRest";
import { acuerdosPublicados, CAMPOS_DE_ACUERDO, etiquetaDeFormato } from "@/lib/acuerdosPublicados";
import { ordenarConvenios } from "@/lib/directorio";
import { metadataDePagina } from "@/lib/metadataConvenio";
import { fechaCorta } from "@/lib/fechas";
import SinDatos from "@/components/SinDatos";
import { ANCHO_DE_PAGINA, TITULO_DE_PAGINA, TARJETA, CHIP, BOTON_SUAVE, FOCO } from "@/components/piel";

export const runtime = "edge";

export const metadata = metadataDePagina({
  title: "Escalas salariales y acuerdos paritarios por convenio",
  description:
    "Escalas salariales, acuerdos paritarios y homologaciones por convenio colectivo, con el documento de cada uno para descargar.",
  canonical: "/acuerdos",
});

const POR_CONVENIO = 3;

/** Flecha hacia una bandeja: "bajar el archivo". */
function IconoDescarga() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3v12m0 0l-4-4m4 4l4-4M4 21h16" />
    </svg>
  );
}

/**
 * Una fila de la tarjeta: fecha, título (link a la página del acuerdo) y el
 * botón de descarga (link al archivo, o a la fuente si no hay archivo). Son
 * dos links hermanos, nunca uno adentro del otro.
 */
function FilaAcuerdo({ acuerdo, convenioId }) {
  const descarga = acuerdo.archivoUrl || acuerdo.fuenteUrl;
  const formato = etiquetaDeFormato(acuerdo.archivoTipo);
  const etiqueta = acuerdo.archivoUrl ? `Descargar ${formato || "archivo"}: ${acuerdo.titulo}` : `Fuente: ${acuerdo.titulo}`;
  return (
    <li className="flex items-center gap-3 px-[22px] py-2.5">
      {/* La fecha va arriba del título, no al costado: con el botón de 44 px
          al lado, en una tarjeta angosta (el celular, tres por fila en una
          notebook) al título le quedaban 180 px y se partía en tres renglones. */}
      <div className="min-w-0 flex-1 text-[15px] leading-snug">
        <span className="mb-0.5 block text-[13px] text-tinta-suave">{fechaCorta(acuerdo.fecha)}</span>
        <Link
          href={`/acuerdos/${encodeURIComponent(convenioId)}/${acuerdo.slug}`}
          className={`rounded-[4px] font-semibold text-tinta underline-offset-4 hover:underline [overflow-wrap:anywhere] ${FOCO}`}
        >
          {acuerdo.titulo}
        </Link>
      </div>
      {descarga ? (
        <a
          href={descarga}
          target="_blank"
          rel="noopener"
          aria-label={etiqueta}
          className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-[1.5px] border-borde-pildora bg-papel text-tinta transition-[background-color,border-color] duration-[180ms] hover:border-borde-hover hover:bg-hoja-hover motion-reduce:transition-none ${FOCO}`}
        >
          <IconoDescarga />
        </a>
      ) : null}
    </li>
  );
}

export default async function PaginaAcuerdos() {
  let convenios;
  let acuerdos;
  try {
    [convenios, acuerdos] = await Promise.all([
      listarColeccion("convenios", { campos: ["nombre", "cct", "activo"] }),
      listarColeccion("acuerdos", { campos: CAMPOS_DE_ACUERDO }),
    ]);
  } catch (error) {
    console.error("No se pudieron leer los acuerdos:", error);
    return <SinDatos titulo="No pudimos traer los acuerdos" destino="/acuerdos" />;
  }

  const tarjetas = ordenarConvenios(convenios)
    .map((c) => {
      const todos = acuerdosPublicados(acuerdos, { convenioId: c.id });
      return { convenio: c, total: todos.length, ultimos: todos.slice(0, POR_CONVENIO) };
    })
    .filter((t) => t.total > 0);

  return (
    <div className={ANCHO_DE_PAGINA}>
      <h1 className={TITULO_DE_PAGINA}>Acuerdos y escalas</h1>
      {tarjetas.length === 0 ? (
        <p className="mt-5 text-[15px] text-tinta-suave">Todavía no hay acuerdos cargados.</p>
      ) : (
        <div className="mt-[22px] grid grid-cols-1 gap-[18px] sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-[repeat(auto-fill,minmax(340px,1fr))]">
          {tarjetas.map(({ convenio, total, ultimos }) => {
            const href = `/acuerdos/${encodeURIComponent(convenio.id)}`;
            return (
              <section key={convenio.id} aria-labelledby={`acuerdos-${convenio.id}`} className={`flex min-w-0 flex-col ${TARJETA}`}>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 px-[22px] pb-4 pt-[22px]">
                  <h2 id={`acuerdos-${convenio.id}`} className="min-w-0 text-[20px] font-bold leading-[1.2] tracking-[-0.015em] [overflow-wrap:anywhere]">
                    <Link href={href} className={`rounded-[4px] underline-offset-4 hover:underline ${FOCO}`}>{convenio.nombre}</Link>
                  </h2>
                  {convenio.cct ? <span className={`whitespace-nowrap ${CHIP}`}>CCT {convenio.cct}</span> : null}
                </div>
                {/* Crece hasta el botón: la línea de abajo queda a la misma altura en todas las tarjetas de la fila. */}
                <ul className="flex-1 divide-y divide-linea border-y border-linea">
                  {ultimos.map((a) => (
                    <FilaAcuerdo key={a.id} acuerdo={a} convenioId={convenio.id} />
                  ))}
                </ul>
                <div className="mt-auto px-[22px] pb-[22px] pt-4">
                  <Link href={href} className={`w-full ${BOTON_SUAVE} ${FOCO}`}>
                    Ver {total === 1 ? "el acuerdo" : `los ${total} acuerdos`}
                  </Link>
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
