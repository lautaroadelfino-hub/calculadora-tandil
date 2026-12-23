"use client";
// Pestaña "Escalas paritarias": buscar un período, editarlo vía CSV y publicar.
// Lógica portada sin cambios desde la versión anterior de app/admin/page.jsx.
import { useState, useEffect } from "react";
import { doc, getDoc, collection, getDocs, writeBatch } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { aNumero, formatearNumero } from "@/lib/numeros";
import {
  parsearCsvEscala, generarCsvEscala, plantillaEjemplo,
  validarPeriodo, revisarEscalaAntesDePublicar, valoresQueNecesita,
} from "@/lib/escalaCsv";
import { documentoDeEscala, convenioConEscala } from "@/lib/publicarEscala";
import { campoDeSuma, importesDeSumas, nombresDeSumas, sumasConImporte } from "@/lib/sumasSinIncidencia";
import { tituloDePeriodo } from "@/lib/periodos";
import { slug } from "@/lib/texto";

export default function EscalasTab({ convenios }) {
  const [convenioSeleccionado, setConvenioSeleccionado] = useState("");
  const [convenioCompleto, setConvenioCompleto] = useState(null);
  const [categoriasActuales, setCategoriasActuales] = useState([]);
  const [periodoID, setPeriodoID] = useState("");
  const [mesVigencia, setMesVigencia] = useState("");
  // Los nombres de las sumas no remunerativas sin incidencia, si la escala las
  // tiene, en orden. El monto de cada una viaja en el CSV; el nombre es del período.
  const [nombresSinIncidencia, setNombresSinIncidencia] = useState([]);
  // Los importes por día, por km o por mes que fija la planilla (comida,
  // viático especial, pernoctada, km). Los usan los adicionales por unidad
  // del convenio, por su clave.
  const [valoresPeriodo, setValoresPeriodo] = useState([]);
  const [sueldos, setSueldos] = useState({});
  // Lo que ya estaba guardado en este periodo. Se usa para avisar que
  // publicar reemplaza el periodo entero y borra lo que no venga en el CSV.
  const [clavesPrevias, setClavesPrevias] = useState([]);
  // El período anterior más cercano ({ periodo, ...documento }), para comparar
  // importes antes de publicar y para precargar un mes nuevo.
  const [escalaAnterior, setEscalaAnterior] = useState(null);

  useEffect(() => {
    if (convenios.length > 0 && !convenioSeleccionado) {
      setConvenioSeleccionado(convenios[0].id);
      setConvenioCompleto(convenios[0]);
      extraerCategorias(convenios[0]);
    }
  }, [convenios]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleConvenioChange = (e) => {
    const id = e.target.value;
    setConvenioSeleccionado(id);
    const conv = convenios.find((c) => c.id === id);
    if (conv) {
      setConvenioCompleto(conv);
      extraerCategorias(conv);
    }
  };

  const extraerCategorias = (conv) => {
    const inputCat = conv.inputs_requeridos?.find((i) => i.id === "categoria");
    const cats = inputCat ? [...inputCat.opciones].sort((a, b) => a.localeCompare(b)) : [];
    setCategoriasActuales(cats);
    const estadoInicial = cats.reduce((acc, cat) => {
      acc[cat] = { basico: "", no_remunerativo: "" };
      return acc;
    }, {});
    setSueldos(estadoInicial);
    setPeriodoID("");
    setMesVigencia("");
    setNombresSinIncidencia([]);
    setValoresPeriodo([]);
    setClavesPrevias([]);
    setEscalaAnterior(null);
  };

  /** La escala más reciente anterior a `periodo` (o la más reciente de todas, si no hay ninguna anterior). */
  const buscarEscalaAnterior = async (periodo) => {
    const snap = await getDocs(collection(db, "convenios", convenioSeleccionado, "escalas"));
    const ids = [];
    snap.forEach((d) => ids.push(d.id));
    const anteriores = ids.filter((id) => id < periodo).sort();
    const elegido = anteriores.length ? anteriores[anteriores.length - 1] : ids.filter((id) => id !== periodo).sort().pop();
    if (!elegido) return null;
    let data = null;
    snap.forEach((d) => { if (d.id === elegido) data = d.data(); });
    return data ? { periodo: elegido, ...data } : null;
  };

  const aFilasDeValores = (valores) => Object.entries(valores || {}).map(([clave, valor]) => ({ clave, valor }));

  /** Los importes de una categoría guardada, para editarlos: el básico y todas sus sumas. */
  const importesDeCategoria = (fila) => ({
    basico: fila?.basico || "",
    no_remunerativo: fila?.no_remunerativo || "",
    ...importesDeSumas(fila),
  });

  const buscarPeriodo = async () => {
    const problemaPeriodo = validarPeriodo(periodoID);
    if (problemaPeriodo) return alert(problemaPeriodo);
    if (!convenioSeleccionado) return;

    try {
      const escalaRef = doc(db, "convenios", convenioSeleccionado, "escalas", periodoID);
      const escalaSnap = await getDoc(escalaRef);

      if (escalaSnap.exists()) {
        const data = escalaSnap.data();
        setMesVigencia(data.mes_vigencia);
        setNombresSinIncidencia(nombresDeSumas(data));
        setValoresPeriodo(Object.entries(data.valores_del_periodo || {}).map(([clave, valor]) => ({ clave, valor })));

        const catsEscala = Object.keys(data.categorias || {});
        const listaCombinada = Array.from(new Set([...categoriasActuales, ...catsEscala])).sort((a, b) => a.localeCompare(b));
        setCategoriasActuales(listaCombinada);

        const sueldosCargados = {};
        listaCombinada.forEach((cat) => {
          sueldosCargados[cat] = importesDeCategoria(data.categorias?.[cat]);
        });
        setSueldos(sueldosCargados);
        setClavesPrevias(catsEscala);
        setEscalaAnterior(await buscarEscalaAnterior(periodoID));
        alert(`¡Período encontrado! Cargada la escala de: ${data.mes_vigencia}. Ya podés descargar el CSV para editarlo.`);
      } else {
        // Mes nuevo: se precarga el anterior entero (categorías, importes,
        // valores del período, nombres de las sumas sin incidencia). Antes
        // arrancaba vacío, y si no se volvían a tipear los valores del período
        // el convenio quedaba sin recibo para todos (auditoría del 23/9/2026).
        setClavesPrevias([]);
        // El nombre descriptivo sale del período ("Octubre 2026"). Antes
        // quedaba el del mes buscado antes, y noviembre se publicaba como
        // "Octubre 2026" si nadie lo tocaba (auditoría del 28/10/2026).
        setMesVigencia(tituloDePeriodo(periodoID));
        const anterior = await buscarEscalaAnterior(periodoID);
        setEscalaAnterior(anterior);
        if (anterior) {
          const catsAnterior = Object.keys(anterior.categorias || {});
          const lista = Array.from(new Set([...categoriasActuales, ...catsAnterior])).sort((a, b) => a.localeCompare(b));
          setCategoriasActuales(lista);
          const sueldosBase = {};
          lista.forEach((cat) => {
            sueldosBase[cat] = importesDeCategoria(anterior.categorias?.[cat]);
          });
          setSueldos(sueldosBase);
          setNombresSinIncidencia(nombresDeSumas(anterior));
          setValoresPeriodo(aFilasDeValores(anterior.valores_del_periodo));
          alert(
            "No hay una escala cargada para " + periodoID + ". Te precargué la de " + anterior.periodo + " como punto de partida:" +
              " categorías, importes, valores del período y nombres de las sumas sin incidencia." + String.fromCharCode(10, 10) +
              "El nombre descriptivo ya dice \"" + tituloDePeriodo(periodoID) + "\". Si una suma sin incidencia no sigue este mes, borrale el nombre." + String.fromCharCode(10, 10) +
              "Subí el CSV con los importes nuevos y revisá los valores del período antes de publicar. Al publicar te muestro cuánto cambia cada categoría."
          );
        } else {
          setNombresSinIncidencia([]);
          setValoresPeriodo([]);
          alert(
            "No hay una escala cargada para " + periodoID + "." + String.fromCharCode(10, 10) +
            "Descargá la plantilla CSV, completala con los sueldos del acuerdo y volvé a subirla."
          );
        }
      }
    } catch (error) {
      console.error("Error al buscar período:", error);
      alert("No se pudo leer la base: " + explicarErrorDeFirebase(error));
    }
  };

  /** Los errores del SDK vienen en inglés; acá se dicen en castellano. */
  const explicarErrorDeFirebase = (error) => {
    const codigo = String(error?.code || "");
    if (codigo.includes("permission-denied")) return "la cuenta con la que entraste no tiene permiso para escribir. Entrá con la cuenta de administrador.";
    if (codigo.includes("unavailable") || codigo.includes("network")) return "no hay conexión con Firestore. Revisá internet y probá de nuevo.";
    if (codigo.includes("unauthenticated")) return "la sesión venció. Volvé a entrar.";
    return error?.message || "error desconocido.";
  };

  // El lector de números vive en lib/numeros.js. Esta función nació acá y era
  // la única de las tres del proyecto que estaba bien; se movió para que las
  // otras dos pestañas la usen y para poder testearla.
  const limpiarNumeroLatam = (valor) => aNumero(valor, 0);

  const descargarPlantilla = () => {
    // Para un convenio nuevo no hay categorías todavía: antes esto bajaba
    // sólo el encabezado y el formato de las columnas existía únicamente en
    // el código, así que había que adivinarlo.
    const hayCategorias = categoriasActuales.length > 0;
    const contenido = hayCategorias
      ? generarCsvEscala(categoriasActuales, sueldos)
      : plantillaEjemplo(!!convenioCompleto?.inputs_requeridos?.some((i) => i.id === "zona"));

    const blob = new Blob(["\uFEFF" + contenido], { type: "text/csv;charset=utf-8" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `escala_${convenioSeleccionado || "convenio"}_${periodoID || "nuevo"}.csv`;
    a.click();
    window.URL.revokeObjectURL(url);

    if (!hayCategorias) {
      alert(
        "Como este convenio todavía no tiene categorías, te bajé una plantilla con filas de EJEMPLO." + String.fromCharCode(10, 10) +
        "Reemplazá esas filas por las categorías reales del convenio y volvé a subir el archivo."
      );
    }
  };

  const cargarDesdeCSV = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      let contenido = String(event.target.result || "");
      // Excel guarda a veces en UTF-8 y otras en la codificación de Windows.
      // Si aparece el carácter de reemplazo, se reintenta con la otra.
      if (contenido.includes("\uFFFD")) {
        const otro = new TextDecoder("windows-1252").decode(new Uint8Array(event.target.resultBuffer || []));
        if (otro && !otro.includes("\uFFFD")) contenido = otro;
      }

      const { sueldos: leidos, claves, errores, advertencias } = parsearCsvEscala(contenido);

      if (errores.length) {
        alert(
          "El archivo tiene problemas y no se cargó nada:" + String.fromCharCode(10, 10) +
          errores.slice(0, 10).map((x) => "• " + x).join(String.fromCharCode(10)) +
          (errores.length > 10 ? String.fromCharCode(10) + "…y " + (errores.length - 10) + " más." : "")
        );
        e.target.value = null;
        return;
      }

      setCategoriasActuales(claves);
      setSueldos(leidos);

      const resumen = "Se leyeron " + claves.length + " categorías.";
      alert(
        advertencias.length
          ? resumen + String.fromCharCode(10, 10) + "Tené en cuenta:" + String.fromCharCode(10) + advertencias.map((x) => "• " + x).join(String.fromCharCode(10))
          : resumen + " Revisalos en la grilla y dale a Guardar."
      );
      e.target.value = null;
    };
    reader.readAsText(file, "utf-8");
  };

  const guardarEscalaParitaria = async (e) => {
    e.preventDefault();
    const problemaPeriodo = validarPeriodo(periodoID);
    if (problemaPeriodo) return alert(problemaPeriodo);
    if (!mesVigencia.trim()) return alert("Poné el nombre descriptivo del período. Por ejemplo: Septiembre 2026.");

    // Los valores del período se leen primero: la revisión los necesita.
    const valoresDelPeriodo = {};
    for (const v of valoresPeriodo) {
      const clave = slug(String(v.clave || "").trim(), "");
      if (!clave) continue;
      const numero = aNumero(v.valor, NaN);
      if (!Number.isFinite(numero)) return alert(`El valor del período "${clave}" no se entiende: ${v.valor}`);
      valoresDelPeriodo[clave] = numero;
    }

    const { errores, advertencias } = revisarEscalaAntesDePublicar({
      claves: categoriasActuales,
      sueldos,
      clavesPrevias,
      convenio: convenioCompleto,
      valoresDelPeriodo,
      escalaAnterior,
    });

    if (errores.length) {
      return alert("No se puede publicar:" + String.fromCharCode(10, 10) + errores.map((x) => "• " + x).join(String.fromCharCode(10)));
    }

    const aviso = advertencias.length
      ? "ATENCIÓN:" + String.fromCharCode(10) + advertencias.map((x) => "• " + x).join(String.fromCharCode(10)) + String.fromCharCode(10, 10) + "¿Publicar igual la paritaria de \"" + mesVigencia + "\"?"
      : "¿Confirmás publicar la paritaria de \"" + mesVigencia + "\"? Son " + categoriasActuales.length + " categorías.";
    if (!window.confirm(aviso)) return;

    try {
      const escalaRef = doc(db, "convenios", convenioSeleccionado, "escalas", periodoID);
      const convenioRef = doc(db, "convenios", convenioSeleccionado);
      // Lo que se escribe (la escala, y las categorías, zonas y último
      // período del convenio) lo arma lib/publicarEscala.js, que comparte con
      // scripts/cargarMes.mjs: los dos publican exactamente lo mismo.
      const escalaDoc = documentoDeEscala({ claves: categoriasActuales, sueldos, mesVigencia, nombresSinIncidencia, valoresDelPeriodo });
      const convenioActualizado = convenioConEscala(convenioCompleto, categoriasActuales, periodoID, mesVigencia);
      // La escala y el convenio van en una sola escritura: si una de las dos
      // fallara, antes quedaba la base a mitad de camino.
      const lote = writeBatch(db);
      lote.set(escalaRef, escalaDoc);
      lote.set(convenioRef, convenioActualizado, { merge: true });
      await lote.commit();
      setConvenioCompleto(convenioActualizado);

      setClavesPrevias([...categoriasActuales]);
      alert("Listo: se publicaron " + categoriasActuales.length + " categorías para " + mesVigencia + ".");
    } catch (error) {
      console.error(error);
      alert("No se guardó nada: " + explicarErrorDeFirebase(error));
    }
  };

  const valoresRequeridos = valoresQueNecesita(convenioCompleto);
  const clavesCargadas = new Set(valoresPeriodo.map((v) => slug(String(v.clave || "").trim(), "")));
  const valoresFaltantes = valoresRequeridos.filter((v) => !clavesCargadas.has(v.clave));

  // Un campo de nombre por suma sin incidencia: las que traen importe o ya
  // tienen nombre, y siempre al menos uno.
  const sumas = sumasConImporte(categoriasActuales.map((c) => sueldos[c]));
  const camposDeNombre = Array.from({ length: Math.max(1, nombresSinIncidencia.length, ...sumas) }, (_, i) => i + 1);
  const cambiarNombre = (n, nombre) => setNombresSinIncidencia(camposDeNombre.map((m) => (m === n ? nombre : nombresSinIncidencia[m - 1] || "")));

  return (
    <form onSubmit={guardarEscalaParitaria} className="space-y-6">
      <div className="flex flex-col bg-slate-50 p-4 rounded-xl border border-slate-200">
        <label className="text-sm font-bold text-slate-700 mb-2">Convenio</label>
        <select
          value={convenioSeleccionado}
          onChange={handleConvenioChange}
          className="w-full border border-slate-300 p-2.5 rounded-lg outline-none bg-white font-medium text-gray-700"
        >
          {convenios.map((conv) => (
            <option key={conv.id} value={conv.id}>
              {conv.nombre} (CCT {conv.cct}){conv.activo === false ? " — inactivo, no se ve en la web" : ""}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col md:flex-row gap-4 bg-blue-50/50 p-5 rounded-xl border border-blue-100 items-end">
        <div className="flex-1 w-full">
          <label className="block text-sm font-bold text-blue-900 mb-1">ID del Período (Ruta URL)</label>
          <div className="flex gap-2">
            <input
              type="text"
              value={periodoID}
              onChange={(e) => setPeriodoID(e.target.value)}
              placeholder="ej: 2026-08"
              className="w-full border border-blue-200 p-2.5 rounded-lg outline-none bg-white font-mono text-sm"
            />
            <button type="button" onClick={buscarPeriodo} className="bg-blue-600 hover:bg-blue-700 text-white font-bold px-6 py-2.5 rounded-lg shadow-sm text-sm">
              Buscar
            </button>
          </div>
        </div>
        <div className="flex-1 w-full">
          <label className="block text-sm font-bold text-blue-900 mb-1">Nombre Descriptivo</label>
          <input
            type="text"
            value={mesVigencia}
            onChange={(e) => setMesVigencia(e.target.value)}
            placeholder="ej: Agosto 2026"
            className="w-full border border-blue-200 p-2.5 rounded-lg outline-none bg-white text-sm font-medium"
          />
        </div>
      </div>

      {/* Las sumas no remunerativas sin incidencia (no generan antigüedad ni
          presentismo, no entran en ninguna base). El monto de cada una va en su
          columna del CSV (lib/sumasSinIncidencia.js); acá sólo va su nombre. Con
          más de una aparece un campo por cada columna. */}
      <div className="bg-blue-50/50 p-5 rounded-xl border border-blue-100">
        <p className="block text-sm font-bold text-blue-900 mb-1">Nombre de la suma no remunerativa sin incidencia (opcional)</p>
        <div className="space-y-2">
          {camposDeNombre.map((n) => (
            <label key={n} className="block">
              {camposDeNombre.length > 1 && <code className="block text-[11px] text-blue-800/70 mb-0.5">{campoDeSuma(n)}</code>}
              <input
                type="text"
                aria-label={`Nombre de la suma sin incidencia ${n}`}
                value={nombresSinIncidencia[n - 1] || ""}
                onChange={(e) => cambiarNombre(n, e.target.value)}
                placeholder="ej: Asignación Extraordinaria por Única Vez – Revisión 2026"
                className="w-full border border-blue-200 p-2.5 rounded-lg outline-none bg-white text-sm"
              />
            </label>
          ))}
        </div>
        <p className="text-[11px] text-blue-800/70 mt-1">
          Es como aparece en el recibo. El monto va en el CSV, en la columna <code>no_remunerativo_sin_incidencia</code>:
          no genera antigüedad ni presentismo, y no paga aportes ni contribuciones. Si el mes trae más de una, la segunda va
          en <code>{campoDeSuma(2)}</code> y así. Si ninguna categoría la tiene, dejalo vacío.
        </p>
      </div>

      {/* Valores del período: los importes por día, por km o por mes que fija la
          planilla. Los usan los adicionales por unidad del convenio, por su clave. */}
      <div className="bg-blue-50/50 p-5 rounded-xl border border-blue-100">
        <div className="flex items-center justify-between mb-1">
          <label className="block text-sm font-bold text-blue-900">Valores del período (opcional)</label>
          <button type="button" onClick={() => setValoresPeriodo((v) => [...v, { clave: "", valor: "" }])} className="text-xs font-bold text-blue-700 hover:text-blue-900">+ Agregar valor</button>
        </div>
        <p className="text-[11px] text-blue-800/70 mb-2">
          Los importes por día, por kilómetro o por mes que fija la planilla (comida, viático especial, pernoctada, km).
          La clave tiene que ser la misma que usa el adicional en Convenios. Si el convenio no los usa, dejalo vacío.
        </p>
        {valoresFaltantes.length > 0 && (
          <p className="text-[12px] text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-2 mb-2">
            Este convenio necesita {valoresFaltantes.length} valor(es) que todavía no están: {valoresFaltantes.map((v) => `${v.clave} (${v.adicional})`).join(", ")}. Sin ellos no se puede publicar.
          </p>
        )}
        {valoresPeriodo.length > 0 && (
          <div className="space-y-2">
            {valoresPeriodo.map((v, i) => (
              <div key={i} className="grid grid-cols-[1fr_1fr_auto] gap-2">
                <input value={v.clave} onChange={(e) => setValoresPeriodo((xs) => xs.map((x, j) => (j === i ? { ...x, clave: e.target.value } : x)))} placeholder="clave (ej: comida)" className="border border-blue-200 p-2 rounded-lg outline-none bg-white text-sm font-mono" />
                <input value={v.valor} onChange={(e) => setValoresPeriodo((xs) => xs.map((x, j) => (j === i ? { ...x, valor: e.target.value } : x)))} placeholder="importe (ej: 16219,85)" inputMode="decimal" className="border border-blue-200 p-2 rounded-lg outline-none bg-white text-sm font-mono text-right" />
                <button type="button" onClick={() => setValoresPeriodo((xs) => xs.filter((_, j) => j !== i))} title="Quitar" className="text-rose-500 hover:text-rose-700 font-bold px-2">×</button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-col sm:flex-row gap-4 bg-slate-100 p-4 rounded-xl border border-slate-200 items-center justify-center">
        <button type="button" onClick={descargarPlantilla} className="bg-white hover:bg-gray-50 text-slate-800 font-bold px-6 py-3 rounded-lg border border-slate-300 shadow-sm text-sm w-full sm:w-auto">
          📥 Descargar CSV de este mes
        </button>

        <label className="bg-slate-800 hover:bg-black text-white font-bold px-6 py-3 rounded-lg text-sm cursor-pointer shadow-sm w-full sm:w-auto text-center">
          📂 Subir archivo CSV editado
          <input type="file" accept=".csv" onChange={cargarDesdeCSV} className="hidden" />
        </label>
      </div>

      <div>
        <h2 className="text-lg font-bold text-gray-800 mb-3 bg-slate-800 text-white p-2.5 rounded-lg shadow-sm">
          Vista Previa de Datos a Publicar
        </h2>

        {categoriasActuales.length === 0 ? (
          <div className="text-gray-400 py-8 text-center border border-dashed rounded-xl bg-white text-sm">
            Ingresá un ID de período y dale a &quot;Buscar&quot;, o subí un CSV directamente.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 max-h-96 overflow-y-auto p-2 bg-gray-50 border rounded-lg">
            {categoriasActuales.map((categoria) => {
              // Los números se muestran formateados en es-AR y el básico en cero
              // se marca en rojo. Es el control de calidad más barato que hay:
              // es lo que vuelve visible de un vistazo un 1,50 donde iba 1.500.
              const basico = Number(sueldos[categoria]?.basico) || 0;
              const noRem = Number(sueldos[categoria]?.no_remunerativo) || 0;
              const sinBasico = basico <= 0;
              return (
                <div
                  key={categoria}
                  className={`bg-white p-3 border rounded-lg shadow-sm transition-colors ${
                    sinBasico ? "border-rose-300 bg-rose-50/50" : "border-gray-200 hover:border-blue-300"
                  }`}
                >
                  <p className="font-bold text-slate-700 text-xs mb-2 border-b pb-1 text-blue-800">
                    {categoria.includes("|") ? categoria.replace("|", " - ") : categoria}
                  </p>
                  <div className="flex gap-2">
                    <div className="flex-1">
                      <p className="text-[9px] uppercase text-gray-400 font-bold mb-0.5">Básico</p>
                      <p className={`text-sm font-mono ${sinBasico ? "text-rose-600 font-bold" : "text-gray-800"}`}>
                        ${formatearNumero(basico)}
                      </p>
                    </div>
                    <div className="flex-1">
                      <p className="text-[9px] uppercase text-gray-400 font-bold mb-0.5">No Rem.</p>
                      <p className="text-sm font-mono text-gray-800">${formatearNumero(noRem)}</p>
                    </div>
                  </div>
                  {sumas.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-1.5">
                      {sumas.map((n) => (
                        <div key={n} className="flex-1 min-w-[84px]">
                          <p className="text-[9px] uppercase text-gray-400 font-bold mb-0.5">Sin incid.{sumas.length > 1 ? ` ${n}` : ""}</p>
                          <p className="text-sm font-mono text-gray-800">${formatearNumero(Number(sueldos[categoria]?.[campoDeSuma(n)]) || 0)}</p>
                        </div>
                      ))}
                    </div>
                  )}
                  {sinBasico && (
                    <p className="text-[10px] text-rose-600 mt-1.5 font-medium">Sin sueldo básico cargado</p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <button type="submit" className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-4 rounded-xl shadow-md transition-all text-lg">
        Guardar y Publicar en Base de Datos
      </button>
    </form>
  );
}
