// components/Nota.jsx
// La nota de una novedad, en su página (/novedades/nota/<id>): la sección y
// la fecha, el título, el copete, el texto con sus tablas y la normativa; al
// costado (abajo, en el celular), el paso a las calculadoras y las últimas
// novedades. Componente de servidor: es HTML, sin estado.
//
// POR QUÉ EXISTE (21/12/2026): el dueño pidió "algo piola tipo portal de
// noticias como Errepar, Ignacio Online", para que una novedad con mucho que
// contar tenga una página que Google pueda mostrar. Aprobó esta forma sobre un
// boceto ese día, con la nota de la versión 48 de SICOSS.
//
// La forma, que es la del boceto:
// - El texto va en una columna de 760 px: más ancho, un renglón no se sigue
//   con la vista. Lo demás de la página queda para los dos recuadros, que van
//   al costado desde los 1280 px (antes no les queda lugar) y abajo si no.
// - Una tabla con títulos de columna es una tabla desde los 768 px. En el
//   celular no entra (siete columnas en 390 px), así que cada fila pasa a ser
//   un bloque: el nombre en negrita y, abajo, cada valor al lado del título de
//   su columna. El dueño rechazó la primera versión por traer los números
//   sueltos, con el orden explicado arriba ("no se entiende nada"). A 640 px
//   la tabla de siete columnas ya no entraba (medido el 21/12/2026): por eso
//   el cambio es a los 768.
// - Las celdas dicen qué son (`role`): al dejar de dibujarse como tabla en el
//   celular, algunos navegadores dejan de anunciarla como tal.
// - El texto se guarda y se revisa en lib/notas.js; acá sólo se dibuja.
import Link from "@/components/Link";
import { fechaCompleta, fechaLarga } from "@/lib/fechas";
import { sinCortes, slugDeUrl } from "@/lib/texto";
import { BOTON_PRINCIPAL, BOTON_SUAVE, CHIP, FOCO, LINK_DE_TEXTO, TARJETA, TITULO_DE_PAGINA } from "@/components/piel";

// Las cadenas de clases van enteras: Tailwind las encuentra leyendo el texto.
const LINK = `${LINK_DE_TEXTO} ${FOCO}`;
const PARRAFO = "mt-3 text-[16px] leading-[1.65] text-tinta-suave first:mt-0 sm:text-[17px] [overflow-wrap:anywhere]";
// El margen de desplazamiento: al llegar a una parte de la nota por su
// dirección (#…), el subtítulo no queda debajo de la barra de arriba.
const SUBTITULO = "mt-9 scroll-mt-[calc(var(--h-header)+1rem)] text-[22px] font-semibold leading-[1.2] tracking-[-0.015em] text-tinta first:mt-0 [overflow-wrap:anywhere]";
const LISTA = "mt-3 list-disc space-y-1.5 pl-5 text-[16px] leading-[1.65] text-tinta-suave first:mt-0 sm:text-[17px] [overflow-wrap:anywhere]";
// Las normas van más separadas que una lista del texto: cada link se toca en
// 44 px o más (su renglón, de 26 en el celular, más 9 de cada lado, que
// completa un `after` que no se ve) y las zonas de dos renglones seguidos no
// se pisan.
const LISTA_DE_NORMAS = "mt-3 list-disc space-y-[18px] pl-5 text-[16px] leading-[1.65] text-tinta-suave sm:text-[17px] [overflow-wrap:anywhere]";
const LINK_DE_NORMA = "relative inline-block after:absolute after:inset-x-0 after:-inset-y-[9px] after:content-['']";
// En "Más novedades" se toca el renglón entero: la zona del link es la de su <li>.
const LINK_DE_RENGLON = "after:absolute after:inset-0 after:content-['']";
const RECUADRO_DE_TABLA = "mt-[18px] overflow-hidden rounded-tarjeta-compacta border border-linea bg-papel first:mt-0";
const PIE_DE_TABLA = "mt-2.5 text-[13px] leading-normal text-tinta-suave";
const TITULO_DE_COLUMNA = "border-b border-borde-pildora px-3 py-3 align-bottom text-[13px] font-semibold leading-[1.3] text-tinta-suave";
const TITULO_DE_RECUADRO = "text-[19px] font-bold leading-[1.25] tracking-[-0.01em] text-tinta";

/**
 * Una tabla con el título de cada columna. En el celular cada fila es un
 * bloque, y el título de la columna de cada valor sale de `data-rotulo`.
 */
function TablaConColumnas({ tabla, nombradaPor }) {
  const [deLosNombres, ...columnas] = tabla.columnas;
  const ultima = columnas.length - 1;
  return (
    <table role="table" aria-labelledby={nombradaPor} className="block w-full border-collapse text-[15px] tabular-nums md:table">
      <thead role="rowgroup" className="hidden md:table-header-group">
        <tr role="row">
          <th role="columnheader" scope="col" className={`${TITULO_DE_COLUMNA} pl-4 text-left`}>{deLosNombres}</th>
          {columnas.map((c) => (
            <th key={c} role="columnheader" scope="col" className={`${TITULO_DE_COLUMNA} text-right ${c === tabla.destacada ? "bg-hoja" : ""}`}>
              {c}
            </th>
          ))}
        </tr>
      </thead>
      <tbody role="rowgroup" className="block md:table-row-group">
        {tabla.filas.map((f, i) => (
          <tr key={i} role="row" className="block border-b border-linea px-4 pb-3 pt-4 last:border-b-0 md:table-row md:p-0">
            <th
              role="rowheader"
              scope="row"
              className="block pb-2 text-left text-[16px] font-bold leading-[1.3] text-tinta md:table-cell md:py-3 md:pl-4 md:pr-3 md:text-[15px] md:font-normal md:leading-normal"
            >
              {f.nombre}
            </th>
            {f.valores.map((v, j) => {
              const enNegrita = (tabla.total === "columna" && j === ultima) || (tabla.total === "fila" && i === tabla.filas.length - 1);
              return (
                <td
                  key={columnas[j]}
                  role="cell"
                  data-rotulo={columnas[j]}
                  className={`flex justify-between gap-4 py-[5px] text-tinta before:font-normal before:text-tinta-suave before:content-[attr(data-rotulo)] md:table-cell md:px-3 md:py-3 md:text-right md:whitespace-nowrap md:before:content-none ${
                    columnas[j] === tabla.destacada ? "md:bg-hoja" : ""
                  } ${enNegrita ? "font-bold" : ""}`}
                >
                  {sinCortes(v)}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Una tabla sin títulos de columna: el nombre a la izquierda y lo suyo a la derecha. Entra igual en el celular. */
function TablaDeNombreYValor({ tabla, nombradaPor }) {
  return (
    <table aria-labelledby={nombradaPor} className="w-full border-collapse text-[15px] tabular-nums">
      <tbody>
        {tabla.filas.map((f, i) => (
          <tr key={i} className="border-b border-linea last:border-b-0">
            <th scope="row" className="py-[11px] pl-4 pr-3 text-left font-normal text-tinta sm:py-3">{f.nombre}</th>
            {f.valores.map((v, j) => {
              const enNegrita = (tabla.total === "columna" && j === f.valores.length - 1) || (tabla.total === "fila" && i === tabla.filas.length - 1);
              return (
                <td key={j} className={`py-[11px] pl-3 pr-4 text-right whitespace-nowrap text-tinta sm:py-3 ${enNegrita ? "font-bold" : ""}`}>
                  {sinCortes(v)}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Tabla({ tabla, nombradaPor }) {
  // Una lista de nombre y valor no se estira a todo el ancho: el número
  // quedaría lejos de su nombre. Por lo mismo, la tabla en bloques (hasta los
  // 768 px) tampoco pasa de 480.
  const angosta = !tabla.columnas && tabla.filas.every((f) => f.valores.length === 1);
  const ancho = tabla.columnas ? "max-w-[480px] md:max-w-none" : angosta ? "max-w-[420px]" : "";
  return (
    <>
      <div className={`${RECUADRO_DE_TABLA} ${ancho}`}>
        {/* Si una tabla no entrara, se desliza: nunca queda un número cortado por el borde. */}
        <div className="overflow-x-auto">
          {tabla.columnas ? <TablaConColumnas tabla={tabla} nombradaPor={nombradaPor} /> : <TablaDeNombreYValor tabla={tabla} nombradaPor={nombradaPor} />}
        </div>
      </div>
      {tabla.pie ? <p className={PIE_DE_TABLA}>{sinCortes(tabla.pie)}</p> : null}
    </>
  );
}

/** Los ids que ya tiene la página (los del marco y los de los recuadros de la nota): un subtítulo no los repite. */
const IDS_OCUPADOS = ["contenido", "mobile-menu", "report-title", "report-desc", "normativa", "calcular-con-la-nota", "mas-novedades"];

/**
 * El cuerpo: cada bloque con su forma. Cada subtítulo lleva un id que sale de
 * su texto (se puede enlazar esa parte de la nota), y la tabla que viene
 * debajo se anuncia con ese subtítulo.
 */
function Cuerpo({ bloques }) {
  const usados = new Map(IDS_OCUPADOS.map((id) => [id, 1]));
  let ultimoSubtitulo;
  return bloques.map((bloque, i) => {
    if (bloque.subtitulo) {
      const base = slugDeUrl(bloque.subtitulo, "parte");
      const veces = (usados.get(base) || 0) + 1;
      usados.set(base, veces);
      ultimoSubtitulo = veces === 1 ? base : `${base}-${veces}`;
      return <h2 key={i} id={ultimoSubtitulo} className={SUBTITULO}>{sinCortes(bloque.subtitulo)}</h2>;
    }
    if (bloque.parrafo) return <p key={i} className={PARRAFO}>{sinCortes(bloque.parrafo)}</p>;
    if (bloque.lista) {
      return (
        <ul key={i} className={LISTA}>
          {bloque.lista.map((item, j) => <li key={j}>{sinCortes(item)}</li>)}
        </ul>
      );
    }
    return <Tabla key={i} tabla={bloque.tabla} nombradaPor={ultimoSubtitulo} />;
  });
}

/**
 * @param nota        lo que arma notaDeNovedad() (lib/notas.js)
 * @param seccion     el nombre del convenio de la nota o "Todos los convenios"; null si no se sabe
 * @param calculadoras [{ id, nombre }] las del recuadro "Calculá…", en orden: la primera es el botón lleno
 * @param otras       [{ id, date, title, href }] las novedades de "Más novedades"
 */
export default function Nota({ nota, seccion = null, calculadoras = [], otras = [] }) {
  const conCalculadoras = nota.calcular && calculadoras.length > 0;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-10 xl:grid-cols-[minmax(0,760px)_minmax(0,1fr)] xl:gap-[72px]">
      <article className="max-w-[760px]">
        <header>
          <div className="mb-3.5 flex flex-wrap items-center gap-3">
            {seccion ? <span className={CHIP}>{seccion}</span> : null}
            <time dateTime={nota.fecha} className="text-[14px] text-tinta-suave">{fechaCompleta(nota.fecha)}</time>
          </div>
          <h1 className={TITULO_DE_PAGINA}>{sinCortes(nota.titulo)}</h1>
          <p className="mt-[18px] text-[18px] leading-normal text-tinta sm:text-[20px] [overflow-wrap:anywhere]">{sinCortes(nota.copete)}</p>
        </header>

        <div className="mt-[26px]">
          <Cuerpo bloques={nota.cuerpo} />
        </div>

        {nota.normativa.length ? (
          <section aria-labelledby="normativa" className="mt-9">
            <h2 id="normativa" className={SUBTITULO}>Normativa</h2>
            <ul className={LISTA_DE_NORMAS}>
              {nota.normativa.map((n, i) => (
                <li key={i}>
                  {n.url ? (
                    <a href={n.url} target="_blank" rel="noopener noreferrer" className={`${LINK} ${LINK_DE_NORMA}`}>{n.texto}</a>
                  ) : n.texto}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </article>

      {conCalculadoras || otras.length ? (
        <aside className="flex max-w-[760px] flex-col gap-[18px] xl:max-w-none">
          {conCalculadoras ? (
            <section aria-labelledby="calcular-con-la-nota" className={`p-[22px] ${TARJETA}`}>
              <h2 id="calcular-con-la-nota" className={TITULO_DE_RECUADRO}>{nota.calcular.titulo}</h2>
              <div className="mt-3.5 flex flex-col gap-2">
                {calculadoras.map((c, i) => (
                  <Link key={c.id} href={`/calcular/${encodeURIComponent(c.id)}`} className={`${i === 0 ? BOTON_PRINCIPAL : BOTON_SUAVE} ${FOCO}`}>
                    {c.nombre}
                  </Link>
                ))}
              </div>
            </section>
          ) : null}
          {otras.length ? (
            <section aria-labelledby="mas-novedades" className={`p-[22px] ${TARJETA}`}>
              <h2 id="mas-novedades" className={TITULO_DE_RECUADRO}>Más novedades</h2>
              <ul className="mt-3">
                {otras.map((n) => (
                  <li key={n.id} className="relative border-t border-linea py-3 text-[15px] leading-[1.35] first:border-t-0 first:pt-0 last:pb-0">
                    <time dateTime={n.date} className="mb-[3px] block text-[13px] text-tinta-suave">{fechaLarga(n.date)}</time>
                    <Link href={n.href} className={`${LINK} ${LINK_DE_RENGLON}`}>{sinCortes(n.title)}</Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </aside>
      ) : null}
    </div>
  );
}
