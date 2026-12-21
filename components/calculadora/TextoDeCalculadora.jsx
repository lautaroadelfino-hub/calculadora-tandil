// components/calculadora/TextoDeCalculadora.jsx
// El bloque de texto debajo de la calculadora: qué calcula y las preguntas
// frecuentes, armados en el servidor desde los datos (lib/textoConvenio.js).
// Las preguntas van en <details> cerrados: el texto está en el HTML igual,
// que es lo que lee Google, y no estorba a quien viene a calcular. No se
// imprime.
//
// QUÉ CAMBIÓ Y POR QUÉ (30/11/2026): la piel del rediseño (Fase 4): tarjeta
// de 24 px de radio y colores por su función, que de noche cambian solos.
import Link from "@/components/Link";
import { fechaCorta } from "@/lib/fechas";
import { FOCO, LINK_DE_TEXTO } from "@/components/piel";

const LINK = `${LINK_DE_TEXTO} ${FOCO}`;

/**
 * @param parrafo    { texto, ultimoAcuerdo, hayEscala } de parrafoDeConvenio()
 * @param preguntas  [{ id, pregunta, respuesta }] de preguntasFrecuentes()
 * @param convenioId para el link al último acuerdo
 */
export default function TextoDeCalculadora({ convenio, convenioId, parrafo, preguntas }) {
  const ua = parrafo.ultimoAcuerdo;
  return (
    <section aria-labelledby="que-calcula" className="mt-8 rounded-tarjeta border border-linea bg-papel p-[22px] sm:p-7 print:hidden">
      <h2 id="que-calcula" className="text-[20px] font-semibold text-tinta">Qué calcula</h2>
      <p className="mt-2 max-w-3xl text-[15px] leading-relaxed text-tinta-suave">
        {parrafo.texto}
        {/* La página de los acuerdos muestra la escala entera (21/12/2026). */}
        {parrafo.hayEscala ? (
          <>
            {" "}El básico de cada categoría está en la{" "}
            <Link href={`/acuerdos/${encodeURIComponent(convenioId)}`} className={LINK}>escala salarial de {convenio.nombre}</Link>.
          </>
        ) : null}
        {ua ? (
          <>
            {" "}Último acuerdo cargado:{" "}
            <Link href={`/acuerdos/${encodeURIComponent(convenioId)}/${ua.slug}`} className={LINK}>
              {ua.titulo}
            </Link>{" "}
            ({fechaCorta(ua.fecha)}).
          </>
        ) : null}
      </p>

      {preguntas.length ? (
        <>
          <h2 className="mt-7 text-[20px] font-semibold text-tinta">Preguntas frecuentes sobre el sueldo de {convenio.nombre}</h2>
          <div className="mt-2 divide-y divide-linea border-t border-linea">
            {preguntas.map((p) => (
              <details key={p.id} className="group py-1.5">
                <summary className="flex min-h-11 cursor-pointer list-none items-center rounded-[10px] text-[15px] font-semibold text-tinta marker:content-none focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-principal [&::-webkit-details-marker]:hidden">
                  <span className="mr-2 inline-block text-tinta-suave transition-transform group-open:rotate-90 motion-reduce:transition-none" aria-hidden="true">›</span>
                  {p.pregunta}
                </summary>
                <p className="mb-2 mt-1 pl-5 text-[15px] leading-relaxed text-tinta-suave">{p.respuesta}</p>
              </details>
            ))}
          </div>
        </>
      ) : null}
    </section>
  );
}
