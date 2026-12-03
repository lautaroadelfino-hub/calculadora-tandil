import { BandaResumen } from "liquidar-ui";

export const Completa = () => (
  <div style={{ width: 640 }}>
    <BandaResumen neto={1442051.5} brutoMasNoRemunerativo={1673641.22} costoLaboral={2050459.88} />
  </div>
);

export const SinTablaDeContribuciones = () => (
  <div style={{ width: 640 }}>
    <BandaResumen neto={1166309.23} brutoMasNoRemunerativo={1426346.94} costoLaboral={null} />
  </div>
);

export const Angosta = () => (
  <div style={{ width: 360 }}>
    <BandaResumen neto={1442051.5} brutoMasNoRemunerativo={1673641.22} costoLaboral={2050459.88} />
  </div>
);
