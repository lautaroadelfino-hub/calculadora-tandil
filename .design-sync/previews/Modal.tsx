import { Modal, Boton } from "liquidar-ui";

// Los campos del cartel: los de la calculadora (48 px, letra de 16).
const campo =
  "mt-1.5 block min-h-12 w-full rounded-[14px] border-[1.5px] border-borde-pildora bg-papel px-3.5 text-[16px] text-tinta transition-[border-color] duration-[180ms] placeholder:text-tinta-suave hover:border-borde-hover focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-principal motion-reduce:transition-none";
const etiqueta = "block text-[15px] font-medium text-tinta";

export const ReportarError = () => (
  <div style={{ position: "relative", width: 720, height: 520 }}>
    <Modal
      abierto
      titulo="Reportar error / sugerencia"
      descripcion="Contanos qué no funcionó o qué te gustaría mejorar."
      acciones={
        <>
          <Boton variante="secundario" tamano="sm">Cancelar</Boton>
          <Boton tamano="sm">Enviar reporte</Boton>
        </>
      }
    >
      <label className="block">
        <span className={etiqueta}>Tu email (opcional)</span>
        <input type="email" className={campo} placeholder="tu@email.com" readOnly />
      </label>
      <label className="block">
        <span className={etiqueta}>Descripción</span>
        <textarea className={`${campo} min-h-[120px] py-3`} placeholder="Ej: la antigüedad de Vendedor B con 5 años no coincide con mi recibo de septiembre 2026…" readOnly />
      </label>
    </Modal>
  </div>
);
