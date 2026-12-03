import { Plegable, CampoNumero, Casilla } from "liquidar-ui";

export const EmpleadorAbierto = () => (
  <div style={{ width: 420 }}>
    <Plegable titulo="Lo que paga el empleador" tono="indigo" abierto>
      <CampoNumero id="art_alicuota" label="Alícuota de ART" ayuda="En %. Típica de la actividad: 5%." value="5" />
    </Plegable>
  </div>
);

export const GananciasPlegado = () => (
  <div style={{ width: 420 }}>
    <Plegable titulo="Ganancias" abierto={false}>
      <Casilla id="conyuge_p" label="Cónyuge / conviviente a cargo" checked={false} />
    </Plegable>
  </div>
);
