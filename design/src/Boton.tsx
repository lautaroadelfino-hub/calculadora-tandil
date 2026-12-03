import type { ReactNode, ButtonHTMLAttributes } from "react";

export interface BotonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className"> {
  /** El peso visual: primario (lleno, la acción principal de la pantalla), secundario (con borde, las demás acciones) o enlace (texto subrayado). */
  variante?: "primario" | "secundario" | "enlace";
  /** Tamaño: md es el de "Calcular liquidación" (52 px); sm, el de las demás acciones (44 px). */
  tamano?: "md" | "sm";
  /** Ocupa todo el ancho (en la calculadora, el botón principal siempre lo hace). */
  ancho?: boolean;
  children: ReactNode;
}

// QUÉ CAMBIÓ Y POR QUÉ (3/12/2026): el rediseño "Portada D". Los botones van
// en píldora (rounded-full): el lleno en el color principal y el otro con
// borde, como `BOTON_PRINCIPAL` y `BOTON_SUAVE` de components/piel.js. Se fue
// la variante "peligro" (roja): ninguna pantalla pública la usa.
const VARIANTES: Record<NonNullable<BotonProps["variante"]>, string> = {
  primario: "rounded-full bg-principal font-bold text-sobre-principal hover:bg-principal-hover",
  secundario: "rounded-full border-[1.5px] border-borde-pildora bg-papel font-semibold text-tinta hover:border-borde-hover hover:bg-hoja-hover",
  enlace: "rounded-[4px] font-semibold text-tinta underline decoration-borde-hover underline-offset-4 hover:decoration-tinta",
};
const TAMANOS: Record<NonNullable<BotonProps["tamano"]>, string> = {
  md: "inline-flex h-[52px] items-center justify-center px-5 text-[16px]",
  sm: "inline-flex min-h-11 items-center justify-center px-[18px] py-2 text-[15px]",
};
/** Color en 0,18 s y, al apretar, se achica apenas; con animaciones reducidas, nada. */
const MOVIMIENTO = "[transition:background-color_.18s,border-color_.18s,scale_.12s] active:scale-[.98] motion-reduce:transition-none";
/** El foco: un contorno de 3 px del color principal. */
const FOCO = "focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-principal";

/** Botón de LiquidAR, en píldora: el primario es lleno; el secundario, con borde; el enlace es sólo texto subrayado. */
export function Boton({ variante = "primario", tamano = "md", ancho = false, children, type = "button", ...resto }: BotonProps) {
  const forma = variante === "enlace" ? "text-[15px]" : `${TAMANOS[tamano]} text-center ${MOVIMIENTO}`;
  return (
    <button
      type={type}
      className={`${VARIANTES[variante]} ${forma} ${ancho ? "w-full" : ""} ${FOCO} disabled:cursor-not-allowed disabled:opacity-60`}
      {...resto}
    >
      {children}
    </button>
  );
}
