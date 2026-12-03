import { Campo } from "liquidar-ui";

// La clase de un campo o un desplegable de la calculadora (la misma de CampoNumero).
const select =
  "min-h-12 w-full rounded-[14px] border-[1.5px] border-borde-pildora bg-papel px-3.5 text-[16px] text-tinta transition-[border-color] duration-[180ms] hover:border-borde-hover focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-principal motion-reduce:transition-none";
const selectConError =
  "min-h-12 w-full rounded-[14px] border-[1.5px] border-rose-400 bg-rose-50 px-3.5 text-[16px] text-tinta focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-rose-400";

export const ConDesplegable = () => (
  <div style={{ width: 360 }}>
    <Campo label="Categoría" htmlFor="categoria">
      <select id="categoria" className={select} defaultValue="Vendedor B">
        <option>Vendedor A</option>
        <option>Vendedor B</option>
        <option>Vendedor C</option>
      </select>
    </Campo>
  </div>
);

export const ConAclaracion = () => (
  <div style={{ width: 360 }}>
    <Campo label="Cuota fija de la ART" htmlFor="art_suma_fija" ayuda="Por trabajador y por mes.">
      <input id="art_suma_fija" type="text" inputMode="decimal" className={select} defaultValue="1.200" />
    </Campo>
  </div>
);

export const ConError = () => (
  <div style={{ width: 360 }}>
    <Campo label="Período a liquidar" htmlFor="periodo" error="Elegí el mes que querés liquidar.">
      <select id="periodo" className={selectConError} defaultValue="">
        <option value="">—</option>
        <option>Septiembre 2026</option>
      </select>
    </Campo>
  </div>
);
