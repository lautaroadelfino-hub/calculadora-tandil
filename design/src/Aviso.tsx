import type { ReactNode } from "react";

export interface AvisoProps {
  /** Qué clase de aviso: info (un supuesto o algo que no se usó), atencion (ámbar, algo que revisar), error (rosa, algo que frena), exito (lo que salió bien: "Link copiado"). */
  tono?: "info" | "atencion" | "error" | "exito";
  /** Una frase corta en negrita al principio, opcional ("Ojo:", "Cambiaste datos."). */
  titulo?: string;
  children: ReactNode;
  /** Un botón o enlace a la derecha, opcional (por ejemplo "Recalcular"). */
  accion?: ReactNode;
}

// QUÉ CAMBIÓ Y POR QUÉ (3/12/2026): el rediseño "Portada D". Radio 14, como
// los avisos del recibo. Lo informativo y lo que salió bien van sobre `hoja`,
// sin borde ni color; el ámbar y el rosa son los colores con significado de
// la calculadora y se quedan.
const TONOS: Record<NonNullable<AvisoProps["tono"]>, string> = {
  info: "bg-hoja text-tinta",
  atencion: "border border-amber-300 bg-amber-50 text-amber-800",
  error: "border border-rose-300 bg-rose-50 text-rose-800",
  exito: "bg-hoja text-tinta",
};

/** Caja de aviso: ámbar para lo que hay que revisar, rosa para un error, y sobre hoja lo demás. Es lo que el recibo usa para decir que faltó una tabla, que se usó la de otro mes o que un dato no se usó. */
export function Aviso({ tono = "info", titulo, children, accion }: AvisoProps) {
  return (
    <div role={tono === "error" ? "alert" : "status"} className={`flex flex-wrap items-center justify-between gap-2 rounded-[14px] px-3 py-2.5 text-[13px] ${TONOS[tono]}`}>
      <span className="min-w-0 [overflow-wrap:anywhere]">
        {titulo ? <b>{titulo} </b> : null}
        {children}
      </span>
      {accion ? <span className="shrink-0">{accion}</span> : null}
    </div>
  );
}
