import type { ReactNode } from "react";

export interface ChipProps {
  children: ReactNode;
}

// QUÉ CAMBIÓ Y POR QUÉ (3/12/2026): el rediseño "Portada D". Hay un solo
// chip, en píldora y sin colores (`CHIP` de components/piel.js): los chips de
// colores están entre "lo que no va" de docs/diseno.md. Se fue `tono`.

/** Etiqueta en píldora: "CCT 40/89", "Escala salarial". Una sola, sin colores. Envuelve si no entra; nunca se corta con puntos suspensivos. */
export function Chip({ children }: ChipProps) {
  return (
    <span className="inline-block rounded-full bg-hoja px-[11px] py-[5px] text-[13px] font-bold text-tinta [overflow-wrap:anywhere]">
      {children}
    </span>
  );
}
