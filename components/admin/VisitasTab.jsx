"use client";
// components/admin/VisitasTab.jsx
// Cuánta gente entra al sitio y cuánta calcula un recibo, contada por el
// propio sitio (lib/visitas.js). La pidió el dueño el 27/12/2026, para medir el
// tráfico sin depender de Google ni de otro servicio.
//
// Son personas distintas: la semana no es la suma de sus días, ni el mes la de
// sus semanas. Quien vino lunes y martes cuenta en los dos días y una sola vez
// en la semana.

import { useCallback, useEffect, useMemo, useState } from "react";
import { collection, getDocs } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { fechaCorta, fechaLocal } from "@/lib/fechas";
import { tituloDePeriodo } from "@/lib/periodos";
import { COLECCION, resumenDeVisitas } from "@/lib/visitas";

const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
/** "2026-12-27" -> "27/12" */
const diaYMes = (dia) => fechaCorta(dia).slice(0, 5);

/** Cada forma de mirar los números: el botón, el título de lo que está en curso, cuántas filas y el nombre de cada una. */
const PLAZOS = [
  { id: "dia", boton: "Por día", enCurso: "Hoy", filas: 30, nombre: (dia) => `${DIAS[fechaLocal(dia).getDay()]} ${diaYMes(dia)}` },
  { id: "semana", boton: "Por semana", enCurso: "Esta semana", filas: 12, nombre: (lunes) => `Semana del ${diaYMes(lunes)}` },
  { id: "mes", boton: "Por mes", enCurso: "Este mes", filas: 12, nombre: tituloDePeriodo },
];

const entero = (n) => n.toLocaleString("es-AR");

function Tarjeta({ titulo, entraron, calcularon }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
      <h4 className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{titulo}</h4>
      <dl className="mt-1 grid grid-cols-2 gap-4">
        <div>
          <dt className="text-[12px] text-slate-600">Entraron</dt>
          <dd className="text-2xl font-black text-slate-800">{entero(entraron)}</dd>
        </div>
        <div>
          <dt className="text-[12px] text-slate-600">Calcularon</dt>
          <dd className="text-2xl font-black text-slate-800">
            {entero(calcularon)}
            {entraron > 0 && <span className="ml-1.5 text-[12px] font-normal text-slate-500">{Math.round((calcularon / entraron) * 100)}%</span>}
          </dd>
        </div>
      </dl>
    </div>
  );
}

// Una sola barra: la clara es cuántos entraron y la oscura, adentro, cuántos de
// ésos calcularon. El color de cada una está al lado del título de su columna.
const CLARA = "bg-emerald-500";
const OSCURA = "bg-emerald-800";

function Barra({ entraron, calcularon, max }) {
  const parte = (color, n) => <div className={`absolute inset-y-0 left-0 rounded-r ${color}`} style={{ width: `${(n / max) * 100}%` }} />;
  return (
    <div className="relative h-3" aria-hidden="true">
      {parte(CLARA, entraron)}
      {parte(OSCURA, calcularon)}
    </div>
  );
}

// Las dos tablas van lado a lado, con los mismos períodos: los altos son fijos
// para que cada uno quede en la misma línea en las dos.
const TABLA = "w-full text-[12px]";
const NOMBRE_DE_TABLA = "text-left text-[13px] font-semibold text-slate-700";
const TITULOS = "h-10 align-bottom text-slate-500";
const TITULO = "pb-1 pl-3 text-right font-medium";
const FILA = "h-7 border-t border-slate-100";
const NUMERO = "pl-3 text-right tabular-nums text-slate-700";

/** El período de una fila, que es también su título. */
function Periodo({ fila, nombre }) {
  return (
    <th scope="row" className="whitespace-nowrap text-left font-normal text-slate-700">
      {nombre(fila.clave)}
      {fila.enCurso && <span className="block pb-1 text-[11px] text-slate-500">(en curso)</span>}
    </th>
  );
}

/** Lo que se ve con los números ya leídos. */
export function Visitas({ documentos, convenios }) {
  const [plazo, setPlazo] = useState(PLAZOS[0]);
  const resumen = useMemo(() => resumenDeVisitas(documentos), [documentos]);
  if (!resumen.desde) return <p className="text-sm text-slate-500">Todavía no se contó ninguna visita.</p>;

  const filas = resumen[plazo.id].slice(0, plazo.filas);
  const max = Math.max(1, ...filas.map((f) => f.entraron));
  const columnas = convenios.filter((c) => c.activo !== false || filas.some((f) => f.convenios[c.id]));

  return (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {PLAZOS.map((p) => (
          <Tarjeta key={p.id} titulo={p.enCurso} {...resumen[p.id][0]} />
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {PLAZOS.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={p === plazo}
            onClick={() => setPlazo(p)}
            className={`rounded-lg border px-3 py-1.5 text-sm font-semibold ${
              p === plazo ? "border-emerald-600 bg-emerald-50 text-emerald-700" : "border-slate-300 text-slate-700 hover:bg-slate-50"
            }`}
          >
            {p.boton}
          </button>
        ))}
        <span className="text-[12px] text-slate-500">Se cuenta desde el {fechaCorta(resumen.desde)}.</span>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <table className={TABLA}>
          <caption className={NOMBRE_DE_TABLA}>Todo el sitio</caption>
          <thead>
            <tr className={TITULOS}>
              <td />
              <td />
              {[["Entraron", CLARA], ["Calcularon", OSCURA]].map(([titulo, color]) => (
                <th key={titulo} scope="col" className={TITULO}>
                  <span className="whitespace-nowrap">
                    <span className={`mr-1 inline-block h-2 w-2 rounded-[2px] ${color}`} aria-hidden="true" />
                    {titulo}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => (
              <tr key={f.clave} className={FILA}>
                <Periodo fila={f} nombre={plazo.nombre} />
                <td className="w-full pl-3">
                  <Barra entraron={f.entraron} calcularon={f.calcularon} max={max} />
                </td>
                <td className={NUMERO}>{entero(f.entraron)}</td>
                <td className={NUMERO}>{entero(f.calcularon)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="overflow-x-auto">
          <table className={TABLA}>
            <caption className={NOMBRE_DE_TABLA}>Calcularon, por convenio</caption>
            <thead>
              <tr className={TITULOS}>
                <td />
                {columnas.map((c) => (
                  <th key={c.id} scope="col" className={TITULO}>{c.nombre || c.id}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => (
                <tr key={f.clave} className={FILA}>
                  <Periodo fila={f} nombre={plazo.nombre} />
                  {columnas.map((c) => (
                    <td key={c.id} className={NUMERO}>{entero(f.convenios[c.id] ?? 0)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-[11px] text-slate-500">Quien calcula en dos convenios cuenta en los dos.</p>
        </div>
      </div>
    </>
  );
}

export default function VisitasTab({ convenios = [] }) {
  const [documentos, setDocumentos] = useState(null);
  const [error, setError] = useState("");

  const cargar = useCallback(async () => {
    try {
      const snap = await getDocs(collection(db, COLECCION));
      setDocumentos(snap.docs.map((d) => d.data()));
      setError("");
    } catch (e) {
      console.error(e);
      setError(
        String(e?.code || e?.message || e).includes("permission")
          ? "No se pudieron leer las visitas: falta pegar en la consola de Firebase el bloque de \"visitas\" de firestore.rules."
          : "No se pudieron leer las visitas: " + (e?.message || e)
      );
    }
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h3 className="text-lg font-bold text-slate-800">Visitas al sitio</h3>
          <p className="text-[12px] text-slate-500">
            Cada persona cuenta una vez por día, una por semana (de lunes a domingo) y una por mes. Quien usa el celular y la compu
            cuenta como dos. Con la sesión del panel abierta, vos no contás.
          </p>
        </div>
        <button
          type="button"
          onClick={cargar}
          className="self-start rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 sm:self-auto"
        >
          Actualizar
        </button>
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[12px] text-amber-800">
          {error}
        </p>
      )}
      {documentos ? (
        <Visitas documentos={documentos} convenios={convenios} />
      ) : (
        !error && <p className="text-sm text-slate-500">Cargando visitas…</p>
      )}
    </div>
  );
}
