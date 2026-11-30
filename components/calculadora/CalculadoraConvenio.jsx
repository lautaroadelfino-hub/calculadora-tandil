"use client";
// components/calculadora/CalculadoraConvenio.jsx
// La calculadora de un convenio: formulario y recibo. Es un componente de
// cliente porque el formulario y el cálculo viven en el navegador, pero YA NO
// baja nada de Firestore al arrancar: el convenio, los períodos, la escala y
// las tablas del período inicial vienen en `inicial`, armadas en el servidor
// por lib/datosCalculadora.js (antes se veía "Cargando las escalas…" dos o
// tres segundos mientras el SDK de Firebase abría el canal). Lo que haga falta
// después, por ejemplo la escala de otro mes, se pide por REST con
// lib/firestoreRest.js y se guarda para no pedirlo dos veces.

import { useEffect, useRef, useState } from "react";
import { leerDocumento } from "@/lib/firestoreRest";
import { procesarRecibo } from "@/lib/motorLiquidacion";
import { nombreDePeriodo, periodoDeTabla, mismoSemestre } from "@/lib/periodos";
import { regimenPredeterminado } from "@/lib/contribucionesForm";
import { normalizarEntradas, etiquetaDeCampo } from "@/lib/validacionEntradas";
import ReportModal from "@/components/ReportModal";
import ReciboOficial from "@/components/calculadora/ReciboOficial";
import CalificarExperiencia from "@/components/calculadora/CalificarExperiencia";
import { paramsDesdeEntradas, conMarcaDeLink, llegoPorLinkCompartido } from "@/lib/permalink";

const money = (n) =>
  "$" + Number(n || 0).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 0.1077 -> "10,77%" */
const pct = (fraccion) =>
  (Number(fraccion || 0) * 100).toLocaleString("es-AR", { maximumFractionDigits: 2 }) + "%";



/** 36.5 -> "36,5" */
const num = (n) => Number(n || 0).toLocaleString("es-AR", { maximumFractionDigits: 2 });

/**
 * @param encabezado  el encabezado armado en el servidor (título con palabras
 *   clave y las pestañas del convenio); si no viene, el nombre y el CCT.
 * @param pie  el texto de abajo (qué calcula y preguntas frecuentes), también
 *   del servidor: así está en el HTML que lee Google aunque esto sea un
 *   componente de cliente.
 */
export default function CalculadoraConvenio({ convenioId, inicial, encabezado = null, pie = null }) {

  // Estados de datos
  const [convenio] = useState(inicial.convenio);
  const [periodosDisponibles] = useState(inicial.periodos);

  // Estados de interfaz
  const [valoresUsuario, setValoresUsuario] = useState(inicial.valores);
  const [periodoSeleccionado, setPeriodoSeleccionado] = useState(inicial.periodoInicial);
  const [resultadoLiquidacion, setResultadoLiquidacion] = useState(null);
  // Con qué datos se armó el recibo que está en pantalla. Se guardan aparte
  // porque la persona puede seguir tocando el formulario después de calcular.
  const [entradasUsadas, setEntradasUsadas] = useState(null);
  const [periodoUsado, setPeriodoUsado] = useState("");
  // Errores de carga, por campo, y el error del cálculo si lo hubo. Antes eran
  // alert(): cuadros que congelaban la página y no decían qué campo era; y el
  // navegador frenaba solo, sin mensaje, un 36,5 en horas semanales.
  const [errores, setErrores] = useState({});
  const [errorCalculo, setErrorCalculo] = useState(null);
  const formRef = useRef(null);
  // En el celular, los bloques del empleador y de Ganancias arrancan plegados:
  // son ocho campos con valores por defecto razonables que estaban entre la
  // persona y el botón de calcular (tres pantallas de scroll). En escritorio
  // quedan abiertos. El HTML del servidor no sabe el ancho de la pantalla, así
  // que los manda plegados y en escritorio se abren al hidratar: el salto de
  // contenido queda del lado donde sobra lugar, no en el celular.
  const [empleadorAbierto, setEmpleadorAbierto] = useState(false);
  const [familiaAbierta, setFamiliaAbierta] = useState(false);
  useEffect(() => {
    if (typeof window !== "undefined" && window.innerWidth >= 640) {
      setEmpleadorAbierto(true);
      setFamiliaAbierta(true);
    }
  }, []);
  // El reporte de errores también se puede abrir desde acá, con el cálculo a
  // mano: antes había que volver a la portada y ya se había perdido.
  const [showReport, setShowReport] = useState(false);
  const reportBtnRef = useRef(null);
  // Link para compartir e impresión.
  const [autoCalcular, setAutoCalcular] = useState(inicial.autoCalcular);
  const [copiado, setCopiado] = useState("");
  // Al calcular, el foco va al título del recibo y una región viva lo anuncia:
  // quien usa lector de pantalla pulsaba Enter y no oía nada. En una sola
  // columna (el celular), además, el recibo queda arriba, debajo de la barra:
  // el focus() solo lo dejaba más o menos al medio, con los tres números
  // cortados y la calificación cayendo encima de ellos (26/11/2026).
  const tituloReciboRef = useRef(null);
  const reciboRef = useRef(null);
  useEffect(() => {
    if (!resultadoLiquidacion) return;
    // La misma consulta que `lg:` de Tailwind, en rem: en px no coincidía con la grilla si la fuente del navegador no es la de fábrica.
    const unaColumna = typeof window !== "undefined" && Boolean(window.matchMedia?.("not all and (min-width: 64rem)")?.matches);
    if (unaColumna) reciboRef.current?.scrollIntoView?.({ block: "start" });
    tituloReciboRef.current?.focus?.({ preventScroll: unaColumna });
  }, [resultadoLiquidacion]);
  // De qué período salieron las tablas de Ganancias que se usaron. Si no
  // coincide con el mes liquidado hay que decirlo: la escala del impuesto
  // cambia por semestre, así que usar la de otro semestre da un número que
  // no es el que corresponde, y hasta ahora eso pasaba sin ningún aviso.
  const [periodoGanancias, setPeriodoGanancias] = useState(null);
  // La tabla de contribuciones patronales del período (art. 140 inc. j) LCT).
  // undefined = todavía no se buscó; null = se buscó y no hay.
  const [tablaContribuciones, setTablaContribuciones] = useState(inicial.tablaContribuciones.datos);
  const [periodoContribuciones, setPeriodoContribuciones] = useState(inicial.tablaContribuciones.periodo);
  // Para la calificación del recibo (lib/calificaciones.js): cuántas
  // cuentas lleva en esta visita a la página, y si el recibo en pantalla lo
  // armó un link compartido o lo calculó la persona. "link" es sólo el recibo
  // que arma solo un link de "Copiar link" (trae la marca `via=link`): un F5,
  // Atrás o una pestaña que el celular recargó también traen la simulación en
  // la URL, pero sin la marca (revisión del 26/11/2026). Un recálculo es "manual".
  const [calculosEnLaVisita, setCalculosEnLaVisita] = useState(0);
  const [origenDelRecibo, setOrigenDelRecibo] = useState("manual");
  const reciboAutomatico = useRef(false);
  // Si la calificación ya apareció en esta visita: "nueva" (todavía no) o
  // "vista" (sí: la del recibo siguiente entra sin espera, sin volver a hacer
  // la entrada). No se guarda en el navegador: un F5 vuelve a "nueva".
  const [visitaDeCalificacion, setVisitaDeCalificacion] = useState("nueva");
  // ¿Ya tocó una estrella en esta visita? Cada recibo lleva su tira y se
  // puede calificar, pero a quien ya calificó no se lo vuelve a invitar: la
  // tira lo espera quieta al final del recibo. El navegador recién anota que
  // calificó cuando Firestore contesta: si la persona recalculaba antes (red
  // lenta, o sin red), la tira del recibo nuevo no se enteraba y volvía a
  // subir como la primera vez (revisión del 27/11/2026).
  const [calificoEnLaVisita, setCalificoEnLaVisita] = useState(false);

  // Lo que ya vino en el HTML (la escala y las tablas del período inicial) y lo
  // que se fue trayendo después: nada se pide dos veces.
  const cache = useRef({
    escalas: { ...inicial.escalas },
    parametros_contribuciones: { ...inicial.contribuciones.tablas },
    parametros_ganancias: { ...inicial.ganancias.tablas },
  });
  const periodosDeTabla = {
    parametros_contribuciones: inicial.contribuciones.periodos,
    parametros_ganancias: inicial.ganancias.periodos,
  };

  /** Los importes del convenio para un mes, o null si ese mes no está cargado. */
  async function escalaDelPeriodo(periodo) {
    const guardadas = cache.current.escalas;
    if (!(periodo in guardadas)) guardadas[periodo] = await leerDocumento(`convenios/${convenioId}/escalas/${periodo}`);
    return guardadas[periodo];
  }

  /**
   * De una colección de tablas por período (parametros_ganancias,
   * parametros_contribuciones), la que corresponde al mes pedido: la exacta si
   * está, y si no la más reciente anterior. Devuelve también de qué período
   * salió, porque cuando no es el pedido hay que decirlo en pantalla.
   */
  async function traerTablaDelPeriodo(coleccion, periodo) {
    const eleccion = periodoDeTabla(periodosDeTabla[coleccion] || [], periodo);
    if (!eleccion.periodo) return { periodo: null, datos: null, exacto: false };
    const guardadas = cache.current[coleccion];
    if (!(eleccion.periodo in guardadas)) guardadas[eleccion.periodo] = await leerDocumento(`${coleccion}/${eleccion.periodo}`);
    return { periodo: eleccion.periodo, datos: guardadas[eleccion.periodo], exacto: eleccion.exacto };
  }

  // La tabla de contribuciones se busca al elegir el período, y no al calcular,
  // porque el desplegable de régimen sale de ella.
  useEffect(() => {
    if (!periodoSeleccionado) return;
    let vigente = true;
    (async () => {
      try {
        const tabla = await traerTablaDelPeriodo("parametros_contribuciones", periodoSeleccionado);
        if (!vigente) return;
        setTablaContribuciones(tabla.datos);
        setPeriodoContribuciones(tabla.periodo);
        // El régimen por defecto es el que la tabla marca, salvo que la persona
        // ya haya elegido uno que siga existiendo.
        const predeterminado = tabla.datos ? regimenPredeterminado(tabla.datos) : null;
        setValoresUsuario((prev) => {
          const elegido = prev.regimen_contribuciones;
          const sigueExistiendo = elegido && tabla.datos?.regimenes?.[elegido];
          return { ...prev, regimen_contribuciones: sigueExistiendo ? elegido : predeterminado || "" };
        });
      } catch (err) {
        console.warn("No se pudo cargar la tabla de contribuciones:", err);
        if (vigente) {
          setTablaContribuciones(null);
          setPeriodoContribuciones(null);
        }
      }
    })();
    return () => { vigente = false; };
  }, [periodoSeleccionado]);

  useEffect(() => {
    if (autoCalcular && convenio && periodoSeleccionado && tablaContribuciones !== undefined) {
      setAutoCalcular(false);
      reciboAutomatico.current = true;
      formRef.current?.requestSubmit();
    }
  }, [autoCalcular, convenio, periodoSeleccionado, tablaContribuciones]);

  // El link que se comparte lleva la marca `via=link` (lib/permalink.js): así
  // la calificación distingue al que lo recibió del que apretó F5.
  const linkDeLaSimulacion = () => {
    if (typeof window === "undefined" || !periodoUsado) return "";
    return `${window.location.origin}${window.location.pathname}?${conMarcaDeLink(paramsDesdeEntradas(convenio, entradasUsadas || {}, periodoUsado))}`;
  };

  const copiarLink = async () => {
    const link = linkDeLaSimulacion();
    try {
      await navigator.clipboard.writeText(link);
      setCopiado("Link copiado.");
    } catch {
      setCopiado(link);
    }
    setTimeout(() => setCopiado(""), 6000);
  };

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    // Los numéricos se guardan tal como se escriben ("36,5") y se convierten
    // al calcular, con normalizarEntradas: así coma y punto valen igual y un
    // valor inválido se explica en vez de dejar el botón mudo. Un número
    // borrado queda vacío: para la ART, vacío significa "no la sé".
    setValoresUsuario((prev) => ({ ...prev, [name]: type === "checkbox" ? checked : value }));
    setErrores((prev) => {
      if (!prev[name]) return prev;
      const sinEste = { ...prev };
      delete sinEste[name];
      return sinEste;
    });
  };

  /**
   * Lleva el foco al campo con error. Si está en una sección plegada ("Lo que
   * paga el empleador", "Ganancias"), primero la abre: un campo adentro de un
   * <details> cerrado no se puede enfocar, y en el celular "Calcular
   * liquidación" no hacía nada a la vista, con el aviso 600 px más abajo
   * (revisión del 27/11/2026).
   */
  const enfocarCampo = (id) => {
    const campo = document.getElementById(id);
    if (!campo) return;
    const seccion = campo.closest("details");
    if (seccion && !seccion.open) {
      seccion.open = true;
      // Recién en el dibujado siguiente el campo existe para el foco.
      requestAnimationFrame(() => campo.focus());
    } else campo.focus();
  };

  const simularLiquidacion = async (e) => {
    e.preventDefault();
    setErrorCalculo(null);
    // ¿Este recibo lo arma solo un link compartido? Se mira antes de que la
    // URL se reescriba con la simulación (más abajo), que le saca la marca.
    const deUnLink = reciboAutomatico.current && typeof window !== "undefined" && llegoPorLinkCompartido(window.location.search);
    reciboAutomatico.current = false;

    // Primero se revisa lo cargado. Si algo no sirve, se dice cuál campo y por
    // qué, y el foco va al primero: nunca más un botón que no hace nada.
    const revision = normalizarEntradas(convenio, valoresUsuario, periodoSeleccionado);
    setErrores(revision.errores);
    if (revision.hayErrores) {
      enfocarCampo(Object.keys(revision.errores)[0]);
      return;
    }

    try {
      // Buscamos los montos en pesos específicos del mes que eligió el usuario
      const escala = await escalaDelPeriodo(periodoSeleccionado);

      if (!escala) {
        setErrorCalculo(`No están cargados los importes de ${nombreDePeriodo(periodoSeleccionado)} para este convenio. Elegí otro período.`);
        return;
      }

      // Los parámetros de Ganancias del período, o los del más reciente
      // anterior. Si no hay ninguno cargado, el motor no calcula el impuesto.
      // Los administra el dueño desde /admin.
      let paramsGanancias = null;
      try {
        const tabla = await traerTablaDelPeriodo("parametros_ganancias", periodoSeleccionado);
        paramsGanancias = tabla.datos;
        setPeriodoGanancias(tabla.periodo);
      } catch (err) {
        console.warn("No se pudieron cargar parámetros de Ganancias:", err);
      }

      // Enviamos las reglas, los montos y lo que cargó el usuario a nuestro Motor ciego
      const reciboArmado = procesarRecibo(convenio, escala, revision.valores, paramsGanancias, {
        periodo: periodoSeleccionado,
        // null y no undefined: la pantalla la buscó. Si no hay, el motor avisa.
        tablaContribuciones: tablaContribuciones === undefined ? null : tablaContribuciones,
        periodoContribuciones,
      });
      setCalculosEnLaVisita((n) => n + 1);
      setOrigenDelRecibo(deUnLink ? "link" : "manual");
      setResultadoLiquidacion(reciboArmado);
      setEntradasUsadas({ ...valoresUsuario });
      setPeriodoUsado(periodoSeleccionado);
      // La URL guarda la simulación: un F5 la vuelve a calcular, y se puede
      // compartir. Lo que venga después del # se conserva (#medidas, de la
      // calificación): con sólo "?…" se perdía.
      if (typeof window !== "undefined") {
        window.history.replaceState(null, "", `?${paramsDesdeEntradas(convenio, valoresUsuario, periodoSeleccionado)}${window.location.hash}`);
      }

    } catch (error) {
      setErrorCalculo(error.message);
    }
  };

  const inputBase =
    "border border-slate-300 rounded-lg px-3 py-2.5 text-sm text-slate-800 bg-white outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-400 transition-colors";

  // Las líneas del recibo; el formato oficial las dibuja ReciboOficial.
  const lineas = resultadoLiquidacion?.detalle || [];
  const empleador = resultadoLiquidacion?.costoEmpleador || null;
  const metodo = resultadoLiquidacion?.metodo || null;
  const artTipicaDelConvenio = convenio.reglas_calculo?.art?.alicuota_tipica;
  // El recibo dice el período CON EL QUE SE CALCULÓ, no el que está elegido
  // ahora en el desplegable: antes el título cambiaba de mes y los importes no.
  const periodoUsadoNombre = periodosDisponibles.find((p) => p.id === periodoUsado)?.nombre || nombreDePeriodo(periodoUsado);
  // ¿La persona tocó algo después de calcular? Entonces el recibo en pantalla
  // ya no corresponde a lo que dice el formulario, y hay que decirlo.
  const desactualizado =
    Boolean(resultadoLiquidacion) &&
    (periodoUsado !== periodoSeleccionado ||
      Object.keys({ ...(entradasUsadas || {}), ...valoresUsuario }).some(
        (k) => String(entradasUsadas?.[k] ?? "") !== String(valoresUsuario[k] ?? "")
      ));
  const hayErrores = Object.keys(errores).length > 0;
  // ¿Las tablas de Ganancias son de otro SEMESTRE? Se cargan por semestre
  // (2026-07 vale de julio a diciembre): que sean de otro mes no dice nada.
  // Antes se comparaba el mes y noviembre avisaba "de otro semestre" con la
  // tabla de julio, que es la que corresponde (revisión del 26/11/2026).
  const gananciasDeOtroSemestre = Boolean(periodoGanancias && periodoUsado && !mismoSemestre(periodoGanancias, periodoUsado));
  // Lo que se guarda solo con la calificación (lib/calificaciones.js). Nada del
  // sueldo: el convenio, el mes y la categoría calculados, cómo se armó el
  // recibo, cuántas cuentas lleva y si le faltaban datos: una tabla del mes que
  // no está (Ganancias, contribuciones) o que se tomó de otro mes. Los avisos
  // por lo que cargó la persona (horas de más, campos vacíos) no cuentan: no
  // son datos que falten en el sitio.
  const contextoDeCalificacion = resultadoLiquidacion
    ? {
        convenioId,
        periodo: periodoUsado,
        categoria: entradasUsadas?.zona ? `${entradasUsadas.zona} · ${entradasUsadas?.categoria ?? ""}` : entradasUsadas?.categoria,
        origen: origenDelRecibo,
        calculos: calculosEnLaVisita,
        faltanDatos:
          !resultadoLiquidacion.ganancias ||
          !empleador ||
          Boolean(empleador.periodoTabla && metodo && empleador.periodoTabla !== metodo.periodo) ||
          Boolean(resultadoLiquidacion.ganancias?.aplica && gananciasDeOtroSemestre),
      }
    : null;
  // Lo que quedó marcado en el formulario y suma plata (asistencia perfecta,
  // larga distancia): se lista entre los supuestos para que no pase callado.
  const supuestos = (convenio.inputs_requeridos || [])
    .filter((i) => i.tipo === "boolean" && (i.origen === "adicional" || i.origen === "por_unidad") && entradasUsadas?.[i.id])
    .map((i) => i.label.replace(/[¿?]/g, "").trim());
  const claseCampo = (id, extra = "") =>
    `${inputBase} ${extra} ${errores[id] ? "border-rose-400 bg-rose-50 focus:border-rose-500 focus:ring-rose-100" : ""}`;
  const mensajeError = (id) =>
    errores[id] ? <span id={`${id}-error`} className="text-[11px] text-rose-700 mt-1">{errores[id]}</span> : null;
  // Un campo numérico es un campo de texto con teclado decimal: acepta "36,5"
  // y "36.5", y no deja que el navegador frene el envío sin explicar por qué.
  const campoNumero = (id, extra = "w-full") => (
    <input
      id={id}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      name={id}
      value={valoresUsuario[id] ?? ""}
      onChange={handleChange}
      aria-invalid={errores[id] ? "true" : undefined}
      aria-describedby={errores[id] ? `${id}-error` : undefined}
      className={claseCampo(id, extra)}
    />
  );

  return (
    <div className="min-h-[100dvh]">
      {/* El layout ya pone 16 px de margen por lado en el celular: acá no se
          duplica. En escritorio el tope sube a 1280 px y en monitores grandes
          a 1600: antes, con 1152 px, un monitor de 1920 usaba el 57 % del
          ancho y uno de 2560 el 43 %. */}
      <div className="max-w-7xl 2xl:max-w-[1600px] mx-auto px-0 sm:px-6 py-6 sm:py-8 mb-16">

        {/* ENCABEZADO DEL CONVENIO */}
        {encabezado || (
          <header className="mb-6 print:hidden">
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">{convenio.nombre}</h1>
            <p className="text-sm text-slate-500 mt-1">CCT {convenio.cct}</p>
          </header>
        )}

        {/* Dos columnas desde 1024 px, con más lugar para el recibo (3/8 y 5/8;
            5/12 y 7/12 desde 1280): el formulario no gana nada con más ancho y
            el recibo oficial necesita 480 px para no desplazarse de costado. */}
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,3fr)_minmax(0,5fr)] xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-6 items-start">

          {/* PANEL IZQUIERDO: Formulario */}
          <form ref={formRef} onSubmit={simularLiquidacion} noValidate className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-clip print:hidden">

            <div className="bg-emerald-50/60 border-b border-emerald-100 px-5 py-4">
              <label htmlFor="periodo" className="block text-xs font-bold uppercase tracking-wide text-emerald-900 mb-1.5">
                Período a liquidar
              </label>
              <select
                id="periodo"
                value={periodoSeleccionado}
                onChange={(e) => { setPeriodoSeleccionado(e.target.value); setErrores((prev) => { const { periodo, ...resto } = prev; return resto; }); }}
                className={claseCampo("periodo", "w-full font-semibold")}
              >
                {periodosDisponibles.map(per => (
                  <option key={per.id} value={per.id}>{per.nombre}</option>
                ))}
              </select>
              {mensajeError("periodo")}
            </div>

            <div className="p-5 space-y-4">
              <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500">Datos del puesto</h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {(convenio.inputs_requeridos || []).map((input) => (
                  <div key={input.id} className={`flex flex-col ${input.tipo === "select" ? "sm:col-span-2" : ""}`}>
                    <label htmlFor={input.id} className="text-sm font-medium text-slate-700 mb-1.5">{input.label}</label>

                    {/* Las opciones van en el orden en que las cargó el convenio (el
                        de la planilla), no alfabético: "de cuarta" antes que "de
                        primera" y 110 toneladas antes que 20 no ayudaban a nadie. */}
                    {input.tipo === "select" && (
                      <>
                        <select id={input.id} name={input.id} value={valoresUsuario[input.id] ?? ""} onChange={handleChange} className={claseCampo(input.id, "w-full")}>
                          {input.opciones.map(op => <option key={op} value={op}>{op}</option>)}
                        </select>
                        {String(valoresUsuario[input.id] || "").length > 28 && (
                          <span className="sm:hidden text-[11px] text-slate-500 mt-1">Elegida: {valoresUsuario[input.id]}</span>
                        )}
                        {input.id === "zona" && (
                          <span className="text-[11px] text-slate-500 mt-1">Según la localidad del establecimiento.</span>
                        )}
                      </>
                    )}
                    {input.tipo === "number" && campoNumero(input.id)}
                    {input.tipo === "boolean" && (
                      <span className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 hover:border-emerald-300 transition-colors">
                        <input id={input.id} type="checkbox" name={input.id} checked={valoresUsuario[input.id] ?? false} onChange={handleChange} className="h-4 w-4 accent-emerald-600 cursor-pointer" />
                        <label htmlFor={input.id} className="text-sm text-slate-700 cursor-pointer">Sí, aplicar</label>
                      </span>
                    )}
                    {mensajeError(input.id)}
                  </div>
                ))}
              </div>

              {/* OPCIONES DE SIMULACIÓN */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500">Opciones de simulación</h2>

                <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    name="incluir_sac"
                    checked={valoresUsuario.incluir_sac ?? false}
                    onChange={handleChange}
                    className="h-4 w-4 accent-emerald-600"
                  />
                  <span>Incluir SAC (medio aguinaldo)</span>
                </label>

                <div className="flex items-start justify-between gap-3">
                  <label htmlFor="dias_vacaciones" className="text-sm text-slate-700 pt-2">Días de vacaciones</label>
                  <div className="flex flex-col items-end">{campoNumero("dias_vacaciones", "w-24 text-center")}{mensajeError("dias_vacaciones")}</div>
                </div>

              </div>

              {/* LO QUE PAGA EL EMPLEADOR (art. 140 inc. j) LCT) */}
              <details open={empleadorAbierto} onToggle={(e) => setEmpleadorAbierto(e.currentTarget.open)} className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 space-y-3">
                <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden flex items-center justify-between gap-2">
                  <h2 className="text-xs font-bold uppercase tracking-wide text-indigo-700">Lo que paga el empleador</h2>
                  <span className="text-[11px] text-indigo-700">{empleadorAbierto ? "Ocultar" : "Ver"}</span>
                </summary>

                {tablaContribuciones === null && (
                  <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-300 rounded-lg px-2.5 py-2">
                    Sin tabla de contribuciones para {nombreDePeriodo(periodoSeleccionado)}: el recibo sale sin la sección del empleador.
                  </p>
                )}

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="regimen_contribuciones" className="text-sm text-slate-700">Régimen de contribuciones</label>
                  <select
                    id="regimen_contribuciones"
                    name="regimen_contribuciones"
                    value={valoresUsuario.regimen_contribuciones ?? ""}
                    onChange={handleChange}
                    disabled={!tablaContribuciones}
                    className={`${inputBase} w-full disabled:opacity-60`}
                  >
                    {!tablaContribuciones && <option value="">Sin tabla para este período</option>}
                    {tablaContribuciones &&
                      Object.entries(tablaContribuciones.regimenes || {}).map(([id, r]) => (
                        <option key={id} value={id}>{r.label}{r.predeterminado ? " · el más común" : ""}</option>
                      ))}
                  </select>
                </div>

                <div className="flex items-start justify-between gap-3">
                  <label htmlFor="art_alicuota" className="text-sm text-slate-700">
                    Alícuota de ART
                    <span className="block text-[11px] text-slate-500">
                      En %.{artTipicaDelConvenio != null ? ` Típica de la actividad: ${pct(artTipicaDelConvenio)}.` : ""}
                    </span>
                  </label>
                  <div className="flex flex-col items-end">{campoNumero("art_alicuota", "w-24 text-center")}{mensajeError("art_alicuota")}</div>
                </div>

                <div className="flex items-start justify-between gap-3">
                  <label htmlFor="art_suma_fija" className="text-sm text-slate-700">
                    Cuota fija de la ART
                    <span className="block text-[11px] text-slate-500">Por trabajador y por mes.</span>
                  </label>
                  <div className="flex flex-col items-end">{campoNumero("art_suma_fija", "w-24 text-center")}{mensajeError("art_suma_fija")}</div>
                </div>
              </details>

              {/* SITUACIÓN FAMILIAR (afecta el Impuesto a las Ganancias) */}
              <details open={familiaAbierta} onToggle={(e) => setFamiliaAbierta(e.currentTarget.open)} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden flex items-center justify-between gap-2">
                  <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500">Ganancias</h2>
                  <span className="text-[11px] text-slate-500">{familiaAbierta ? "Ocultar" : "Ver"}</span>
                </summary>

                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="ganancias_sac" className="text-sm text-slate-700">SAC</label>
                  <select
                    id="ganancias_sac"
                    name="ganancias_sac"
                    value={valoresUsuario.ganancias_sac || "doceava"}
                    onChange={handleChange}
                    className={`${inputBase} w-48`}
                  >
                    <option value="doceava">1/12 por mes</option>
                    <option value="al_cobrar">Cuando se cobra</option>
                  </select>
                </div>

                <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    name="conyuge"
                    checked={valoresUsuario.conyuge ?? false}
                    onChange={handleChange}
                    className="h-4 w-4 accent-emerald-600"
                  />
                  Cónyuge / conviviente a cargo
                </label>
                <div className="flex items-start justify-between gap-3">
                  <label htmlFor="hijos" className="text-sm text-slate-700 pt-2">Hijos a cargo</label>
                  <div className="flex flex-col items-end">{campoNumero("hijos", "w-24 text-center")}{mensajeError("hijos")}</div>
                </div>
                {/* El motor ya deducía los hijos con discapacidad (valen el doble en
                    Ganancias), pero la pantalla nunca los pedía: siempre valían 0. */}
                <div className="flex items-start justify-between gap-3">
                  <label htmlFor="hijos_incapacitados" className="text-sm text-slate-700">Hijos con discapacidad</label>
                  <div className="flex flex-col items-end">{campoNumero("hijos_incapacitados", "w-24 text-center")}{mensajeError("hijos_incapacitados")}</div>
                </div>
              </details>

              {(hayErrores || errorCalculo) && (
                <div role="alert" className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-2.5 text-sm text-rose-800">
                  {errorCalculo ? (
                    <>
                      <p>{errorCalculo}</p>
                      {/* Sin recibo no hay botón de reportar abajo: que esté acá,
                          que es justo cuando más hace falta. */}
                      <button
                        type="button"
                        onClick={() => setShowReport(true)}
                        className="mt-1.5 text-[12px] font-semibold text-rose-900 underline underline-offset-2 hover:text-rose-950"
                      >
                        Reportar error / sugerencia
                      </button>
                    </>
                  ) : (
                    <>
                      <p className="font-semibold">Revisá estos datos antes de calcular:</p>
                      <ul className="list-disc pl-4 mt-1 space-y-0.5 text-[13px]">
                        {Object.entries(errores).map(([id, mensaje]) => (
                          <li key={id}>
                            <button type="button" onClick={() => enfocarCampo(id)} className="font-medium underline underline-offset-2">
                              {etiquetaDeCampo(convenio, id)}
                            </button>
                            : {mensaje}
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </div>
              )}

              {/* En el celular el botón queda pegado abajo mientras se completa el
                  formulario: antes había que bajar tres pantallas para encontrarlo. */}
              <div data-flotante="" className="sticky bottom-2 sm:static z-10 -mx-1 px-1 py-1 sm:m-0 sm:p-0 rounded-xl bg-white/90 backdrop-blur">
                <button type="submit" className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3.5 px-4 rounded-xl shadow-md hover:shadow-lg transition-all text-base">
                  Calcular liquidación
                </button>
              </div>
            </div>
          </form>

          {/* PANEL DERECHO: El Recibo, con el modelo del Anexo III del Decreto
              407/2026: datos · lo que paga el empleador · haberes y deducciones ·
              neto · composición del costo laboral. La columna lleva el recibo
              y, debajo, la calificación, que flota pegada al pie de la
              pantalla mientras se mira el recibo y se apoya al final
              (CalificarExperiencia.jsx). Esta caja NO lleva overflow: con
              overflow sería ella la que hace scroll y la calificación dejaría
              de quedar pegada. */}
          {resultadoLiquidacion ? (
            <div
              ref={reciboRef}
              data-recibo=""
              className="min-w-0 scroll-mt-[calc(var(--h-header)+0.75rem)] lg:sticky lg:top-[calc(var(--h-header)+1rem)] print:static"
            >
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden print:shadow-none print:border-0">

              {/* De noche los grises se dan vuelta y esta franja oscura quedaba
                  como un bloque claro, lo más brillante de la pantalla: ahí va
                  un tono apenas más claro que la tarjeta, con la letra clara
                  (las clases `noche:`, 29/11/2026). */}
              <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between gap-3 print:hidden noche:bg-slate-100 noche:text-slate-900">
                <div>
                  <h2 ref={tituloReciboRef} tabIndex={-1} className="font-bold outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 rounded">Simulación de recibo</h2>
                  <p className="text-xs text-slate-300 mt-0.5 noche:text-slate-600">{convenio.nombre} · {periodoUsadoNombre}</p>
                  <p role="status" aria-live="polite" className="sr-only">
                    Recibo calculado para {periodoUsadoNombre}. Neto a cobrar {money(resultadoLiquidacion.totales.neto)}.
                  </p>
                </div>
              </div>

              {/* Si se tocó el formulario después de calcular, el recibo de abajo
                  es de los datos anteriores. Antes quedaba igual, sin ninguna
                  marca, y se leía como si correspondiera a lo que decían los
                  campos: el error más fácil de cometer en toda la pantalla. */}
              {desactualizado && (
                <div role="status" className="bg-amber-50 border-b border-amber-300 px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-sm text-amber-900">
                  <span><b>Cambiaste datos.</b> Este recibo es de los datos anteriores.</span>
                  <button
                    type="button"
                    onClick={() => formRef.current?.requestSubmit()}
                    className="rounded-lg bg-amber-600 text-white px-3 py-1.5 text-sm font-semibold hover:bg-amber-700"
                  >
                    Recalcular
                  </button>
                </div>
              )}

              {/* Al imprimir queda sólo el recibo oficial y la leyenda de simulación:
                  lo demás es de pantalla, y con todo junto salían tres hojas. */}
              <div className={`p-5 space-y-5 print:p-0 print:space-y-1 ${desactualizado ? "opacity-50" : ""}`}>

                {/* 0. Resumen: los dos números que cada uno vino a buscar, arriba de
                    todo. El empleado tardaba tres pantallas en llegar al neto y el
                    primer número grande era el costo del empleador; el empleador,
                    al revés, no encontraba destacado el costo total. El detalle
                    sigue abajo, en el orden que manda el Decreto 407/2026. */}
                {/* Las tres tarjetas se ponen en fila según el ancho de la
                    tarjeta del recibo (consulta de contenedor), no de la
                    pantalla: en una columna de 470 px se apilaban mal y el neto
                    se cortaba. El importe del neto crece recién cuando entra. */}
                <div data-resumen="" className="@container print:hidden">
                <div className="grid grid-cols-1 @lg:grid-cols-3 gap-2">
                  <div className="rounded-xl bg-emerald-600 text-white px-4 py-3">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-100">Neto a cobrar</div>
                    <div className="text-xl @2xl:text-2xl font-black tabular-nums leading-tight">{money(resultadoLiquidacion.totales.neto)}</div>
                  </div>
                  <div className="rounded-xl bg-slate-100 border border-slate-200 px-4 py-3">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Bruto + no remunerativo</div>
                    <div className="text-lg font-bold tabular-nums text-slate-800 leading-tight">
                      {money(resultadoLiquidacion.totales.bruto + resultadoLiquidacion.totales.noRemunerativo)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-indigo-50 border border-indigo-100 px-4 py-3">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-indigo-700">Costo laboral total</div>
                    <div className="text-lg font-bold tabular-nums text-indigo-900 leading-tight">{empleador ? money(empleador.costoLaboral) : "—"}</div>
                    {!empleador && <div className="text-[11px] text-indigo-700">Sin tabla de contribuciones.</div>}
                  </div>
                </div>
                </div>

                {/* 1 a 5. El recibo, con el formato del Anexo III del Decreto
                    407/2026 (docs/decreto-407-2026-anexo-III.pdf): casillas,
                    costo total empleador, bruto, haberes y aportes, neto,
                    detalle de la composición salarial y torta. Las celdas las
                    arma lib/reciboOficial.js. */}
                <ReciboOficial resultado={resultadoLiquidacion} convenio={convenio} entradas={entradasUsadas} periodoId={periodoUsado} />

                {/* Notas al pie del recibo. Ganancias siempre dice algo: que
                    corresponde (arriba, como línea), que no corresponde y por
                    qué, o que no se calculó. El silencio dejaba al contador
                    sin saber cuál de las tres. */}
                {resultadoLiquidacion.ganancias && !resultadoLiquidacion.ganancias.aplica && (
                  <p className="text-[11px] text-slate-500 print:hidden">
                    Impuesto a las Ganancias:{" "}
                    {resultadoLiquidacion.ganancias.motivo
                      ? `no se calculó (${resultadoLiquidacion.ganancias.motivo.toLowerCase()}).`
                      : "no corresponde este mes."}
                  </p>
                )}
                {!resultadoLiquidacion.ganancias && (
                  <p className="text-[11px] text-slate-500 print:hidden">Impuesto a las Ganancias: no se calculó porque no hay tabla cargada para este período.</p>
                )}
                {empleador?.detraccion && (
                  <p className="text-[11px] text-slate-500 print:hidden">Detracción Ley 27.541: {money(empleador.detraccion.prorrateada)}.</p>
                )}
                {empleador && empleador.periodoTabla && empleador.periodoTabla !== metodo.periodo && (
                  <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-300 rounded-lg px-2.5 py-2 print:hidden">
                    <b>Ojo:</b> no hay tabla de contribuciones de {nombreDePeriodo(metodo.periodo)}. Se usó la de{" "}
                    {nombreDePeriodo(empleador.periodoTabla)}, que puede tener otras bases o alícuotas.
                  </p>
                )}

                {resultadoLiquidacion.ganancias?.aplica && (
                  <p className="text-[11px] text-amber-700">
                    El Impuesto a las Ganancias es una <b>estimación mensual</b>.
                  </p>
                )}

                {resultadoLiquidacion.ganancias?.aplica &&
                  gananciasDeOtroSemestre && (
                    <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-300 rounded-lg px-2.5 py-2">
                      <b>Ojo:</b> no hay tablas de Ganancias de {nombreDePeriodo(periodoUsado)}. Se usaron las de{" "}
                      {nombreDePeriodo(periodoGanancias)}, de otro semestre.
                    </p>
                  )}
                {/* Lo que el usuario cargó y el recibo no usó. Antes pasaba en
                    silencio: escribías 20 años de antigüedad en un convenio que no
                    tiene esa regla, el neto no se movía y no había ni un aviso. */}
                {resultadoLiquidacion.avisos?.length > 0 && (
                  <div className="space-y-1 print:hidden">
                    {resultadoLiquidacion.avisos.map((aviso, i) => (
                      <p key={i} className="text-[11px] text-slate-700 bg-slate-100 border border-slate-300 rounded-lg px-2.5 py-2">
                        {aviso}
                      </p>
                    ))}
                  </div>
                )}

                {/* 6. Con qué supuestos se hizo la cuenta. Plegado y cerrado
                    (24/9/2026): la información queda para quien la busca, sin
                    ocupar media pantalla debajo del recibo. */}
                {metodo && (
                  <details className="rounded-xl border border-slate-200 p-3 text-[12px] text-slate-600 print:hidden">
                    <summary className="cursor-pointer font-semibold text-slate-700">Cómo se hizo esta cuenta</summary>
                    <ul className="mt-2 text-[11px] text-slate-600 space-y-0.5 list-disc pl-4">
                      <li>
                        Jornada completa del convenio: {metodo.jornadaCompletaSemanal} hs semanales
                        {metodo.laDeclaraElConvenio ? " (la declara el convenio)" : " (valor por defecto)"}; el puesto: {num(metodo.jornadaDelPuesto)} hs.
                        {metodo.divisorHorasMensuales ? ` Valor hora sobre ${metodo.divisorHorasMensuales} hs mensuales.` : ""}
                      </li>
                      {metodo.antiguedad && (
                        <li>
                          Antigüedad: {metodo.antiguedad.modo === "tramos"
                            ? `por tramos del convenio (${(metodo.antiguedad.tramos || []).map((t) => `desde ${num(t.desde_años)} años: ${pct(t.porcentaje)}`).join("; ")}); con ${num(metodo.antiguedad.años)} años corresponde ${pct(metodo.antiguedad.porcentajeTotal)}`
                            : `${pct(metodo.antiguedad.porAño)} por año`}
                          , sobre {metodo.antiguedadSobre === "basico_mas_adicionales" ? "el básico más los adicionales remunerativos (los viáticos no)" : "el básico"}.
                          {metodo.antiguedadSobreVariables > 0 &&
                            ` La parte que sale de lo que se paga por kilómetro, día o viaje (${money(metodo.antiguedadSobreVariables)}) va como eso: paga aportes, pero no entra en el SAC, el plus vacacional, la solidaria ni el valor hora${metodo.jornadaDelPuesto < metodo.jornadaCompletaSemanal ? ", y no se lleva a jornada completa para la obra social" : ""}.`}
                        </li>
                      )}
                      {metodo.valorHora != null && (
                        <li>
                          {/* La base en pesos y no la fórmula: con km de por medio entra sólo la
                              parte habitual de la antigüedad. La base es valor hora × horas. */}
                          Valor hora: lo fijo del mes, {money(metodo.valorHora * metodo.horasMensualesDelPuesto)} / {num(metodo.horasMensualesDelPuesto)} hs = {money(metodo.valorHora)}.
                          Los conceptos variables (kilómetros{metodo.antiguedadSobreVariables > 0 ? " y su antigüedad" : ""}, SAC, vacaciones) no entran en el valor hora.
                        </li>
                      )}
                      {metodo.noRemunerativoConIncidencia > 0 && (
                        <li>
                          Las sumas no remunerativas de la escala {metodo.noRemunerativoGeneraAdicionales ? "generan" : "no generan"} antigüedad,
                          presentismo y adicionales, y pagan obra social, sindicales y contribuciones.
                        </li>
                      )}
                      {metodo.noRemunerativoSinIncidencia > 0 && (
                        <li>
                          Sin incidencia ({lineas.filter((l) => l.sinIncidencia).map((l) => l.concepto.replace(/\s*\([^)]*\)\s*$/, "")).join(", ")}): no generan
                          antigüedad ni adicionales, y no pagan aportes ni contribuciones. Van derecho al neto.
                        </li>
                      )}
                      {supuestos.length > 0 && <li>Marcado en el formulario: {supuestos.join("; ")}.</li>}
                      {periodoGanancias && (
                        <li>Ganancias: tabla cargada para {nombreDePeriodo(periodoGanancias)}{periodoGanancias !== periodoUsado ? " (las tablas cambian por semestre)" : ""}.</li>
                      )}
                      {empleador && (
                        <>
                          <li>Contribuciones: tabla de {nombreDePeriodo(empleador.periodoTabla)}, régimen &quot;{empleador.regimen.label}&quot;.</li>
                          <li>
                            ART: {empleador.art.pendiente
                              ? "sin alícuota informada"
                              : `${pct(empleador.art.alicuota)} ${metodo.artLaInformoLaPersona ? "(la que informaste)" : "(la típica del convenio)"}`}, estimada.
                          </li>
                          <li>El SAC {empleador.sacIntegraBase ? "integra" : "no integra"} la base de contribuciones.</li>
                        </>
                      )}
                    </ul>
                  </details>
                )}

                {/* Glosario corto: las palabras que las personas dijeron no entender. */}
                <details className="rounded-xl border border-slate-200 p-3 text-[12px] text-slate-600 print:hidden">
                  <summary className="cursor-pointer font-semibold text-slate-700">Qué quiere decir cada cosa</summary>
                  <dl className="mt-2 space-y-1.5">
                    <div><dt className="inline font-semibold">Remunerativo:</dt> <dd className="inline">lo que paga aportes (jubilación, PAMI, obra social) y cuenta para el aguinaldo, las vacaciones y una indemnización.</dd></div>
                    <div><dt className="inline font-semibold">No remunerativo:</dt> <dd className="inline">sumas que el convenio paga aparte y no pagan jubilación ni PAMI. Las &quot;con incidencia&quot; sí pagan obra social y sindicales; las &quot;sin incidencia&quot; (comida, viáticos) no pagan nada y van derecho al neto.</dd></div>
                    <div><dt className="inline font-semibold">SAC:</dt> <dd className="inline">el aguinaldo. Medio sueldo del mes, en junio y en diciembre.</dd></div>
                    <div><dt className="inline font-semibold">Cuota sindical y aporte solidario:</dt> <dd className="inline">la cuota la pagan los afiliados al gremio; el solidario, por el convenio, quienes no están afiliados.</dd></div>
                    <div><dt className="inline font-semibold">Régimen de contribuciones:</dt> <dd className="inline">el porcentaje que paga el empleador según su tamaño y actividad. La mayoría está en el de MiPyME y resto de actividades.</dd></div>
                    <div><dt className="inline font-semibold">ART:</dt> <dd className="inline">el seguro de accidentes de trabajo. Cada empleador negocia su alícuota; acá va una típica de la actividad, y podés poner la tuya.</dd></div>
                  </dl>
                </details>

                <p className="text-[11px] text-slate-500 print:text-[9px]">
                  Simulación orientativa. No reemplaza el recibo oficial del empleador.
                </p>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 print:hidden">
                  <button type="button" onClick={copiarLink} className="text-[12px] font-medium text-emerald-700 underline underline-offset-2 hover:text-emerald-900">
                    Copiar link
                  </button>
                  <button type="button" onClick={() => window.print()} className="text-[12px] font-medium text-emerald-700 underline underline-offset-2 hover:text-emerald-900">
                    Imprimir o guardar en PDF
                  </button>
                  <button
                    ref={reportBtnRef}
                    type="button"
                    onClick={() => setShowReport(true)}
                    className="text-[12px] font-medium text-slate-600 underline underline-offset-2 hover:text-slate-900"
                  >
                    Reportar error / sugerencia
                  </button>
                </div>
                {copiado && <p role="status" className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-2 [overflow-wrap:anywhere] print:hidden">{copiado}</p>}
              </div>
            </div>

            {/* ¿Te sirvió? Va acá, después del recibo y no adentro: así queda
                afuera de lo que se apaga con "Cambiaste datos" y, con Tab, se
                llega después de "Reportar error / sugerencia", en el orden en
                que se ve. Sin insistir: ver lib/calificaciones.js (por qué no
                es un cartel, qué se guarda y para qué). Una tira por recibo
                (`key`): si recalcula, lo que conteste ya no se pega al recibo
                anterior, y el recibo nuevo también se puede calificar. Si ya
                calificó (en esta visita o antes), la tira nueva no lo invita:
                lo espera quieta acá abajo. */}
            <CalificarExperiencia
              key={calculosEnLaVisita}
              contexto={contextoDeCalificacion}
              desactualizado={desactualizado}
              visita={visitaDeCalificacion}
              alCambiarVisita={setVisitaDeCalificacion}
              calificoEnLaVisita={calificoEnLaVisita}
              alCalificar={() => setCalificoEnLaVisita(true)}
            />
            </div>
          ) : (
            <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white/60 p-10 text-center lg:sticky lg:top-[calc(var(--h-header)+1rem)]">
              <div className="text-4xl mb-3">🧾</div>
              <h2 className="font-semibold text-slate-700">Tu recibo va a aparecer acá</h2>
            </div>
          )}

        </div>

        {pie}

        <ReportModal
          open={showReport}
          onClose={() => setShowReport(false)}
          triggerRef={reportBtnRef}
          context={{
            titulo: `Calculadora ${convenio.nombre}`,
            convenio: `${convenio.nombre} (CCT ${convenio.cct})`,
            mes: periodoUsado || periodoSeleccionado,
            categoria: entradasUsadas?.categoria,
            aniosAntiguedad: entradasUsadas?.antiguedad_años,
            horas50: entradasUsadas?.horas_extras_50,
            horas100: entradasUsadas?.horas_extras_100,
            r: resultadoLiquidacion ? { neto: resultadoLiquidacion.totales.neto, bruto: resultadoLiquidacion.totales.bruto } : undefined,
          }}
        />
      </div>
    </div>
  );
}
