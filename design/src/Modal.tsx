import type { ReactNode } from "react";

export interface ModalProps {
  /** Si no está abierto no se dibuja nada. */
  abierto: boolean;
  titulo: string;
  /** La línea debajo del título. */
  descripcion?: string;
  onCerrar?: () => void;
  children: ReactNode;
  /** Los botones del pie, alineados a la derecha (Cancelar, Enviar). */
  acciones?: ReactNode;
}

// QUÉ CAMBIÓ Y POR QUÉ (3/12/2026): el rediseño "Portada D", igual que
// components/ReportModal.jsx. La tarjeta del sitio (radio 24, la sombra de lo
// que va arriba) que sube al abrirse; la ✕ es un botón redondo de 44 px con
// la cruz dibujada. El velo es negro al 50 % y sin esmerilar: es el único
// negro del sitio y lo único semitransparente.

/** El cartel de LiquidAR (el de "Reportar error / sugerencia"): velo negro, una tarjeta que sube al abrirse, título con la ✕ redonda, contenido y acciones. En la app se monta en document.body por encima de la barra. */
export function Modal({ abierto, titulo, descripcion, onCerrar, children, acciones }: ModalProps) {
  if (!abierto) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-titulo"
      className="fixed inset-0 z-[60] flex justify-center overflow-y-auto overscroll-contain bg-black/50 p-4"
    >
      <div role="document" className="my-auto w-full max-w-lg rounded-tarjeta border border-linea bg-papel p-5 text-tinta shadow-tarjeta-arriba motion-safe:animate-subir sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="modal-titulo" className="text-balance text-[22px] font-semibold leading-[1.15] tracking-[-0.02em] sm:text-[24px]">
              {titulo}
            </h2>
            {descripcion ? <p className="mt-1.5 text-[15px] text-tinta-suave">{descripcion}</p> : null}
          </div>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar"
            className="-mr-1 -mt-1 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-[1.5px] border-borde-pildora bg-papel text-tinta transition-[background-color,border-color] duration-[180ms] hover:border-borde-hover hover:bg-hoja-hover focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-principal motion-reduce:transition-none"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        <div className="mt-5 space-y-4">{children}</div>
        {acciones ? <div className="mt-5 flex flex-wrap items-center justify-end gap-2">{acciones}</div> : null}
      </div>
    </div>
  );
}
