import type { ChangeEventHandler } from "react";
import { Campo } from "./Campo";

export interface CampoNumeroProps {
  id: string;
  label: string;
  /** Lo escrito, tal cual (acepta coma o punto). Se convierte a número al calcular, no al tipear. */
  value: string | number;
  onChange?: ChangeEventHandler<HTMLInputElement>;
  ayuda?: string;
  error?: string;
  /** Ancho: completo (los datos del puesto) o corto (un número al lado de su texto, como la alícuota de ART). */
  ancho?: "completo" | "corto";
  placeholder?: string;
}

// QUÉ CAMBIÓ Y POR QUÉ (3/12/2026): el rediseño "Portada D". Los campos son
// los de la calculadora: 48 px de alto, letra de 16 (en el celular, con
// menos, el navegador agranda la página al tocarlo), radio 14 y borde de
// 1,5 px; el foco, un contorno de 3 px (nada de `outline-none`, que lo
// apaga). Con error, rosa también sin foco.
const CAMPO =
  "min-h-12 rounded-[14px] border-[1.5px] px-3.5 text-[16px] text-tinta transition-[border-color] duration-[180ms] motion-reduce:transition-none focus-visible:outline-[3px] focus-visible:outline-offset-2";
const CAMPO_BIEN = "border-borde-pildora bg-papel hover:border-borde-hover focus-visible:outline-principal";
const CAMPO_MAL = "border-rose-400 bg-rose-50 focus-visible:outline-rose-400";

/** Campo numérico de la calculadora: un input de texto con teclado decimal, de 48 px, rosa con error. Nunca deja que el navegador frene el envío en silencio. */
export function CampoNumero({ id, label, value, onChange, ayuda, error, ancho = "completo", placeholder }: CampoNumeroProps) {
  return (
    <Campo label={label} htmlFor={id} ayuda={ayuda} error={error}>
      <input
        id={id}
        name={id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        aria-invalid={error ? "true" : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={`${CAMPO} ${error ? CAMPO_MAL : CAMPO_BIEN} ${ancho === "corto" ? "w-24 text-center" : "w-full"}`}
      />
    </Campo>
  );
}
