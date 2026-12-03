import { TarjetaConvenio } from "liquidar-ui";

export const LosTresDeHoy = () => (
  <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 300px)", gap: 20, padding: 8 }}>
    <TarjetaConvenio nombre="Camioneros" cct="40/89" escalasHasta="Noviembre 2026" ultimoAcuerdo="01/11/26" href="/calcular/camioneros-cct-40-89" />
    <TarjetaConvenio nombre="Empleados de Comercio" cct="130/75" escalasHasta="Diciembre 2026" ultimoAcuerdo="03/11/26" href="/calcular/comercio-cct-130-75" />
    <TarjetaConvenio nombre="Gastronómicos (UTHGRA)" cct="389/04" escalasHasta="Noviembre 2026" ultimoAcuerdo="24/07/26" href="/calcular/gastronomicos-cct-389-04" />
  </div>
);

export const Compactas = () => (
  <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 250px)", gap: 18, padding: 8 }}>
    <TarjetaConvenio compacta nombre="Camioneros" cct="40/89" escalasHasta="Noviembre 2026" ultimoAcuerdo="01/11/26" />
    <TarjetaConvenio compacta nombre="Empleados de Comercio" cct="130/75" escalasHasta="Diciembre 2026" ultimoAcuerdo="03/11/26" />
    <TarjetaConvenio compacta nombre="Gastronómicos (UTHGRA)" cct="389/04" escalasHasta="Noviembre 2026" ultimoAcuerdo="24/07/26" />
  </div>
);

export const SinEscalasNiAcuerdos = () => (
  <div style={{ width: 300, padding: 8 }}>
    <TarjetaConvenio nombre="Construcción (UOCRA)" cct="76/75" />
  </div>
);
