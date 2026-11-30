"use client";
// components/calculadora/calificacion/piezas.jsx
// Las piezas del botón "¿Te sirvió este cálculo?" (CalificarExperiencia.jsx):
// el cuadradito de LiquidAR, las estrellas, las opciones para tocar, la caja
// del comentario con su pregunta a medida, el pie con el avance, el plegado y
// los avisos. Lo que hacen (guardar, corregir, reintentar) viene de
// useCalificacion.js.
//
// LOS COLORES. El botón va en verde bosque, como el botón principal del sitio
// (docs/diseno.md), así que todo lo de adentro es claro sobre oscuro: el
// texto en blanco, lo secundario en borde-pildora, las estrellas en amber-400,
// la opción elegida invertida (blanca con letra bosque), "Seguir" y "Enviar"
// en menta con letra bosque, los bordes de las opciones y de la caja en
// borde-hover y los errores en rose-300. Todos pasan el contraste que piden el
// texto (4,5:1) y los controles (3:1) sobre bosque. El menta queda sólo para
// avanzar: con las opciones elegidas también en menta, competían con "Seguir".
// Hasta el 29/11/2026 era una tira en la tinta del recibo (slate-900) con los
// botones en emerald.
//
// LO ANCHO Y LO ANGOSTO. Cerrado, el botón mide lo que su contenido; abierto,
// hasta 26 rem. Lo que cambia entre el celular y la compu (la pregunta corta
// o la entera, el aire a los costados) va con consultas de contenedor (@md:
// desde 448 px de columna del recibo), no de pantalla: en una compu con la
// ventana angosta la columna también es angosta.

import { useEffect, useId, useState } from "react";
import { MOTIVOS, PERFILES, MAX_COMENTARIO } from "@/lib/calificaciones";

export const PREGUNTA = "¿Te sirvió este cálculo?";
/** La pregunta como entra en el botón angosto, al lado de las estrellas. El lector de pantalla dice la entera. */
export const PREGUNTA_CORTA = "¿Te sirvió?";
export const NOMBRES = ["", "Muy mal", "Mal", "Más o menos", "Bien", "Muy bien"];
const VALORES = [1, 2, 3, 4, 5];
const RUTA_ESTRELLA = "M12 2.8l2.84 5.76 6.36.92-4.6 4.48 1.09 6.33L12 17.3l-5.69 2.99 1.09-6.33-4.6-4.48 6.36-.92z";
/** El foco sobre el verde bosque: un contorno menta de 3 px, separado del control. */
export const FOCO = "focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-menta";

/**
 * El cuadradito de LiquidAR, el de la barra con los colores al revés (menta
 * con "AR" en bosque), porque va sobre el verde bosque del botón. Lo que sube
 * desde abajo se cierra por reflejo si parece un chat o un aviso de cookies;
 * con la marca se lee como parte del sitio. Con `hecho` (el agradecimiento),
 * el "AR" se cambia por un tilde que se dibuja, o que ya aparece dibujado si
 * la persona pidió menos movimiento.
 */
export function Marca({ hecho = false, className = "" }) {
  return (
    <span aria-hidden="true" className={`grid h-6 w-6 shrink-0 place-items-center ${className}`}>
      <span className="grid h-[21px] w-[21px] place-items-center rounded-[6px] bg-menta text-bosque">
        {hecho ? (
          <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
            <path
              d="M6 12.5l4 4L18 8"
              pathLength="1"
              className="[stroke-dasharray:1] [stroke-dashoffset:1] motion-safe:animate-[calificacion-trazo_.45s_.1s_ease-out_forwards] motion-reduce:[stroke-dashoffset:0]"
            />
          </svg>
        ) : (
          <span className="text-[9.5px] font-extrabold leading-none tracking-wide">AR</span>
        )}
      </span>
    </span>
  );
}

/**
 * Las cinco estrellas como radios, en la misma fila que la pregunta. Cada una
 * tiene 36 x 44 px para tocar aunque el dibujo mida 24: se eligen con el
 * teclado y el lector de pantalla dice "3 de 5 estrellas (Más o menos)". En
 * una columna muy angosta (un teléfono de 320 px) se angostan a 32. Con el
 * mouse se iluminan hasta el puntero y avisan cuál es (`alPrevisualizar`):
 * el botón lo dice en el lugar de la pregunta, donde hay lugar. En el
 * celular no: la vista previa quedaba pegada.
 * Con `invitar`, al entrar el botón las estrellas se encienden una vez, de a
 * una (app/globals.css, calificacion-destello): es lo único que se mueve solo,
 * y dice "tocá una". La animación no deja nada aplicado al terminar: si
 * quedara, taparía la vista previa del mouse.
 * `onRepetir(n)` avisa el toque en la estrella que ya estaba elegida: un radio
 * marcado no avisa cambios, y después de "Volver" ese toque no hacía nada.
 */
export function Estrellas({ valor, onElegir, onRepetir, etiquetadaPor, invitar = false, alPrevisualizar }) {
  const [previa, setPrevia] = useState(0);
  const grupo = useId();
  const mostradas = previa || valor;
  const previsualizar = (n) => {
    setPrevia(n);
    alPrevisualizar?.(n);
  };
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      <div role="radiogroup" aria-labelledby={etiquetadaPor} className="-mr-1.5 flex items-center" onPointerLeave={() => previsualizar(0)}>
        {VALORES.map((n) => (
          <label
            key={n}
            onPointerEnter={(e) => {
              if (e.pointerType === "mouse") previsualizar(n);
            }}
            className="grid h-11 w-9 cursor-pointer place-items-center rounded-full has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-menta @max-[19.5rem]:w-8"
          >
            <input
              type="radio"
              name={grupo}
              value={n}
              checked={valor === n}
              onChange={() => onElegir(n)}
              onClick={() => {
                if (valor === n) onRepetir?.(n);
              }}
              className="sr-only"
            />
            <svg
              viewBox="0 0 24 24"
              aria-hidden="true"
              strokeWidth="1.5"
              style={invitar ? { animationDelay: `${350 + n * 90}ms` } : undefined}
              className={`h-6 w-6 stroke-amber-400 transition-[fill] duration-150 ${n <= mostradas ? "fill-amber-400" : "fill-transparent"} ${
                invitar ? "motion-safe:animate-[calificacion-destello_.6s_ease-out]" : ""
              }`}
            >
              <path strokeLinejoin="round" d={RUTA_ESTRELLA} />
            </svg>
            <span className="sr-only">{`${n} de 5 estrellas (${NOMBRES[n]})`}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

function Opcion({ activa, onClick, children }) {
  return (
    <button
      type="button"
      aria-pressed={activa}
      onClick={onClick}
      className={`min-h-9 rounded-[14px] border-[1.5px] px-3 py-1.5 text-left text-[13px] font-semibold leading-[1.2] transition-colors ${FOCO} ${
        activa ? "border-white bg-white text-bosque" : "border-borde-hover text-white hover:border-menta hover:bg-bosque-hover"
      }`}
    >
      {children}
    </button>
  );
}

/**
 * Cómo se acomodan las opciones: en dos columnas parejas, que ocupan menos
 * alto que una fila por opción y dejan blancos grandes para el dedo. Siempre
 * en dos columnas: abierto, el botón no pasa de 26 rem (cuando era una tira
 * del ancho del recibo, en la compu iban en una fila).
 */
const GRILLA_DE_OPCIONES = "grid grid-cols-2 gap-1.5";

/** Qué falló (con 3 estrellas o menos): se pueden marcar varias. El grupo se llama como la pregunta del paso. */
export function OpcionesDeMotivo({ cal, etiquetadaPor }) {
  return (
    <div role="group" aria-labelledby={etiquetadaPor} className={GRILLA_DE_OPCIONES}>
      {MOTIVOS.map((m) => (
        <Opcion key={m.id} activa={cal.motivos.includes(m.id)} onClick={() => cal.alternarMotivo(m.id)}>
          {m.texto}
        </Opcion>
      ))}
    </div>
  );
}

/**
 * Para qué la usó: una sola. `alTocar(elegida)` avisa si la eligió (true) o
 * la sacó tocándola de nuevo (false), para que el botón decida si avanza.
 */
export function OpcionesDePerfil({ cal, etiquetadaPor, alTocar }) {
  return (
    <div role="group" aria-labelledby={etiquetadaPor} className={GRILLA_DE_OPCIONES}>
      {PERFILES.map((p) => (
        <Opcion
          key={p.id}
          activa={cal.perfil === p.id}
          onClick={() => {
            const elegida = cal.perfil !== p.id;
            cal.elegirPerfil(p.id);
            alTocar?.(elegida);
          }}
        >
          {p.texto}
        </Opcion>
      ))}
    </div>
  );
}

/** La pregunta del comentario según cada motivo, cuando marcó uno solo. */
export const PREGUNTA_POR_MOTIVO = {
  numero_no_cierra: { titulo: "¿Qué concepto no te cierra?", ejemplo: "Por ejemplo: el presentismo, la antigüedad, Ganancias…" },
  falta_categoria_o_concepto: { titulo: "¿Qué te faltó?", ejemplo: "La categoría o el concepto que buscabas…" },
  dificil_de_usar: { titulo: "¿En qué parte te trabaste?", ejemplo: "Por ejemplo: dónde van las horas extras…" },
  datos_viejos: { titulo: "¿Qué dato está viejo?", ejemplo: "Por ejemplo: falta el acuerdo de este mes…" },
  otro: { titulo: "¿Qué pasó?", ejemplo: "Contanos con tus palabras…" },
};

/**
 * La pregunta del último paso, armada con lo que contestó: una pregunta
 * concreta se contesta más y mejor que "Comentario", y pide conceptos, no
 * importes. Devuelve { titulo, ejemplo } (el ejemplo va adentro de la caja).
 */
export function preguntaDelComentario({ estrellas, motivos = [] }) {
  if (estrellas >= 5) return { titulo: "¿Algo que le agregarías?", ejemplo: "Un convenio, un concepto, una función…" };
  if (estrellas === 4) return { titulo: "¿Qué le faltó para las 5 estrellas?", ejemplo: "Una idea, algo que no encontraste…" };
  if (motivos.length === 1 && PREGUNTA_POR_MOTIVO[motivos[0]]) return PREGUNTA_POR_MOTIVO[motivos[0]];
  return { titulo: "¿Qué esperabas y qué pasó?", ejemplo: "Contanos con tus palabras…" };
}

/**
 * La caja del comentario. Va a 16 px porque Safari del iPhone (y del iPad)
 * hace zoom en los campos más chicos y desarma el botón. Arranca en dos
 * renglones y crece con lo escrito; donde `field-sizing` no existe, queda en
 * dos renglones con scroll. No toma el foco sola: eso lo decide el botón.
 * `eventos` (onFocus, onBlur, onPointerDown, onKeyDown) le dicen al botón
 * si la persona está escribiendo.
 */
export function CampoComentario({ cal, etiquetadaPor, ejemplo, cajaRef, ...eventos }) {
  const nota = useId();
  return (
    <div className="space-y-1.5">
      <textarea
        {...eventos}
        ref={cajaRef}
        value={cal.comentario}
        onChange={(e) => cal.setComentario(e.target.value)}
        maxLength={MAX_COMENTARIO}
        rows={2}
        placeholder={ejemplo}
        aria-labelledby={etiquetadaPor}
        aria-describedby={nota}
        className={`block max-h-36 min-h-[3.75rem] w-full resize-none rounded-[14px] border-[1.5px] border-borde-hover bg-bosque-hover px-3 py-2 text-[16px] leading-snug text-white field-sizing-content placeholder:text-borde-hover focus:border-menta ${FOCO}`}
      />
      <p id={nota} className="text-[11px] leading-4 text-borde-pildora">
        Es opcional. No escribas datos personales (nombre, CUIL, empresa).
      </p>
    </div>
  );
}

/**
 * Los puntitos de avance, desde la segunda pregunta. La estrella cuenta como
 * hecha: arrancar con un paso ya hecho sube la terminación. Para el lector de
 * pantalla no están: cada título dice "Pregunta N de M.".
 */
export function Avance({ total, actual }) {
  return (
    <span aria-hidden="true" className="flex items-center gap-1">
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          data-punto={i < actual ? "hecho" : i === actual ? "actual" : "falta"}
          className={`h-1.5 rounded-full transition-[width,background-color] duration-300 motion-reduce:transition-none ${
            i === actual ? "w-4 bg-menta" : i < actual ? "w-1.5 bg-borde-hover" : "w-1.5 bg-musgo"
          }`}
        />
      ))}
    </span>
  );
}

/**
 * El pie de cada paso: "Volver" a la izquierda, el avance al centro y el botón
 * menta a la derecha, siempre en el mismo lugar de la pantalla (el botón crece
 * hacia arriba, así que el pie no se mueve de una pregunta a otra). Con
 * `bloqueado` no toma toques: justo después de cambiar de pregunta, un doble
 * toque en "Seguir" salteaba la siguiente.
 */
export function Pie({ izquierda = null, centro = null, derecha = null, bloqueado = false }) {
  return (
    <div data-pie="" className={`grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2 pt-2 ${bloqueado ? "pointer-events-none" : ""}`}>
      <div className="justify-self-start">{izquierda}</div>
      <div>{centro}</div>
      <div className="justify-self-end">{derecha}</div>
    </div>
  );
}

const BOTON_VERDE = `min-h-10 rounded-full bg-menta px-5 text-[14px] font-bold text-bosque transition-colors hover:bg-menta-luz ${FOCO}`;

/** "Seguir": siempre activo. Sin contestar, saltea la pregunta. */
export function BotonSeguir({ onClick }) {
  return (
    <button type="button" onClick={onClick} className={BOTON_VERDE}>
      Seguir
    </button>
  );
}

/**
 * "Enviar": siempre activo, con o sin comentario (todo es opcional). Mientras
 * manda dice "Enviando…" con aria-disabled y no disabled: un botón apagado
 * suelta el foco, justo antes de un posible error.
 */
export function BotonEnviar({ cal }) {
  return (
    <button type="submit" aria-disabled={cal.enviando || undefined} className={`${BOTON_VERDE} aria-disabled:cursor-wait aria-disabled:opacity-70`}>
      {cal.enviando ? "Enviando…" : "Enviar"}
    </button>
  );
}

export function BotonVolver({ onClick }) {
  return (
    <button type="button" onClick={onClick} className={`-ml-2 min-h-10 rounded-full px-3 text-[13px] font-semibold text-borde-pildora hover:text-white ${FOCO}`}>
      Volver
    </button>
  );
}

/**
 * Se pliega con `plegado` (al enviar), con una transición de alto (grid 1fr →
 * 0fr) que no necesita medir nada. Sin transición si la persona pidió menos
 * movimiento. Arranca abierto: al reabrir la línea achicada, abrirse con la
 * transición mostraba un instante la barra de scroll de adentro (en Windows),
 * las opciones se acomodaban en una fila más y la última quedaba escondida.
 * `interior` son las clases de la caja de adentro, que recorta lo que sale.
 */
export function Plegable({ plegado = false, className = "", interior = "", children }) {
  return (
    <div
      className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none ${
        plegado ? "grid-rows-[0fr] opacity-0" : "grid-rows-[1fr] opacity-100"
      } ${className}`}
    >
      <div className={`min-h-0 overflow-hidden ${interior}`}>{children}</div>
    </div>
  );
}

/**
 * Aparece con un fundido corto, desde `desde` (un corrimiento de Tailwind).
 * Tailwind 4 corre las cosas con la propiedad `translate`, no con
 * `transform`: por eso la transición es de `translate` (con `transform` el
 * corrimiento no se animaba).
 */
export function AparecerSuave({ desde = "-translate-y-1", className = "", children, ...resto }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <div
      {...resto}
      className={`transition-[opacity,translate] duration-300 ease-out motion-reduce:transition-none ${
        visible ? "translate-x-0 translate-y-0 opacity-100" : `${desde} opacity-0`
      } ${className}`}
    >
      {children}
    </div>
  );
}

/** "Borrar mi comentario" (la Ley 25.326 le da derecho a sacarlo), si mandó uno. */
export function BorrarComentario({ cal }) {
  if (cal.comentarioBorrado) return <p className="text-[12px] text-borde-pildora">Borramos tu comentario.</p>;
  if (!cal.comentarioEnviado) return null;
  return (
    <button type="button" onClick={cal.borrarComentario} className={`rounded text-[12px] text-menta underline underline-offset-2 hover:text-white ${FOCO}`}>
      Borrar mi comentario
    </button>
  );
}

/**
 * Lo que no se pudo guardar, arriba del pie. "Reintentar" no va en el paso
 * del comentario ("Enviar" reintenta) ni en el agradecimiento ("Borrar mi
 * comentario" sigue a la vista y reintenta). Con `alReintentar` la calificación
 * mueve el foco antes de que el botón desaparezca: si no, quedaba en el body.
 */
export function ErrorDeCalificacion({ cal, conReintentar = true, alReintentar }) {
  if (!cal.error) return null;
  return (
    <p role="alert" className="pt-2 text-[12px] text-rose-300">
      {cal.error}{" "}
      {conReintentar && cal.puedeReintentar && (
        <button type="button" onClick={alReintentar || cal.reintentar} className={`rounded font-semibold underline underline-offset-2 ${FOCO}`}>
          Reintentar
        </button>
      )}
    </p>
  );
}
