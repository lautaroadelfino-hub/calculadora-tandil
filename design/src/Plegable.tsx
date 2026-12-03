import type { ReactNode } from "react";

export interface PlegableProps {
  /** El título de la sección: "Ganancias", "Lo que paga el empleador". */
  titulo: string;
  /** Lo que dice el costado derecho cuando está plegado. */
  textoPlegado?: string;
  /** Lo que dice cuando está abierto. */
  textoAbierto?: string;
  /** Si arranca abierto. */
  abierto?: boolean;
  /** Color del marco: indigo para lo que paga el empleador, neutro para lo demás. */
  tono?: "indigo" | "neutro";
  children: ReactNode;
}

// QUÉ CAMBIÓ Y POR QUÉ (3/12/2026): el rediseño "Portada D". Una parte de
// radio 18 con el título de 17 px en 600 (sin mayúsculas chiquitas), y el
// costado dice "Ver" u "Ocultar", como en la calculadora. La fila de arriba
// mide 44 px y lleva el contorno del foco.
const TONOS = {
  indigo: { caja: "border-indigo-200 bg-indigo-50", titulo: "text-indigo-700", pista: "text-indigo-700" },
  neutro: { caja: "border-linea", titulo: "text-tinta", pista: "text-tinta-suave" },
};

/** Sección plegable del formulario (details/summary nativo), con "Ver" y "Ocultar". Guarda los campos que ya tienen un valor razonable, para que no estorben entre la persona y el botón de calcular. */
export function Plegable({ titulo, textoPlegado = "Ver", textoAbierto = "Ocultar", abierto = true, tono = "neutro", children }: PlegableProps) {
  const t = TONOS[tono];
  return (
    <details open={abierto} className={`group space-y-3 rounded-[18px] border p-4 ${t.caja}`}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-[10px] focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-principal [&::-webkit-details-marker]:hidden">
        <h2 className={`text-[17px] font-semibold ${t.titulo}`}>{titulo}</h2>
        <span className={`text-[14px] font-semibold ${t.pista}`}>
          <span className="group-open:hidden">{textoPlegado}</span>
          <span className="hidden group-open:inline">{textoAbierto}</span>
        </span>
      </summary>
      {children}
    </details>
  );
}
