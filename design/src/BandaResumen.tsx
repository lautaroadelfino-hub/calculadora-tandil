import { money } from "./formato";

export interface BandaResumenProps {
  /** Lo que recibe el trabajador. Es el número grande, sobre el color principal. */
  neto: number;
  /** Remuneración bruta más lo no remunerativo, antes de los descuentos. */
  brutoMasNoRemunerativo: number;
  /** Lo que paga el empleador por mes. Si no hay tabla de contribuciones, se omite y la caja lo dice. */
  costoLaboral?: number | null;
}

// QUÉ CAMBIÓ Y POR QUÉ (3/12/2026): el rediseño "Portada D", igual que la
// calculadora. El neto va sobre el color principal; el bruto, sobre `hoja`;
// el costo, en índigo (lo que paga el empleador). Sin rótulos en mayúsculas
// y sin la línea chica de abajo de cada número. Las tres cajas se ponen en
// fila según el ancho de la banda, no de la pantalla (consulta de
// contenedor): en una columna angosta se apilan.

/** Los dos números que cada uno vino a buscar, arriba del recibo: el neto para el empleado, el costo total para el empleador. Tres cajas que se apilan cuando no entran. */
export function BandaResumen({ neto, brutoMasNoRemunerativo, costoLaboral }: BandaResumenProps) {
  return (
    <div className="@container">
      <div className="grid grid-cols-1 gap-2 @lg:grid-cols-3">
        <div className="rounded-[18px] bg-principal px-4 py-3.5 text-sobre-principal">
          <div className="text-[14px] font-semibold">Neto a cobrar</div>
          <div className="text-xl font-black leading-tight tabular-nums @2xl:text-2xl">{money(neto)}</div>
        </div>
        <div className="rounded-[18px] bg-hoja px-4 py-3.5">
          <div className="text-[14px] font-semibold text-tinta-suave">Bruto + no remunerativo</div>
          <div className="text-lg font-bold leading-tight text-tinta tabular-nums">{money(brutoMasNoRemunerativo)}</div>
        </div>
        <div className="rounded-[18px] bg-indigo-50 px-4 py-3.5">
          <div className="text-[14px] font-semibold text-indigo-700">Costo laboral total</div>
          <div className="text-lg font-bold leading-tight text-indigo-900 tabular-nums">{costoLaboral != null ? money(costoLaboral) : "—"}</div>
          {costoLaboral == null ? <div className="text-[13px] text-indigo-700">Sin tabla de contribuciones.</div> : null}
        </div>
      </div>
    </div>
  );
}
