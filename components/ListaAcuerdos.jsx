// components/ListaAcuerdos.jsx
// Los acuerdos de un convenio, del más nuevo al más viejo: tipo, fecha, título
// (link a la página del acuerdo), vigencia y los botones para bajar el archivo
// y ver la fuente. Componente de servidor; la usa /acuerdos/<convenio>.
//
// QUÉ CAMBIÓ Y POR QUÉ (1/12/2026): la piel del rediseño "Portada D" (Fase 4
// del plan, docs/diseno.md). Era una columna de 1024 px en el medio de la
// pantalla, con un renglón por acuerdo; ahora son tarjetas iguales en una
// grilla que usa todo el ancho, como las de novedades (el dueño, de aquellas:
// "no aprovecha todo el espacio de la pantalla, queda todo en el medio"). En
// una compu de 1440 px entran cuatro por fila y los 14 de Camioneros se ven
// en una pantalla y media, no en dos y media. El tipo va en un chip de un solo
// color (antes, uno por tipo), "Descargar" es el botón lleno y "Fuente" el de
// borde. No cambian los textos ni adónde lleva cada cosa.
import Link from "@/components/Link";
import { fechaLarga } from "@/lib/fechas";
import { etiquetaDeTipo, etiquetaDeFormato } from "@/lib/acuerdosPublicados";
import { TARJETA, CHIP, BOTON_PRINCIPAL, BOTON_SUAVE, FOCO } from "@/components/piel";

/**
 * @param acuerdos ya con `slug` resuelto (lib/acuerdosPublicados.js)
 * @param nivel    el del título de cada tarjeta: 2 debajo del h1, 3 si la lista
 *                 va debajo de un h2 (con la escala arriba, 21/12/2026)
 */
export default function ListaAcuerdos({ acuerdos, convenioId, nivel = 2 }) {
  const id = encodeURIComponent(convenioId);
  const Titulo = `h${nivel}`;
  return (
    // Tantas columnas de 300 px o más como entren: una en el celular, cuatro en
    // una compu de 1440 px. Las tarjetas de una fila miden lo mismo y los
    // botones quedan abajo en todas.
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(300px,100%),1fr))] gap-[18px]">
      {acuerdos.map((a) => {
        const formato = etiquetaDeFormato(a.archivoTipo);
        return (
          <li key={a.id} className={`flex min-w-0 flex-col p-[22px] ${TARJETA}`}>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
              <span className={CHIP}>{etiquetaDeTipo(a.tipo)}</span>
              <time dateTime={a.fecha} className="whitespace-nowrap text-[14px] text-tinta-suave">
                {fechaLarga(a.fecha)}
              </time>
            </div>
            <Titulo className="mt-3.5 text-[19px] font-bold leading-[1.25] tracking-[-0.01em] [overflow-wrap:anywhere]">
              <Link href={`/acuerdos/${id}/${a.slug}`} className={`rounded-[4px] underline-offset-4 hover:underline ${FOCO}`}>{a.titulo}</Link>
            </Titulo>
            {a.vigencia ? <p className="mt-1.5 text-[15px] leading-normal text-tinta-suave [overflow-wrap:anywhere]">Vigencia: {a.vigencia}</p> : null}
            {a.archivoUrl || a.fuenteUrl ? (
              <div className="mt-auto flex flex-wrap gap-2 pt-4">
                {a.archivoUrl ? (
                  // Abre en otra pestaña y el navegador decide si muestra o
                  // guarda: el atributo `download` no funciona con un archivo
                  // de otro dominio (Storage).
                  <a href={a.archivoUrl} target="_blank" rel="noopener" className={`${BOTON_PRINCIPAL} ${FOCO}`}>
                    Descargar{formato ? ` ${formato}` : ""}
                  </a>
                ) : null}
                {a.fuenteUrl ? (
                  <a href={a.fuenteUrl} target="_blank" rel="noopener noreferrer" className={`${BOTON_SUAVE} ${FOCO}`}>
                    Fuente
                  </a>
                ) : null}
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
