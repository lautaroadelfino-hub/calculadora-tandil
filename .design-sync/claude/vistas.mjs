// Las vistas previas de cada pieza, en JSX: el armador las pasa a JS con esbuild y
// las deja en components/<Pieza>/preview.html. Los textos son los del sitio.

const CAMPO_DE_LA_CALCULADORA =
  "min-h-12 w-full rounded-[14px] border-[1.5px] border-borde-pildora bg-papel px-3.5 text-[16px] text-tinta transition-[border-color] duration-[180ms] hover:border-borde-hover focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-principal motion-reduce:transition-none";
const CAMPO_CON_ERROR =
  "min-h-12 w-full rounded-[14px] border-[1.5px] border-rose-400 bg-rose-50 px-3.5 text-[16px] text-tinta focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-rose-400";

export const VISTAS = [
  {
    pieza: "Boton",
    grupo: "Botones y etiquetas",
    alto: 220,
    jsx: `
const { Boton } = window.LiquidarUI;
function Vista() {
  return (
    <div className="flex flex-col gap-5 p-5">
      <div className="max-w-[360px]"><Boton ancho>Calcular liquidación</Boton></div>
      <div className="flex flex-wrap items-center gap-3">
        <Boton tamano="sm">Enviar reporte</Boton>
        <Boton variante="secundario" tamano="sm">Copiar link</Boton>
        <Boton variante="secundario" tamano="sm">Imprimir o guardar en PDF</Boton>
        <Boton variante="enlace">Reportar error / sugerencia</Boton>
      </div>
      <div className="flex flex-wrap gap-3">
        <Boton tamano="sm" disabled>Enviando…</Boton>
        <Boton variante="secundario" tamano="sm" disabled>Cancelar</Boton>
      </div>
    </div>
  );
}`,
  },
  {
    pieza: "Chip",
    grupo: "Botones y etiquetas",
    alto: 110,
    jsx: `
const { Chip } = window.LiquidarUI;
function Vista() {
  return (
    <div className="flex flex-col gap-3 p-5">
      <div className="flex flex-wrap gap-1.5"><Chip>CCT 40/89</Chip><Chip>CCT 130/75</Chip><Chip>CCT 389/04</Chip></div>
      <div className="flex flex-wrap gap-1.5"><Chip>Escala salarial</Chip><Chip>Acuerdo paritario</Chip><Chip>Homologación</Chip></div>
    </div>
  );
}`,
  },
  {
    pieza: "Aviso",
    grupo: "Avisos y carteles",
    alto: 270,
    jsx: `
const { Aviso } = window.LiquidarUI;
function Vista() {
  return (
    <div className="flex max-w-[560px] flex-col gap-3 p-5">
      <Aviso tono="atencion" titulo="Ojo:">no hay tabla de contribuciones de abril de 2026. Se usó la de septiembre de 2026, que puede tener otras bases o alícuotas.</Aviso>
      <Aviso tono="info">Este convenio no usa la antigüedad: los años que cargaste no cambian el resultado.</Aviso>
      <Aviso tono="error">Error al enviar. Probá nuevamente.</Aviso>
      <Aviso tono="exito">Link copiado.</Aviso>
    </div>
  );
}`,
  },
  {
    pieza: "Modal",
    grupo: "Avisos y carteles",
    alto: 600,
    jsx: `
const { Modal, Boton } = window.LiquidarUI;
const campo = "mt-1.5 block min-h-12 w-full rounded-[14px] border-[1.5px] border-borde-pildora bg-papel px-3.5 text-[16px] text-tinta transition-[border-color] duration-[180ms] placeholder:text-tinta-suave hover:border-borde-hover focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-principal motion-reduce:transition-none";
const etiqueta = "block text-[15px] font-medium text-tinta";
function Vista() {
  return (
    <Modal
      abierto
      titulo="Reportar error / sugerencia"
      descripcion="Contanos qué no funcionó o qué te gustaría mejorar."
      onCerrar={() => {}}
      acciones={<><Boton variante="secundario" tamano="sm">Cancelar</Boton><Boton tamano="sm">Enviar reporte</Boton></>}
    >
      <label className="block">
        <span className={etiqueta}>Tu email (opcional)</span>
        <input type="email" className={campo} placeholder="tu@email.com" />
      </label>
      <label className="block">
        <span className={etiqueta}>Descripción</span>
        <textarea className={campo + " min-h-[120px] py-3"} placeholder="Ej: la antigüedad de Vendedor B con 5 años no coincide con mi recibo de septiembre 2026…" />
      </label>
    </Modal>
  );
}`,
  },
  {
    pieza: "Campo",
    grupo: "Formulario",
    alto: 340,
    jsx: `
const { Campo } = window.LiquidarUI;
const control = ${JSON.stringify(CAMPO_DE_LA_CALCULADORA)};
const conError = ${JSON.stringify(CAMPO_CON_ERROR)};
function Vista() {
  return (
    <div className="flex max-w-[380px] flex-col gap-4 p-5">
      <Campo label="Categoría" htmlFor="categoria">
        <select id="categoria" className={control} defaultValue="Vendedor B">
          <option>Vendedor A</option>
          <option>Vendedor B</option>
          <option>Vendedor C</option>
        </select>
      </Campo>
      <Campo label="Cuota fija de la ART" htmlFor="art_suma_fija" ayuda="Por trabajador y por mes.">
        <input id="art_suma_fija" type="text" inputMode="decimal" className={control} defaultValue="1.200" />
      </Campo>
      <Campo label="Período a liquidar" htmlFor="periodo" error="Elegí el mes que querés liquidar.">
        <select id="periodo" className={conError} defaultValue="" aria-invalid="true" aria-describedby="periodo-error">
          <option value="">—</option>
          <option>Septiembre 2026</option>
        </select>
      </Campo>
    </div>
  );
}`,
  },
  {
    pieza: "CampoNumero",
    grupo: "Formulario",
    alto: 470,
    jsx: `
const { CampoNumero } = window.LiquidarUI;
function Vista() {
  const [horas, setHoras] = React.useState("48");
  const [anios, setAnios] = React.useState("5");
  const [art, setArt] = React.useState("5");
  return (
    <div className="flex max-w-[380px] flex-col gap-4 p-5">
      <CampoNumero id="carga_horaria" label="Horas semanales (jornada completa del CCT: 48)" value={horas} onChange={(e) => setHoras(e.target.value)} />
      <CampoNumero id="antiguedad" label="Años de Antigüedad" value={anios} onChange={(e) => setAnios(e.target.value)} />
      <CampoNumero id="horas_de_mas" label="Horas Semanales (Jornada)" value="54" error="El máximo es 48 hs, la jornada completa." />
      <div className="flex items-start justify-between gap-3">
        <span className="text-[15px] text-tinta">Alícuota de ART<span className="block text-[13px] text-tinta-suave">En %. Típica de la actividad: 5%.</span></span>
        <CampoNumero id="art" label="" value={art} onChange={(e) => setArt(e.target.value)} ancho="corto" />
      </div>
    </div>
  );
}`,
  },
  {
    pieza: "Casilla",
    grupo: "Formulario",
    alto: 400,
    jsx: `
const { Casilla } = window.LiquidarUI;
function Vista() {
  const [larga, setLarga] = React.useState(true);
  const [combustibles, setCombustibles] = React.useState(false);
  const [peligrosos, setPeligrosos] = React.useState(true);
  const [sac, setSac] = React.useState(true);
  const [conyuge, setConyuge] = React.useState(false);
  return (
    <div className="flex max-w-[420px] flex-col gap-4 p-5">
      <div>
        <p className="mb-1.5 text-[15px] font-medium text-tinta">¿Transporta combustibles líquidos? (+15%)</p>
        <Casilla id="combustibles" label="Sí, aplicar" checked={combustibles} onChange={(e) => setCombustibles(e.target.checked)} conMarco />
      </div>
      <div>
        <p className="mb-1.5 text-[15px] font-medium text-tinta">¿Transporta materiales peligrosos? (+20%)</p>
        <Casilla id="materiales_peligrosos" label="Sí, aplicar" checked={peligrosos} onChange={(e) => setPeligrosos(e.target.checked)} conMarco />
      </div>
      <div className="flex flex-col">
        <Casilla id="incluir_sac" label="Incluir SAC (medio aguinaldo)" checked={sac} onChange={(e) => setSac(e.target.checked)} />
        <Casilla id="conyuge" label="Cónyuge / conviviente a cargo" checked={conyuge} onChange={(e) => setConyuge(e.target.checked)} />
      </div>
      <Casilla id="larga_distancia" label="Chofer de larga distancia" descripcion="Más de 100 km. Cobra por kilómetro, sin comida ni viático especial." checked={larga} onChange={(e) => setLarga(e.target.checked)} />
    </div>
  );
}`,
  },
  {
    pieza: "Plegable",
    grupo: "Formulario",
    alto: 720,
    jsx: `
const { Plegable, CampoNumero, Casilla } = window.LiquidarUI;
function Vista() {
  const [art, setArt] = React.useState("5");
  const [conyuge, setConyuge] = React.useState(false);
  const [dias, setDias] = React.useState("22");
  const [asfalto, setAsfalto] = React.useState("0");
  const [bitrenes, setBitrenes] = React.useState(false);
  const renglon = "flex items-start justify-between gap-3";
  const nombre = "text-[15px] text-tinta";
  const aclaracion = "block text-[13px] text-tinta-suave";
  return (
    <div className="flex max-w-[440px] flex-col gap-4 p-5">
      <Plegable titulo="Lo que paga el empleador" tono="indigo" abierto>
        <CampoNumero id="art_alicuota" label="Alícuota de ART" ayuda="En %. Típica de la actividad: 5%." value={art} onChange={(e) => setArt(e.target.value)} />
      </Plegable>
      <Plegable titulo="Ganancias" abierto={false}>
        <Casilla id="conyuge_plegable" label="Cónyuge / conviviente a cargo" checked={conyuge} onChange={(e) => setConyuge(e.target.checked)} />
      </Plegable>
      <div className="space-y-3 rounded-[18px] border border-linea p-4">
        <h2 className="text-[17px] font-semibold text-tinta">Viáticos y otras remuneraciones</h2>
        <div className={renglon}>
          <span className={nombre}>Comida y viático especial<span className={aclaracion}>Por día efectivamente trabajado.</span></span>
          <CampoNumero id="dias_trabajados" label="" value={dias} onChange={(e) => setDias(e.target.value)} ancho="corto" />
        </div>
        <Plegable titulo="Otros conceptos" anidado abierto>
          <div className={renglon}>
            <span className={nombre}>Calentamiento de asfalto<span className={aclaracion}>Por viaje.</span></span>
            <CampoNumero id="viajes_asfalto" label="" value={asfalto} onChange={(e) => setAsfalto(e.target.value)} ancho="corto" />
          </div>
          <Casilla id="bitrenes" label="Adicional bitrenes" descripcion="Conductor de primera a cargo de un bitren." checked={bitrenes} onChange={(e) => setBitrenes(e.target.checked)} />
        </Plegable>
      </div>
    </div>
  );
}`,
  },
  {
    pieza: "TarjetaConvenio",
    grupo: "Portada",
    alto: 720,
    jsx: `
const { TarjetaConvenio } = window.LiquidarUI;
function Vista() {
  return (
    <div className="flex flex-col gap-8 p-5">
      <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-5">
        <TarjetaConvenio nombre="Camioneros" cct="40/89" escalasHasta="Noviembre 2026" ultimoAcuerdo="01/11/26" />
        <TarjetaConvenio nombre="Empleados de Comercio" cct="130/75" escalasHasta="Diciembre 2026" ultimoAcuerdo="03/11/26" />
        <TarjetaConvenio nombre="Gastronómicos (UTHGRA)" cct="389/04" escalasHasta="Noviembre 2026" ultimoAcuerdo="24/07/26" />
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-[18px]">
        <TarjetaConvenio compacta nombre="Camioneros" cct="40/89" escalasHasta="Noviembre 2026" ultimoAcuerdo="01/11/26" />
        <TarjetaConvenio compacta nombre="Empleados de Comercio" cct="130/75" escalasHasta="Diciembre 2026" ultimoAcuerdo="03/11/26" />
        <TarjetaConvenio compacta nombre="Gastronómicos (UTHGRA)" cct="389/04" escalasHasta="Noviembre 2026" ultimoAcuerdo="24/07/26" />
      </div>
    </div>
  );
}`,
  },
  {
    pieza: "BandaResumen",
    grupo: "Recibo",
    alto: 330,
    jsx: `
const { BandaResumen } = window.LiquidarUI;
function Vista() {
  return (
    <div className="flex flex-col gap-5 p-5">
      <div className="max-w-[640px]"><BandaResumen neto={1442051.5} brutoMasNoRemunerativo={1673641.22} costoLaboral={2050459.88} /></div>
      <div className="max-w-[640px]"><BandaResumen neto={1166309.23} brutoMasNoRemunerativo={1426346.94} costoLaboral={null} /></div>
      <div className="max-w-[360px]"><BandaResumen neto={1442051.5} brutoMasNoRemunerativo={1673641.22} costoLaboral={2050459.88} /></div>
    </div>
  );
}`,
  },
  {
    pieza: "EncabezadoRecibo",
    grupo: "Recibo",
    alto: 240,
    jsx: `
const { EncabezadoRecibo } = window.LiquidarUI;
function Vista() {
  return (
    <div className="flex flex-col gap-5 p-5">
      <div className="max-w-[560px] overflow-hidden rounded-tarjeta border border-linea bg-papel shadow-tarjeta-compacta">
        <EncabezadoRecibo subtitulo="Camioneros · Noviembre 2026" />
      </div>
      <div className="max-w-[560px] overflow-hidden rounded-tarjeta border border-linea bg-papel shadow-tarjeta-compacta">
        <EncabezadoRecibo subtitulo="Empleados de Comercio · Septiembre 2026" desactualizado onRecalcular={() => {}} />
      </div>
    </div>
  );
}`,
  },
];
