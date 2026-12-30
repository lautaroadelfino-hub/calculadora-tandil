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
//
// QUÉ CAMBIÓ Y POR QUÉ (30/11/2026): la piel del rediseño "Portada D" (Fase 4
// del plan, docs/diseno.md). Cambian los colores (los nombrados por su
// función, que de noche cambian solos), las formas (tarjetas de 24 px de
// radio, botones y chips en píldora, campos de 48 px) y los títulos de cada
// parte, que dejan de ir en mayúsculas chiquitas. No cambian la estructura,
// los textos ni lo que hace. Los colores con significado quedan: índigo para
// lo del empleador, ámbar para los avisos y rosa para los errores. El recibo
// oficial (ReciboOficial.jsx) no se toca. Se fue el emoji de "Tu recibo va a
// aparecer acá", y un campo con error ahora se ve rosa también sin el foco.
//
// QUÉ CAMBIÓ Y POR QUÉ (1/12/2026): RECALCULA SOLA. Desde el 13/9/2026, al
// cambiar un dato con un recibo en pantalla salía "Cambiaste datos. Este
// recibo es de los datos anteriores." y había que apretar "Recalcular". El
// dueño preguntó si antes no recalculaba sola (no) y dijo que sería lo ideal.
// Ahora, con un recibo ya calculado, cambiar un dato lo vuelve a calcular
// solo, después de una pausa corta (más larga al escribir, para no calcular a
// cada tecla). Lo que se cuidó, que es donde se podía romper:
// - El PRIMER recibo sigue saliendo con "Calcular liquidación": hasta ahí la
//   persona está cargando sus datos y no hay nada que actualizar.
// - Al recalcular sola no se mueve el foco ni la página: el foco al título del
//   recibo y el salto al recibo en el celular son sólo de cuando la persona
//   aprieta el botón. Si no, le sacaba el campo de las manos a quien escribe.
// - Si lo cargado no sirve (un campo vacío, letras), no recalcula ni marca el
//   campo a medio escribir: queda el aviso de antes, con "Recalcular", que es
//   el que dice qué campo es. Lo mismo si no se pudo leer la escala del mes.
// - Mientras llega el recibo nuevo, el de antes se atenúa (si tarda más de un
//   instante) y no sale el aviso ámbar: aparecía y se iba con cada cambio.
// - Si llegan dos cálculos cruzados, vale el último pedido (`turno`).
// - Al cambiar de mes espera a que llegue la tabla de contribuciones de ese
//   mes (`tablaDe`): si no, el recibo salía con la del mes anterior.
// - La tira de la calificación ya no se rearma en cada recálculo, sólo cuando
//   la persona calificó el recibo anterior (`tira`): rearmarla siempre la
//   hacía parpadear en la esquina con cada cambio. Cada recibo se sigue
//   pudiendo calificar, y lo calificado no se pega al recibo que sigue.
//
// QUÉ CAMBIÓ Y POR QUÉ (18/12/2026): EL BLOQUE "VIÁTICOS Y OTRAS
// REMUNERACIONES". A Camioneros le faltaba poder cargar el resto de lo que
// paga el convenio (la permanencia fuera de residencia, el control de
// descarga, el cruce de frontera, los viajes que se pagan con un jornal), y
// en la grilla de los datos del puesto no entraban: son muchos y no todos le
// tocan a todos. El dueño aprobó un boceto: lo que se paga por día, por km,
// por viaje o por vez sale de la grilla y va en un bloque propio, entre los
// datos del puesto y las opciones de simulación. Un renglón por concepto,
// con el nombre, una aclaración corta y la cantidad. Al tildar "Chofer de
// larga distancia" cambian los renglones (cada uno aparece sólo si alguna de
// sus reglas corresponde con lo tildado), y lo que casi nadie cobra va
// plegado en "Otros conceptos". Los nombres, las aclaraciones y cuáles van
// plegados salen del convenio (`label`, `ayuda` y `plegada` de cada
// pregunta): se cargan en /admin. Hasta ese día los km iban al costado de la
// casilla de larga distancia, bloqueados hasta tildarla (2/12/2026).
//
// QUÉ CAMBIÓ Y POR QUÉ (21/12/2026): AL TOCAR "CALCULAR" LA PÁGINA RESPONDE
// ENSEGUIDA. Google mide cuánto pasa entre un toque y lo que se ve (INP), y lo
// usa para ordenar los resultados: en los celulares de quienes nos visitan
// daba 361 ms, con un límite de 200. La cuenta y el dibujo del recibo corrían
// adentro del toque. Ahora:
// - Se revisa lo cargado (los errores y el foco salen en el acto, como antes),
//   se deja que el navegador dibuje y recién ahí se hace la cuenta (`dejarDibujar`).
// - El recibo se arma en una transición: si en el medio la persona toca o
//   escribe algo, eso va primero.
// - Las tablas del recibo no se vuelven a armar con cada tecla del formulario,
//   sólo cuando llega otro recibo (`Recibo`).
// Entre el toque y el recibo ahora pasa un instante, y hubo que cuidar dos
// cosas: que el botón apague la espera de recalcular sola (si no, justo ahí
// salía el cálculo automático, ganaba por ser el último y en el celular no se
// saltaba al recibo), y que cada recibo sepa si lo pidió la persona.

import { memo, startTransition, useEffect, useEffectEvent, useRef, useState } from "react";
import { avisarCalculo } from "@/lib/avisoDeVisita";
import { leerDocumento } from "@/lib/firestoreRest";
import { procesarRecibo } from "@/lib/motorLiquidacion";
import { nombreDePeriodo, periodoDeTabla, mismoSemestre } from "@/lib/periodos";
import { regimenPredeterminado, regimenesEnOrden } from "@/lib/contribucionesForm";
import { normalizarEntradas, etiquetaDeCampo, campoAntesDeLosFeriados, bloqueDePorUnidad, vaEnElBloque, CAMPOS_ENTEROS, elConvenioPagaSacNoRemunerativo, pagaSacNoRemunerativo } from "@/lib/validacionEntradas";
import { DIVISORES, diasDelSemestre } from "@/lib/parametrosLaborales";
import ReportModal from "@/components/ReportModal";
import ReciboOficial from "@/components/calculadora/ReciboOficial";
import CalificarExperiencia, { HASH_DE_MEDIDAS } from "@/components/calculadora/CalificarExperiencia";
import { paramsDesdeEntradas, conMarcaDeLink, llegoPorLinkCompartido } from "@/lib/permalink";

/**
 * Cuánto se espera, sin que cambie nada, antes de recalcular sola (ms). Al
 * escribir, lo que tarda una persona entre una tecla y la siguiente: con
 * menos se calculaba a cada tecla ("1", "12", "125"). Al elegir de una lista o
 * marcar una casilla no hay nada que esperar: es sólo para juntar dos cambios
 * que llegan pegados (el mes y el régimen que trae su tabla).
 */
export const PAUSAS = { alEscribir: 600, alElegir: 120 };

/** El recibo oficial, que se vuelve a dibujar sólo si cambia el recibo. */
const Recibo = memo(ReciboOficial);

/**
 * Espera a que el navegador dibuje lo que ya cambió; lo que siga corre en otra
 * tarea. Con la pestaña oculta no hay dibujo que esperar: sigue a los 100 ms.
 */
const dejarDibujar = () =>
  new Promise((seguir) => {
    const tope = setTimeout(seguir, 100);
    requestAnimationFrame(() => {
      clearTimeout(tope);
      setTimeout(seguir, 0);
    });
  });

const money = (n) =>
  "$" + Number(n || 0).toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 0.1077 -> "10,77%" */
const pct = (fraccion) =>
  (Number(fraccion || 0) * 100).toLocaleString("es-AR", { maximumFractionDigits: 2 }) + "%";



/** 36.5 -> "36,5" */
const num = (n) => Number(n || 0).toLocaleString("es-AR", { maximumFractionDigits: 2 });

/**
 * Los conceptos del recibo que van sin incidencia, para "Cómo se hizo esta
 * cuenta". Si el mes trae varias sumas de la escala (Gastronómicos, desde
 * diciembre de 2026) se dicen juntas: el acuerdo les pone nombres largos y ya
 * están en el recibo.
 */
const conceptosSinIncidencia = (lineas) => {
  const todos = lineas.filter((l) => l.sinIncidencia);
  const variasDeLaEscala = todos.filter((l) => !l.porUnidad).length > 1;
  const nombrados = variasDeLaEscala ? todos.filter((l) => l.porUnidad) : todos;
  return [
    ...(variasDeLaEscala ? ["las sumas no remunerativas de la escala"] : []),
    ...nombrados.map((l) => l.concepto.replace(/\s*\([^)]*\)\s*$/, "")),
  ].join(", ");
};

// La piel. Las cadenas de clases van enteras: Tailwind las encuentra leyendo el texto.
const FOCO = "focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-principal";
/** Un campo o un desplegable, sin borde ni fondo: esos van en BIEN o en MAL. */
const CAMPO =
  "min-h-12 rounded-[14px] border-[1.5px] px-3.5 text-[16px] text-tinta transition-[border-color] duration-[180ms] motion-reduce:transition-none focus-visible:outline-[3px] focus-visible:outline-offset-2";
const CAMPO_BIEN = "border-borde-pildora bg-papel hover:border-borde-hover focus-visible:outline-principal";
const CAMPO_MAL = "border-rose-400 bg-rose-50 focus-visible:outline-rose-400";
/** La tarjeta del formulario y la del recibo. */
const TARJETA = "rounded-tarjeta border border-linea bg-papel shadow-tarjeta-compacta";
/** Las partes plegables o agrupadas de adentro (opciones, Ganancias, cómo se hizo la cuenta). */
const PARTE = "rounded-[18px] border border-linea";
/** El título de cada parte del formulario. */
const TITULO_DE_PARTE = "text-[17px] font-semibold text-tinta";
/** El texto de una etiqueta y el de una aclaración chica. */
const ETIQUETA = "text-[15px] text-tinta";
const ACLARACION = "text-[13px] text-tinta-suave";
/** Un aviso en ámbar (los avisos del sitio). */
const AVISO = "rounded-[14px] border border-amber-300 bg-amber-50 px-3 py-2.5 text-[13px] text-amber-800";
// Las celdas de la grilla de "Datos del puesto". En el celular van una abajo
// de la otra. Desde 640 px van de a dos, y cada celda reparte sus tres pisos
// (la etiqueta, el campo y lo que va abajo: una aclaración o un error) en las
// mismas filas que su vecina. Así los dos campos de una fila quedan a la misma
// altura aunque una etiqueta ocupe dos renglones y la otra uno, o una tenga un
// error abajo (2/12/2026; antes cada celda se acomodaba sola y a 1024 px
// "Horas Extras al 100%" quedaba más abajo que "al 50%"). Cada celda tiene que
// tener exactamente esos tres hijos. La separación entre filas la pone el pie
// de cada celda, no la grilla: una separación de la grilla se metería también
// entre la etiqueta y su campo.
const GRILLA_DEL_PUESTO = "grid grid-cols-1 gap-x-4 gap-y-4 sm:grid-cols-2 sm:gap-y-0 sm:mb-1";
const CELDA = "flex flex-col sm:row-span-3 sm:grid sm:grid-rows-subgrid sm:pb-4";
const ETIQUETA_DE_CELDA = `${ETIQUETA} mb-1.5 font-medium sm:self-end`;
/** Las acciones de abajo del recibo: píldoras con borde. Se ven de 40 px y se
 * tocan en 44: el `after`, que no se ve, suma 3,5 px arriba y 3,5 abajo desde
 * adentro del borde (3/12/2026; medían 40 en el repaso final del rediseño). */
const ACCION =
  "relative inline-flex min-h-10 items-center rounded-full border-[1.5px] border-borde-pildora bg-papel px-4 text-[14px] font-semibold text-tinta transition-[background-color,border-color] duration-[180ms] hover:border-borde-hover hover:bg-hoja-hover motion-reduce:transition-none after:absolute after:inset-x-0 after:-inset-y-[3.5px] after:content-['']";
/** El contorno del foco de una casilla: el del sitio, no el del navegador (3/12/2026). */
const FOCO_DE_CASILLA = "focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-principal";

/**
 * @param encabezado  el encabezado armado en el servidor (título con palabras
 *   clave y las pestañas del convenio); si no viene, el nombre y el CCT.
 * @param pie  el texto de abajo (qué calcula y preguntas frecuentes), también
 *   del servidor: así está en el HTML que lee Google aunque esto sea un
 *   componente de cliente.
 * @param pausas  para los tests: cuánto espera antes de recalcular sola (PAUSAS).
 */
export default function CalculadoraConvenio({ convenioId, inicial, encabezado = null, pie = null, pausas = PAUSAS }) {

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
  // El campo de números enteros donde alguien acaba de tipear una coma o un
  // punto: hasta que borre o salga del campo, lo que sigue son decimales y no
  // se escribe (más abajo, en handleChange). El campo lo dice.
  const [descartaDecimales, setDescartaDecimales] = useState("");
  const formRef = useRef(null);
  // En el celular, los bloques del empleador y de Ganancias arrancan plegados:
  // son ocho campos con valores por defecto razonables que estaban entre la
  // persona y el botón de calcular (tres pantallas de scroll). En escritorio
  // quedan abiertos. El HTML del servidor no sabe el ancho de la pantalla, así
  // que los manda plegados y en escritorio se abren al hidratar: el salto de
  // contenido queda del lado donde sobra lugar, no en el celular.
  const [empleadorAbierto, setEmpleadorAbierto] = useState(false);
  const [familiaAbierta, setFamiliaAbierta] = useState(false);
  // "Otros conceptos", del bloque de lo que se paga por unidad, arranca
  // plegado en todos los anchos: es lo que casi nadie carga. Si la simulación
  // llega con alguno cargado (un link, un F5), arranca abierto: lo que suma
  // plata tiene que estar a la vista.
  const [otrosAbierto, setOtrosAbierto] = useState(() =>
    (inicial.convenio?.inputs_requeridos || []).some(
      (i) => vaEnElBloque(i) && i.plegada === true && String(inicial.valores?.[i.id] ?? "") !== String(i.default ?? "")
    )
  );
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
  // Recalcular sola (1/12/2026; el porqué de cada uno está arriba de todo).
  // - reciboSolo: el último recibo que pidió la calculadora y no la persona.
  //   Cuando es el que llega a la pantalla, no se mueve el foco ni la página.
  // - espera: el reloj que falta para recalcular sola.
  // - recalculoFallido: quiso recalcular sola y no pudo (un dato no sirve, o no
  //   se leyó la escala): se avisa, y queda "Recalcular". Cualquier cambio lo apaga.
  // - ultimoCambio: "texto" o "eleccion", para saber cuánto esperar.
  // - turno: sube con cada cálculo pedido; sólo el último pone su recibo.
  // - tablaDe: el mes del que ya llegó la tabla de contribuciones.
  const reciboSolo = useRef(null);
  const espera = useRef(null);
  const [recalculoFallido, setRecalculoFallido] = useState(false);
  const ultimoCambio = useRef("eleccion");
  const turno = useRef(0);
  const [tablaDe, setTablaDe] = useState(inicial.periodoInicial);
  useEffect(() => {
    if (!resultadoLiquidacion) return;
    // Recalculó sola: el foco y la página quedan donde la persona los tiene.
    if (reciboSolo.current === resultadoLiquidacion) return;
    // La misma consulta que `lg:` de Tailwind, en rem: en px no coincidía con la grilla si la fuente del navegador no es la de fábrica.
    const unaColumna = typeof window !== "undefined" && Boolean(window.matchMedia?.("not all and (min-width: 64rem)")?.matches);
    if (unaColumna) reciboRef.current?.scrollIntoView?.({ block: "start" });
    tituloReciboRef.current?.focus?.({ preventScroll: unaColumna });
  }, [resultadoLiquidacion]);
  // El contador de visitas del sitio (lib/visitas.js): alguien vio un recibo.
  useEffect(() => {
    if (resultadoLiquidacion) avisarCalculo(convenioId);
  }, [resultadoLiquidacion, convenioId]);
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
  // La tira se rearma (otra `key`) sólo si la persona calificó el recibo que
  // estaba en pantalla: así lo que contestó no se pega al recibo nuevo, y el
  // nuevo se puede calificar. Si no la tocó, es la misma tira con el contexto
  // del recibo nuevo: desde que recalcula sola, rearmarla en cada cálculo la
  // hacía parpadear. En el modo de medidas (#medidas) se rearma siempre, como
  // antes: ahí se prueba la tira que invita, una y otra vez.
  const [tira, setTira] = useState(0);
  const calificadoEste = useRef(false);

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
        setTablaDe(periodoSeleccionado);
      } catch (err) {
        console.warn("No se pudo cargar la tabla de contribuciones:", err);
        if (vigente) {
          setTablaContribuciones(null);
          setPeriodoContribuciones(null);
          // Se buscó y no hay: el recibo sale sin la sección del empleador, pero sale.
          setTablaDe(periodoSeleccionado);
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
    const { name, type, checked } = e.target;
    // Los numéricos se guardan tal como se escriben ("36,5") y se convierten
    // al calcular, con normalizarEntradas: así coma y punto valen igual y un
    // valor inválido se explica en vez de dejar el botón mudo. Un número
    // borrado queda vacío: para la ART, vacío significa "no la sé".
    // Los campos de números enteros (los años de antigüedad) no dejan
    // escribir otra cosa que cifras. Lo que viene después de una coma o un
    // punto se descarta: quien tipea "4,7" se queda con 4, los años cumplidos.
    // Sacando sólo la coma quedaba 47.
    let value = e.target.value;
    if (e.target.dataset?.entero !== undefined) {
      const antes = String(valoresUsuario[name] ?? "");
      const traeOtraCosa = /\D/.test(value);
      const sonLosDecimales = !traeOtraCosa && descartaDecimales === name && value.length > antes.length && value.startsWith(antes);
      if (traeOtraCosa) setDescartaDecimales(name);
      else if (!sonLosDecimales) setDescartaDecimales("");
      value = sonLosDecimales ? antes : value.replace(/\D.*$/, "");
    }
    setValoresUsuario((prev) => ({ ...prev, [name]: type === "checkbox" ? checked : value }));
    // Para recalcular sola: al escribir se espera más que al elegir, y un
    // cambio nuevo le da otra oportunidad al recibo que no se pudo recalcular.
    ultimoCambio.current = type === "checkbox" || e.target.tagName === "SELECT" ? "eleccion" : "texto";
    setRecalculoFallido(false);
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

  /**
   * Arma el recibo con lo que dice el formulario. `automatico`: lo pidió la
   * calculadora sola, porque cambió un dato con un recibo en pantalla (más
   * abajo). Ahí no marca los campos ni mueve el foco: si algo no sirve, deja
   * el aviso de "Cambiaste datos" con su botón, y es el botón el que dice qué
   * campo es.
   */
  const calcular = async ({ automatico = false } = {}) => {
    // Sólo el último cálculo pedido pone su recibo: si mientras éste espera la
    // escala la persona cambia otro dato, el recibo viejo no pisa al nuevo.
    const miTurno = ++turno.current;
    const yaNoEsElUltimo = () => miTurno !== turno.current;
    setErrorCalculo(null);
    // ¿Este recibo lo arma solo un link compartido? Se mira antes de que la
    // URL se reescriba con la simulación (más abajo), que le saca la marca.
    const deUnLink = reciboAutomatico.current && typeof window !== "undefined" && llegoPorLinkCompartido(window.location.search);
    reciboAutomatico.current = false;

    // Primero se revisa lo cargado. Si algo no sirve, se dice cuál campo y por
    // qué, y el foco va al primero: nunca más un botón que no hace nada. Al
    // recalcular sola no: la persona puede estar a mitad de escribirlo.
    const revision = normalizarEntradas(convenio, valoresUsuario, periodoSeleccionado);
    if (revision.hayErrores && automatico) {
      setRecalculoFallido(true);
      return;
    }
    // Si no había errores y no hay, no cambia nada: así el toque no vuelve a dibujar el formulario.
    setErrores((antes) => (revision.hayErrores || Object.keys(antes).length > 0 ? revision.errores : antes));
    if (revision.hayErrores) {
      enfocarCampo(Object.keys(revision.errores)[0]);
      return;
    }

    if (!automatico) {
      // Ya la hace el botón: la cuenta que iba a salir sola sobra.
      clearTimeout(espera.current);
      await dejarDibujar();
      if (yaNoEsElUltimo()) return;
    }

    try {
      // Buscamos los montos en pesos específicos del mes que eligió el usuario
      const escala = await escalaDelPeriodo(periodoSeleccionado);
      if (yaNoEsElUltimo()) return;

      if (!escala) {
        setErrorCalculo(`No están cargados los importes de ${nombreDePeriodo(periodoSeleccionado)} para este convenio. Elegí otro período.`);
        setRecalculoFallido(true);
        return;
      }

      // Los parámetros de Ganancias del período, o los del más reciente
      // anterior. Si no hay ninguno cargado, el motor no calcula el impuesto.
      // Los administra el dueño desde /admin.
      let paramsGanancias = null;
      let tablaDeGanancias = null;
      try {
        tablaDeGanancias = await traerTablaDelPeriodo("parametros_ganancias", periodoSeleccionado);
        paramsGanancias = tablaDeGanancias.datos;
      } catch (err) {
        console.warn("No se pudieron cargar parámetros de Ganancias:", err);
      }
      if (yaNoEsElUltimo()) return;

      // Enviamos las reglas, los montos y lo que cargó el usuario a nuestro Motor ciego
      const reciboArmado = procesarRecibo(convenio, escala, revision.valores, paramsGanancias, {
        periodo: periodoSeleccionado,
        // null y no undefined: la pantalla la buscó. Si no hay, el motor avisa.
        tablaContribuciones: tablaContribuciones === undefined ? null : tablaContribuciones,
        periodoContribuciones,
      });
      if (automatico) reciboSolo.current = reciboArmado;
      // ¿Calificó el recibo que estaba? Entonces el nuevo lleva su propia tira.
      const enMedidas = typeof window !== "undefined" && window.location.hash === HASH_DE_MEDIDAS;
      const otraTira = calificadoEste.current || enMedidas;
      calificadoEste.current = false;
      startTransition(() => {
        if (otraTira) setTira((n) => n + 1);
        if (tablaDeGanancias) setPeriodoGanancias(tablaDeGanancias.periodo);
        setCalculosEnLaVisita((n) => n + 1);
        setOrigenDelRecibo(deUnLink ? "link" : "manual");
        setResultadoLiquidacion(reciboArmado);
        setEntradasUsadas({ ...valoresUsuario });
        setPeriodoUsado(periodoSeleccionado);
        setRecalculoFallido(false);
      });
      // La URL guarda la simulación: un F5 la vuelve a calcular, y se puede
      // compartir. Lo que venga después del # se conserva (#medidas, de la
      // calificación): con sólo "?…" se perdía.
      if (typeof window !== "undefined") {
        window.history.replaceState(null, "", `?${paramsDesdeEntradas(convenio, valoresUsuario, periodoSeleccionado)}${window.location.hash}`);
      }

    } catch (error) {
      if (yaNoEsElUltimo()) return;
      setErrorCalculo(error.message);
      setRecalculoFallido(true);
    }
  };

  /** "Calcular liquidación" y "Recalcular": lo pide la persona. */
  const simularLiquidacion = (e) => {
    e.preventDefault();
    return calcular();
  };

  // Los campos, con la piel del rediseño (Fase 4, 30/11/2026): 48 px de alto,
  // radio 14, borde de 1,5 px y foco con el contorno del color principal. La
  // letra va a 16 px: con menos, el iPhone agranda la página al tocar un campo.
  // El borde y el fondo van aparte del resto (BIEN o MAL) y nunca juntos: con
  // los dos, el gris le ganaba al rosa por el orden de la hoja de estilos y un
  // campo con error sólo se veía rosa mientras tenía el foco.
  // Sin `outline-none` (2/12/2026): en Tailwind v4 esa clase deja el estilo del
  // contorno en "none" con una variable, y `focus-visible:outline-[3px]` usa la
  // misma variable. Juntas, el contorno del foco quedaba con su ancho y su color
  // pero sin dibujarse: desde el 1/12 los campos no mostraban dónde estaba el
  // foco. El contorno por defecto del navegador sólo aparece con :focus-visible,
  // que es justo cuando lo reemplaza el nuestro: no hace falta apagarlo.
  const inputBase = `${CAMPO} ${CAMPO_BIEN}`;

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
  // RECALCULA SOLA: hay un recibo, cambió algo y lo que hace falta ya llegó
  // (la tabla de contribuciones del mes elegido). Se espera una pausa sin
  // cambios y se calcula con lo que diga el formulario en ese momento. Cada
  // cambio vuelve a empezar la espera. Si el intento no pudo (recalculoFallido),
  // no insiste: espera otro cambio o el botón.
  const recalcularSola = useEffectEvent(() => calcular({ automatico: true }));
  useEffect(() => {
    if (!resultadoLiquidacion || !desactualizado || recalculoFallido || tablaDe !== periodoSeleccionado) return undefined;
    const reloj = setTimeout(() => recalcularSola(), ultimoCambio.current === "texto" ? pausas.alEscribir : pausas.alElegir);
    espera.current = reloj;
    return () => clearTimeout(reloj);
  }, [resultadoLiquidacion, desactualizado, recalculoFallido, tablaDe, periodoSeleccionado, valoresUsuario, pausas]);
  // El aviso "Cambiaste datos" queda para cuando no pudo recalcular sola.
  const avisoDeCambios = desactualizado && recalculoFallido;
  const hayErrores = Object.keys(errores).length > 0;
  // ¿El sueldo del recibo llega a pagar Ganancias? Recién ahí se muestran sus opciones.
  const llegaAGanancias = resultadoLiquidacion?.metodo?.llegaAGanancias === true;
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
    .filter((i) => i.tipo === "boolean" && ["adicional", "por_unidad", "presentismo"].includes(i.origen) && entradasUsadas?.[i.id])
    .map((i) => i.label.replace(/[¿?]/g, "").trim());
  const claseCampo = (id, extra = "") => `${CAMPO} ${errores[id] ? CAMPO_MAL : CAMPO_BIEN} ${extra}`;
  const mensajeError = (id) =>
    errores[id] ? <span id={`${id}-error`} className="mt-1.5 text-[13px] text-rose-700">{errores[id]}</span> : null;
  // El tercer piso de una celda de la grilla: lo que va abajo del campo. Está siempre, aunque vacío.
  const pieDeCelda = (id, aclaraciones = null) => (
    <div className="flex flex-col">
      {aclaraciones}
      {mensajeError(id)}
    </div>
  );
  // Un campo numérico es un campo de texto con teclado decimal: acepta "36,5"
  // y "36.5", y no deja que el navegador frene el envío sin explicar por qué.
  // `ayuda` es el id de la aclaración que lo acompaña, si tiene una. `entero`:
  // sólo cifras (los años de antigüedad; el dueño, 2/12/2026: "no dejes que
  // se complete con decimales, sólo números enteros"): teclado sin coma, y lo
  // que no sea una cifra no se escribe.
  const campoNumero = (id, extra = "w-full", ayuda = "", entero = false) => (
    <input
      id={id}
      type="text"
      inputMode={entero ? "numeric" : "decimal"}
      pattern={entero ? "[0-9]*" : undefined}
      data-entero={entero ? "" : undefined}
      onBlur={entero ? () => setDescartaDecimales("") : undefined}
      autoComplete="off"
      name={id}
      value={valoresUsuario[id] ?? ""}
      onChange={handleChange}
      aria-invalid={errores[id] ? "true" : undefined}
      aria-describedby={[errores[id] ? `${id}-error` : "", ayuda].filter(Boolean).join(" ") || undefined}
      className={claseCampo(id, extra)}
    />
  );
  // Los feriados del mes (1 y 2/12/2026): los que trabajó suman un día más por
  // cada uno; los que no, el plus feriado. Van los días, no las horas: quien
  // cargaba las 8 horas del feriado en "Horas Extras al 100%" cobraba dos
  // días. Si carga feriados trabajados y horas al 100%, el recibo le avisa qué
  // va en cada una. El dueño los pidió "abajo de horas extras", con el mismo
  // formato: por eso van en la grilla de los datos del puesto y no con las
  // opciones de simulación, y la aclaración es una sola para los dos, abajo,
  // para que los dos campos queden a la misma altura.
  // Lo que se paga por unidad va en su bloque (18/12/2026; el porqué está
  // arriba de todo). Un renglón por pregunta: una cantidad, con su campo a la
  // derecha, o una casilla. La aclaración va adentro de la etiqueta, como en
  // las opciones de simulación. Una cantidad que no cuenta con lo tildado no
  // se dibuja; lo que la persona había escrito queda guardado por si vuelve.
  const bloque = bloqueDePorUnidad(convenio, valoresUsuario);
  const filaDelBloque = (pregunta) =>
    pregunta.tipo === "boolean" ? (
      <label key={pregunta.id} className={`${ETIQUETA} flex min-h-11 cursor-pointer gap-2.5 ${pregunta.ayuda ? "items-start" : "items-center"}`}>
        <input
          id={pregunta.id}
          type="checkbox"
          name={pregunta.id}
          checked={valoresUsuario[pregunta.id] ?? false}
          onChange={handleChange}
          className={`h-[18px] w-[18px] flex-none accent-principal ${pregunta.ayuda ? "mt-[3px]" : ""} ${FOCO_DE_CASILLA}`}
        />
        <span>
          {pregunta.label}
          {pregunta.ayuda && <span className={`block ${ACLARACION}`}>{pregunta.ayuda}</span>}
        </span>
      </label>
    ) : (
      <div key={pregunta.id} className="flex items-start justify-between gap-3">
        <label htmlFor={pregunta.id} className={`${ETIQUETA} ${pregunta.ayuda ? "" : "pt-3"}`}>
          {pregunta.label}
          {pregunta.ayuda && <span className={`block ${ACLARACION}`}>{pregunta.ayuda}</span>}
        </label>
        <div className="flex flex-col items-end">{campoNumero(pregunta.id, "w-24 text-center")}{mensajeError(pregunta.id)}</div>
      </div>
    );
  const despuesDe = campoAntesDeLosFeriados(convenio);
  const celdaDeFeriados = (id, etiqueta) => (
    <div key={id} className={CELDA}>
      <label htmlFor={id} className={ETIQUETA_DE_CELDA}>{etiqueta}</label>
      {campoNumero(id, "w-full", "feriados-ayuda")}
      {pieDeCelda(id)}
    </div>
  );
  const camposDeFeriados = [
    celdaDeFeriados("feriados_trabajados", "Feriados trabajados"),
    celdaDeFeriados("feriados_no_trabajados", "Feriados no trabajados"),
    <p key="feriados-ayuda" id="feriados-ayuda" className={`${ACLARACION} -mt-2 sm:col-span-2 sm:pb-4`}>Los feriados van en días, no en horas.</p>,
  ];

  return (
    <div className="min-h-[100dvh]">
      {/* El layout ya pone el margen de cada lado: acá no se duplica. El
          ancho es el del contenido de la barra de arriba (1536 px), así la
          calculadora empieza donde la marca y termina donde el último link
          (30/11/2026; antes, 1280 px en el medio y un margen propio). */}
      <div className="mx-auto w-full max-w-[1536px] mb-16">

        {/* ENCABEZADO DEL CONVENIO */}
        {encabezado || (
          <header className="mb-6 print:hidden">
            <h1 className="text-[clamp(28px,3.4vw,40px)] font-semibold leading-[1.1] tracking-[-0.025em] text-tinta">{convenio.nombre}</h1>
            <p className="mt-1 text-[15px] text-tinta-suave">CCT {convenio.cct}</p>
          </header>
        )}

        {/* Dos columnas desde 1024 px, con más lugar para el recibo (3/8 y 5/8;
            5/12 y 7/12 desde 1280): el formulario no gana nada con más ancho y
            el recibo oficial necesita 480 px para no desplazarse de costado. */}
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,3fr)_minmax(0,5fr)] xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-6 items-start">

          {/* PANEL IZQUIERDO: Formulario */}
          <form ref={formRef} onSubmit={simularLiquidacion} noValidate className={`${TARJETA} overflow-clip print:hidden`}>

            <div className="border-b border-linea bg-hoja px-5 py-4">
              <label htmlFor="periodo" className="mb-2 block text-[15px] font-semibold text-tinta">
                Período a liquidar
              </label>
              <select
                id="periodo"
                value={periodoSeleccionado}
                onChange={(e) => {
                  setPeriodoSeleccionado(e.target.value);
                  ultimoCambio.current = "eleccion";
                  setRecalculoFallido(false);
                  setErrores((prev) => { const { periodo, ...resto } = prev; return resto; });
                }}
                className={claseCampo("periodo", "w-full font-semibold")}
              >
                {periodosDisponibles.map(per => (
                  <option key={per.id} value={per.id}>{per.nombre}</option>
                ))}
              </select>
              {mensajeError("periodo")}
            </div>

            <div className="p-5 space-y-5">
              <h2 className={TITULO_DE_PARTE}>Datos del puesto</h2>

              <div className={GRILLA_DEL_PUESTO}>
                {despuesDe === null && camposDeFeriados}
                {(convenio.inputs_requeridos || []).filter((input) => !vaEnElBloque(input)).flatMap((input) => [
                  <div key={input.id} className={`${CELDA} ${input.tipo === "select" ? "sm:col-span-2" : ""}`}>
                    <label htmlFor={input.id} className={ETIQUETA_DE_CELDA}>{input.label}</label>

                    {/* Las opciones van en el orden en que las cargó el convenio (el
                        de la planilla), no alfabético: "de cuarta" antes que "de
                        primera" y 110 toneladas antes que 20 no ayudaban a nadie. */}
                    {input.tipo === "select" && (
                      <select id={input.id} name={input.id} value={valoresUsuario[input.id] ?? ""} onChange={handleChange} className={claseCampo(input.id, "w-full")}>
                        {input.opciones.map(op => <option key={op} value={op}>{op}</option>)}
                      </select>
                    )}
                    {input.tipo === "number" && campoNumero(input.id, "w-full", input.ayuda ? `${input.id}-ayuda` : "", CAMPOS_ENTEROS.includes(input.id))}
                    {input.tipo === "boolean" && (
                      <span className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1.5 rounded-[14px] border-[1.5px] border-borde-pildora bg-papel px-3.5 transition-[border-color] duration-[180ms] hover:border-borde-hover motion-reduce:transition-none">
                        <span className="flex min-h-10 items-center gap-2.5">
                          <input id={input.id} type="checkbox" name={input.id} checked={valoresUsuario[input.id] ?? false} onChange={handleChange} className={`h-[18px] w-[18px] cursor-pointer accent-principal ${FOCO_DE_CASILLA}`} />
                          <label htmlFor={input.id} className={`${ETIQUETA} cursor-pointer`}>Sí, aplicar</label>
                        </span>
                      </span>
                    )}
                    {pieDeCelda(input.id, input.tipo === "select" ? (
                      <>
                        {String(valoresUsuario[input.id] || "").length > 28 && (
                          <span className={`${ACLARACION} mt-1.5 sm:hidden`}>Elegida: {valoresUsuario[input.id]}</span>
                        )}
                        {input.id === "zona" && (
                          <span className={`${ACLARACION} mt-1.5`}>Según la localidad del establecimiento.</span>
                        )}
                      </>
                    ) : (
                      <>
                        {/* La aclaración que el convenio pone abajo de un campo, desde /admin
                            (3/12/2026; Camioneros: más de seis meses cuentan como un año). */}
                        {input.tipo === "number" && input.ayuda && <span id={`${input.id}-ayuda`} className={`${ACLARACION} mt-1.5`}>{input.ayuda}</span>}
                        {descartaDecimales === input.id && <span role="status" className={`${ACLARACION} mt-1.5`}>Van años enteros.</span>}
                      </>
                    ))}
                  </div>,
                  ...(input.id === despuesDe ? camposDeFeriados : []),
                ])}
              </div>

              {/* VIÁTICOS Y OTRAS REMUNERACIONES: lo que el convenio paga por día, por km, por viaje o por vez */}
              {bloque.aLaVista.length + bloque.plegadas.length > 0 && (
                <div className={`${PARTE} p-4 space-y-3`}>
                  <h2 className={TITULO_DE_PARTE}>Viáticos y otras remuneraciones</h2>
                  {bloque.aLaVista.map(filaDelBloque)}
                  {bloque.plegadas.length > 0 && (
                    <details open={otrosAbierto} onToggle={(e) => setOtrosAbierto(e.currentTarget.open)} className={otrosAbierto ? "space-y-3" : "-mb-2"}>
                      <summary className={`flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-[10px] [&::-webkit-details-marker]:hidden ${FOCO}`}>
                        <h3 className="text-[15px] font-semibold text-tinta">Otros conceptos</h3>
                        <span className="text-[14px] font-semibold text-tinta-suave">{otrosAbierto ? "Ocultar" : "Ver"}</span>
                      </summary>
                      {bloque.plegadas.map(filaDelBloque)}
                    </details>
                  )}
                </div>
              )}

              {/* OPCIONES DE SIMULACIÓN */}
              <div className={`${PARTE} p-4 space-y-3`}>
                <h2 className={TITULO_DE_PARTE}>Opciones de simulación</h2>

                <label className={`${ETIQUETA} flex min-h-11 cursor-pointer items-center gap-2.5`}>
                  <input
                    type="checkbox"
                    name="incluir_sac"
                    checked={valoresUsuario.incluir_sac ?? false}
                    onChange={handleChange}
                    className={`h-[18px] w-[18px] accent-principal ${FOCO_DE_CASILLA}`}
                  />
                  <span>Incluir SAC (medio aguinaldo)</span>
                </label>

                {/* Lo del aguinaldo se pregunta recién al tildarlo (15/12/2026): el
                    mejor sueldo del semestre si no fue el de este mes, los días si
                    no lo trabajó entero, y el recibo del aguinaldo solo, que es
                    como se paga en diciembre. La casilla de las sumas no
                    remunerativas va donde el convenio no dice nada, y viene
                    tildada; con ella, el mejor no remunerativo del semestre
                    (16/12/2026: "¿y mejor sueldo no rem?"). */}
                {valoresUsuario.incluir_sac && (
                  <>
                    <div className="flex items-start justify-between gap-3">
                      <label htmlFor="sac_mejor_sueldo" className={ETIQUETA}>
                        Mejor sueldo bruto del semestre
                        <span className={`block ${ACLARACION}`}>Vacío: el de este mes.</span>
                      </label>
                      <div className="flex flex-col items-end">{campoNumero("sac_mejor_sueldo", "w-32 text-right sm:w-36")}{mensajeError("sac_mejor_sueldo")}</div>
                    </div>
                    {!elConvenioPagaSacNoRemunerativo(convenio) && (
                      <label className={`${ETIQUETA} flex min-h-11 cursor-pointer items-center gap-2.5`}>
                        <input
                          type="checkbox"
                          name="sac_sobre_no_remunerativo"
                          checked={valoresUsuario.sac_sobre_no_remunerativo ?? true}
                          onChange={handleChange}
                          className={`h-[18px] w-[18px] accent-principal ${FOCO_DE_CASILLA}`}
                        />
                        <span>Sumar SAC por lo no remunerativo</span>
                      </label>
                    )}
                    {pagaSacNoRemunerativo(convenio, valoresUsuario) && (
                      <div className="flex items-start justify-between gap-3">
                        <label htmlFor="sac_mejor_no_remunerativo" className={ETIQUETA}>
                          Mejor no remunerativo del semestre
                          <span className={`block ${ACLARACION}`}>Vacío: el de este mes.</span>
                        </label>
                        <div className="flex flex-col items-end">{campoNumero("sac_mejor_no_remunerativo", "w-32 text-right sm:w-36")}{mensajeError("sac_mejor_no_remunerativo")}</div>
                      </div>
                    )}
                    <div className="flex items-start justify-between gap-3">
                      <label htmlFor="sac_dias_trabajados" className={ETIQUETA}>
                        Días trabajados en el semestre
                        {/* Corridos y con el total a la vista: quien entró el 1° de octubre pone 92 de 184, no los días que fue. */}
                        <span className={`block ${ACLARACION}`}>
                          Corridos{diasDelSemestre(periodoSeleccionado) ? `, de ${diasDelSemestre(periodoSeleccionado)}` : ""}.
                        </span>
                      </label>
                      <div className="flex flex-col items-end">
                        {campoNumero("sac_dias_trabajados", "w-24 text-center", "", true)}
                        {descartaDecimales === "sac_dias_trabajados" && <span role="status" className={`${ACLARACION} mt-1.5`}>Van días enteros.</span>}
                        {mensajeError("sac_dias_trabajados")}
                      </div>
                    </div>
                    <label className={`${ETIQUETA} flex min-h-11 cursor-pointer items-center gap-2.5`}>
                      <input
                        type="checkbox"
                        name="solo_sac"
                        checked={valoresUsuario.solo_sac ?? false}
                        onChange={handleChange}
                        className={`h-[18px] w-[18px] accent-principal ${FOCO_DE_CASILLA}`}
                      />
                      <span>Liquidar sólo el SAC</span>
                    </label>
                  </>
                )}

                <div className="flex items-start justify-between gap-3">
                  <label htmlFor="dias_vacaciones" className={`${ETIQUETA} pt-3`}>Días de vacaciones</label>
                  <div className="flex flex-col items-end">{campoNumero("dias_vacaciones", "w-24 text-center")}{mensajeError("dias_vacaciones")}</div>
                </div>

              </div>

              {/* LO QUE PAGA EL EMPLEADOR (art. 140 inc. j) LCT) */}
              <details open={empleadorAbierto} onToggle={(e) => setEmpleadorAbierto(e.currentTarget.open)} className="rounded-[18px] border border-indigo-200 bg-indigo-50 p-4 space-y-3">
                <summary className={`flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-[10px] [&::-webkit-details-marker]:hidden ${FOCO}`}>
                  <h2 className="text-[17px] font-semibold text-indigo-700">Lo que paga el empleador</h2>
                  <span className="text-[14px] font-semibold text-indigo-700">{empleadorAbierto ? "Ocultar" : "Ver"}</span>
                </summary>

                {tablaContribuciones === null && (
                  <p className={AVISO}>
                    Sin tabla de contribuciones para {nombreDePeriodo(periodoSeleccionado)}: el recibo sale sin la sección del empleador.
                  </p>
                )}

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="regimen_contribuciones" className={ETIQUETA}>Régimen de contribuciones</label>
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
                      regimenesEnOrden(tablaContribuciones).map(([id, r]) => (
                        <option key={id} value={id}>{r.label}{r.predeterminado ? " · el más común" : ""}</option>
                      ))}
                  </select>
                </div>

                <div className="flex items-start justify-between gap-3">
                  <label htmlFor="art_alicuota" className={ETIQUETA}>
                    Alícuota de ART
                    <span className={`block ${ACLARACION}`}>
                      En %.{artTipicaDelConvenio != null ? ` Típica de la actividad: ${pct(artTipicaDelConvenio)}.` : ""}
                    </span>
                  </label>
                  <div className="flex flex-col items-end">{campoNumero("art_alicuota", "w-24 text-center")}{mensajeError("art_alicuota")}</div>
                </div>

                <div className="flex items-start justify-between gap-3">
                  <label htmlFor="art_suma_fija" className={ETIQUETA}>
                    Cuota fija de la ART
                    <span className={`block ${ACLARACION}`}>Por trabajador y por mes.</span>
                  </label>
                  <div className="flex flex-col items-end">{campoNumero("art_suma_fija", "w-24 text-center")}{mensajeError("art_suma_fija")}</div>
                </div>
              </details>

              {/* SITUACIÓN FAMILIAR (afecta el Impuesto a las Ganancias). Aparece
                  sólo cuando el sueldo del recibo llega a pagar el impuesto
                  (el dueño, 2/12/2026: "si el monto no llega a ganancias... que
                  no aparezca el panel"). Casi ningún sueldo de convenio llega,
                  y eran cuatro campos entre la persona y el botón de calcular.
                  El motor lo mira sin cónyuge ni hijos: si con ellos el
                  impuesto queda en cero, el bloque sigue a la vista. */}
              {llegaAGanancias && (
              <details open={familiaAbierta} onToggle={(e) => setFamiliaAbierta(e.currentTarget.open)} className={`${PARTE} p-4 space-y-3`}>
                <summary className={`flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-[10px] [&::-webkit-details-marker]:hidden ${FOCO}`}>
                  <h2 className={TITULO_DE_PARTE}>Ganancias</h2>
                  <span className="text-[14px] font-semibold text-tinta-suave">{familiaAbierta ? "Ocultar" : "Ver"}</span>
                </summary>

                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="ganancias_sac" className={ETIQUETA}>SAC</label>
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

                <label className={`${ETIQUETA} flex min-h-11 cursor-pointer items-center gap-2.5`}>
                  <input
                    type="checkbox"
                    name="conyuge"
                    checked={valoresUsuario.conyuge ?? false}
                    onChange={handleChange}
                    className={`h-[18px] w-[18px] accent-principal ${FOCO_DE_CASILLA}`}
                  />
                  Cónyuge / conviviente a cargo
                </label>
                <div className="flex items-start justify-between gap-3">
                  <label htmlFor="hijos" className={`${ETIQUETA} pt-3`}>Hijos a cargo</label>
                  <div className="flex flex-col items-end">{campoNumero("hijos", "w-24 text-center")}{mensajeError("hijos")}</div>
                </div>
                {/* El motor ya deducía los hijos con discapacidad (valen el doble en
                    Ganancias), pero la pantalla nunca los pedía: siempre valían 0. */}
                <div className="flex items-start justify-between gap-3">
                  <label htmlFor="hijos_incapacitados" className={`${ETIQUETA} pt-3`}>Hijos con discapacidad</label>
                  <div className="flex flex-col items-end">{campoNumero("hijos_incapacitados", "w-24 text-center")}{mensajeError("hijos_incapacitados")}</div>
                </div>
              </details>
              )}

              {(hayErrores || errorCalculo) && (
                <div role="alert" className="rounded-[18px] border border-rose-300 bg-rose-50 px-4 py-3 text-[15px] text-rose-800">
                  {errorCalculo ? (
                    <>
                      <p>{errorCalculo}</p>
                      {/* Sin recibo no hay botón de reportar abajo: que esté acá,
                          que es justo cuando más hace falta. */}
                      <button
                        type="button"
                        onClick={() => setShowReport(true)}
                        className="mt-1.5 text-[14px] font-semibold text-rose-900 underline underline-offset-2 hover:text-rose-950"
                      >
                        Reportar error / sugerencia
                      </button>
                    </>
                  ) : (
                    <>
                      <p className="font-semibold">Revisá estos datos antes de calcular:</p>
                      <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[14px]">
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
              {/* Pegado, lleva un fondo liso del color de la tarjeta (sin vidrio
                  esmerilado: docs/diseno.md) para que no se lea lo de atrás. */}
              <div data-flotante="" className="sticky bottom-2 sm:static z-10 -mx-1 rounded-full bg-papel p-1 sm:m-0 sm:p-0">
                <button
                  type="submit"
                  className={`flex h-[52px] w-full items-center justify-center rounded-full bg-principal px-4 text-[16px] font-bold text-sobre-principal transition-[background-color,scale] duration-[180ms] hover:bg-principal-hover active:scale-[.98] motion-reduce:transition-none ${FOCO}`}
                >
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
            <div className={`${TARJETA} overflow-hidden print:rounded-none print:border-0 print:shadow-none`}>

              {/* El encabezado del recibo: con la piel nueva es una banda del
                  tono de las hojas, como la del período en el formulario. Era
                  una franja casi negra (de noche, dada vuelta, con las clases
                  `noche:`): con los colores por función ya no hace falta. */}
              <div className="flex items-center justify-between gap-3 border-b border-linea bg-hoja px-5 py-4 print:hidden">
                <div>
                  <h2 ref={tituloReciboRef} tabIndex={-1} className="rounded-[6px] text-[17px] font-semibold text-tinta focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-principal">Simulación de recibo</h2>
                  <p className="mt-0.5 text-[14px] text-tinta-suave">{convenio.nombre} · {periodoUsadoNombre}</p>
                  <p role="status" aria-live="polite" className="sr-only">
                    Recibo calculado para {periodoUsadoNombre}. Neto a cobrar {money(resultadoLiquidacion.totales.neto)}.
                  </p>
                </div>
              </div>

              {/* Si se tocó el formulario después de calcular, el recibo de abajo
                  es de los datos anteriores. Antes quedaba igual, sin ninguna
                  marca, y se leía como si correspondiera a lo que decían los
                  campos: el error más fácil de cometer en toda la pantalla.
                  Desde el 1/12/2026 recalcula sola, y este aviso sale sólo
                  si no pudo (un dato no sirve, o no se leyó la escala). */}
              {avisoDeCambios && (
                <div role="status" className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-300 bg-amber-50 px-5 py-3 text-[15px] text-amber-900">
                  <span><b>Cambiaste datos.</b> Este recibo es de los datos anteriores.</span>
                  {/* El aviso es ámbar; la acción, del color principal como todas. En
                      ámbar con letra blanca no llegaba al contraste (3,2 a 1). */}
                  <button
                    type="button"
                    onClick={() => formRef.current?.requestSubmit()}
                    className={`relative inline-flex min-h-10 items-center rounded-full bg-principal px-4 text-[14px] font-semibold text-sobre-principal transition-[background-color] duration-[180ms] hover:bg-principal-hover motion-reduce:transition-none after:absolute after:inset-x-0 after:-inset-y-[2px] after:content-[''] ${FOCO}`}
                  >
                    Recalcular
                  </button>
                </div>
              )}

              {/* Al imprimir queda sólo el recibo oficial y la leyenda de simulación:
                  lo demás es de pantalla, y con todo junto salían tres hojas. */}
              {/* Atenuado mientras no sea el recibo de lo que dice el formulario.
                  El atenuado tarda 300 ms en empezar: un recálculo que llega
                  antes (elegir de una lista) no parpadea. `aria-busy` le dice
                  al lector de pantalla que se está actualizando. */}
              <div
                aria-busy={desactualizado && !avisoDeCambios ? "true" : undefined}
                className={`p-5 space-y-5 transition-opacity motion-reduce:transition-none print:p-0 print:space-y-1 ${desactualizado ? "opacity-50 delay-300 duration-200" : "duration-150"}`}
              >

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
                  <div className="rounded-[18px] bg-principal px-4 py-3.5 text-sobre-principal">
                    <div className="text-[14px] font-semibold">Neto a cobrar</div>
                    <div className="text-xl @2xl:text-2xl font-black tabular-nums leading-tight">{money(resultadoLiquidacion.totales.neto)}</div>
                  </div>
                  <div className="rounded-[18px] bg-hoja px-4 py-3.5">
                    <div className="text-[14px] font-semibold text-tinta-suave">Bruto + no remunerativo</div>
                    <div className="text-lg font-bold tabular-nums text-tinta leading-tight">
                      {money(resultadoLiquidacion.totales.bruto + resultadoLiquidacion.totales.noRemunerativo)}
                    </div>
                  </div>
                  <div className="rounded-[18px] bg-indigo-50 px-4 py-3.5">
                    <div className="text-[14px] font-semibold text-indigo-700">Costo laboral total</div>
                    <div className="text-lg font-bold tabular-nums text-indigo-900 leading-tight">{empleador ? money(empleador.costoLaboral) : "—"}</div>
                    {!empleador && <div className="text-[13px] text-indigo-700">Sin tabla de contribuciones.</div>}
                  </div>
                </div>
                </div>

                {/* 1 a 5. El recibo, con el formato del Anexo III del Decreto
                    407/2026 (docs/decreto-407-2026-anexo-III.pdf): casillas,
                    costo total empleador, bruto, haberes y aportes, neto,
                    detalle de la composición salarial y torta. Las celdas las
                    arma lib/reciboOficial.js. */}
                <Recibo resultado={resultadoLiquidacion} convenio={convenio} entradas={entradasUsadas} periodoId={periodoUsado} />

                {/* Notas al pie del recibo. Ganancias siempre dice algo: que
                    corresponde (arriba, como línea), que no corresponde y por
                    qué, o que no se calculó. El silencio dejaba al contador
                    sin saber cuál de las tres. */}
                {resultadoLiquidacion.ganancias && !resultadoLiquidacion.ganancias.aplica && (
                  <p className={`${ACLARACION} print:hidden`}>
                    Impuesto a las Ganancias:{" "}
                    {resultadoLiquidacion.ganancias.motivo
                      ? `no se calculó (${resultadoLiquidacion.ganancias.motivo.toLowerCase()}).`
                      : /* El recibo del aguinaldo solo: si el sueldo paga Ganancias, el aguinaldo ya lo pagó en doceavas. */
                        metodo?.soloSac
                        ? resultadoLiquidacion.ganancias.delMes > 0
                          ? "va en el 1/12 de cada mes."
                          : "no corresponde en este recibo."
                        : "no corresponde este mes."}
                  </p>
                )}
                {!resultadoLiquidacion.ganancias && (
                  <p className={`${ACLARACION} print:hidden`}>Impuesto a las Ganancias: no se calculó porque no hay tabla cargada para este período.</p>
                )}
                {empleador?.detraccion && (
                  <p className={`${ACLARACION} print:hidden`}>Detracción Ley 27.541: {money(empleador.detraccion.prorrateada)}.</p>
                )}
                {empleador && empleador.periodoTabla && empleador.periodoTabla !== metodo.periodo && (
                  <p className={`${AVISO} print:hidden`}>
                    <b>Ojo:</b> no hay tabla de contribuciones de {nombreDePeriodo(metodo.periodo)}. Se usó la de{" "}
                    {nombreDePeriodo(empleador.periodoTabla)}, que puede tener otras bases o alícuotas.
                  </p>
                )}

                {resultadoLiquidacion.ganancias?.aplica && (
                  <p className="text-[13px] text-amber-700">
                    El Impuesto a las Ganancias es una <b>estimación mensual</b>.
                  </p>
                )}
                {/* Las opciones de Ganancias aparecen en el formulario recién
                    con este recibo: se dice dónde, y el botón lleva. */}
                {llegaAGanancias && (
                  <p className={`${ACLARACION} print:hidden`}>
                    ¿Cónyuge o hijos a cargo? Se cargan en{" "}
                    <button type="button" onClick={() => enfocarCampo("ganancias_sac")} className={`rounded-[6px] font-semibold text-tinta underline underline-offset-2 ${FOCO}`}>
                      Ganancias
                    </button>
                    .
                  </p>
                )}

                {resultadoLiquidacion.ganancias?.aplica &&
                  gananciasDeOtroSemestre && (
                    <p className={AVISO}>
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
                      <p key={i} className="rounded-[14px] bg-hoja px-3 py-2.5 text-[13px] text-tinta">
                        {aviso}
                      </p>
                    ))}
                  </div>
                )}

                {/* 6. Con qué supuestos se hizo la cuenta. Plegado y cerrado
                    (24/9/2026): la información queda para quien la busca, sin
                    ocupar media pantalla debajo del recibo. */}
                {metodo && (
                  <details className={`${PARTE} px-4 py-2 text-[14px] text-tinta-suave print:hidden`}>
                    <summary className={`flex min-h-11 cursor-pointer items-center rounded-[10px] font-semibold text-tinta ${FOCO}`}>Cómo se hizo esta cuenta</summary>
                    <ul className="mt-1 mb-2 list-disc space-y-1 pl-4 text-[13px] text-tinta-suave">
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
                      {metodo.feriadosTrabajados > 0 && (
                        <li>
                          {/* El criterio pide decir qué divisor se usó: el del convenio o el de ley.
                              De la solidaria no se dice nada acá: en Comercio alcanza al feriado
                              (va sobre todo lo remunerativo) y en los otros no; lo dice la base de su renglón. */}
                          Feriado trabajado: un día más por cada uno (art. 166 LCT). El día es lo fijo del mes dividido {num(metodo.divisorDiasMensuales)}
                          {metodo.divisorDiasLoDeclaraElConvenio ? " (lo declara el convenio)" : " (el de ley, arts. 169 y 155 LCT)"}: {money(metodo.valorDiaFeriado)}.
                          Paga aportes y cuenta para el aguinaldo; para el plus vacacional, no.
                          {lineas.some((l) => l.tipo === "no_remunerativo" && l.detalle?.tipo === "feriado") &&
                            " Las sumas no remunerativas pagan su feriado aparte, como no remunerativo."}
                        </li>
                      )}
                      {metodo.plusPorFeriadoNoTrabajado > 0 && (
                        <li>
                          {/* El plus feriado (el dueño, 2/12/2026). Se dice que no todos lo liquidan:
                              la mayoría de los autores no lo considera obligatorio, y quien compara
                              con su recibo tiene que saberlo. */}
                          Feriado no trabajado: el sueldo ya trae ese día pago, dividido {num(DIVISORES.diaYaPagoEnElSueldo)}. Se suma la diferencia con el día dividido {num(metodo.divisorDiasMensuales)}
                          {metodo.divisorDiasLoDeclaraElConvenio ? " (lo declara el convenio)" : " (el de ley, arts. 169 y 155 LCT)"}: {money(metodo.plusPorFeriadoNoTrabajado)} por feriado.
                          Es el plus feriado, que no todos los empleadores liquidan. Paga aportes y cuenta para el aguinaldo; para el plus vacacional, no.
                          {metodo.noRemunerativoConIncidencia > 0 && metodo.noRemunerativoGeneraAdicionales && " Las sumas no remunerativas no pagan este plus."}
                        </li>
                      )}
                      {metodo.divisorPlusVacacional != null && (
                        <li>
                          {/* Las vacaciones (el dueño, 2/12/2026): el divisor del día es el mismo
                              de los feriados, y las horas extras del mes van como promedio. */}
                          Vacaciones: el plus es lo fijo del mes dividido {num(metodo.divisorPlusVacacional)} por día (el día dividido {num(metodo.divisorDiasMensuales)}
                          {metodo.divisorDiasLoDeclaraElConvenio ? ", que declara el convenio," : ", art. 155 LCT,"} menos el dividido {num(DIVISORES.diaYaPagoEnElSueldo)} que ya está en el sueldo).
                          {metodo.horasExtrasEnVacaciones > 0 && " Las horas extras de este mes se toman como el promedio de los últimos meses."}
                        </li>
                      )}
                      {/* El recibo del aguinaldo solo (15/12/2026) no lleva la solidaria fija, el FFEP
                          ni el seguro de vida. Sobre qué sueldo y por cuántos días se calculó el
                          aguinaldo ya lo dice su renglón. */}
                      {metodo.soloSac && <li>Las sumas fijas del mes van con el sueldo.</li>}
                      {/* Sólo si el mes tiene esas sumas: el aguinaldo de un no remunerativo
                          cargado (16/12/2026) no es una suma de la escala, y su renglón ya lo dice. */}
                      {(metodo.baseSacNoRemunerativo > 0 || metodo.noRemunerativoConIncidencia > metodo.sacNoRemunerativo) && (
                        <li>
                          Las sumas no remunerativas de la escala {metodo.noRemunerativoGeneraAdicionales ? "generan" : "no generan"} antigüedad,
                          presentismo y adicionales, y pagan obra social, sindicales y contribuciones.
                          {/* Lo que esas sumas pagan además, donde el convenio lo declara (el dueño, 2/12/2026):
                              sus horas extras, su aguinaldo y sus vacaciones. Se nombra sólo lo que hay en este recibo. */}
                          {(() => {
                            // El aguinaldo de esas sumas puede no ser del convenio: donde no lo
                            // declara, va porque la persona lo dejó tildado (15/12/2026), y se dice.
                            const sacElegido = metodo.sacNoRemunerativo > 0 && !metodo.sacNoRemunerativoLoDeclaraElConvenio;
                            const tambien = [
                              metodo.horasExtrasNoRemunerativas > 0 && `las horas extras (su hora vale ${money(metodo.valorHoraNoRemunerativo)})`,
                              metodo.sacNoRemunerativo > 0 && !sacElegido && `el aguinaldo (${money(metodo.sacNoRemunerativo)})`,
                              metodo.plusVacacionalNoRemunerativo > 0 && `las vacaciones (${money(metodo.plusVacacionalNoRemunerativo)})`,
                            ].filter(Boolean);
                            const lista = tambien.length > 1 ? `${tambien.slice(0, -1).join(", ")} y ${tambien[tambien.length - 1]}` : tambien[0];
                            return (
                              (tambien.length ? ` En este convenio también cuentan para ${lista}: va aparte, como no remunerativo.` : "") +
                              (sacElegido ? ` Su aguinaldo (${money(metodo.sacNoRemunerativo)}) va porque lo tildaste.` : "")
                            ) || null;
                          })()}
                        </li>
                      )}
                      {metodo.noRemunerativoSinIncidencia > 0 && (
                        <li>
                          Sin incidencia ({conceptosSinIncidencia(lineas)}): no generan antigüedad ni adicionales, y no pagan aportes ni
                          contribuciones. Van derecho al neto.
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
                <details className={`${PARTE} px-4 py-2 text-[14px] text-tinta-suave print:hidden`}>
                  <summary className={`flex min-h-11 cursor-pointer items-center rounded-[10px] font-semibold text-tinta ${FOCO}`}>Qué quiere decir cada cosa</summary>
                  <dl className="mt-1 mb-2 space-y-1.5">
                    <div><dt className="inline font-semibold">Remunerativo:</dt> <dd className="inline">lo que paga aportes (jubilación, PAMI, obra social) y cuenta para el aguinaldo, las vacaciones y una indemnización.</dd></div>
                    <div><dt className="inline font-semibold">No remunerativo:</dt> <dd className="inline">sumas que el convenio paga aparte y no pagan jubilación ni PAMI. Las &quot;con incidencia&quot; sí pagan obra social y sindicales; las &quot;sin incidencia&quot; (comida, viáticos) no pagan nada y van derecho al neto.</dd></div>
                    <div><dt className="inline font-semibold">SAC:</dt> <dd className="inline">el aguinaldo. La mitad del mejor sueldo del semestre, en junio y en diciembre.</dd></div>
                    <div><dt className="inline font-semibold">Cuota sindical y aporte solidario:</dt> <dd className="inline">la cuota la pagan los afiliados al gremio; el solidario, por el convenio, quienes no están afiliados.</dd></div>
                    <div><dt className="inline font-semibold">Régimen de contribuciones:</dt> <dd className="inline">el porcentaje que paga el empleador según su tamaño y actividad. La mayoría está en el de MiPyME y resto de actividades.</dd></div>
                    <div><dt className="inline font-semibold">ART:</dt> <dd className="inline">el seguro de accidentes de trabajo. Cada empleador negocia su alícuota; acá va una típica de la actividad, y podés poner la tuya.</dd></div>
                  </dl>
                </details>

                <p className={`${ACLARACION} print:text-[9px]`}>
                  Simulación orientativa. No reemplaza el recibo oficial del empleador.
                </p>
                <div className="flex flex-wrap items-center gap-2 print:hidden">
                  <button type="button" onClick={copiarLink} className={`${ACCION} ${FOCO}`}>
                    Copiar link
                  </button>
                  <button type="button" onClick={() => window.print()} className={`${ACCION} ${FOCO}`}>
                    Imprimir o guardar en PDF
                  </button>
                  <button ref={reportBtnRef} type="button" onClick={() => setShowReport(true)} className={`${ACCION} ${FOCO}`}>
                    Reportar error / sugerencia
                  </button>
                </div>
                {copiado && <p role="status" className="rounded-[14px] bg-hoja px-3 py-2.5 text-[13px] text-tinta [overflow-wrap:anywhere] print:hidden">{copiado}</p>}
              </div>
            </div>

            {/* ¿Te sirvió? Va acá, después del recibo y no adentro: así queda
                afuera de lo que se apaga con "Cambiaste datos" y, con Tab, se
                llega después de "Reportar error / sugerencia", en el orden en
                que se ve. Sin insistir: ver lib/calificaciones.js (por qué no
                es un cartel, qué se guarda y para qué). Cada recibo se puede
                calificar: si calificó el que estaba, el que sigue lleva una
                tira nueva (`key`), y lo que contestó no se le pega. Si no la
                tocó, es la misma tira, con el contexto del recibo nuevo. Si ya
                calificó (en esta visita o antes), la tira nueva no lo invita:
                lo espera quieta acá abajo. Se esconde sólo con el aviso de
                "Cambiaste datos" a la vista, no mientras recalcula sola. */}
            <CalificarExperiencia
              key={tira}
              contexto={contextoDeCalificacion}
              desactualizado={avisoDeCambios}
              visita={visitaDeCalificacion}
              alCambiarVisita={setVisitaDeCalificacion}
              calificoEnLaVisita={calificoEnLaVisita}
              alCalificar={() => {
                calificadoEste.current = true;
                setCalificoEnLaVisita(true);
              }}
            />
            </div>
          ) : (
            <div className="rounded-tarjeta border-2 border-dashed border-borde-pildora p-10 text-center lg:sticky lg:top-[calc(var(--h-header)+1rem)]">
              <h2 className="text-[17px] font-semibold text-tinta-suave">Tu recibo va a aparecer acá</h2>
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
