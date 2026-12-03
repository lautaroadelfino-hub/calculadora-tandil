import { Aviso } from "liquidar-ui";

export const TablaDeOtroMes = () => (
  <div style={{ width: 520 }}>
    <Aviso tono="atencion" titulo="Ojo:">
      no hay tabla de contribuciones de abril de 2026. Se usó la de septiembre de 2026, que puede tener otras bases o alícuotas.
    </Aviso>
  </div>
);

export const UnDatoQueNoSeUso = () => (
  <div style={{ width: 520 }}>
    <Aviso tono="info">
      Este convenio no usa la antigüedad: los años que cargaste no cambian el resultado.
    </Aviso>
  </div>
);

export const Error = () => (
  <div style={{ width: 520 }}>
    <Aviso tono="error">Error al enviar. Probá nuevamente.</Aviso>
  </div>
);

export const Exito = () => (
  <div style={{ width: 520 }}>
    <Aviso tono="exito">Link copiado.</Aviso>
  </div>
);
