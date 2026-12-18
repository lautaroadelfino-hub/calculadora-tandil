import { Casilla } from "liquidar-ui";

export const PreguntaDelConvenio = () => (
  <div style={{ width: 360, display: "grid", gap: 12 }}>
    <Casilla id="peligrosos" label="Sí, aplicar" checked conMarco />
    <Casilla id="combustibles" label="Sí, aplicar" checked={false} conMarco />
  </div>
);

export const ConDescripcion = () => (
  <div style={{ width: 420, display: "grid", gap: 4 }}>
    <Casilla id="larga" label="Chofer de larga distancia" descripcion="Más de 100 km. Cobra por kilómetro, sin comida ni viático especial." checked />
    <Casilla id="bitrenes" label="Adicional bitrenes" descripcion="Conductor de primera a cargo de un bitren." checked={false} />
  </div>
);

export const OpcionSuelta = () => (
  <div style={{ width: 360, display: "grid", gap: 4 }}>
    <Casilla id="sac" label="Incluir SAC (medio aguinaldo)" checked />
    <Casilla id="conyuge" label="Cónyuge / conviviente a cargo" checked={false} />
  </div>
);
