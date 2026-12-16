// components/EncabezadoConvenio.jsx
// El encabezado de las páginas de un convenio (la calculadora, /acuerdos/<id>
// y la página de un acuerdo): nombre, CCT y el paso entre las tres páginas del
// convenio. Componente de servidor: no tiene estado ni eventos.
// Desde el 30/11/2026 /novedades/<id> no lo lleva: tiene el de las novedades,
// con las píldoras de todos los convenios (components/EncabezadoNovedades.jsx).
//
// QUÉ CAMBIÓ Y POR QUÉ (30/11/2026): la piel del rediseño (Fase 4). Las
// pestañas pasan a píldoras de 44 px (la de la página, llena en el color
// principal, como en la barra), el CCT a un chip y la línea de arriba deja
// de ir en mayúsculas chiquitas. Los colores, por su función: de noche
// cambian solos.
import Link from "@/components/Link";

// Las cadenas de clases van enteras: Tailwind las encuentra leyendo el texto.
const FOCO = "focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-principal";
const PILDORA =
  "flex h-11 items-center whitespace-nowrap rounded-full px-[18px] text-[15px] font-semibold transition-[background-color,border-color] duration-[180ms] motion-reduce:transition-none";

const PESTANAS = [
  { id: "calcular", texto: "Calcular", href: (id) => `/calcular/${id}` },
  { id: "acuerdos", texto: "Acuerdos", href: (id) => `/acuerdos/${id}` },
  { id: "novedades", texto: "Novedades", href: (id) => `/novedades/${id}` },
];

/**
 * @param convenio   { nombre, cct, activo } leído por REST
 * @param convenioId el id de la URL
 * @param seccion    lo que dice la línea chica arriba del título
 * @param activa     "calcular" | "acuerdos" | "novedades": la página en la que estamos
 * @param titulo     el h1; por defecto, el nombre del convenio. La página de
 *                   un acuerdo pone el título del acuerdo, que es lo que se busca.
 */
export default function EncabezadoConvenio({ convenio, convenioId, seccion, activa, titulo }) {
  const id = encodeURIComponent(convenioId);
  const sinCalculadora = convenio.activo === false;
  return (
    <header className="mb-6 print:hidden">
      {seccion ? <p className="text-[15px] font-semibold text-tinta-suave">{seccion}</p> : null}
      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-2">
        {/* text-balance: un título de dos renglones (el de un acuerdo) no deja una palabra sola en el de abajo. */}
        <h1 className="text-balance text-[clamp(28px,3.4vw,40px)] font-semibold leading-[1.1] tracking-[-0.025em] text-tinta [overflow-wrap:anywhere]">{titulo || convenio.nombre}</h1>
        {convenio.cct ? (
          <span className="whitespace-nowrap rounded-full bg-hoja px-[11px] py-[5px] text-[13px] font-bold text-tinta">CCT {convenio.cct}</span>
        ) : null}
      </div>
      <nav aria-label="Páginas del convenio" className="mt-4 flex flex-wrap gap-2">
        {PESTANAS.map((p) => {
          if (p.id === activa) {
            return (
              <span key={p.id} aria-current="page" className={`${PILDORA} bg-principal text-sobre-principal`}>
                {p.texto}
              </span>
            );
          }
          // Un convenio inactivo todavía no tiene calculadora: se dice, en vez
          // de llevar a una página que no existe o a un formulario vacío.
          if (p.id === "calcular" && sinCalculadora) {
            return (
              <span key={p.id} className={`${PILDORA} border-[1.5px] border-dashed border-borde-pildora font-medium text-tinta-suave`}>
                Calculadora en preparación
              </span>
            );
          }
          return (
            <Link
              key={p.id}
              href={p.href(id)}
              className={`${PILDORA} border-[1.5px] border-borde-pildora bg-papel text-tinta hover:border-borde-hover hover:bg-hoja-hover ${FOCO}`}
            >
              {p.texto}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
