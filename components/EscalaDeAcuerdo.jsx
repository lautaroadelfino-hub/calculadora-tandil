// components/EscalaDeAcuerdo.jsx
// La escala de un acuerdo en su propia página: los básicos por categoría de
// cada mes, qué cambió respecto del mes anterior y, si el convenio los tiene,
// los viáticos del mes. Componente de servidor: es HTML, sin estado.
//
// POR QUÉ EXISTE: la página traía el título y el botón del PDF, y ningún
// número. Lo que la gente busca ("escala salarial camioneros noviembre 2026")
// es la tabla. Qué meses van en cada página lo decide lib/escalasDeAcuerdo.js.
//
// La forma es la de una planilla: categorías a la izquierda, un mes por
// columna, importes a la derecha con los dígitos alineados. Con muchos meses
// en el celular la tabla se desliza y la categoría queda fija. Los importes
// van sin "$": el pie de la tabla dice que son pesos.
//
// QUÉ CAMBIÓ Y POR QUÉ (1/12/2026): la piel del rediseño "Portada D" (Fase 4
// del plan, docs/diseno.md). Los colores pasan a nombrarse por su función (de
// noche cambian solos): el mes en curso y las zonas van sobre `hoja`, el verde
// claro de los chips, y la fila con el mouse encima sobre `hoja-hover`. La
// letra de la tabla sube de 14 a 15 px en la compu (en el celular sigue en 13:
// es lo que deja entrar tres meses sin deslizar). No cambian la forma de la
// planilla, los textos ni los números.
//
// Desde el 21/12/2026 la usa también la página del convenio, con el mes que
// rige y el de al lado: ahí lleva un botón junto al título (`accion`). Ese
// día se midió que tres meses entran a 390 px sólo si los importes no llevan
// centavos; con centavos, o a 360 px, la tabla se desliza.
import Link from "@/components/Link";
import { nombreDeLosMeses } from "@/lib/escalasDeAcuerdo";
import { FOCO, LINK_DE_TEXTO, TITULO_DE_SECCION } from "@/components/piel";

const numero = (minimo, maximo = minimo) => (n) =>
  n === null || n === undefined ? "—" : Number(n).toLocaleString("es-AR", { minimumFractionDigits: minimo, maximumFractionDigits: maximo });

/** "Personal Auxiliar A": la última palabra corta no se queda sola en el renglón de abajo. */
const sinHuerfana = (texto) => String(texto).replace(/ (\S{1,3})$/, "\u00a0$1");

const LINK = `${LINK_DE_TEXTO} ${FOCO}`;

/**
 * Una tabla con una fila por concepto y una columna por mes.
 * @param titulo        el título de la tabla, adentro del recuadro (las tablas
 *                      secundarias; la de básicos lleva el h2 de la sección)
 * @param descripcion   para lectores de pantalla
 * @param encabezado    el nombre de la primera columna
 * @param columnas      [{ id, nombre }] los meses
 * @param grupos        [{ zona|null, filas: [{ nombre, aclaracion?, valores: [] }] }]
 * @param formato       de número a texto
 * @param periodoEnCurso el mes de hoy, si está entre las columnas: se marca
 */
function Planilla({ titulo, descripcion, encabezado, columnas, grupos, formato, periodoEnCurso }) {
  // La raya vertical sólo hace falta cuando la tabla puede deslizarse: separa
  // la categoría fija de los importes que pasan por debajo. Es del color de
  // las líneas y lo toma de su variable: escrito en hexadecimal, de noche
  // quedaba una raya clara sobre la tabla oscura (30/11/2026).
  const fija = columnas.length > 3 ? " shadow-[1px_0_0_0_var(--color-linea)]" : "";
  return (
    <div className="overflow-hidden rounded-tarjeta-compacta border border-linea bg-papel">
      {/* El título va adentro del recuadro: así dos tablas lado a lado empiezan a la misma altura. */}
      {titulo ? <h3 className="border-b border-linea px-2 py-3 text-[15px] font-semibold text-tinta sm:px-[18px]">{titulo}</h3> : null}
      <div className="overflow-x-auto">
      <table className="w-full border-collapse text-[13px] sm:text-[15px]">
        <caption className="sr-only">{descripcion}</caption>
        <thead>
          <tr className="border-b border-borde-pildora text-[13px] text-tinta-suave">
            <th scope="col" className={`sticky left-0 z-10 min-w-[6.75rem] bg-papel px-2 py-3 text-left align-bottom font-semibold sm:px-[18px]${fija}`}>
              {encabezado}
            </th>
            {columnas.map((c) => (
              <th
                key={c.id}
                scope="col"
                // El nombre del mes puede partirse en dos renglones ("Noviembre" / "2026"):
                // en el celular es lo que deja entrar tres meses sin deslizar.
                className={`px-2 py-3 text-right align-bottom font-semibold sm:px-[18px] sm:whitespace-nowrap ${c.id === periodoEnCurso ? "bg-hoja text-tinta" : ""}`}
              >
                {c.nombre}
                {c.id === periodoEnCurso ? <span className="block text-[12px] font-medium text-tinta-suave">este mes</span> : null}
              </th>
            ))}
          </tr>
        </thead>
        {grupos.map((g) => (
          <tbody key={g.zona || "todas"}>
            {g.zona ? (
              <tr>
                <th scope="rowgroup" colSpan={columnas.length + 1} className="border-b border-linea bg-hoja px-2 py-2 text-left text-[13px] font-bold text-tinta sm:px-[18px]">
                  {g.zona}
                </th>
              </tr>
            ) : null}
            {g.filas.map((f) => (
              <tr key={f.nombre} className="group border-b border-linea last:border-b-0">
                <th scope="row" className={`sticky left-0 bg-papel px-2 py-2 text-left font-normal text-tinta group-hover:bg-hoja-hover sm:px-[18px]${fija}`}>
                  {sinHuerfana(f.nombre)}
                  {f.aclaracion ? <span className="block text-[13px] text-tinta-suave">{f.aclaracion}</span> : null}
                </th>
                {f.valores.map((v, i) => (
                  <td
                    key={columnas[i].id}
                    className={`px-2 py-2 text-right tabular-nums whitespace-nowrap text-tinta sm:px-[18px] ${
                      columnas[i].id === periodoEnCurso ? "bg-hoja font-semibold" : "group-hover:bg-hoja-hover"
                    }`}
                  >
                    {formato(v)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        ))}
      </table>
      </div>
    </div>
  );
}

/**
 * @param vista        lo que arma vistaDeEscalas(), o null si esta página no muestra escalas
 * @param enOtraPagina [{ acuerdo, periodos }] los meses de la vigencia que se ven en otro acuerdo
 * @param convenio     { nombre, cct }
 * @param convenioId   el id de la URL
 * @param accion       un botón al lado del título, si la página lo necesita
 */
export default function EscalaDeAcuerdo({ vista, enOtraPagina = [], convenio, convenioId, accion = null }) {
  if (!vista && !enOtraPagina.length) return null;
  const id = encodeURIComponent(convenioId);
  const deConvenio = convenio && convenio.nombre ? ` de ${convenio.nombre}` : "";
  const otrosMeses = nombreDeLosMeses(enOtraPagina.flatMap((o) => o.periodos).sort());
  const otros = enOtraPagina.length ? (
    <ul className="mt-2 space-y-2 text-[15px]">
      {enOtraPagina.map(({ acuerdo }) => (
        <li key={acuerdo.id}>
          <Link href={`/acuerdos/${id}/${acuerdo.slug}`} className={LINK}>{acuerdo.titulo}</Link>
        </li>
      ))}
    </ul>
  ) : null;

  if (!vista) {
    return (
      <section aria-labelledby="escalas-del-acuerdo" className="mt-8">
        <h2 id="escalas-del-acuerdo" className={TITULO_DE_SECCION}>Dónde están los básicos</h2>
        <p className="mt-1.5 text-[15px] text-tinta-suave">Los de {otrosMeses} están en:</p>
        {otros}
      </section>
    );
  }

  const { tabla, resumen, valores, periodoEnCurso } = vista;
  const unMes = tabla.periodos.length === 1;
  const conFrases = resumen.filter((r) => r.frases.length);
  const basicos = tabla.grupos.map((g) => ({ zona: g.zona, filas: g.filas.map((f) => ({ nombre: f.categoria, valores: f.basico })) }));
  const noRemunerativos = tabla.grupos.map((g) => ({ zona: g.zona, filas: g.filas.map((f) => ({ nombre: f.categoria, valores: f.noRemunerativo })) }));
  // Un mes puede pagar varias (Gastronómicos, diciembre de 2026): ahí la tabla da el total del mes.
  const tituloNoRemunerativo = tabla.variasSumas ? "Total no remunerativo por categoría" : "Suma no remunerativa por categoría";
  // Con varios meses, lo de cada uno va después de la tabla: primero los
  // números, que es a lo que se viene. Con uno solo es un renglón y va arriba.
  const mesPorMes = !unMes && conFrases.length ? (
    <div>
      <h3 className="text-[17px] font-semibold text-tinta">Mes por mes</h3>
      <ul className="mt-2 max-w-prose space-y-2.5 text-[15px] leading-relaxed text-tinta-suave">
        {conFrases.map((r) => (
          <li key={r.periodo}>
            <span className="font-semibold text-tinta">{r.nombre}.</span> {r.frases.join(" ")}
          </li>
        ))}
      </ul>
    </div>
  ) : null;
  const viaticos = valores.length ? (
    <Planilla
      titulo="Viáticos y adicionales"
      descripcion={`Viáticos y adicionales${deConvenio}, ${vista.meses}, en pesos`}
      encabezado="Concepto"
      columnas={tabla.periodos}
      grupos={[{ zona: null, filas: valores.map((v) => ({ nombre: v.nombre, aclaracion: v.unidad, valores: v.valores })) }]}
      formato={numero(2, 5)}
      periodoEnCurso={periodoEnCurso}
    />
  ) : null;
  // En la compu, hasta cuatro meses dejan lugar al costado para los viáticos y
  // el detalle de cada mes; con más, la tabla necesita todo el ancho. En el
  // celular va todo en una columna, en este mismo orden.
  // `grid-cols-1` es una columna que se puede achicar (`minmax(0, 1fr)`). Sin
  // eso, en el celular la columna tomaba el ancho de la tabla más ancha y la
  // tarjeta se salía de la pantalla; como la página recorta lo que se sale, el
  // último mes quedaba cortado y no había cómo deslizarlo (21/12/2026).
  const alCostado = tabla.periodos.length <= 4 && (mesPorMes || viaticos);

  return (
    <section aria-labelledby="escalas-del-acuerdo" className="mt-8">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <h2 id="escalas-del-acuerdo" className={TITULO_DE_SECCION}>Básicos de {vista.meses}</h2>
        {accion}
      </div>
      {unMes && conFrases.length ? <p className="mt-1.5 max-w-prose text-[15px] text-tinta-suave">{conFrases[0].frases.join(" ")}</p> : null}

      <div className={alCostado ? "mt-4 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start" : "mt-4 space-y-6"}>
        <div className={`space-y-6 ${!alCostado && tabla.periodos.length <= 2 ? "max-w-2xl" : ""}`}>
          <div>
            <Planilla
              descripcion={`Básico mensual por categoría${deConvenio}, ${vista.meses}, en pesos`}
              encabezado="Categoría"
              columnas={tabla.periodos}
              grupos={basicos}
              formato={numero(tabla.decimales)}
              periodoEnCurso={periodoEnCurso}
            />
            <p className="mt-2.5 max-w-prose text-[13px] leading-relaxed text-tinta-suave">
              Básico mensual de jornada completa, en pesos. Son los importes con los que liquida la calculadora: pueden diferir en centavos del documento
              por redondeo y, ante una diferencia, vale el documento.
            </p>
          </div>
          {tabla.noRemunerativoPorCategoria ? (
            <Planilla
              titulo={tituloNoRemunerativo}
              descripcion={`${tituloNoRemunerativo}${deConvenio}, ${vista.meses}, en pesos`}
              encabezado="Categoría"
              columnas={tabla.periodos}
              grupos={noRemunerativos}
              formato={numero(tabla.decimales)}
              periodoEnCurso={periodoEnCurso}
            />
          ) : null}
        </div>
        {alCostado ? (
          <div className="space-y-6">
            {viaticos}
            {mesPorMes}
          </div>
        ) : (
          <>
            {viaticos}
            {mesPorMes}
          </>
        )}
      </div>

      {otros ? (
        <div className="mt-6">
          <p className="text-[15px] text-tinta-suave">Los básicos de {otrosMeses} están en:</p>
          {otros}
        </div>
      ) : null}
    </section>
  );
}
