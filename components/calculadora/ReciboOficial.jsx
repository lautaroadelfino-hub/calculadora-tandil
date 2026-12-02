"use client";
// components/calculadora/ReciboOficial.jsx
// El recibo con el formato del Anexo III del Decreto 407/2026 (copia en
// docs/decreto-407-2026-anexo-III.pdf): encabezado de casillas, "Costo total
// empleador" con su tabla, "Sub total contribuciones" y "Sueldo bruto", la
// tabla del trabajador con haberes y aportes, la composición salarial, el
// neto, el "Detalle de la composición salarial" y la torta del costo total.
//
// Las contribuciones del empleador van en dos columnas (desde 640 px y al
// imprimir; en el celular, una): con la tabla de cuatro columnas y las notas
// de base, la sección medía el doble y el recibo no entraba en una hoja. La
// base de cada contribución queda para el lector de pantalla y como tooltip.
//
// Sólo dibuja: las celdas las arma lib/reciboOficial.js, que es puro y tiene
// tests. Las casillas que la simulación no conoce (empresa, CUIT, nombre,
// legajo, CUIL, fecha de ingreso, lugar y fecha de pago) quedan en blanco.

import { nombreDePeriodo } from "@/lib/periodos";
import {
  money,
  encabezado,
  filasEmpleador,
  columnasDelEmpleador,
  filasTrabajador,
  bloquesComposicion,
  porcionesDelCosto,
  lineasPorTipo,
  notaAntiguedadVariable,
} from "@/lib/reciboOficial";

// Los colores de la torta, uno por porción y siempre el mismo (validados con
// el chequeo de daltonismo y de contraste sobre fondo claro).
const COLOR_PORCION = {
  neto: "#059669",
  seguridad_social: "#4f46e5",
  sindical: "#e11d48",
  obra_social: "#0284c7",
  inssjp: "#d97706",
  art: "#7c3aed",
  otros: "#db2777",
  ganancias: "#b45309",
};

const NEGRO = "border-slate-900";
const ROTULO = `bg-slate-200 text-[9px] sm:text-[10px] font-bold uppercase text-center text-slate-800 px-1 py-0.5 border ${NEGRO}`;
const CASILLA = `text-[12px] text-slate-900 px-1.5 h-7 border ${NEGRO} [overflow-wrap:anywhere]`;
const CELDA = `px-1.5 py-0.5 border-l border-r ${NEGRO} align-top`;
// Lo que sólo se ve desde 640 px: la columna Base y las casillas del
// encabezado que la simulación deja en blanco.
const SOLO_ANCHO = "hidden sm:table-cell";

/** Una casilla del encabezado que la simulación no tiene: en blanco, y el lector de pantalla lo dice. */
const SinCompletar = () => <span className="sr-only">sin completar</span>;

// La cantidad corta que cierra un concepto, entre paréntesis: "(1 día)",
// "(10 hs)", "(11%)". En el celular, "Feriado trabajado No Remunerativo (1
// día)" se partía justo ahí, con el "(1" arriba y el "día)" abajo. Hasta diez
// caracteres: una aclaración larga ("(15%, ítems 5.3.3 / 5.3.6 / 5.3.8)") sí
// tiene que poder partirse, o se sale de la columna.
const CANTIDAD_AL_FINAL = /^(.*\S) (\([^()]{1,10}\))$/;

/** El concepto de un renglón, con esa cantidad del final sin partir. El texto es el mismo. */
function Concepto({ texto }) {
  const partes = CANTIDAD_AL_FINAL.exec(String(texto || ""));
  if (!partes) return texto;
  return <>{partes[1]} <span className="whitespace-nowrap">{partes[2]}</span></>;
}

/** Una franja gris de total: título centrado en negrita e importe a la derecha, como en el modelo. */
function Franja({ titulo, importe, grande = false }) {
  return (
    <div className={`flex items-center gap-2 border ${NEGRO} bg-slate-200 px-2 ${grande ? "py-1.5 text-[14px]" : "py-1 text-[13px]"} font-bold text-slate-900 -mt-px`}>
      <span className="flex-1 text-center uppercase">{titulo}</span>
      <span className="tabular-nums whitespace-nowrap">{importe}</span>
    </div>
  );
}

/** La tabla CONCEPTO / UNIDAD / BASE / MONTO del trabajador (y la del empleador cuando no hay tabla de contribuciones). */
function Tabla({ filas, titulo, vacio }) {
  return (
    <table className={`w-full table-fixed border-collapse border ${NEGRO} -mt-px text-[11px] sm:text-[12px] text-slate-900`}>
      <caption className="sr-only">{titulo}</caption>
      {/* En el celular (menos de 640 px) la columna Base se oculta: es la más
          ancha, con sus notas, y con ella el recibo no entraba en la pantalla.
          Los anchos van en los rótulos porque la tabla es table-fixed. */}
      <thead>
        <tr>
          <th scope="col" className={`${ROTULO} w-[50%] sm:w-[38%]`}>Concepto</th>
          <th scope="col" className={`${ROTULO} w-[18%] sm:w-[13%]`}>Unidad</th>
          <th scope="col" className={`${ROTULO} ${SOLO_ANCHO} sm:w-[23%]`}>Base</th>
          <th scope="col" className={`${ROTULO} w-[32%] sm:w-[26%]`}>Monto</th>
        </tr>
      </thead>
      <tbody>
        {filas.length === 0 && (
          <tr>
            <td colSpan={4} className={`${CELDA} py-2 text-[11px] text-amber-800 bg-amber-50`}>{vacio}</td>
          </tr>
        )}
        {filas.map((f, i) => {
          if (f.clase === "separador") {
            return (
              <tr key={i} aria-hidden="true">
                <td className={`${CELDA} h-4`} />
                <td className={`${CELDA} h-4`} />
                <td className={`${CELDA} ${SOLO_ANCHO} h-4`} />
                <td className={`${CELDA} h-4`} />
              </tr>
            );
          }
          const { linea, celdas } = f;
          const tono = linea.pendiente ? "text-amber-700" : linea.tipo === "no_remunerativo" ? "text-sky-800" : "";
          return (
            <tr key={i} className={tono}>
              <td className={`${CELDA} [overflow-wrap:anywhere]`} title={f.explicacion || undefined}>
                <Concepto texto={linea.concepto} />
                {/* "no rem." no se parte en dos renglones: con un concepto largo
                    ("Feriado trabajado No Remunerativo") quedaba "NO" arriba y "REM." abajo. */}
                {linea.tipo === "no_remunerativo" && (
                  <span className="ml-1 text-[9px] uppercase tracking-wide text-sky-600">
                    <span className="whitespace-nowrap">no rem.</span>{linea.sinIncidencia ? " · sin incidencia" : ""}
                  </span>
                )}
                {/* En el celular la columna Base no entra: va acá abajo, para
                    que el recibo se pueda auditar igual. */}
                {celdas.base && (
                  <span className="block sm:hidden text-[9px] leading-tight text-slate-500 tabular-nums">
                    Base {celdas.base}{celdas.baseNota ? ` · ${celdas.baseNota}` : ""}
                  </span>
                )}
              </td>
              <td className={`${CELDA} text-right tabular-nums sm:whitespace-nowrap`}>{celdas.unidad}</td>
              <td className={`${CELDA} ${SOLO_ANCHO} text-right tabular-nums`}>
                <span className="whitespace-nowrap">{celdas.base}</span>
                {/* La nota de la base no se imprime: duplicaba la altura de cada fila y el recibo no entraba en una hoja. */}
                {celdas.baseNota && <span className="block print:hidden text-[9px] leading-tight text-slate-500 whitespace-normal">{celdas.baseNota}</span>}
              </td>
              <td className={`${CELDA} text-right tabular-nums whitespace-nowrap`}>{money(linea.monto)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** Una contribución del empleador: concepto (con la base, para el lector de pantalla y como tooltip), unidad y monto. */
function FilaEmpleador({ fila }) {
  const { linea, celdas } = fila;
  const base = celdas.base ? `Base ${celdas.base}${celdas.baseNota ? ` · ${celdas.baseNota}` : ""}` : "";
  const tooltip = [fila.explicacion, base].filter(Boolean).join(". ");
  return (
    <tr className={linea.pendiente ? "text-amber-700" : ""}>
      <td className={`${CELDA} border-l-0 [overflow-wrap:anywhere] py-0 leading-tight`} title={tooltip || undefined}>
        {linea.concepto}
        {base && <span className="sr-only"> {base}</span>}
      </td>
      <td className={`${CELDA} text-right tabular-nums whitespace-nowrap py-0`}>{celdas.unidad}</td>
      <td className={`${CELDA} border-r-0 text-right tabular-nums whitespace-nowrap py-0`}>{money(linea.monto)}</td>
    </tr>
  );
}

/** Una columna de contribuciones: CONCEPTO / UNIDAD / MONTO. */
function ColumnaEmpleador({ filas, titulo }) {
  return (
    <table className="w-full table-fixed border-collapse text-[11px] text-slate-900">
      <caption className="sr-only">{titulo}</caption>
      <thead>
        <tr>
          <th scope="col" className={`${ROTULO} border-l-0 w-[52%]`}>Concepto</th>
          <th scope="col" className={`${ROTULO} w-[16%]`}>Unidad</th>
          <th scope="col" className={`${ROTULO} border-r-0 w-[32%]`}>Monto</th>
        </tr>
      </thead>
      <tbody>
        {filas.map((f, i) => <FilaEmpleador key={i} fila={f} />)}
      </tbody>
    </table>
  );
}

/**
 * Las contribuciones del empleador: en el celular una columna; desde 640 px
 * y al imprimir, dos de alto parecido. Sin tabla de contribuciones cargada,
 * la tabla común con el aviso.
 */
function TablaEmpleador({ filas, vacio }) {
  if (filas.length === 0) return <Tabla titulo="Contribuciones a cargo del empleador" filas={[]} vacio={vacio} />;
  const [izquierda, derecha] = columnasDelEmpleador(filas);
  return (
    <div className={`border ${NEGRO} -mt-px`}>
      <div className="sm:hidden print:hidden">
        <ColumnaEmpleador filas={filas} titulo="Contribuciones a cargo del empleador" />
      </div>
      <div className="hidden sm:grid print:grid grid-cols-2 divide-x divide-slate-900">
        <ColumnaEmpleador filas={izquierda} titulo="Contribuciones a cargo del empleador, primera columna" />
        <ColumnaEmpleador filas={derecha} titulo="Contribuciones a cargo del empleador, segunda columna" />
      </div>
    </div>
  );
}

/** Un bloque del "Detalle de la composición salarial": total en negrita y lo que pone cada lado. */
function Bloque({ bloque }) {
  return (
    <div className="text-[11px] text-slate-900">
      <div className="flex justify-between gap-2 font-bold">
        <span>{bloque.titulo}</span>
        <span className="tabular-nums whitespace-nowrap">{money(bloque.total)}</span>
      </div>
      {bloque.partes.map((p) => (
        <div key={p.lado} className="flex justify-between gap-2 text-slate-700">
          <span>{p.lado}</span>
          <span className="tabular-nums whitespace-nowrap">{money(p.monto)}</span>
        </div>
      ))}
    </div>
  );
}

/** La torta "Costo total empleador" del modelo, en SVG, con leyenda arriba y una tabla para el lector de pantalla. */
function Torta({ porciones, total }) {
  if (!(total > 0)) return null;
  const R = 46;
  const cx = 50;
  const cy = 50;
  const punto = (a, r = R) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  // Cada porción arranca donde terminó la anterior, empezando arriba (-90°).
  const inicios = porciones.reduce((acc, p, i) => {
    acc.push(i === 0 ? -Math.PI / 2 : acc[i - 1] + (porciones[i - 1].monto / total) * 2 * Math.PI);
    return acc;
  }, []);
  const sectores = porciones.map((p, i) => {
    const abre = inicios[i];
    const barrido = (p.monto / total) * 2 * Math.PI;
    const cierra = abre + barrido;
    const [x1, y1] = punto(abre);
    const [x2, y2] = punto(cierra);
    const [lx, ly] = punto(abre + barrido / 2, R * 0.62);
    const completo = porciones.length === 1;
    const d = completo
      ? `M ${cx - R} ${cy} A ${R} ${R} 0 1 1 ${cx + R} ${cy} A ${R} ${R} 0 1 1 ${cx - R} ${cy} Z`
      : `M ${cx} ${cy} L ${x1.toFixed(3)} ${y1.toFixed(3)} A ${R} ${R} 0 ${barrido > Math.PI ? 1 : 0} 1 ${x2.toFixed(3)} ${y2.toFixed(3)} Z`;
    return { ...p, d, lx, ly, color: COLOR_PORCION[p.id] || "#475569" };
  });

  return (
    <figure className="m-0">
      <figcaption className="text-center text-[13px] text-slate-900">Costo total empleador</figcaption>
      <ul className="mt-1 grid grid-cols-2 gap-x-2 gap-y-0.5 text-[9px] leading-tight text-slate-700" aria-hidden="true">
        {sectores.map((s) => (
          <li key={s.id} className="flex items-start gap-1 min-w-0">
            <span className="mt-0.5 inline-block h-2 w-2 shrink-0" style={{ background: s.color }} />
            <span className="[overflow-wrap:anywhere]">{s.label}</span>
          </li>
        ))}
      </ul>
      <svg viewBox="0 0 100 100" className="mx-auto mt-1.5 block h-40 w-40" role="img" aria-labelledby="torta-costo-titulo">
        <title id="torta-costo-titulo">Costo total empleador: cómo se reparte</title>
        {/* El borde que separa las porciones es del color del papel del recibo
            (`stroke-white`): blanco de día y oscuro de noche. Era "#ffffff" fijo
            y de noche quedaba un contorno blanco alrededor de cada porción; el
            dueño autorizó el cambio el 30/11/2026. Impreso sigue blanco. */}
        {sectores.map((s) => (
          <g key={s.id}>
            <path d={s.d} fill={s.color} className="stroke-white" strokeWidth="1.5" strokeLinejoin="round">
              <title>{`${s.label}: ${money(s.monto)} (${s.porcentaje.toLocaleString("es-AR", { maximumFractionDigits: 1 })}%)`}</title>
            </path>
            {s.porcentaje >= 6 && (
              <text x={s.lx} y={s.ly} textAnchor="middle" dominantBaseline="central" fontSize="6.5" fontWeight="700" fill="#ffffff">
                {Math.round(s.porcentaje)}%
              </text>
            )}
          </g>
        ))}
      </svg>
      {/* Envuelta en un div: una tabla no respeta el ancho de 1 px de sr-only y
          empujaba el recibo hacia el costado en un celular de 360 px. */}
      <div className="sr-only">
      <table>
        <caption>Costo total empleador por componente</caption>
        <thead>
          <tr><th scope="col">Componente</th><th scope="col">Importe</th><th scope="col">Porcentaje</th></tr>
        </thead>
        <tbody>
          {sectores.map((s) => (
            <tr key={s.id}>
              <th scope="row">{s.label}</th>
              <td>{money(s.monto)}</td>
              <td>{s.porcentaje.toLocaleString("es-AR", { maximumFractionDigits: 1 })}%</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </figure>
  );
}

export default function ReciboOficial({ resultado, convenio, entradas, periodoId }) {
  const cabecera = encabezado(resultado, entradas, periodoId);
  const empleador = resultado.costoEmpleador;
  const totales = resultado.totales;
  const { desconocidas } = lineasPorTipo(resultado.detalle);
  const composicion = bloquesComposicion(resultado);
  const torta = porcionesDelCosto(resultado);
  const notaAntiguedad = notaAntiguedadVariable(resultado);
  const mesSinTabla = nombreDePeriodo(resultado.metodo && resultado.metodo.periodo);

  return (
    <div className="overflow-x-auto print:overflow-visible recibo-impresion">
      <div className="sm:min-w-[480px] print:min-w-0 bg-white text-slate-900 border border-slate-900">

        {/* Empresa: tres renglones, como el modelo. El segundo lleva el convenio;
            empresa y CUIT no los sabe la simulación y quedan en blanco. */}
        <div className="px-1.5 py-1 text-[12px] leading-5">
          <div>EMPRESA <SinCompletar /></div>
          <div>{convenio ? `${convenio.nombre} · CCT ${convenio.cct}` : "\u00a0"}</div>
          <div>C.U.I.T. EMPRESA : <SinCompletar /></div>
        </div>

        {/* Casillas, fila 1 */}
        <table className={`w-full table-fixed border-collapse border ${NEGRO} -mt-px`}>
          <caption className="sr-only">Datos del recibo</caption>
          <thead>
            <tr>
              <th scope="col" className={`${ROTULO} ${SOLO_ANCHO} sm:w-[4%]`}>Q.</th>
              <th scope="col" className={`${ROTULO} w-[26%] sm:w-[13%]`}>Mes</th>
              <th scope="col" className={`${ROTULO} w-[14%] sm:w-[8%]`}>Año</th>
              <th scope="col" className={`${ROTULO} ${SOLO_ANCHO} sm:w-[25%]`}>Apellido y nombre</th>
              <th scope="col" className={`${ROTULO} ${SOLO_ANCHO} sm:w-[13%]`}>N°Legajo</th>
              <th scope="col" className={`${ROTULO} w-[34%] sm:w-[21%]`}>Sueldo bruto</th>
              <th scope="col" className={`${ROTULO} w-[26%] sm:w-[16%]`}>Antigüedad</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className={`${CASILLA} ${SOLO_ANCHO}`}><SinCompletar /></td>
              <td className={`${CASILLA} capitalize text-[11px] whitespace-nowrap`}>{cabecera.mes}</td>
              <td className={`${CASILLA} tabular-nums`}>{cabecera.año}</td>
              <td className={`${CASILLA} ${SOLO_ANCHO}`}><SinCompletar /></td>
              <td className={`${CASILLA} ${SOLO_ANCHO}`}><SinCompletar /></td>
              <td className={`${CASILLA} text-right tabular-nums whitespace-nowrap`}>{cabecera.sueldoBruto}</td>
              <td className={`${CASILLA} text-center tabular-nums`}>{cabecera.antiguedad}</td>
            </tr>
          </tbody>
        </table>

        {/* Casillas, fila 2 */}
        <table className={`w-full table-fixed border-collapse border ${NEGRO} -mt-px`}>
          <caption className="sr-only">Datos del puesto</caption>
          <thead>
            <tr>
              <th scope="col" className={`${ROTULO} ${SOLO_ANCHO} sm:w-[30%]`}>Fecha ingreso</th>
              <th scope="col" className={`${ROTULO} w-[58%] sm:w-[28%]`}>Categoría laboral</th>
              <th scope="col" className={`${ROTULO} ${SOLO_ANCHO} sm:w-[14%]`}>C.U.I.L</th>
              <th scope="col" className={`${ROTULO} w-[21%] sm:w-[14%]`}>Lugar de pago</th>
              <th scope="col" className={`${ROTULO} w-[21%] sm:w-[14%]`}>F.Pago aportes</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className={`${CASILLA} ${SOLO_ANCHO}`}><SinCompletar /></td>
              <td className={`${CASILLA} h-auto py-1 text-[11px] leading-tight`}>{cabecera.categoria || <SinCompletar />}</td>
              <td className={`${CASILLA} ${SOLO_ANCHO}`}><SinCompletar /></td>
              <td className={CASILLA}><SinCompletar /></td>
              <td className={CASILLA}><SinCompletar /></td>
            </tr>
          </tbody>
        </table>

        {/* Lo que paga el empleador, antes del bruto: es el punto de la norma */}
        <Franja titulo="Costo total empleador" importe={empleador ? money(empleador.costoLaboral) : "—"} grande />
        <TablaEmpleador
          filas={empleador ? filasEmpleador(resultado.detalle) : []}
          vacio={`Para ${mesSinTabla} no hay tabla de contribuciones cargada.`}
        />
        <Franja titulo="Sub total contribuciones empleador" importe={empleador ? money(empleador.totalContribuciones) : "—"} />
        <Franja titulo="Sueldo bruto" importe={money(totales.bruto + totales.noRemunerativo)} />

        {/* Haberes y aportes del trabajador */}
        <Tabla titulo="Haberes y descuentos del trabajador" filas={filasTrabajador(resultado.detalle)} vacio="El recibo no tiene líneas." />
        {/* Sólo Camioneros con km y antigüedad: en el papel es la única explicación
            de por qué la base del SAC y de la solidaria no es básico + antigüedad. */}
        {notaAntiguedad && <p className="px-1.5 py-0.5 text-[9px] leading-tight text-slate-700">{notaAntiguedad}</p>}

        <div className={`flex flex-wrap items-center gap-x-4 gap-y-1 border ${NEGRO} bg-slate-200 px-2 py-1 text-[12px] font-bold text-slate-900 -mt-px`}>
          <span className="uppercase">Composicion salarial:</span>
          <span className="flex-1 text-center whitespace-nowrap">Remunerativo: <span className="tabular-nums">{money(totales.bruto)}</span></span>
          <span className="flex-1 text-center whitespace-nowrap">No Remunerativo: <span className="tabular-nums">{money(totales.noRemunerativo)}</span></span>
          <span className="flex-1 text-right whitespace-nowrap">Descuentos: <span className="tabular-nums ml-2">{money(totales.retenciones)}</span></span>
        </div>
        <Franja titulo="Sueldo neto $" importe={money(totales.neto)} grande />

        {/* Detalle de la composición salarial y torta */}
        {composicion && torta && (
          <div className={`grid grid-cols-1 sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] border ${NEGRO} -mt-px`}>
            <div className="px-1.5 py-1.5 border-b sm:border-b-0 sm:border-r border-slate-300">
              <h4 className="text-center text-[12px] font-bold underline underline-offset-2 text-slate-900 mb-1.5">Detalle de la composición salarial</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2.5">
                {composicion.bloques.map((b) => <Bloque key={b.id} bloque={b} />)}
              </div>
              <p className="mt-2 text-[9px] text-slate-700">{composicion.nota}</p>
            </div>
            <div className="px-1.5 py-1.5">
              <Torta porciones={torta.porciones} total={torta.total} />
            </div>
          </div>
        )}
      </div>

      {desconocidas.length > 0 && (
        <div className="mt-2 text-[11px] text-rose-800 bg-rose-50 border border-rose-300 rounded-lg px-2.5 py-2">
          {desconocidas.length} línea(s) que no están sumadas en los totales:{" "}
          {desconocidas.map((l) => `${l.concepto} (${l.tipo})`).join(", ")}.
        </div>
      )}
    </div>
  );
}
