import { Boton } from "liquidar-ui";

export const Primario = () => (
  <div style={{ width: 360 }}>
    <Boton ancho>Calcular liquidación</Boton>
  </div>
);

export const Variantes = () => (
  <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
    <Boton tamano="sm">Enviar reporte</Boton>
    <Boton variante="secundario" tamano="sm">Copiar link</Boton>
    <Boton variante="secundario" tamano="sm">Imprimir o guardar en PDF</Boton>
    <Boton variante="enlace">Reportar error / sugerencia</Boton>
  </div>
);

export const Deshabilitado = () => (
  <div style={{ display: "flex", gap: 12 }}>
    <Boton tamano="sm" disabled>Enviando…</Boton>
    <Boton variante="secundario" tamano="sm" disabled>Cancelar</Boton>
  </div>
);
