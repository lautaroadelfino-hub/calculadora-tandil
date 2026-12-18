"use client";
// Pestaña "Convenios": editor por FORMULARIO de las reglas de cálculo de cada
// convenio (antigüedad, presentismo, retenciones sindicales). Sin editar JSON.
// La conversión doc<->formulario vive en lib/convenioForm.js (con tests).
import { useState, useEffect, useRef } from "react";
import { collection, getDocs, doc, getDoc, setDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import {
  convenioToForm, formToConvenio, validarFormConvenio, BASES, BASES_PATRONALES, CONDICIONES,
  BASES_ANTIGUEDAD, UNIDADES_POR_UNIDAD, NATURALEZAS, aplicarCopiaDeReglas, cambiosDeReglas,
} from "@/lib/convenioForm";
import { RUBROS_DEL_COSTO_LABORAL } from "@/lib/vocabularioConvenios";
import { SECTORES } from "@/lib/herramientas";
import { ESCALAS_ANTIGUEDAD, tramosParaElFormulario } from "@/lib/escalasAntiguedadOficiales";

const VACIO = {
  id: "", nombre: "", cct: "", activo: true, sector: "privado",
  jornadaHoras: "", jornadaDivisor: "", jornadaDivisorDias: "",
  nrGeneraAdicionales: true, nrGeneraSac: false, nrGeneraHorasExtras: false, nrGeneraVacaciones: false,
  antiguedadModo: "lineal", antiguedadPct: "", antiguedadTramos: [], antiguedadBase: "basico", antiguedadAclaracion: "",
  porUnidad: [],
  presentismoPct: "", presentismoBase: "basico_mas_antiguedad",
  presentismoCondicional: false, presentismoDependeDe: "", presentismoPregunta: "", presentismoPreguntaPorDefecto: true,
  adicionales: [], retenciones: [],
  artAlicuotaTipicaPct: "", contribuciones: [],
};

export default function ConveniosTab({ onConveniosChanged }) {
  const [convenios, setConvenios] = useState(null);
  const [original, setOriginal] = useState(null); // doc completo (para preservar campos no manejados)
  const [form, setForm] = useState(null);          // null = nada abierto
  const [esNuevo, setEsNuevo] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const archivoDeCopia = useRef(null);

  const cargar = async () => {
    try {
      const snap = await getDocs(collection(db, "convenios"));
      const lista = [];
      snap.forEach((d) => lista.push({ id: d.id, ...d.data() }));
      lista.sort((a, b) => (a.nombre || "").localeCompare(b.nombre || ""));
      setConvenios(lista);
    } catch (e) {
      console.error(e);
      setConvenios([]);
    }
  };
  useEffect(() => { cargar(); }, []);

  const editar = (conv) => {
    setOriginal(conv);
    setForm(convenioToForm(conv));
    setEsNuevo(false);
  };
  const crearNuevo = () => {
    setOriginal(null);
    setForm({ ...VACIO });
    setEsNuevo(true);
  };
  const cerrar = () => { setForm(null); setOriginal(null); };

  const set = (campo, valor) => setForm((f) => ({ ...f, [campo]: valor }));

  const setRet = (i, campo, valor) =>
    setForm((f) => ({ ...f, retenciones: f.retenciones.map((r, idx) => (idx === i ? { ...r, [campo]: valor } : r)) }));
  const agregarRet = () =>
    setForm((f) => ({ ...f, retenciones: [...f.retenciones, { label: "", tipoValor: "porcentaje", valor: "", base: "remunerativo", condicion: "siempre" }] }));
  const setTramo = (i, campo, valor) =>
    setForm((f) => ({ ...f, antiguedadTramos: f.antiguedadTramos.map((t, idx) => (idx === i ? { ...t, [campo]: valor } : t)) }));
  const cargarEscalaOficial = (escala) => {
    const tramos = tramosParaElFormulario(escala.id);
    const aviso =
      `Se van a cargar los ${tramos.length} tramos del artículo ${escala.articulo} del CCT ${escala.cct}, ` +
      `copiados del texto oficial.` +
      String.fromCharCode(10, 10) +
      (form.antiguedadTramos.length ? `Esto reemplaza los ${form.antiguedadTramos.length} tramos que tenés cargados.` : "") +
      String.fromCharCode(10, 10) +
      "Revisalos igual antes de guardar: el convenio puede haber cambiado después de la fecha en que se leyó.";
    if (!window.confirm(aviso)) return;
    setForm((f) => ({ ...f, antiguedadModo: "tramos", antiguedadTramos: tramos }));
  };

  const agregarTramo = () =>
    setForm((f) => ({ ...f, antiguedadTramos: [...f.antiguedadTramos, { desdeAños: "", porcentajePct: "" }] }));
  const quitarTramo = (i) =>
    setForm((f) => ({ ...f, antiguedadTramos: f.antiguedadTramos.filter((_, idx) => idx !== i) }));

  const setAdic = (i, campo, valor) =>
    setForm((f) => ({ ...f, adicionales: f.adicionales.map((a, idx) => (idx === i ? { ...a, [campo]: valor } : a)) }));
  const agregarAdic = () =>
    setForm((f) => ({ ...f, adicionales: [...f.adicionales, { label: "", valorPct: "", base: "basico", condicional: false, dependeDe: "", cuando: "si", pregunta: "", preguntaPorDefecto: true, salvoCon: "" }] }));
  const quitarAdic = (i) =>
    setForm((f) => ({ ...f, adicionales: f.adicionales.filter((_, idx) => idx !== i) }));

  const quitarRet = (i) =>
    setForm((f) => ({ ...f, retenciones: f.retenciones.filter((_, idx) => idx !== i) }));

  const setContrib = (i, campo, valor) =>
    setForm((f) => ({ ...f, contribuciones: f.contribuciones.map((c, idx) => (idx === i ? { ...c, [campo]: valor } : c)) }));
  const agregarContrib = () =>
    setForm((f) => ({ ...f, contribuciones: [...(f.contribuciones || []), { label: "", tipoValor: "porcentaje", valor: "", base: "remunerativo", rubro: "" }] }));
  const quitarContrib = (i) =>
    setForm((f) => ({ ...f, contribuciones: f.contribuciones.filter((_, idx) => idx !== i) }));

  const setPU = (i, campo, valor) =>
    setForm((f) => ({ ...f, porUnidad: f.porUnidad.map((u, idx) => (idx === i ? { ...u, [campo]: valor } : u)) }));
  const agregarPU = () =>
    setForm((f) => ({
      ...f,
      porUnidad: [...(f.porUnidad || []), { label: "", valor: "", jornales: "", jornalDe: "", unidad: "dia", naturaleza: "no_remunerativo", conIncidencia: false, cantidadDe: "dias_trabajados", preguntaCantidad: "Días trabajados en el mes", cantidadPorDefecto: 22, ayudaCantidad: "", plegadaCantidad: false, condicional: false, dependeDe: "", pregunta: "", preguntaPorDefecto: true, ayudaPregunta: "", plegadaPregunta: false, cuando: "si" }],
    }));
  const quitarPU = (i) =>
    setForm((f) => ({ ...f, porUnidad: f.porUnidad.filter((_, idx) => idx !== i) }));

  const guardar = async () => {
    if (!form.id || !/^[a-z0-9-]+$/.test(form.id)) {
      return alert("El identificador (ID) debe tener solo minúsculas, números y guiones. Ej: uom-metalurgicos");
    }
    if (!form.nombre.trim()) return alert("Poné el nombre del convenio.");

    // Los números se revisan ANTES de armar el documento. Antes, un valor
    // ilegible se guardaba como 0 y podía borrar una regla entera en silencio:
    // escribir "8,333%" con el signo dejaba al convenio sin presentismo.
    const errores = validarFormConvenio(form);
    if (errores.length) {
      return alert(
        "Revisá estos campos antes de guardar:" + String.fromCharCode(10, 10) +
        errores.map((e) => "• " + e.mensaje).join(String.fromCharCode(10))
      );
    }

    // Crear un convenio con un identificador que ya existe lo sobreescribe
    // entero y le borra las categorías cargadas. Antes no avisaba nada.
    if (esNuevo) {
      const yaExiste = await getDoc(doc(db, "convenios", form.id));
      if (yaExiste.exists()) {
        return alert(
          `Ya existe un convenio con el identificador "${form.id}" (${yaExiste.data()?.nombre || "sin nombre"}).` + String.fromCharCode(10, 10) +
          "Si querés editarlo, abrilo desde la lista. Si es otro convenio, poné un identificador distinto."
        );
      }
    }

    let docFinal;
    try {
      docFinal = formToConvenio(form, original);
    } catch (e) {
      return alert("No se pudo preparar el convenio: " + (e.message || e));
    }

    const aviso = esNuevo
      ? `¿Crear el convenio nuevo "${form.nombre}"?`
      : `¿Guardar los cambios en "${form.nombre}"?`;
    if (!window.confirm(aviso)) return;

    setGuardando(true);
    try {
      await setDoc(doc(db, "convenios", form.id), docFinal);
      alert(esNuevo ? "¡Convenio creado! Ahora cargá sus escalas en la pestaña Escalas paritarias." : "¡Cambios guardados!");
      await cargar();
      onConveniosChanged?.();
      cerrar();
    } catch (e) {
      console.error(e);
      alert("No se pudo guardar: " + (e.message || e.code || e));
    } finally {
      setGuardando(false);
    }
  };

  const descargarRespaldo = () => {
    let docFinal;
    try {
      docFinal = formToConvenio(form, original);
    } catch (e) {
      return alert("No se puede descargar la copia porque hay campos con errores:" + String.fromCharCode(10, 10) + (e.message || e));
    }
    const blob = new Blob([JSON.stringify(docFinal, null, 2)], { type: "application/json" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `convenio_${form.id || "nuevo"}.json`;
    a.click();
  };

  // Las reglas de una copia del convenio, puestas en el formulario (18/12/2026):
  // para un cambio grande de reglas, sin tipear cada campo. No guarda nada:
  // deja el formulario cargado para revisarlo y guardarlo como siempre.
  const cargarCopia = async (evento) => {
    const archivo = evento.target.files && evento.target.files[0];
    evento.target.value = ""; // para poder elegir el mismo archivo otra vez
    if (!archivo) return;
    let cargado;
    try {
      let copia;
      try { copia = JSON.parse(await archivo.text()); } catch { throw new Error("El archivo no se pudo leer: tiene que ser la copia de un convenio (.json)."); }
      cargado = aplicarCopiaDeReglas(original, copia);
      // Lo que quedaría guardado: si la copia no cierra (una regla colgada de
      // una pregunta que no trae), se dice ahora y no al guardar.
      const comoQuedaria = formToConvenio(cargado.form, cargado.original);
      const cambios = cambiosDeReglas(original, comoQuedaria);
      if (!cambios.length) return alert("La copia trae las mismas reglas que ya están cargadas. No hay nada que cambiar.");
      const aviso =
        `Las reglas de "${archivo.name}" cambian esto en ${original.nombre || original.id}:` + String.fromCharCode(10, 10) +
        cambios.map((c) => "• " + c).join(String.fromCharCode(10)) + String.fromCharCode(10, 10) +
        'Todavía no se guarda nada: se cargan en el formulario para revisarlas. Lo que escribiste y no guardaste se pierde. Después, "Guardar cambios".';
      if (!window.confirm(aviso)) return;
    } catch (e) {
      return alert("No se cargó la copia: " + (e.message || e));
    }
    setOriginal(cargado.original);
    setForm(cargado.form);
  };

  const inp = "border border-slate-300 rounded-lg px-3 py-2 text-sm text-slate-800 bg-white outline-none focus:border-purple-500 focus:ring-2 focus:ring-purple-100 w-full";

  // ---- Vista lista (nada abierto) ----
  if (!form) {
    return (
      <div className="space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-700">Convenios cargados</h3>
            <p className="text-xs text-slate-500">Editá las reglas de un convenio o creá uno nuevo. Las escalas de sueldos se cargan aparte.</p>
          </div>
          <button type="button" onClick={crearNuevo} className="bg-purple-600 hover:bg-purple-700 text-white font-bold px-4 py-2.5 rounded-lg text-sm shadow-sm whitespace-nowrap">
            + Nuevo convenio
          </button>
        </div>

        {convenios === null ? (
          <p className="text-sm text-gray-400 animate-pulse">Cargando…</p>
        ) : convenios.length === 0 ? (
          <p className="text-sm text-gray-500">No hay convenios. Creá el primero con &quot;+ Nuevo convenio&quot;.</p>
        ) : (
          <ul className="divide-y divide-gray-100 border border-slate-200 rounded-xl overflow-hidden">
            {convenios.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 p-3 bg-white hover:bg-slate-50">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-800 truncate">
                    {c.nombre}
                    {c.activo === false && <span className="ml-2 text-[11px] font-normal text-gray-400">(inactivo)</span>}
                  </p>
                  <p className="text-xs text-slate-400 font-mono truncate">CCT {c.cct} · {c.id}</p>
                </div>
                <button type="button" onClick={() => editar(c)} className="text-xs font-bold text-purple-700 hover:text-purple-900 shrink-0">Editar</button>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  // ---- Vista formulario ----
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <button type="button" onClick={cerrar} className="text-sm text-slate-500 hover:text-slate-800">← Volver a la lista</button>
        <span className="text-xs font-bold uppercase tracking-wide text-purple-600">
          {esNuevo ? "Nuevo convenio" : "Editando"}
        </span>
      </div>

      {/* Datos generales */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <h3 className="text-sm font-bold text-slate-700">Datos generales</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Nombre</label>
            <input value={form.nombre} onChange={(e) => set("nombre", e.target.value)} placeholder="Ej: UOM (Metalúrgicos)" className={inp} />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">CCT</label>
            <input value={form.cct} onChange={(e) => set("cct", e.target.value)} placeholder="Ej: 260/75" className={inp} />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Identificador (ID en la URL)</label>
            <input
              value={form.id}
              onChange={(e) => set("id", e.target.value.toLowerCase())}
              disabled={!esNuevo}
              placeholder="uom-metalurgicos"
              className={`${inp} font-mono ${!esNuevo ? "bg-slate-100 text-slate-400" : ""}`}
            />
            <p className="text-[11px] text-slate-400 mt-1">{esNuevo ? "Solo minúsculas, números y guiones. No se puede cambiar después." : "El ID no se modifica al editar."}</p>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Sector</label>
            <select value={form.sector || "privado"} onChange={(e) => set("sector", e.target.value)} className={inp}>
              {SECTORES.map((s) => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>
            <p className="text-[11px] text-slate-400 mt-1">Define la etiqueta y el color de la tarjeta en la portada.</p>
          </div>
          <div className="sm:col-span-2">
            <label className="flex items-start gap-2.5 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={form.nrGeneraAdicionales !== false}
                onChange={(e) => set("nrGeneraAdicionales", e.target.checked)}
                className="h-4 w-4 accent-purple-600 mt-0.5"
              />
              <span>
                Las sumas no remunerativas generan antigüedad, presentismo y adicionales
                <span className="block text-[11px] text-slate-400 font-normal">
                  Si lo destildás, esos conceptos se calculan sólo sobre el sueldo básico. Es
                  criterio contable y cambia según el convenio: el artículo 11.3.3 del CCT
                  389/04, por ejemplo, dice que la base de la antigüedad son únicamente los
                  salarios básicos de la categoría.
                </span>
              </span>
            </label>
            <label className="flex items-start gap-2.5 text-sm text-slate-700 cursor-pointer mt-3">
              <input
                type="checkbox"
                checked={form.nrGeneraSac === true}
                onChange={(e) => set("nrGeneraSac", e.target.checked)}
                className="h-4 w-4 accent-purple-600 mt-0.5"
              />
              <span>
                Las sumas no remunerativas generan aguinaldo (SAC)
                <span className="block text-[11px] text-slate-400 font-normal">
                  Si lo tildás, cuando la persona incluye el SAC el recibo suma un renglón
                  aparte, «SAC No Remunerativo»: la mitad de las sumas no remunerativas del mes,
                  con su antigüedad, su presentismo y sus adicionales. Los acuerdos de Comercio
                  las cuentan para el aguinaldo.
                </span>
              </span>
            </label>
            <label className="flex items-start gap-2.5 text-sm text-slate-700 cursor-pointer mt-3">
              <input
                type="checkbox"
                checked={form.nrGeneraHorasExtras === true}
                onChange={(e) => set("nrGeneraHorasExtras", e.target.checked)}
                className="h-4 w-4 accent-purple-600 mt-0.5"
              />
              <span>
                Las sumas no remunerativas cuentan para las horas extras
                <span className="block text-[11px] text-slate-400 font-normal">
                  Si lo tildás, cada hora extra suma además su parte sobre esas sumas, en un
                  renglón no remunerativo aparte («Horas Extras 50% No Remunerativo»), con el
                  mismo divisor y el mismo recargo.
                </span>
              </span>
            </label>
            <label className="flex items-start gap-2.5 text-sm text-slate-700 cursor-pointer mt-3">
              <input
                type="checkbox"
                checked={form.nrGeneraVacaciones === true}
                onChange={(e) => set("nrGeneraVacaciones", e.target.checked)}
                className="h-4 w-4 accent-purple-600 mt-0.5"
              />
              <span>
                Las sumas no remunerativas cuentan para las vacaciones
                <span className="block text-[11px] text-slate-400 font-normal">
                  Si lo tildás, con días de vacaciones cargados el recibo suma «Plus vacacional No
                  Remunerativo»: la misma cuenta del plus, sobre esas sumas.
                </span>
              </span>
            </label>
          </div>
          <div className="flex items-end">
            <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
              <input type="checkbox" checked={form.activo} onChange={(e) => set("activo", e.target.checked)} className="h-4 w-4 accent-purple-600" />
              Activo (visible en la web)
            </label>
          </div>
        </div>
      </div>

      {/* Reglas base */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <h3 className="text-sm font-bold text-slate-700">Reglas de cálculo</h3>
        {/* Jornada */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-2 border-b border-slate-100">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Jornada completa (horas por semana)
            </label>
            <input
              value={form.jornadaHoras}
              onChange={(e) => set("jornadaHoras", e.target.value)}
              inputMode="decimal"
              placeholder="Vacío = 48"
              className={inp}
            />
            <p className="text-[11px] text-slate-400 mt-1">
              La jornada para la que está publicada la escala. Si el convenio es de 44 horas
              y acá dice 48, a quien trabaje 44 se le paga un 8% menos de lo que le toca.
            </p>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Divisor para el valor de la hora
            </label>
            <input
              value={form.jornadaDivisor}
              onChange={(e) => set("jornadaDivisor", e.target.value)}
              inputMode="decimal"
              placeholder="Vacío = 200"
              className={inp}
            />
            <p className="text-[11px] text-slate-400 mt-1">
              Horas mensuales por las que se divide el sueldo para sacar la hora extra.
            </p>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Divisor para el valor del día (feriados y vacaciones)
            </label>
            <input
              value={form.jornadaDivisorDias}
              onChange={(e) => set("jornadaDivisorDias", e.target.value)}
              inputMode="decimal"
              placeholder="Vacío = 25 (el de ley)"
              className={inp}
            />
            <p className="text-[11px] text-slate-400 mt-1">
              Por cuánto se divide lo fijo del mes para sacar el día de los feriados (el día de más del
              trabajado y el plus del no trabajado) y el de las vacaciones.
              La ley dice 25 (arts. 169 y 155 LCT); Camioneros, 24 (ítem 6.1.6).
            </p>
          </div>
        </div>

        {/* Antigüedad */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-4">
            <span className="text-xs font-medium text-slate-600">Antigüedad</span>
            <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input type="radio" name="antiguedadModo" checked={form.antiguedadModo !== "tramos"} onChange={() => set("antiguedadModo", "lineal")} className="accent-purple-600" />
              Un porcentaje por año
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input type="radio" name="antiguedadModo" checked={form.antiguedadModo === "tramos"} onChange={() => set("antiguedadModo", "tramos")} className="accent-purple-600" />
              Por tramos de años
            </label>
          </div>

          <div className="sm:max-w-md">
            <select value={form.antiguedadBase || "basico"} onChange={(e) => set("antiguedadBase", e.target.value)} className={inp}>
              {BASES_ANTIGUEDAD.map((b) => <option key={b.value} value={b.value}>{b.label}</option>)}
            </select>
            <p className="text-[11px] text-slate-400 mt-1">
              Comercio y gastronómicos la calculan sobre el básico. Camioneros (ítem 6.1.5 del CCT 40/89), sobre todos los
              conceptos remunerativos: básico más adicionales. En ese caso ningún adicional puede calcularse sobre la antigüedad.
            </p>
          </div>

          {form.antiguedadModo !== "tramos" ? (
            <div className="sm:max-w-xs">
              <div className="relative">
                <input value={form.antiguedadPct} onChange={(e) => set("antiguedadPct", e.target.value)} inputMode="decimal" placeholder="0 = sin antigüedad" className={`${inp} pr-7`} />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">%</span>
              </div>
              <p className="text-[11px] text-slate-400 mt-1">Se multiplica por los años. Comercio usa 1% por año.</p>
            </div>
          ) : (
            <div className="border border-slate-200 rounded-lg p-3 bg-slate-50/60">
              <p className="text-[11px] text-slate-500 mb-2">
                El porcentaje de cada tramo es el <strong>total</strong>, no se multiplica por los años.
                Ejemplo de gastronómicos: desde los 5 años, 4% del básico.
              </p>
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-[11px] uppercase tracking-wide text-slate-400 text-left">
                    <th className="pb-1 font-medium">Desde (años)</th>
                    <th className="pb-1 font-medium">Porcentaje</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {form.antiguedadTramos.map((t, i) => (
                    <tr key={i}>
                      <td className="pr-2 py-1"><input value={t.desdeAños} onChange={(e) => setTramo(i, "desdeAños", e.target.value)} inputMode="numeric" className={`${inp} text-right font-mono w-24`} /></td>
                      <td className="pr-2 py-1"><input value={t.porcentajePct} onChange={(e) => setTramo(i, "porcentajePct", e.target.value)} inputMode="decimal" className={`${inp} text-right font-mono w-24`} /></td>
                      <td className="py-1"><button type="button" onClick={() => quitarTramo(i)} title="Quitar tramo" className="text-rose-500 hover:text-rose-700 font-bold px-2">×</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {form.antiguedadTramos.length === 0 && (
                <p className="text-sm text-slate-400 py-2">Todavía no cargaste ningún tramo.</p>
              )}
              <div className="flex flex-wrap items-center gap-3 mt-2">
                <button type="button" onClick={agregarTramo} className="text-xs font-bold text-purple-700 hover:text-purple-900">+ Agregar tramo</button>
                {ESCALAS_ANTIGUEDAD.map((escala) => (
                  <button
                    key={escala.id}
                    type="button"
                    onClick={() => cargarEscalaOficial(escala)}
                    title={`Texto oficial leído el ${escala.leidoEl} de ${escala.fuente}`}
                    className="text-xs font-bold text-emerald-700 hover:text-emerald-900"
                  >
                    Cargar la escala oficial del CCT {escala.cct}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="sm:max-w-md">
            <label htmlFor="antiguedadAclaracion" className="block text-xs font-medium text-slate-600 mb-1">Aclaración abajo de los años (opcional)</label>
            <input id="antiguedadAclaracion" name="antiguedadAclaracion" value={form.antiguedadAclaracion || ""} onChange={(e) => set("antiguedadAclaracion", e.target.value)} className={inp} />
            <p className="text-[11px] text-slate-400 mt-1">
              La calculadora la muestra abajo del campo. Camioneros cuenta los años al 31/12 del año anterior, y más de seis meses como uno (ítem 6.1.5).
            </p>
          </div>
        </div>

        {/* Presentismo */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Presentismo (%)</label>
            <div className="relative">
              <input value={form.presentismoPct} onChange={(e) => set("presentismoPct", e.target.value)} placeholder="Ej: 10, o 1/12 — vacío = sin presentismo" className={`${inp} pr-7`} />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">%</span>
            </div>
            <p className="text-[11px] text-slate-400 mt-1">
              En porcentaje, o como fracción: 1/12 es la doceava parte exacta (Comercio, art. 40).
            </p>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Se calcula sobre</label>
            <select value={form.presentismoBase || "basico_mas_antiguedad"} onChange={(e) => set("presentismoBase", e.target.value)} className={inp}>
              <option value="basico_mas_antiguedad">Básico + antigüedad</option>
              <option value="basico">Sólo el básico</option>
            </select>
          </div>
          <div className="sm:col-span-2 space-y-2">
            <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={!!form.presentismoCondicional}
                onChange={(e) => set("presentismoCondicional", e.target.checked)}
                className="h-4 w-4 accent-purple-600"
              />
              Se puede perder: preguntárselo a la persona
            </label>
            {form.presentismoCondicional && (
              <div className="pl-6 space-y-2 border-l-2 border-purple-200">
                <input
                  value={form.presentismoPregunta || ""}
                  onChange={(e) => set("presentismoPregunta", e.target.value)}
                  placeholder="La pregunta. Ej: ¿Cobra el presentismo este mes?"
                  className={inp}
                />
                <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.presentismoPreguntaPorDefecto !== false}
                    onChange={(e) => set("presentismoPreguntaPorDefecto", e.target.checked)}
                    className="h-4 w-4 accent-purple-600"
                  />
                  Viene contestada que sí
                </label>
                <p className="text-[11px] text-slate-400">
                  La pregunta le va a aparecer a quien use la calculadora, y el presentismo
                  sólo se paga si contesta que sí.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Adicionales remunerativos */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex items-center justify-between mb-1">
          <h3 className="text-sm font-bold text-slate-700">Adicionales remunerativos</h3>
          <button type="button" onClick={agregarAdic} className="text-xs font-bold text-purple-700 hover:text-purple-900">+ Agregar adicional</button>
        </div>
        <p className="text-[11px] text-slate-400 mb-3">
          Conceptos propios del convenio que suman al sueldo. Por ejemplo, en gastronómicos:
          complemento de servicio 12% y asistencia perfecta 10%.
        </p>
        {form.adicionales.length === 0 ? (
          <p className="text-sm text-slate-400 py-3">Sin adicionales. Agregá uno si el convenio los tiene.</p>
        ) : (
          <div className="space-y-3">
            {form.adicionales.map((a, i) => (
              <div key={i} className="border border-slate-200 rounded-lg p-3 bg-slate-50/60 space-y-3">
                <div className="flex gap-2">
                  <input value={a.label} onChange={(e) => setAdic(i, "label", e.target.value)} placeholder="Nombre (ej: Complemento de Servicio)" className={`${inp} flex-1`} />
                  <button type="button" onClick={() => quitarAdic(i)} title="Quitar" className="text-rose-500 hover:text-rose-700 font-bold px-2 shrink-0">×</button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="relative">
                    <input value={a.valorPct} onChange={(e) => setAdic(i, "valorPct", e.target.value)} inputMode="decimal" placeholder="Porcentaje" className={`${inp} pr-7`} />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">%</span>
                  </div>
                  <select value={a.base || "basico"} onChange={(e) => setAdic(i, "base", e.target.value)} className={inp}>
                    <option value="basico">Sobre el básico</option>
                    <option value="basico_mas_antiguedad">Sobre básico + antigüedad</option>
                  </select>
                </div>

                <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={!!a.condicional}
                    onChange={(e) => setAdic(i, "condicional", e.target.checked)}
                    className="h-4 w-4 accent-purple-600"
                  />
                  Sólo corresponde a veces: preguntárselo a la persona
                </label>

                {a.condicional && (
                  <div className="pl-6 space-y-2 border-l-2 border-purple-200">
                    <input
                      value={a.pregunta || ""}
                      onChange={(e) => setAdic(i, "pregunta", e.target.value)}
                      placeholder="La pregunta. Ej: ¿Tuvo asistencia perfecta este mes?"
                      className={inp}
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        value={a.dependeDe || ""}
                        onChange={(e) => setAdic(i, "dependeDe", e.target.value)}
                        placeholder="id de la pregunta de otra regla (ej: larga_distancia)"
                        aria-label={`${a.label || "Adicional"}: id de la pregunta de otra regla`}
                        className={`${inp} font-mono`}
                      />
                      <select value={a.cuando || "si"} onChange={(e) => setAdic(i, "cuando", e.target.value)} aria-label={`${a.label || "Adicional"}: con qué respuesta se paga`} className={inp}>
                        <option value="si">Se paga si contesta SÍ</option>
                        <option value="no">Se paga si contesta NO</option>
                      </select>
                    </div>
                    <p className="text-[11px] text-slate-400">
                      El id va vacío si la pregunta es de este adicional. Con el id de otra pregunta de sí/no del convenio
                      (la casilla de larga distancia de Camioneros) el adicional se cuelga de ésa, y su texto se cambia en la regla que la hace.
                    </p>
                    <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={a.preguntaPorDefecto !== false}
                        onChange={(e) => setAdic(i, "preguntaPorDefecto", e.target.checked)}
                        className="h-4 w-4 accent-purple-600"
                      />
                      Viene contestada que sí
                    </label>
                    <p className="text-[11px] text-slate-400">
                      La pregunta le va a aparecer a quien use la calculadora, y el adicional
                      sólo se suma si contesta que sí.
                    </p>
                  </div>
                )}

                <div>
                  <input
                    value={a.salvoCon || ""}
                    onChange={(e) => setAdic(i, "salvoCon", e.target.value)}
                    placeholder="No va si la persona tildó… (ids de preguntas, con coma)"
                    aria-label={`${a.label || "Adicional"}: con qué preguntas no va`}
                    className={`${inp} font-mono`}
                  />
                  <p className="text-[11px] text-slate-400 mt-1">
                    Para lo que se paga &quot;salvo que cobre otro&quot;: los ids de las preguntas de sí/no con las que este adicional no va.
                    En Camioneros, el 16% de mudanzas no va con <span className="font-mono">mudanzas_reparto_frio</span>.
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Adicionales por unidad: por día, por km, por viaje o por mes */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex items-center justify-between mb-1">
          <h3 className="text-sm font-bold text-slate-700">Adicionales por día, por kilómetro, por viaje, por vez o por mes</h3>
          <button type="button" onClick={agregarPU} className="text-xs font-bold text-purple-700 hover:text-purple-900">+ Agregar adicional</button>
        </div>
        <p className="text-[11px] text-slate-400 mb-3">
          Un importe que fija cada planilla. Por día, por km o por viaje se multiplica por la cantidad que la persona
          contesta en la calculadora (la comida, el viático especial, la pernoctada y los kilómetros de Camioneros). Por
          mes es un importe fijo, sin cantidad: remunerativo va como el presentismo (se proporciona por la jornada y suma
          al aguinaldo); no remunerativo se paga entero. El IMPORTE se carga por período en Escalas paritarias → Valores
          del período, con la clave que pongas acá. Lo que se paga en jornales no lleva clave ni importe: sale del básico
          de cada mes, dividido el divisor de días del convenio. En la calculadora estas preguntas van juntas, en el bloque
          &quot;Viáticos y otras remuneraciones&quot;, en el orden en que quedaron guardadas (las nuevas, al final).
        </p>
        {(form.porUnidad || []).length === 0 ? (
          <p className="text-sm text-slate-400 py-3">Sin adicionales por unidad. Agregá uno si el convenio paga por día, por km, por viaje o un importe fijo por mes.</p>
        ) : (
          <div className="space-y-3">
            {form.porUnidad.map((u, i) => (
              <div key={i} className="border border-slate-200 rounded-lg p-3 bg-slate-50/60 space-y-3">
                <div className="flex gap-2">
                  <input value={u.label} onChange={(e) => setPU(i, "label", e.target.value)} placeholder="Nombre (ej: Comida - ítem 4.1.12)" className={`${inp} flex-1`} />
                  <button type="button" onClick={() => quitarPU(i)} title="Quitar" className="text-rose-500 hover:text-rose-700 font-bold px-2 shrink-0">×</button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input value={u.valor} onChange={(e) => setPU(i, "valor", e.target.value)} placeholder="Clave del importe en la escala (ej: comida)" className={`${inp} font-mono`} />
                  <select value={u.unidad} onChange={(e) => setPU(i, "unidad", e.target.value)} className={inp}>
                    {UNIDADES_POR_UNIDAD.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}
                  </select>
                  <select value={u.naturaleza} onChange={(e) => setPU(i, "naturaleza", e.target.value)} className={inp}>
                    {NATURALEZAS.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}
                  </select>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input value={u.jornales ?? ""} onChange={(e) => setPU(i, "jornales", e.target.value)} inputMode="decimal" placeholder="O en jornales (ej: 1)" aria-label={`${u.label || "Adicional"}: cuántos jornales paga`} className={inp} />
                  <input value={u.jornalDe || ""} onChange={(e) => setPU(i, "jornalDe", e.target.value)} placeholder="Jornal de la categoría… (vacío: la de la persona)" aria-label={`${u.label || "Adicional"}: de qué categoría es el jornal`} className={`${inp} sm:col-span-2`} />
                </div>
                <p className="text-[11px] text-slate-400">
                  O la clave del importe o los jornales, no las dos cosas. La categoría del jornal se escribe igual que en la escala
                  (Camioneros: el control de descarga paga un jornal de &quot;Conductor de primera categoría&quot;, sea cual sea la de la persona).
                </p>
                {u.naturaleza === "no_remunerativo" && (
                  <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                    <input type="checkbox" checked={!!u.conIncidencia} onChange={(e) => setPU(i, "conIncidencia", e.target.checked)} className="h-4 w-4 accent-purple-600" />
                    Paga obra social, sindicales y contribuciones (con incidencia). Los viáticos del art. 106 LCT no la tienen.
                  </label>
                )}
                {u.unidad !== "mes" && (
                  <div className="pl-6 space-y-2 border-l-2 border-purple-200">
                    <div className="grid grid-cols-1 sm:grid-cols-[1fr_2fr_auto] gap-2">
                      <input value={u.cantidadDe} onChange={(e) => setPU(i, "cantidadDe", e.target.value)} placeholder="id de la pregunta (ej: dias_trabajados)" className={`${inp} font-mono`} />
                      <input value={u.preguntaCantidad} onChange={(e) => setPU(i, "preguntaCantidad", e.target.value)} placeholder="La pregunta. Ej: Días trabajados en el mes" className={inp} />
                      <input value={u.cantidadPorDefecto} onChange={(e) => setPU(i, "cantidadPorDefecto", e.target.value)} inputMode="numeric" placeholder="Default" className={`${inp} w-24 text-center`} />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-[2fr_auto] gap-2 items-center">
                      <input value={u.ayudaCantidad || ""} onChange={(e) => setPU(i, "ayudaCantidad", e.target.value)} placeholder="Aclaración abajo del nombre. Ej: Por día." aria-label={`${u.label || "Adicional"}: aclaración de la cantidad`} className={inp} />
                      <label className="flex items-center gap-2 text-[11px] text-slate-500 cursor-pointer">
                        <input type="checkbox" checked={!!u.plegadaCantidad} onChange={(e) => setPU(i, "plegadaCantidad", e.target.checked)} className="h-3.5 w-3.5 accent-purple-600" />
                        Va en &quot;Otros conceptos&quot;
                      </label>
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Si dos adicionales usan el mismo id (la comida y el viático usan los días trabajados), la pregunta se hace una sola vez,
                      con el texto del primero de la lista.
                      Con el id <span className="font-mono">dias_vacaciones</span> la cantidad son los días de vacaciones, que la calculadora ya
                      pregunta: no hace falta escribir la pregunta, y el renglón va con las vacaciones.
                    </p>
                  </div>
                )}
                <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                  <input type="checkbox" checked={!!u.condicional} onChange={(e) => setPU(i, "condicional", e.target.checked)} className="h-4 w-4 accent-purple-600" />
                  Sólo si la persona contesta una pregunta sí/no (ej: la comida sólo si NO es de larga distancia)
                </label>
                {u.condicional && (
                  <div className="pl-6 space-y-2 border-l-2 border-purple-200">
                    <div className="grid grid-cols-1 sm:grid-cols-[1fr_2fr_auto] gap-2">
                      <input value={u.dependeDe} onChange={(e) => setPU(i, "dependeDe", e.target.value)} placeholder="id de la pregunta (ej: larga_distancia)" className={`${inp} font-mono`} />
                      <input value={u.pregunta} onChange={(e) => setPU(i, "pregunta", e.target.value)} placeholder="La pregunta. Ej: ¿Es chofer de larga distancia?" className={inp} />
                      <select value={u.cuando || "si"} onChange={(e) => setPU(i, "cuando", e.target.value)} className={inp}>
                        <option value="si">Se paga si contesta SÍ</option>
                        <option value="no">Se paga si contesta NO</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-[2fr_auto] gap-2 items-center">
                      <input value={u.ayudaPregunta || ""} onChange={(e) => setPU(i, "ayudaPregunta", e.target.value)} placeholder="Aclaración abajo de la casilla. Ej: Más de 100 km." aria-label={`${u.label || "Adicional"}: aclaración de la casilla`} className={inp} />
                      <label className="flex items-center gap-2 text-[11px] text-slate-500 cursor-pointer">
                        <input type="checkbox" checked={!!u.plegadaPregunta} onChange={(e) => setPU(i, "plegadaPregunta", e.target.checked)} className="h-3.5 w-3.5 accent-purple-600" />
                        Va en &quot;Otros conceptos&quot;
                      </label>
                    </div>
                    <label className="flex items-center gap-2 text-[11px] text-slate-500 cursor-pointer">
                      <input type="checkbox" checked={u.preguntaPorDefecto !== false} onChange={(e) => setPU(i, "preguntaPorDefecto", e.target.checked)} className="h-3.5 w-3.5 accent-purple-600" />
                      La pregunta arranca marcada en SÍ. Si varios adicionales usan el mismo id, se pregunta una sola vez.
                    </label>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Retenciones sindicales */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold text-slate-700">Retenciones sindicales</h3>
          <button type="button" onClick={agregarRet} className="text-xs font-bold text-purple-700 hover:text-purple-900">+ Agregar retención</button>
        </div>
        {form.retenciones.length === 0 ? (
          <p className="text-sm text-slate-400 py-3">Sin retenciones sindicales. Agregá una si el convenio las tiene.</p>
        ) : (
          <div className="space-y-3">
            {form.retenciones.map((r, i) => (
              <div key={i} className="border border-slate-200 rounded-lg p-3 bg-slate-50/60 space-y-3">
                <div className="flex gap-2">
                  <input value={r.label} onChange={(e) => setRet(i, "label", e.target.value)} placeholder="Nombre (ej: Aporte Solidario 2%)" className={`${inp} flex-1`} />
                  <button type="button" onClick={() => quitarRet(i)} title="Quitar" className="text-rose-500 hover:text-rose-700 font-bold px-2 shrink-0">×</button>
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                  <input type="checkbox" checked={!!r.reemplazaObraSocial} onChange={(e) => setRet(i, "reemplazaObraSocial", e.target.checked)} className="h-4 w-4 accent-purple-600" />
                  Esta retención reemplaza la obra social del 3% (no se cobran las dos)
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <select value={r.tipoValor} onChange={(e) => setRet(i, "tipoValor", e.target.value)} className={inp}>
                    <option value="porcentaje">Porcentaje %</option>
                    <option value="fijo">Monto fijo $</option>
                  </select>
                  <div className="relative">
                    <input value={r.valor} onChange={(e) => setRet(i, "valor", e.target.value)} inputMode="decimal" placeholder="Valor" className={`${inp} ${r.tipoValor === "fijo" ? "pl-6" : "pr-6"}`} />
                    <span className="absolute top-1/2 -translate-y-1/2 text-slate-400 text-sm" style={r.tipoValor === "fijo" ? { left: "0.7rem" } : { right: "0.7rem" }}>{r.tipoValor === "fijo" ? "$" : "%"}</span>
                  </div>
                  <select value={r.base} onChange={(e) => setRet(i, "base", e.target.value)} disabled={r.tipoValor === "fijo"} className={`${inp} ${r.tipoValor === "fijo" ? "opacity-40" : ""}`}>
                    {BASES.map((b) => <option key={b.value} value={b.value}>{b.label}</option>)}
                  </select>
                  <select value={r.condicion} onChange={(e) => setRet(i, "condicion", e.target.value)} className={inp}>
                    {CONDICIONES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </select>
                  <select value={r.rubro || "sindical"} onChange={(e) => setRet(i, "rubro", e.target.value)} className={inp} title="Rubro del costo laboral en el que cae">
                    {RUBROS_DEL_COSTO_LABORAL.map((x) => <option key={x.id} value={x.id}>Rubro: {x.label}</option>)}
                  </select>
                </div>
              </div>
            ))}
          </div>
        )}
        <p className="text-[11px] text-slate-400 mt-3">
          Las retenciones nacionales (jubilación 11%, PAMI 3%, obra social 3%) las aplica el sistema automáticamente. Acá van solo las sindicales del gremio.
        </p>
      </div>

      {/* Lo que paga el empleador (la sección del costo laboral del recibo) */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div>
          <h3 className="text-sm font-bold text-slate-700">Lo que paga el empleador</h3>
          <p className="text-[11px] text-slate-400 mt-1">
            Desde junio de 2026 el recibo muestra las contribuciones del empleador. Las de ley (SIPA, INSSJP,
            asignaciones, FNE, obra social, FFEP, seguro de vida) salen de la tabla del período de la pestaña
            Contribuciones. Acá va lo que depende del convenio.
          </p>
        </div>
        <div className="sm:w-72">
          <label className="block text-xs font-medium text-slate-600 mb-1">Alícuota de ART típica de la actividad</label>
          <div className="relative">
            <input value={form.artAlicuotaTipicaPct ?? ""} onChange={(e) => set("artAlicuotaTipicaPct", e.target.value)} inputMode="decimal" placeholder="ej: 3" className={`${inp} pr-6`} />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 text-sm">%</span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            Es el valor por defecto que ve la persona; cada empleador negocia la suya y el recibo la marca como
            estimada. Vacío = no se propone ninguna y el recibo avisa.
          </p>
        </div>
        <div>
          <div className="flex items-center justify-between mb-3">
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-500">Contribuciones propias del convenio</h4>
            <button type="button" onClick={agregarContrib} className="text-xs font-bold text-purple-700 hover:text-purple-900">+ Agregar contribución</button>
          </div>
          {(form.contribuciones || []).length === 0 ? (
            <p className="text-sm text-slate-400 py-3">Sin contribuciones propias. Agregá una si el convenio le cobra algo al empleador (cámara, fondo, seguro).</p>
          ) : (
            <div className="space-y-3">
              {form.contribuciones.map((c, i) => (
                <div key={i} className="border border-slate-200 rounded-lg p-3 bg-slate-50/60 space-y-3">
                  <div className="flex gap-2">
                    <input value={c.label} onChange={(e) => setContrib(i, "label", e.target.value)} placeholder="Nombre (ej: Aporte patronal INACAP)" className={`${inp} flex-1`} />
                    <button type="button" onClick={() => quitarContrib(i)} title="Quitar" className="text-rose-500 hover:text-rose-700 font-bold px-2 shrink-0">×</button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <select value={c.tipoValor} onChange={(e) => setContrib(i, "tipoValor", e.target.value)} className={inp}>
                      <option value="porcentaje">Porcentaje %</option>
                      <option value="fijo">Monto fijo $</option>
                    </select>
                    <div className="relative">
                      <input value={c.valor} onChange={(e) => setContrib(i, "valor", e.target.value)} inputMode="decimal" placeholder="Valor" className={`${inp} ${c.tipoValor === "fijo" ? "pl-6" : "pr-6"}`} />
                      <span className="absolute top-1/2 -translate-y-1/2 text-slate-400 text-sm" style={c.tipoValor === "fijo" ? { left: "0.7rem" } : { right: "0.7rem" }}>{c.tipoValor === "fijo" ? "$" : "%"}</span>
                    </div>
                    <select value={c.base} onChange={(e) => setContrib(i, "base", e.target.value)} disabled={c.tipoValor === "fijo"} className={`${inp} ${c.tipoValor === "fijo" ? "opacity-40" : ""}`}>
                      {BASES_PATRONALES.map((b) => <option key={b.value} value={b.value}>{b.label}</option>)}
                    </select>
                    <select value={c.rubro} onChange={(e) => setContrib(i, "rubro", e.target.value)} className={inp}>
                      <option value="">— rubro del decreto —</option>
                      {RUBROS_DEL_COSTO_LABORAL.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
                    </select>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <button type="button" onClick={guardar} disabled={guardando} className="flex-1 bg-purple-600 hover:bg-purple-700 disabled:opacity-60 text-white font-bold py-3.5 rounded-xl shadow-md text-base">
          {guardando ? "Guardando…" : esNuevo ? "Crear convenio" : "Guardar cambios"}
        </button>
        <button type="button" onClick={descargarRespaldo} className="bg-white hover:bg-slate-50 text-slate-600 font-semibold px-5 py-3.5 rounded-xl border border-slate-300 text-sm">
          Descargar copia de seguridad
        </button>
        {!esNuevo && (
          <>
            <button type="button" onClick={() => archivoDeCopia.current?.click()} className="bg-white hover:bg-slate-50 text-slate-600 font-semibold px-5 py-3.5 rounded-xl border border-slate-300 text-sm">
              Cargar reglas desde una copia
            </button>
            <input ref={archivoDeCopia} type="file" accept="application/json,.json" onChange={cargarCopia} className="hidden" aria-label="Archivo con la copia del convenio" />
          </>
        )}
      </div>
    </div>
  );
}
