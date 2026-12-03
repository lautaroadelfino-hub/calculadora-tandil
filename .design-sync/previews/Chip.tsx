import { Chip } from "liquidar-ui";

export const ElCct = () => (
  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
    <Chip>CCT 40/89</Chip>
    <Chip>CCT 130/75</Chip>
  </div>
);

export const ElTipoDeUnAcuerdo = () => (
  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
    <Chip>Escala salarial</Chip>
    <Chip>Acuerdo paritario</Chip>
    <Chip>Homologación</Chip>
  </div>
);
