// components/ListaNovedades.jsx
// Las novedades en tarjetas iguales, en una grilla que usa todo el ancho de la
// página. Cada tarjeta lleva arriba el convenio (en la página de todas) y la
// fecha; después el título, el detalle y, abajo, un botón a la página de la
// que habla ("Ver el acuerdo", "Ver la escala"). Componente de servidor; lo
// usan /novedades y /novedades/<convenio>.
//
// QUÉ CAMBIÓ Y POR QUÉ (30/11/2026): la tapa de diario (la más nueva grande y
// las demás en recuadros separados por líneas finas) pasó a ser una grilla de
// tarjetas iguales, con la piel del rediseño "Portada D". El dueño dijo que
// las novedades "hay que repensarlo" (29/11/2026): mucho texto, cosas que no
// llevaban a ningún lado o al índice de todos los convenios. Aprobó esta forma
// y pidió que use todo el ancho de la pantalla: la grilla pone tantas
// columnas como entren (cuatro en una compu de 1440 px).
// - El link va en un botón con lo que hay del otro lado, no en el título.
// - Sin link, o con uno a un índice, no hay botón (textoDelBoton).
// - Sólo se marcan los avisos (ámbar, el color de los avisos del sitio).
//
// Desde el 21/12/2026 una novedad puede tener su nota (lib/notas.js): el
// botón dice "Leer la nota" y lleva a su página.
//
// Desde el 22/12/2026 la página de un convenio muestra también las generales
// (lo pidió el dueño). Llevan su chip, "Todos los convenios"; las del
// convenio siguen sin chip, que es lo que las distingue. Como en una misma
// fila hay tarjetas con chip y sin chip, el renglón de arriba mide lo mismo
// en las dos y la fecha va a la derecha también cuando va sola.
//
// POR QUÉ EXISTE: /novedades se armaba en el navegador con el SDK de Firebase
// (150 KB) y el HTML del servidor traía sólo tres bloques grises: Google no
// veía ninguna novedad. Y el tag se mostraba crudo ("release"), cosa que marcó
// la auditoría del 5/10/2026.
import { fechaLarga } from "@/lib/fechas";
import { SECCION_GENERAL, textoDelBoton } from "@/lib/novedadesPublicadas";
import { sinCortes } from "@/lib/texto";

// Las cadenas de clases van enteras: Tailwind las encuentra leyendo el texto.
const FOCO = "focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-principal";
const TARJETA = "flex min-w-0 flex-col rounded-tarjeta-compacta border border-linea bg-papel p-[22px] shadow-tarjeta-compacta";
const CHIP = "rounded-full bg-hoja px-[11px] py-[5px] text-[13px] font-bold text-tinta [overflow-wrap:anywhere]";
const CHIP_AVISO = "rounded-full bg-amber-50 px-[11px] py-[5px] text-[13px] font-bold text-amber-800";
const FECHA = "whitespace-nowrap text-[14px] text-tinta-suave";
// Sin ningún chip al lado, la fecha se corre sola a la derecha.
const FECHA_SOLA = "ml-auto whitespace-nowrap text-[14px] text-tinta-suave";
const BOTON =
  "flex min-h-11 w-full items-center justify-center rounded-full border-[1.5px] border-borde-pildora bg-papel px-4 py-2 text-center text-[15px] font-semibold text-tinta transition-[background-color,border-color] duration-[180ms] hover:border-borde-hover hover:bg-hoja-hover motion-reduce:transition-none";

// Qué dice el botón de cada tarjeta está en lib/novedadesPublicadas.js desde
// el 21/12/2026: el feed lleva cada novedad adonde lleva su botón.
export { textoDelBoton };

/**
 * @param novedades        ya filtradas y ordenadas (lib/novedadesPublicadas.js), de la más nueva a la más vieja
 * @param nombresDeConvenio { convenioId: nombre }, en la página general: cada tarjeta dice
 *                          de qué convenio es (o "Todos los convenios"). En la página de un convenio
 *                          no se pasa, y el convenio no se repite en cada tarjeta.
 * @param deUnConvenio     true en la página de un convenio: las generales llevan su chip
 *                          ("Todos los convenios") y las del convenio, ninguno.
 */
export default function ListaNovedades({ novedades, nombresDeConvenio = {}, deUnConvenio = false }) {
  const conNombres = Object.keys(nombresDeConvenio).length > 0;
  // El chip de una tarjeta. En la página de todas, su convenio o el de las
  // generales; en la de un convenio, sólo el de las generales.
  const seccionDe = (n) => {
    if (n.convenioId) return conNombres ? nombresDeConvenio[n.convenioId] : null;
    return conNombres || deUnConvenio ? SECCION_GENERAL : null;
  };
  return (
    // Tantas columnas de 300 px o más como entren: una en el celular, cuatro
    // en una compu de 1440 px. Las tarjetas de una fila miden lo mismo y el
    // botón queda abajo en todas.
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(300px,100%),1fr))] gap-[18px]">
      {novedades.map((n) => {
        const aviso = String(n.tag || "").toLowerCase() === "aviso";
        const externa = n.url ? /^https?:\/\//i.test(n.url) : false;
        const seccion = seccionDe(n);
        const titulo = sinCortes(n.title);
        const detalle = sinCortes(n.detalle).trim();
        const boton = textoDelBoton(n.url);
        const idDelTitulo = `novedad-${n.id}`;
        return (
          <li key={n.id} className={TARJETA}>
            {/* Arriba, el convenio y el aviso a la izquierda y la fecha a la
                derecha. En la página de un convenio, las suyas llevan la
                fecha sola, también a la derecha: a la izquierda, como iba
                hasta el 22/12/2026, saltaba de lado entre una tarjeta y la de
                al lado. El renglón mide por lo menos lo que un chip (13 px de
                letra por 1,5, más 5 y 5): con la fecha sola medía 21 px, y en
                una fila con tarjetas de las dos clases los títulos quedaban
                8,5 px desparejos (medido el 22/12/2026). */}
            <div className="flex min-h-[29.5px] flex-wrap items-center justify-between gap-x-3 gap-y-2">
              {seccion || aviso ? (
                <span className="flex flex-wrap items-center gap-1.5">
                  {seccion ? <span className={CHIP}>{seccion}</span> : null}
                  {aviso ? <span className={CHIP_AVISO}>Aviso</span> : null}
                </span>
              ) : null}
              <time dateTime={n.date} className={seccion || aviso ? FECHA : FECHA_SOLA}>
                {fechaLarga(n.date)}
              </time>
            </div>
            {/* A este id llega "Más novedades", desde la página de una nota
                (/novedades#novedad-<id>). El margen deja la tarjeta entera a
                la vista: sin él, el título quedaba tapado por la barra de
                arriba, que va pegada (medido el 21/12/2026). */}
            <h2 id={idDelTitulo} className="mt-3.5 scroll-mt-[calc(var(--h-header)+5rem)] text-[19px] font-bold leading-[1.25] tracking-[-0.01em] [overflow-wrap:anywhere]">
              {titulo}
            </h2>
            {detalle ? (
              <p className="mt-1.5 whitespace-pre-line text-[15px] leading-normal text-tinta-suave [overflow-wrap:anywhere]">{detalle}</p>
            ) : null}
            {/* Un <a> y no un <Link>: sin precarga, como antes (en liquidar.ar
                las precargas de Next dan 404 aunque navegar funcione). El
                título describe el botón para un lector de pantalla: once
                "Ver el acuerdo" iguales no se distinguen. */}
            {boton ? (
              <div className="mt-auto pt-4">
                <a
                  href={n.url}
                  aria-describedby={idDelTitulo}
                  {...(externa ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                  className={`${BOTON} ${FOCO}`}
                >
                  {boton}
                </a>
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
