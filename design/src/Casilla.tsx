import type { ChangeEventHandler } from "react";

export interface CasillaProps {
  id: string;
  /** La pregunta o el nombre de la opción. */
  label: string;
  checked: boolean;
  onChange?: ChangeEventHandler<HTMLInputElement>;
  /** Una línea chica debajo: "También sube las contribuciones del empleador." */
  descripcion?: string;
  /** Con marco: la casilla vive en un recuadro del alto de un campo, como las preguntas del convenio ("Sí, aplicar"). Sin marco, es una línea suelta. */
  conMarco?: boolean;
}

// QUÉ CAMBIÓ Y POR QUÉ (3/12/2026): el rediseño "Portada D". El marco es el
// de un campo (48 px, radio 14, borde de 1,5 px) y la casilla toma el color
// principal. Sin marco, la línea mide 44 px: se toca fácil.

/** Casilla de verificación con su texto. En la calculadora, las preguntas sí/no del convenio van con marco y dicen "Sí, aplicar". */
export function Casilla({ id, label, checked, onChange, descripcion, conMarco = false }: CasillaProps) {
  const marco = conMarco
    ? "min-h-12 rounded-[14px] border-[1.5px] border-borde-pildora bg-papel px-3.5 py-1 transition-[border-color] duration-[180ms] hover:border-borde-hover motion-reduce:transition-none"
    : "min-h-11";
  return (
    <label htmlFor={id} className={`flex cursor-pointer items-center gap-2.5 text-[15px] text-tinta ${marco}`}>
      <input id={id} name={id} type="checkbox" checked={checked} onChange={onChange} className="h-[18px] w-[18px] shrink-0 cursor-pointer accent-principal focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-principal" />
      <span>
        {label}
        {descripcion ? <span className="block text-[13px] text-tinta-suave">{descripcion}</span> : null}
      </span>
    </label>
  );
}
