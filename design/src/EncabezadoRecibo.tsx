export interface EncabezadoReciboProps {
  /** "Simulación de recibo". */
  titulo?: string;
  /** "Camioneros · Noviembre 2026": el convenio y el período CON EL QUE SE CALCULÓ. */
  subtitulo: string;
  /** Si la persona cambió el formulario y el recibo no se pudo recalcular solo: aparece la franja ámbar con "Recalcular", y quien la muestre atenúa el detalle de abajo. */
  desactualizado?: boolean;
  onRecalcular?: () => void;
}

// QUÉ CAMBIÓ Y POR QUÉ (3/12/2026): el rediseño "Portada D", igual que la
// calculadora. La cabecera era una franja casi negra con el sello
// "Estimado"; ahora es una banda del tono de las hojas, como la del período
// en el formulario, y el sello no está. "Recalcular" es una píldora del color
// principal: en ámbar con letra blanca no llegaba al contraste.

/** La cabecera del recibo, una banda sobre `hoja`, y la franja "Cambiaste datos" cuando el recibo ya no corresponde a lo que dice el formulario. */
export function EncabezadoRecibo({ titulo = "Simulación de recibo", subtitulo, desactualizado = false, onRecalcular }: EncabezadoReciboProps) {
  return (
    <div className="overflow-hidden rounded-t-tarjeta">
      <div className="flex items-center justify-between gap-3 border-b border-linea bg-hoja px-5 py-4">
        <div>
          <h2 className="text-[17px] font-semibold text-tinta">{titulo}</h2>
          <p className="mt-0.5 text-[14px] text-tinta-suave">{subtitulo}</p>
        </div>
      </div>
      {desactualizado ? (
        <div role="status" className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-300 bg-amber-50 px-5 py-3 text-[15px] text-amber-900">
          <span>
            <b>Cambiaste datos.</b> Este recibo es de los datos anteriores.
          </span>
          <button
            type="button"
            onClick={onRecalcular}
            className="relative inline-flex min-h-10 items-center rounded-full bg-principal px-4 text-[14px] font-semibold text-sobre-principal transition-[background-color] duration-[180ms] hover:bg-principal-hover focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-principal motion-reduce:transition-none after:absolute after:inset-x-0 after:-inset-y-[2px] after:content-['']"
          >
            Recalcular
          </button>
        </div>
      ) : null}
    </div>
  );
}
