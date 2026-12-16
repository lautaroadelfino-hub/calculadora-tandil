// components/Header.jsx
// La barra de arriba: la marca a la izquierda y, a la derecha, los links en
// píldoras y el interruptor del modo noche. La píldora de la página en la que
// se está va llena, en el color principal.
//
// QUÉ CAMBIÓ Y POR QUÉ (29/11/2026): el dueño pidió arriba un interruptor para
// el modo noche (components/InterruptorDeNoche.jsx). Va al final, después de
// los links.
// - En la barra pegada del celular hubo que hacerle lugar: mide 40 px y los
//   tres links se achican apenas (a 390 px de pantalla, la letra pasa de 15 a
//   14 px). Por debajo de 344 px no entra de ninguna manera y ahí la barra no
//   lo muestra: queda el de la portada. El nombre "LiquidAR" aparece desde
//   600 px (antes, desde 520; en el panel de administración, que no lleva
//   interruptor, sigue desde 520).
// - En la portada del celular va en el primer renglón, a la derecha de la
//   marca, y los links quedan en el segundo, como estaban. Desde 640 px va
//   todo en un renglón.
// - Los colores pasaron a nombrarse por su función (`tinta`, `principal`,
//   `papel`: app/globals.css), que es lo que cambia de noche. El isotipo es un
//   cuadrado del color principal con "AR" en menta; de noche queda en espejo
//   (cuadrado menta, "AR" en bosque).
// - El panel de administración no tiene modo noche, así que su barra no lleva
//   el interruptor.
//
// QUÉ CAMBIÓ Y POR QUÉ (28/11/2026): rediseño "Portada D", elegido por el
// dueño (docs/diseno.md). La barra tiene dos variantes:
// - "escenario", la de la portada: sin fondo, sin línea y sin sombra, y no se
//   pega. Va adentro del escenario verde, alineada con su contenido. La dibuja
//   components/Portada.jsx.
// - "barra", la del resto del sitio: blanca, pegada arriba, de 60 px
//   (--h-header) y con una línea abajo. La pone components/Marco.jsx.
// En las dos, el isotipo es un cuadrado bosque con "AR" en menta, hecho con
// texto (ya no es una imagen), y "LiquidAR" va todo en bosque.
// Con hasta 3 links, van en fila también en el celular: ya no hay menú que
// abrir. En la barra pegada del celular no entran la marca entera y los tres
// links en una fila de 60 px, así que ahí queda sólo el isotipo (que sigue
// llevando al inicio) y los links se achican un poco. Si algún día hay 4 o
// más, debajo de 768 px vuelve el menú desplegable, con esta misma piel.
//
// QUÉ CAMBIÓ Y POR QUÉ (10/10/2026): la barra anterior medía 96 px, llevaba un
// degradé verde-azul que no aparecía en ningún otro lado del sitio y no
// marcaba la página activa. Además el layout le reservaba la altura con un
// relleno aunque la barra, por ser sticky, ya ocupaba su lugar: quedaba una
// banda vacía de 137 a 177 px entre la barra y el título (C11 de la auditoría
// del 23/9/2026).
"use client";
import { useEffect, useState } from "react";
import Link from "@/components/Link";
import { usePathname } from "next/navigation";
import InterruptorDeNoche from "./InterruptorDeNoche";
import { LINKS_NAVEGACION } from "@/lib/herramientas";
import { sinModoNoche } from "@/lib/tema";

/** Hasta cuántos links van en fila también en el celular. Con más, menú desplegable. */
export const LINKS_EN_FILA = 3;

/** "/acuerdos/camioneros" cuenta como estar en "/acuerdos"; "/" sólo es "/". */
function esActivo(href, pathname) {
  if (href === "/") return pathname === "/" || pathname.startsWith("/calcular");
  return pathname === href || pathname.startsWith(href + "/");
}

// Las cadenas de clases van enteras: Tailwind las encuentra leyendo el texto.
const FOCO = "focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-principal";

const PILDORA_ACTIVA = "bg-principal text-sobre-principal";
const PILDORA_OTRA = "text-tinta hover:bg-tinta/10";

// La píldora de un link. En el escenario lleva las medidas de la maqueta; por
// debajo de 375 px de pantalla se achica en vez de pasar a otro renglón.
const PILDORA_DEL_ESCENARIO =
  "flex h-11 items-center whitespace-nowrap rounded-full px-[clamp(8px,3.2vw,12px)] text-[clamp(13px,4vw,15px)] font-semibold transition-[background-color] duration-[180ms] motion-reduce:transition-none min-[924px]:px-[clamp(12px,1.3vw,18px)]";
// En la barra pegada, las tres tienen que entrar al lado del isotipo desde
// 320 px de pantalla, y desde 344 px, además, al lado del interruptor: a
// partir de ahí el relleno y la letra crecen con la pantalla hasta sus 12 y
// 15 px (medido a 344, 360, 375, 390, 412 y 430 px: sobran unos 4 px).
const PILDORA_DE_LA_BARRA =
  "flex h-11 items-center whitespace-nowrap rounded-full px-[clamp(6px,2.4vw,12px)] text-[clamp(12.5px,4vw,15px)] font-semibold transition-[background-color] duration-[180ms] motion-reduce:transition-none min-[344px]:px-[clamp(5px,calc(8vw-22.5px),12px)] min-[344px]:text-[clamp(12.5px,3.6vw,15px)] min-[924px]:px-[clamp(12px,1.3vw,18px)]";
// La misma barra sin interruptor (el panel de administración): como antes.
const PILDORA_DE_LA_BARRA_SIN_INTERRUPTOR =
  "flex h-11 items-center whitespace-nowrap rounded-full px-[clamp(6px,2.4vw,12px)] text-[clamp(12.5px,4vw,15px)] font-semibold transition-[background-color] duration-[180ms] motion-reduce:transition-none min-[924px]:px-[clamp(12px,1.3vw,18px)]";

const BOTON_DEL_MENU =
  "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-[1.5px] border-borde-pildora bg-papel text-tinta hover:border-borde-hover hover:bg-hoja-hover md:hidden";
const RENGLON_DEL_MENU = "flex h-11 items-center whitespace-nowrap rounded-full px-4 text-[15px] font-semibold";

const NOMBRE = "whitespace-nowrap text-[23px] font-extrabold tracking-[-0.02em]";
const NOMBRE_DESDE_600 = "hidden whitespace-nowrap text-[23px] font-extrabold tracking-[-0.02em] min-[600px]:inline";
// Sin interruptor (el panel de administración) el nombre entra desde 520 px,
// como antes del modo noche (revisión del 29/11/2026).
const NOMBRE_DESDE_520 = "hidden whitespace-nowrap text-[23px] font-extrabold tracking-[-0.02em] min-[520px]:inline";

// Dónde va cada cosa, según la variante y si los links van en fila o en menú.
// - Escenario con los links en fila: en el celular la marca y el interruptor
//   van en el primer renglón y los links en el segundo; desde 640 px, todo en
//   un renglón (marca, links, interruptor). El orden en el HTML es siempre el
//   de la compu, que es el que recorre el Tab.
//   Con menos no entran: marca, links e interruptor piden 530 px, y a 600 px
//   de pantalla con barra de scroll quedan 528.
const FILA_DEL_ESCENARIO = "order-3 flex basis-full flex-wrap items-center gap-1 sm:order-2 sm:ml-auto sm:basis-auto";
const INTERRUPTOR_DEL_ESCENARIO = "order-2 ml-auto sm:order-3 sm:-ml-3";
// - Escenario con menú: marca, (links desde 768 px), interruptor y botón del menú.
const FILA_DEL_ESCENARIO_CON_MENU = "hidden items-center gap-1 md:ml-auto md:flex";
const INTERRUPTOR_DEL_ESCENARIO_CON_MENU = "ml-auto md:-ml-3";
// - Barra: los links, el interruptor y el botón del menú van juntos a la derecha.
const DERECHA_DE_LA_BARRA = "flex min-w-0 items-center gap-1.5 min-[520px]:gap-3";
const FILA_DE_LA_BARRA = "flex min-w-0 items-center gap-0.5 min-[520px]:gap-1";
const FILA_DE_LA_BARRA_CON_MENU = "hidden items-center gap-1 md:flex";
// Con los tres links en fila, por debajo de 344 px el interruptor no entra
// (`max-[344px]` es "menos de 344": el complemento exacto del `min-[344px]`
// de las píldoras).
const INTERRUPTOR_DE_LA_BARRA = "max-[344px]:hidden";

/**
 * @param variante  "barra" (la de todo el sitio) o "escenario" (la de la portada).
 * @param links     Los links de la navegación; por defecto, los del sitio.
 */
export default function Header({ variante = "barra", links = LINKS_NAVEGACION }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname() || "/";
  const enEscenario = variante === "escenario";
  // Con 4 links o más, en el celular van en un menú que se despliega.
  const conMenu = links.length > LINKS_EN_FILA;
  // El panel de administración se ve siempre de día: no lleva interruptor.
  const conInterruptor = !sinModoNoche(pathname);

  // El menú del celular se despliega adentro de la barra, que va pegada
  // arriba: abierto, seguía tapando la página mientras se la desplazaba (con el
  // teléfono acostado, más de la mitad de la pantalla), y sólo se cerraba con
  // su botón o eligiendo un link (revisión del 27/11/2026).
  useEffect(() => {
    if (!open) return;
    const cerrar = () => setOpen(false);
    const conEscape = (e) => {
      if (e.key === "Escape") cerrar();
    };
    window.addEventListener("keydown", conEscape);
    window.addEventListener("scroll", cerrar, { passive: true, once: true });
    return () => {
      window.removeEventListener("keydown", conEscape);
      window.removeEventListener("scroll", cerrar);
    };
  }, [open]);

  // En la barra pegada, con los links en fila, la marca es sólo el isotipo: el
  // nombre vuelve cuando hay lugar (desde 600 px de pantalla; en el panel de
  // administración, que no lleva interruptor, desde 520).
  const nombreSiempre = enEscenario || conMenu;
  const claseDelNombre = nombreSiempre ? NOMBRE : conInterruptor ? NOMBRE_DESDE_600 : NOMBRE_DESDE_520;
  const marca = (
    <Link
      href="/"
      aria-label="LiquidAR, inicio"
      className={`flex min-h-12 shrink-0 items-center gap-2.5 rounded-[10px] text-tinta ${FOCO}`}
    >
      <span
        aria-hidden="true"
        className="flex h-[34px] w-[34px] items-center justify-center rounded-[10px] bg-principal text-[15px] font-extrabold tracking-[.02em] text-menta noche:text-bosque"
      >
        AR
      </span>
      <span className={claseDelNombre}>LiquidAR</span>
    </Link>
  );

  const botonDelMenu = conMenu ? (
    <button
      type="button"
      onClick={() => setOpen(!open)}
      aria-expanded={open}
      aria-controls="mobile-menu"
      className={enEscenario ? `${BOTON_DEL_MENU} -ml-3 ${FOCO}` : `${BOTON_DEL_MENU} ${FOCO}`}
    >
      <span className="sr-only">{open ? "Cerrar menú" : "Abrir menú"}</span>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        {open ? (
          <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        ) : (
          <path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        )}
      </svg>
    </button>
  ) : null;

  // Los links salen de lib/herramientas.js. Antes estaban escritos dos veces,
  // una acá y otra en el panel móvil, y había que acordarse de tocar las dos.
  const pildora = enEscenario
    ? PILDORA_DEL_ESCENARIO
    : conInterruptor && !conMenu
    ? PILDORA_DE_LA_BARRA
    : PILDORA_DE_LA_BARRA_SIN_INTERRUPTOR;
  const claseDeLaFila = enEscenario
    ? conMenu
      ? FILA_DEL_ESCENARIO_CON_MENU
      : FILA_DEL_ESCENARIO
    : conMenu
    ? FILA_DE_LA_BARRA_CON_MENU
    : FILA_DE_LA_BARRA;
  const fila = (
    <nav aria-label="Principal" className={claseDeLaFila}>
      {links.map((l) => {
        const activo = esActivo(l.href, pathname);
        return (
          <Link
            key={l.href}
            href={l.href}
            aria-current={activo ? "page" : undefined}
            className={`${pildora} ${activo ? PILDORA_ACTIVA : PILDORA_OTRA} ${FOCO}`}
          >
            {l.texto}
          </Link>
        );
      })}
    </nav>
  );

  const claseDelInterruptor = enEscenario
    ? conMenu
      ? INTERRUPTOR_DEL_ESCENARIO_CON_MENU
      : INTERRUPTOR_DEL_ESCENARIO
    : conMenu
    ? ""
    : INTERRUPTOR_DE_LA_BARRA;
  const interruptor = conInterruptor ? <InterruptorDeNoche className={claseDelInterruptor} /> : null;

  // Plegado queda inerte: con max-height 0 los links seguían recibiendo el
  // foco y el Tab "desaparecía" dos veces.
  const menu = conMenu ? (
    <div
      id="mobile-menu"
      inert={!open}
      aria-hidden={!open}
      className={`basis-full overflow-hidden transition-[max-height] duration-300 motion-reduce:transition-none md:hidden ${open ? "max-h-96" : "max-h-0"}`}
    >
      <nav aria-label="Principal" className="flex flex-col gap-1 pb-3">
        {links.map((l) => {
          const activo = esActivo(l.href, pathname);
          return (
            <Link
              key={l.href}
              href={l.href}
              onClick={() => setOpen(false)}
              aria-current={activo ? "page" : undefined}
              className={`${RENGLON_DEL_MENU} ${activo ? PILDORA_ACTIVA : PILDORA_OTRA} ${FOCO}`}
            >
              {l.texto}
            </Link>
          );
        })}
      </nav>
    </div>
  ) : null;

  if (enEscenario) {
    // Va en la primera fila de la grilla de la portada, sobre el escenario, y
    // con el mismo ancho que su contenido (1232 px).
    return (
      <header
        data-variante="escenario"
        className="relative col-start-1 row-start-1 mx-auto flex w-full max-w-[1232px] flex-wrap items-center justify-between gap-x-6 gap-y-2 px-[clamp(18px,3.4vw,40px)] pt-[18px] print:hidden"
      >
        {marca}
        {fila}
        {interruptor}
        {botonDelMenu}
        {menu}
      </header>
    );
  }

  return (
    <header
      data-variante="barra"
      // El fondo es el de la página y no el de las tarjetas: a la derecha de
      // la barra queda la franja de la barra de scroll, que es de la página,
      // y de noche se notaba el corte.
      className="sticky top-0 z-20 border-b border-linea bg-fondo shadow-[0_1px_2px_rgba(11,61,46,0.04)] print:hidden"
    >
      {/* El mismo tope que el contenido (1600 px), para que la marca y el menú queden alineados con él. */}
      <div className="mx-auto max-w-[1600px] px-4 sm:px-6 lg:px-8">
        <div className="flex h-[var(--h-header)] items-center justify-between gap-2 min-[520px]:gap-6">
          {marca}
          <div className={DERECHA_DE_LA_BARRA}>
            {fila}
            {interruptor}
            {botonDelMenu}
          </div>
        </div>
        {menu}
      </div>
    </header>
  );
}
