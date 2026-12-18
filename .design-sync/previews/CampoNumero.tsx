import { CampoNumero } from "liquidar-ui";

export const Completo = () => (
  <div style={{ width: 360, display: "grid", gap: 16 }}>
    <CampoNumero id="carga_horaria" label="Horas semanales (jornada completa del CCT: 48)" value="48" />
    <CampoNumero id="antiguedad" label="Años de antigüedad" value="5" />
  </div>
);

export const ConError = () => (
  <div style={{ width: 360, display: "grid", gap: 16 }}>
    <CampoNumero id="horas_vacias" label="Horas Semanales (Jornada)" value="" error="Cargá las horas semanales que trabaja. La jornada completa de este convenio es de 48 hs." />
    <CampoNumero id="feriados" label="Feriados trabajados" value="99" error="Más de 10 feriados trabajados en un mes no es posible. Van los días feriados, no las horas." />
  </div>
);

export const Corto = () => (
  <div style={{ width: 360, display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
    <span className="text-[15px] text-tinta">
      Alícuota de ART
      <span className="block text-[13px] text-tinta-suave">En %. Típica de la actividad: 5%.</span>
    </span>
    <CampoNumero id="art" label="" value="5" ancho="corto" />
  </div>
);
