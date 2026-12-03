import type { ReactNode } from "react";

export interface CampoProps {
  /** El texto del label, asociado al control por htmlFor. */
  label: string;
  /** El id del control que envuelve (el label apunta a él). */
  htmlFor: string;
  /** Una aclaración corta debajo del label: "Por trabajador y por mes." */
  ayuda?: string;
  /** El mensaje de error debajo del control. Con error, el control se pinta en rosa. */
  error?: string;
  /** El control: un input, un select, o lo que sea. Su clase está en el README ("Campos"). */
  children: ReactNode;
}

// QUÉ CAMBIÓ Y POR QUÉ (3/12/2026): el rediseño "Portada D". El label es de
// 15 px y el error de 13, en rosa, como en la calculadora.

/** Un campo del formulario: label arriba, control, y el error debajo. */
export function Campo({ label, htmlFor, ayuda, error, children }: CampoProps) {
  return (
    <div className="flex flex-col">
      <label htmlFor={htmlFor} className="mb-1.5 text-[15px] font-medium text-tinta">
        {label}
        {ayuda ? <span className="block text-[13px] font-normal text-tinta-suave">{ayuda}</span> : null}
      </label>
      {children}
      {error ? (
        <span id={`${htmlFor}-error`} className="mt-1.5 text-[13px] text-rose-700">
          {error}
        </span>
      ) : null}
    </div>
  );
}
