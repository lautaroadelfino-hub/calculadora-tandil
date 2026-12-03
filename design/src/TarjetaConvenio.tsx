export interface TarjetaConvenioProps {
  /** El nombre del convenio, título de la tarjeta: "Camioneros", "Empleados de Comercio". */
  nombre: string;
  /** El número del convenio colectivo, sin el prefijo: "40/89". */
  cct?: string;
  /** Hasta qué mes hay escalas cargadas: "Noviembre 2026". Si no se sabe, el renglón no se dibuja. */
  escalasHasta?: string;
  /** La fecha del último acuerdo publicado, corta: "03/11/26". Si no hay, el renglón no se dibuja. */
  ultimoAcuerdo?: string;
  /** Compacta: la de la portada con 7 convenios o más (cuatro por fila desde 1200 px). Hasta 6, la grande. */
  compacta?: boolean;
  /** Adónde lleva el cuerpo de la tarjeta: la calculadora del convenio. */
  href?: string;
  hrefAcuerdos?: string;
  hrefNovedades?: string;
  /** El texto del botón lleno. */
  accion?: string;
}

// QUÉ CAMBIÓ Y POR QUÉ (3/12/2026): el rediseño "Portada D", igual que
// components/Portada.jsx. Tarjeta blanca con el chip del CCT, el nombre, los
// renglones de datos y "Calcular" lleno; abajo, "Acuerdos" y "Novedades" con
// borde. Con el mouse encima sube 6 px. Se fue el color del sector (`color`):
// la portada es una sola grilla alfabética, con un solo color de marca.

const TARJETA = "flex min-w-0 flex-col bg-papel transition-[translate,box-shadow] duration-[280ms] ease-suave hover:-translate-y-[6px] hover:shadow-tarjeta-arriba motion-reduce:transition-none";
// Al cargar suben 22 px, las cuatro primeras escalonadas; sólo con transform.
const ENTRADA = "motion-safe:animate-subir nth-2:[animation-delay:80ms] nth-3:[animation-delay:160ms] nth-4:[animation-delay:240ms]";
const PILDORA = "flex cursor-pointer items-center justify-center rounded-full [transition:background-color_.18s,border-color_.18s,scale_.12s] active:scale-[.98] motion-reduce:transition-none";
const PRINCIPAL = "bg-principal font-bold text-sobre-principal hover:bg-principal-hover group-hover/cuerpo:bg-principal-hover";
const SUAVE = "border-[1.5px] border-borde-pildora bg-papel font-semibold text-tinta hover:border-borde-hover hover:bg-hoja-hover";
const NOMBRE = "font-bold [overflow-wrap:anywhere] first:mt-0";
const CHIP = "self-start rounded-full bg-hoja font-bold [overflow-wrap:anywhere]";
const RENGLON = "flex justify-between border-t border-linea";
const FOCO = "focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-principal";

const PIEZAS = {
  grande: {
    tarjeta: `${TARJETA} rounded-tarjeta p-[26px] shadow-tarjeta`,
    chip: `${CHIP} px-3 py-1.5 text-[13px]`,
    nombre: `${NOMBRE} mt-[18px] text-[25px] leading-[1.15] tracking-[-0.02em]`,
    datos: "mt-auto pt-4",
    renglon: `${RENGLON} gap-3 py-[11px] text-[15px]`,
    principal: `${PILDORA} ${PRINCIPAL} mt-4 h-[50px] text-[16px]`,
    dos: "mt-2.5 grid grid-cols-2 gap-2.5",
    suave: `${PILDORA} ${SUAVE} h-11 text-[14px]`,
  },
  compacta: {
    tarjeta: `${TARJETA} rounded-tarjeta-compacta border border-linea p-[22px] shadow-tarjeta-compacta`,
    chip: `${CHIP} px-[11px] py-[5px] text-[13px]`,
    nombre: `${NOMBRE} mt-[14px] text-[20px] leading-[1.2] tracking-[-0.015em]`,
    datos: "mt-auto pt-[14px]",
    renglon: `${RENGLON} gap-2.5 py-[9px] text-[14px]`,
    principal: `${PILDORA} ${PRINCIPAL} mt-2.5 h-[46px] text-[15px]`,
    dos: "mt-2 grid grid-cols-2 gap-2",
    // Se ven de 40 px; un borde invisible de 3,5 px arriba y abajo (contado desde adentro del borde) completa los 44 que se tocan.
    suave: `${PILDORA} ${SUAVE} relative h-10 text-[13.5px] after:absolute after:inset-x-0 after:-inset-y-[3.5px] after:content-['']`,
  },
};

/** La tarjeta de un convenio en la portada: chip del CCT, el nombre, hasta cuándo hay escalas y el último acuerdo, "Calcular", y abajo "Acuerdos" y "Novedades". Tres links, ninguno adentro de otro. */
export function TarjetaConvenio({
  nombre,
  cct,
  escalasHasta,
  ultimoAcuerdo,
  compacta = false,
  href = "#",
  hrefAcuerdos = "#",
  hrefNovedades = "#",
  accion = "Calcular",
}: TarjetaConvenioProps) {
  const p = compacta ? PIEZAS.compacta : PIEZAS.grande;
  return (
    <article className={`${p.tarjeta} ${ENTRADA}`}>
      <a href={href} className={`group/cuerpo flex min-w-0 flex-1 flex-col ${FOCO}`}>
        {cct ? <span className={p.chip}>CCT {cct}</span> : null}
        <h3 className={p.nombre}>{nombre}</h3>
        <div className={p.datos}>
          {escalasHasta ? (
            <div className={p.renglon}>
              <span className="text-tinta-suave">Escalas hasta</span>
              <span className="whitespace-nowrap font-semibold">{escalasHasta}</span>
            </div>
          ) : null}
          {ultimoAcuerdo ? (
            <div className={p.renglon}>
              <span className="text-tinta-suave">Último acuerdo</span>
              <span className="whitespace-nowrap font-semibold">{ultimoAcuerdo}</span>
            </div>
          ) : null}
          <span className={p.principal}>{accion}</span>
        </div>
      </a>
      <div className={p.dos}>
        <a href={hrefAcuerdos} aria-label={`Acuerdos de ${nombre}`} className={`${p.suave} ${FOCO}`}>
          Acuerdos
        </a>
        <a href={hrefNovedades} aria-label={`Novedades de ${nombre}`} className={`${p.suave} ${FOCO}`}>
          Novedades
        </a>
      </div>
    </article>
  );
}
