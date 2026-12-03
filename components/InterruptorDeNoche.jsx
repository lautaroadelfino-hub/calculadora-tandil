// components/InterruptorDeNoche.jsx
// El interruptor del modo noche, que va en la barra de arriba.
//
// POR QUÉ EXISTE (29/11/2026): lo pidió el dueño ("un switch moderno para
// activar o desactivar el modo noche"). Es una pista en píldora con una perilla
// que se desliza: a la izquierda y con un sol, de día; a la derecha y con una
// luna, de noche. La perilla es del color principal y su dibujo va en el color
// de las letras del isotipo, así que de noche queda en espejo, igual que él.
//
// - Para un lector de pantalla es un interruptor (role="switch") que se llama
//   "Modo noche" y dice si está prendido. No lleva texto a la vista: el sol y
//   la luna son su rótulo, por eso acá sí hay un dibujo.
// - Cómo se ve no depende de React: la posición de la perilla y cuál dibujo
//   se muestra salen del atributo data-tema del <html> (las clases `noche:`),
//   que ya está puesto antes del primer pintado (lib/tema.js). Si dependiera
//   del estado, al cargar de noche la perilla arrancaría del lado del sol y
//   saltaría. React sólo mantiene `aria-checked`.
// - En el celular es más chico (40 x 24 px; desde 520 px, 52 x 28) para entrar
//   en la barra al lado de los tres links. La zona que se toca mide 44 px de
//   alto en los dos tamaños: la completa el `after`, que no se ve.
//   QUÉ CAMBIÓ Y POR QUÉ (3/12/2026): el `after` se mide desde adentro del
//   borde, no desde afuera. Con 10 y 8 px la zona medía 42 (medido en
//   liquidar.ar en el repaso final del rediseño); con 11,5 y 9,5 mide 44
//   aunque el borde se dibuje de 1,5 px, y 45 donde se dibuja de 1.
// - La elección queda guardada en el navegador (lib/tema.js).
// - Al tocarlo, la página entera pasa de un tema al otro con un fundido corto
//   (donde el navegador lo sabe hacer; con animaciones reducidas, de golpe).
"use client";
import { useSyncExternalStore } from "react";
import { alCambiarElTema, aplicarTema, conFundido, estaDeNoche, guardarTema } from "@/lib/tema";

// Las cadenas de clases van enteras: Tailwind las encuentra leyendo el texto.
const PISTA =
  "relative inline-flex h-6 w-10 shrink-0 cursor-pointer items-center rounded-full border-[1.5px] border-borde-pildora bg-hoja px-[1.5px] transition-[border-color] duration-[180ms] hover:border-borde-hover motion-reduce:transition-none after:absolute after:-inset-x-1 after:-inset-y-[11.5px] after:content-[''] min-[520px]:h-7 min-[520px]:w-[52px] min-[520px]:after:-inset-y-[9.5px]";
const FOCO = "focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-principal";
// La perilla recorre lo que le deja la pista: 16 px en el tamaño chico y 24 en el grande.
const PERILLA =
  "pointer-events-none flex h-[18px] w-[18px] items-center justify-center rounded-full bg-principal text-menta transition-[translate] duration-200 ease-suave motion-reduce:transition-none noche:translate-x-4 noche:text-bosque min-[520px]:h-[22px] min-[520px]:w-[22px] min-[520px]:noche:translate-x-6";
const DIBUJO = "h-3 w-3 min-[520px]:h-3.5 min-[520px]:w-3.5";

const deDiaEnElServidor = () => false;

export default function InterruptorDeNoche({ className = "" }) {
  // En el servidor (y mientras React se engancha) cuenta como apagado; después
  // lee el atributo del <html>, que es el que manda.
  const noche = useSyncExternalStore(alCambiarElTema, estaDeNoche, deDiaEnElServidor);

  const cambiar = () => {
    const tema = estaDeNoche() ? "dia" : "noche";
    guardarTema(tema);
    // Toda la página pasa de un tema al otro con un fundido corto.
    conFundido(() => aplicarTema(tema));
  };

  return (
    <button
      type="button"
      role="switch"
      aria-checked={noche}
      aria-label="Modo noche"
      title="Modo noche"
      onClick={cambiar}
      className={`${PISTA} ${FOCO} ${className}`}
    >
      <span aria-hidden="true" data-perilla="" className={PERILLA}>
        <svg viewBox="0 0 24 24" fill="none" className={`${DIBUJO} noche:hidden`} data-dibujo="sol">
          <circle cx="12" cy="12" r="4.6" fill="currentColor" />
          <path
            d="M12 2.4v2.8M12 18.8v2.8M2.4 12h2.8M18.8 12h2.8M5.2 5.2l2 2M16.8 16.8l2 2M5.2 18.8l2-2M16.8 7.2l2-2"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </svg>
        <svg viewBox="0 0 24 24" className={`${DIBUJO} hidden noche:block`} data-dibujo="luna">
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" fill="currentColor" />
        </svg>
      </span>
    </button>
  );
}
