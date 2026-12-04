"use client";
// components/admin/MensajesTab.jsx
// Lo que escribe la gente, en una sola lista: los reportes de "Reportar error /
// sugerencia" y los comentarios de "¿Te sirvió este cálculo?" (lib/reportes.js,
// mensajesDeLaGente). El dueño, 3/12/2026: "todo llega a /admin". Es la
// primera pestaña del panel: lo primero que se ve al entrar.
//
// No avisa por mail ni por otro lado: se ve al entrar. Lo que llegó después de
// la última vez que se abrió esta pestaña en este navegador va marcado "nuevo"
// (la fecha queda en el navegador: en otra compu, la primera vez es todo
// nuevo). Los de prueba (la PC, una preview) se ven sólo si se pide. Borrar un
// reporte lo borra; borrar una calificación la borra entera, con las
// estrellas, igual que en la pestaña Calificaciones.
//
// La página que trae un reporte la puede escribir cualquiera (las reglas sólo
// piden que sea una dirección web): se abre con un clic sólo si es de
// liquidar.ar; si no, se muestra como texto.

import { useCallback, useEffect, useMemo, useState } from "react";
import { collection, doc, getDocs, limit, orderBy, query, deleteDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { COLECCION as REPORTES, mensajesDeLaGente, esNuevo, esPaginaDelSitio } from "@/lib/reportes";
import { COLECCION as CALIFICACIONES, MOTIVOS, PERFILES, fechaArgentina, esPrueba } from "@/lib/calificaciones";

/** Cuántos se leen de cada colección, los más nuevos. Si algún día se llega, el panel lo dice. */
export const TOPE = 500;
/** Dónde recuerda el navegador hasta cuándo se miró la lista. */
export const CLAVE_VISTOS = "liquidar:admin:mensajes-vistos-hasta";

const NOMBRE_DE_MOTIVO = Object.fromEntries(MOTIVOS.map((m) => [m.id, m.texto]));
const NOMBRE_DE_PERFIL = Object.fromEntries(PERFILES.map((p) => [p.id, p.texto]));
const estrellitas = (n) => "★".repeat(n) + "☆".repeat(5 - n);
const fechaCorta = (v) => {
  const f = fechaArgentina(v);
  return f ? `${f.slice(8, 10)}/${f.slice(5, 7)}/${f.slice(2, 4)} ${f.slice(11)}` : "—";
};

/** Hasta cuándo se había mirado la lista, o null. Nunca lanza (almacenamiento bloqueado). */
function leerVistos() {
  try {
    const v = window.localStorage.getItem(CLAVE_VISTOS);
    const d = v ? new Date(v) : null;
    return d && !Number.isNaN(d.getTime()) ? d : null;
  } catch {
    return null;
  }
}

function guardarVistos(fecha) {
  try {
    window.localStorage.setItem(CLAVE_VISTOS, fecha.toISOString());
  } catch {
    /* sin almacenamiento: la próxima vez es todo nuevo, nada más */
  }
}

/** El error al leer una colección, en castellano; si es de permisos, qué falta. */
function errorDeLectura(que, bloque, e) {
  console.error(e);
  return String(e?.code || e?.message || e).includes("permission")
    ? `No se pudieron leer ${que}: falta pegar en la consola de Firebase el bloque de "${bloque}" de firestore.rules.`
    : `No se pudieron leer ${que}: ${e?.message || e}`;
}

function Etiqueta({ className, children }) {
  return <span className={`rounded px-1.5 text-[10px] font-semibold uppercase ${className}`}>{children}</span>;
}

function DatosDelReporte({ m }) {
  return (
    <div className="mt-2 space-y-1 text-[12px] text-slate-600">
      {m.email && (
        <p>
          Para contestarle:{" "}
          <a href={`mailto:${m.email}`} className="font-semibold text-emerald-700 underline">
            {m.email}
          </a>
        </p>
      )}
      {m.pagina &&
        (esPaginaDelSitio(m.pagina) ? (
          <p>
            <a href={m.pagina} target="_blank" rel="noopener noreferrer" className="font-semibold text-emerald-700 underline">
              Abrir la página del reporte
            </a>
          </p>
        ) : (
          <p className="[overflow-wrap:anywhere]">Página: {m.pagina}</p>
        ))}
      {m.contexto && (
        <details>
          <summary className="cursor-pointer font-semibold">Datos del cálculo</summary>
          <p className="mt-1 whitespace-pre-wrap">{m.contexto}</p>
        </details>
      )}
    </div>
  );
}

function DatosDeLaCalificacion({ m, nombreDeConvenio }) {
  const datos = [
    `${nombreDeConvenio(m.convenioId)} ${m.periodo || ""}`.trim(),
    m.categoria,
    Array.isArray(m.motivos) && m.motivos.length ? `Qué falló: ${m.motivos.map((x) => NOMBRE_DE_MOTIVO[x] || x).join(", ")}` : null,
    m.perfil ? NOMBRE_DE_PERFIL[m.perfil] || m.perfil : null,
  ].filter(Boolean);
  return datos.length ? <p className="mt-2 text-[12px] text-slate-600">{datos.join(" · ")}</p> : null;
}

function Mensaje({ m, nuevo, nombreDeConvenio, onBorrar, borrando }) {
  const esReporte = m.tipo === "reporte";
  return (
    <li className="rounded-lg border border-slate-200 p-3 text-[13px]">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-slate-500">
        <span className="font-semibold text-slate-700">{esReporte ? "Reporte" : "Calificación"}</span>
        {!esReporte && (
          <span className="text-amber-500" aria-label={`${m.estrellas} estrellas`}>
            {estrellitas(m.estrellas)}
          </span>
        )}
        <span>{fechaCorta(m.fecha)}</span>
        {nuevo && <Etiqueta className="bg-emerald-100 text-emerald-700">nuevo</Etiqueta>}
        {esPrueba(m) && <Etiqueta className="bg-slate-200 text-slate-600">prueba</Etiqueta>}
        <button
          type="button"
          onClick={() => onBorrar(m)}
          disabled={borrando}
          className="ml-auto text-[11px] font-semibold text-rose-600 hover:text-rose-800 disabled:opacity-50"
        >
          Borrar
        </button>
      </div>
      <p className="mt-1.5 whitespace-pre-wrap text-slate-800">{m.texto}</p>
      {esReporte ? <DatosDelReporte m={m} /> : <DatosDeLaCalificacion m={m} nombreDeConvenio={nombreDeConvenio} />}
    </li>
  );
}

export default function MensajesTab({ convenios = [] }) {
  const [reportes, setReportes] = useState(null);
  const [calificaciones, setCalificaciones] = useState([]);
  const [error, setError] = useState("");
  const [incluirPruebas, setIncluirPruebas] = useState(false);
  const [borrando, setBorrando] = useState(false);
  // Hasta cuándo se había mirado la lista antes de abrirla esta vez: lo de
  // después va marcado "nuevo". Se lee una sola vez; "Actualizar" no lo cambia.
  const [vistosHasta] = useState(leerVistos);

  const nombreDeConvenio = useCallback((id) => convenios.find((c) => c.id === id)?.nombre || id || "", [convenios]);

  const cargar = useCallback(async () => {
    const leer = async (coleccion) => {
      const snap = await getDocs(query(collection(db, coleccion), orderBy("creadoEl", "desc"), limit(TOPE)));
      return snap.docs.map((d) => ({ ...d.data(), id: d.id }));
    };
    // Si una de las dos no se puede leer (las reglas de los reportes todavía
    // sin pegar, por ejemplo), la otra se muestra igual.
    const [rep, cal] = await Promise.allSettled([leer(REPORTES), leer(CALIFICACIONES)]);
    const errores = [];
    if (rep.status === "rejected") errores.push(errorDeLectura("los reportes", "reportes", rep.reason));
    if (cal.status === "rejected") errores.push(errorDeLectura("las calificaciones", "calificaciones", cal.reason));
    setReportes(rep.status === "fulfilled" ? rep.value : []);
    setCalificaciones(cal.status === "fulfilled" ? cal.value : []);
    setError(errores.join(" "));
  }, []);

  useEffect(() => {
    cargar();
    // Desde ahora, lo que hay cuenta como visto para la próxima vez.
    guardarVistos(new Date());
  }, [cargar]);

  const todos = useMemo(() => mensajesDeLaGente({ reportes: reportes || [], calificaciones, incluirPruebas: true }), [reportes, calificaciones]);
  const lista = useMemo(() => (incluirPruebas ? todos : todos.filter((m) => !esPrueba(m))), [todos, incluirPruebas]);
  const pruebas = todos.length - todos.filter((m) => !esPrueba(m)).length;
  const nuevos = lista.filter((m) => esNuevo(m, vistosHasta)).length;

  const borrar = async (m) => {
    const fecha = fechaCorta(m.fecha);
    const pregunta =
      m.tipo === "reporte"
        ? `¿Borrar este reporte (${fecha})? No se puede deshacer.`
        : `¿Borrar esta calificación (${m.estrellas} estrellas, ${fecha})? Se borra entera, con las estrellas. No se puede deshacer.`;
    if (!window.confirm(pregunta)) return;
    setBorrando(true);
    try {
      await deleteDoc(doc(db, m.tipo === "reporte" ? REPORTES : CALIFICACIONES, m.id));
      if (m.tipo === "reporte") setReportes((xs) => (xs || []).filter((x) => x.id !== m.id));
      else setCalificaciones((xs) => xs.filter((x) => x.id !== m.id));
    } catch (e) {
      console.error(e);
      alert("No se pudo borrar: " + (e?.message || e));
    } finally {
      setBorrando(false);
    }
  };

  if (reportes === null) return <p className="text-sm text-slate-500">Cargando mensajes…</p>;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h3 className="text-lg font-bold text-slate-800">Mensajes de la gente</h3>
          <p className="text-[12px] text-slate-500">
            Los reportes de &quot;Reportar error / sugerencia&quot; y los comentarios de &quot;¿Te sirvió este cálculo?&quot;, lo más nuevo
            arriba.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-1.5 text-[12px] text-slate-600">
            <input type="checkbox" checked={incluirPruebas} onChange={(e) => setIncluirPruebas(e.target.checked)} />
            Mostrar los de prueba{pruebas ? ` (${pruebas})` : ""}
          </label>
          <button
            type="button"
            onClick={cargar}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Actualizar
          </button>
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[12px] text-amber-800">
          {error}
        </p>
      )}
      {(reportes.length >= TOPE || calificaciones.length >= TOPE) && (
        <p className="text-[12px] text-slate-500">Se leen los últimos {TOPE} de cada uno: los anteriores no aparecen acá.</p>
      )}

      {lista.length === 0 ? (
        <p className="text-sm text-slate-500">No hay mensajes.</p>
      ) : (
        <>
          <p className="text-[12px] text-slate-500">
            {lista.length === 1 ? "1 mensaje" : `${lista.length} mensajes`}
            {nuevos ? (nuevos === 1 ? ", 1 nuevo" : `, ${nuevos} nuevos`) : ""}.
          </p>
          <ul className="space-y-2">
            {lista.map((m) => (
              <Mensaje
                key={`${m.tipo}-${m.id}`}
                m={m}
                nuevo={esNuevo(m, vistosHasta)}
                nombreDeConvenio={nombreDeConvenio}
                onBorrar={borrar}
                borrando={borrando}
              />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
