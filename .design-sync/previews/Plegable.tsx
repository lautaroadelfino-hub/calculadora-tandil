import { Plegable, CampoNumero, Casilla } from "liquidar-ui";

export const EmpleadorAbierto = () => (
  <div style={{ width: 420 }}>
    <Plegable titulo="Lo que paga el empleador" tono="indigo" abierto>
      <CampoNumero id="art_alicuota" label="Alícuota de ART" ayuda="En %. Típica de la actividad: 5%." value="5" />
    </Plegable>
  </div>
);

/** El bloque de lo que un convenio paga por día, por km, por viaje o por vez: un renglón por concepto y, plegado, lo que casi nadie cobra. */
export const OtrosConceptos = () => (
  <div style={{ width: 420 }}>
    <div className="space-y-3 rounded-[18px] border border-linea p-4">
      <h2 className="text-[17px] font-semibold text-tinta">Viáticos y otras remuneraciones</h2>
      <Casilla id="larga_b" label="Chofer de larga distancia" descripcion="Más de 100 km. Cobra por kilómetro, sin comida ni viático especial." checked={false} />
      <div className="flex items-start justify-between gap-3">
        <span className="text-[15px] text-tinta">
          Comida y viático especial
          <span className="block text-[13px] text-tinta-suave">Por día efectivamente trabajado.</span>
        </span>
        <CampoNumero id="dias_b" label="" value="22" ancho="corto" />
      </div>
      <div className="flex items-start justify-between gap-3">
        <span className="text-[15px] text-tinta">
          Pernoctada
          <span className="block text-[13px] text-tinta-suave">Por noche fuera de su residencia.</span>
        </span>
        <CampoNumero id="pernoctes_b" label="" value="0" ancho="corto" />
      </div>
      <Plegable titulo="Otros conceptos" anidado abierto>
        <div className="flex items-start justify-between gap-3">
          <span className="text-[15px] text-tinta">
            Calentamiento de asfalto
            <span className="block text-[13px] text-tinta-suave">Por viaje.</span>
          </span>
          <CampoNumero id="asfalto_b" label="" value="0" ancho="corto" />
        </div>
        <Casilla id="bitrenes_b" label="Adicional bitrenes" descripcion="Conductor de primera a cargo de un bitren." checked={false} />
      </Plegable>
    </div>
  </div>
);

export const GananciasPlegado = () => (
  <div style={{ width: 420 }}>
    <Plegable titulo="Ganancias" abierto={false}>
      <Casilla id="conyuge_p" label="Cónyuge / conviviente a cargo" checked={false} />
    </Plegable>
  </div>
);
