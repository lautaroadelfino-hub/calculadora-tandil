// QUÉ CAMBIÓ Y POR QUÉ (3/12/2026): la piel del rediseño (Fase 4,
// docs/diseno.md). Era lo último del sitio público con la de antes: grises de
// Tailwind, el foco azul, el fondo esmerilado y botones cuadrados. Ahora es una
// tarjeta del sitio, con los campos de la calculadora (48 px, letra de 16), los
// botones en píldora y la ✕ redonda del menú del celular; con los colores por
// función, de noche cambia sola. No cambian los textos ni lo que hace. De paso:
// el error va en rosa, como en el resto del sitio (era ámbar, el color de los
// avisos), y si no hay conexión ya no muestra el mensaje del navegador en
// inglés ("Failed to fetch").
//
// ADÓNDE VA (3/12/2026, más tarde): ya no a Formspree, que lo mandaba por
// mail. Se guarda en Firestore, como las calificaciones, y se lee en /admin, en
// Mensajes (lib/reportes.js). El dueño: "todo llega a /admin". No cambian los
// textos ni la forma; lo que se guarda es lo mismo que se mandaba.
"use client";
import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { urlSinDatosSensibles } from "@/lib/permalink";
import { entornoDe } from "@/lib/calificaciones";
import { MAX_DESCRIPCION, MAX_EMAIL, escrituraDeReporte, enviarReporte, nuevoIdDeReporte } from "@/lib/reportes";
import { FOCO, BOTON_PRINCIPAL, BOTON_SUAVE } from "@/components/piel";

/** Los campos, como los de la calculadora y el login. */
const CAMPO =
  "mt-1.5 block min-h-12 w-full rounded-[14px] border-[1.5px] border-borde-pildora bg-papel px-3.5 text-[16px] text-tinta transition-[border-color] duration-[180ms] placeholder:text-tinta-suave hover:border-borde-hover focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-principal motion-reduce:transition-none";
const ETIQUETA = "block text-[15px] font-medium text-tinta";
/** La ✕: el botón redondo de 44 px del menú del celular. */
const CERRAR =
  "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-[1.5px] border-borde-pildora bg-papel text-tinta transition-[background-color,border-color] duration-[180ms] hover:border-borde-hover hover:bg-hoja-hover motion-reduce:transition-none";
/** Lo que se dice después de "Enviar reporte". */
const GRACIAS = "¡Gracias! Recibimos tu reporte.";
const NO_SALIO = "Error al enviar. Probá nuevamente.";

// La página que viaja con el reporte, sin lo que la URL de una simulación dice
// de la persona: afiliación sindical, hijos con discapacidad, cónyuge e hijos
// (lib/permalink.js, PARAMS_SENSIBLES). Antes iba la URL entera junto al mail,
// y la lista de "Datos que se envían" no la mostraba (revisión del 26/11/2026).
const paginaParaElReporte = () => (typeof window !== "undefined" ? urlSinDatosSensibles(window.location.href) : "");

// Lo que se manda como contexto, con nombre legible. Sólo lo que tiene valor:
// antes la vista previa mostraba "{}" en la portada, que es jerga y encima
// contradecía el texto de arriba ("incluimos contexto técnico").
const NOMBRES_DEL_CONTEXTO = {
  titulo: "Pantalla",
  sector: "Sector",
  convenio: "Convenio",
  subRegimen: "Subrégimen",
  mes: "Período",
  categoria: "Categoría",
  regimen: "Régimen",
  aniosAntiguedad: "Antigüedad (años)",
  funcion: "Función",
  horas50: "Horas extras al 50%",
  horas100: "Horas extras al 100%",
  descuentosExtras: "Descuentos extra",
  noRemunerativo: "No remunerativo",
  r: "Resultado",
};
function contextoLegible(context) {
  const filas = [];
  for (const [clave, nombre] of Object.entries(NOMBRES_DEL_CONTEXTO)) {
    const valor = context?.[clave];
    if (valor === undefined || valor === null || valor === "") continue;
    filas.push([nombre, typeof valor === "object" ? JSON.stringify(valor) : String(valor)]);
  }
  return filas;
}

/**
 * "Datos que se envían", plegado. Dice "Ver" y "Ocultar" como los paneles de la
 * calculadora: sin el triángulo de antes, con el borde de los campos parecía un
 * campo más. Va sobre la hoja y sin borde. Se arma de nuevo cada vez que se
 * abre el cartel, así que arranca cerrado. En el celular cada dato va abajo de
 * su nombre: en dos columnas, la página quedaba en una tira de 11 renglones.
 */
function DatosQueSeEnvian({ filas }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <details onToggle={(e) => setAbierto(e.currentTarget.open)} className="rounded-[18px] bg-hoja text-[14px]">
      <summary className={`flex min-h-12 cursor-pointer select-none list-none items-center justify-between gap-2 rounded-[18px] px-4 [&::-webkit-details-marker]:hidden ${FOCO}`}>
        <span className="font-semibold text-tinta">Datos que se envían</span>
        <span className="font-semibold text-tinta-suave">{abierto ? "Ocultar" : "Ver"}</span>
      </summary>
      <dl className="grid gap-x-3 px-4 pb-3 text-[13px] sm:grid-cols-[auto_1fr] sm:gap-y-1.5">
        {filas.map(([k, v]) => (
          <React.Fragment key={k}>
            <dt className="mt-2 font-semibold text-tinta-suave first:mt-0 sm:mt-0">{k}</dt>
            <dd className="text-tinta [overflow-wrap:anywhere]">{v}</dd>
          </React.Fragment>
        ))}
      </dl>
    </details>
  );
}

export default function ReportModal({ open, onClose, triggerRef, context }) {
  const [email, setEmail] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [sending, setSending] = useState(false);
  const [msg, setMsg] = useState("");

  const backdropRef = useRef(null);
  const panelRef = useRef(null);
  const textareaRef = useRef(null);

  // Cerrar y devolver foco al botón que abrió el modal
  const handleClose = () => {
    onClose?.();
    setTimeout(() => triggerRef?.current?.focus?.(), 0);
  };

  // Cerrar con ESC y foco inicial en textarea
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === "Escape") handleClose();
    };
    window.addEventListener("keydown", onKey);
    // foco inicial
    setTimeout(() => textareaRef.current?.focus?.(), 0);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // Mientras está abierto, la página de atrás no se desplaza: al deslizar sobre
  // el modal se movía el recibo, y al cerrarlo la persona quedaba en otro lado.
  // Va en el html y no en el body: con overflow en el body, en el celular el
  // body volvería a ser el que hace scroll (app/globals.css, 27/11/2026).
  useEffect(() => {
    if (!open) return;
    const raiz = document.documentElement;
    const antes = raiz.style.overflowY;
    raiz.style.overflowY = "hidden";
    return () => {
      raiz.style.overflowY = antes;
    };
  }, [open]);

  // Focus trap dentro del modal (Tab y Shift+Tab)
  useEffect(() => {
    if (!open) return;
    const root = panelRef.current;
    if (!root) return;

    const selector =
      'a[href], button, textarea, input, select, [tabindex]:not([tabindex="-1"])';
    const getNodes = () => Array.from(root.querySelectorAll(selector)).filter((n) => !n.hasAttribute("disabled"));

    const onKeyDown = (e) => {
      if (e.key !== "Tab") return;
      const nodes = getNodes();
      if (nodes.length === 0) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];

      if (e.shiftKey) {
        if (document.activeElement === first) {
          e.preventDefault();
          last.focus();
        }
      } else {
        if (document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    root.addEventListener("keydown", onKeyDown);
    return () => root.removeEventListener("keydown", onKeyDown);
  }, [open]);

  // Click fuera del panel cierra
  const onBackdropClick = (e) => {
    if (e.target === backdropRef.current) handleClose();
  };

  // Se guarda en Firestore (lib/reportes.js); se lee en /admin, en Mensajes.
  const onSubmit = async (e) => {
    e.preventDefault();
    if (!descripcion.trim()) {
      setMsg("Contanos brevemente el problema.");
      textareaRef.current?.focus?.();
      return;
    }

    setSending(true);
    setMsg("");

    try {
      await enviarReporte(
        escrituraDeReporte({
          id: nuevoIdDeReporte(),
          descripcion,
          email,
          pagina: paginaParaElReporte(),
          contexto: contextoLegible(context).map(([k, v]) => `${k}: ${v}`).join("\n"),
          // Desde la PC o una preview va marcado de prueba, como las calificaciones.
          entorno: entornoDe(window.location.hostname),
        })
      );

      setMsg(GRACIAS);
      setDescripcion("");
      setEmail("");

      // Cerrar tras un respiro y devolver foco
      setTimeout(() => {
        handleClose();
      }, 700);
    } catch {
      // Lo que dicen el navegador sin conexión ("Failed to fetch") o Firestore
      // viene en inglés: a la persona se le dice siempre lo mismo, en castellano.
      setMsg(NO_SALIO);
    } finally {
      setSending(false);
    }
  };

  if (!open) return null;
  if (typeof document === "undefined") return null;

  const filas = contextoLegible(context);

  // Se dibuja en document.body, fuera de <main>: adentro quedaba atrapado en el
  // contexto de apilamiento de la página y la barra verde de arriba se le
  // ponía encima, tapando el título y la ✕ (lo vio la persona del celular).
  // El fondo hace scroll y el panel se centra con márgenes (my-auto): con
  // `items-center`, cuando el panel no entraba (el celular acostado, o uno chico
  // con "Datos que se envían" abierto) se cortaba por arriba y por abajo, y no
  // había forma de llegar a la ✕ ni a "Enviar" (revisión del 27/11/2026).
  // El velo es negro y sin esmerilar: el vidrio no va en el sitio
  // (docs/diseno.md), y el negro es el mismo de día y de noche.
  return createPortal(
    <div
      ref={backdropRef}
      onMouseDown={onBackdropClick}
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-title"
      aria-describedby="report-desc"
      data-flotante=""
      className="fixed inset-0 z-[60] flex justify-center overflow-y-auto overscroll-contain bg-black/50 p-4"
    >
      <div
        ref={panelRef}
        role="document"
        className="my-auto w-full max-w-lg rounded-tarjeta border border-linea bg-papel p-5 text-tinta shadow-tarjeta-arriba motion-safe:animate-subir sm:p-7"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            {/* Sin cortar antes de la barra: en un celular de 360 px quedaba "/ sugerencia" abajo. */}
            <h2 id="report-title" className="text-balance text-[22px] font-semibold leading-[1.15] tracking-[-0.02em] sm:text-[24px]">
              Reportar <span className="whitespace-nowrap">error /</span> sugerencia
            </h2>
            <p id="report-desc" className="mt-1.5 text-[15px] text-tinta-suave">
              Contanos qué no funcionó o qué te gustaría mejorar.
            </p>
          </div>
          <button type="button" onClick={handleClose} className={`${CERRAR} ${FOCO} -mr-1 -mt-1`} aria-label="Cerrar">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        <form onSubmit={onSubmit} className="mt-5 space-y-4">
          <label className="block">
            <span className={ETIQUETA}>Tu email (opcional)</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={CAMPO}
              placeholder="tu@email.com"
              autoComplete="email"
              maxLength={MAX_EMAIL}
            />
          </label>

          <label className="block">
            <span className={ETIQUETA}>Descripción</span>
            <textarea
              ref={textareaRef}
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              className={`${CAMPO} min-h-[120px] py-3`}
              placeholder="Ej: la antigüedad de Vendedor B con 5 años no coincide con mi recibo."
              required
              maxLength={MAX_DESCRIPCION}
            />
          </label>

          {/* Lo que viaja con el reporte, legible, incluida la página. */}
          {filas.length > 0 || paginaParaElReporte() ? (
            <DatosQueSeEnvian filas={[...filas, ["Página", paginaParaElReporte()]].filter(([, v]) => v)} />
          ) : null}

          {msg && (
            <p
              className={`rounded-[14px] px-3 py-2.5 text-[14px] font-medium ${
                msg === GRACIAS ? "bg-hoja text-tinta" : "border border-rose-300 bg-rose-50 text-rose-800"
              }`}
              role="status"
            >
              {msg}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button type="button" onClick={handleClose} className={`${BOTON_SUAVE} ${FOCO}`}>
              Cancelar
            </button>
            <button type="submit" disabled={sending} className={`${BOTON_PRINCIPAL} ${FOCO} disabled:opacity-60`}>
              {sending ? "Enviando…" : "Enviar reporte"}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
