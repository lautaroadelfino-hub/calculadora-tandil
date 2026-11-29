// components/Header.jsx
// La barra de arriba: la marca a la izquierda y los links a la derecha, en
// píldoras. La de la página en la que se está va llena, en verde bosque.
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
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LINKS_NAVEGACION } from "@/lib/herramientas";

/** Hasta cuántos links van en fila también en el celular. Con más, menú desplegable. */
export const LINKS_EN_FILA = 3;

/** "/acuerdos/camioneros" cuenta como estar en "/acuerdos"; "/" sólo es "/". */
function esActivo(href, pathname) {
  if (href === "/") return pathname === "/" || pathname.startsWith("/calcular");
  return pathname === href || pathname.startsWith(href + "/");
}

// Las cadenas de clases van enteras: Tailwind las encuentra leyendo el texto.
const FOCO = "focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-bosque";

const PILDORA_ACTIVA = "bg-bosque text-white";
const PILDORA_OTRA = "text-bosque hover:bg-bosque/10";

// La píldora de un link. En el escenario lleva las medidas de la maqueta; por
// debajo de 375 px de pantalla se achica en vez de pasar a otro renglón.
const PILDORA_DEL_ESCENARIO =
  "flex h-11 items-center whitespace-nowrap rounded-full px-[clamp(8px,3.2vw,12px)] text-[clamp(13px,4vw,15px)] font-semibold transition-[background-color] duration-[180ms] motion-reduce:transition-none min-[924px]:px-[clamp(12px,1.3vw,18px)]";
// En la barra pegada, las tres tienen que entrar al lado del isotipo desde
// 320 px de pantalla.
const PILDORA_DE_LA_BARRA =
  "flex h-11 items-center whitespace-nowrap rounded-full px-[clamp(6px,2.4vw,12px)] text-[clamp(12.5px,4vw,15px)] font-semibold transition-[background-color] duration-[180ms] motion-reduce:transition-none min-[924px]:px-[clamp(12px,1.3vw,18px)]";

const BOTON_DEL_MENU =
  "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-[1.5px] border-borde-pildora bg-white text-bosque hover:border-borde-hover hover:bg-hoja-hover md:hidden";
const RENGLON_DEL_MENU = "flex h-11 items-center whitespace-nowrap rounded-full px-4 text-[15px] font-semibold";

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

  // En la barra pegada del celular, con los links en fila, la marca es sólo el
  // isotipo: el nombre vuelve cuando hay lugar (desde 520 px de pantalla).
  const nombreSiempre = enEscenario || conMenu;
  const marca = (
    <Link
      href="/"
      aria-label="LiquidAR, inicio"
      className={`flex min-h-12 shrink-0 items-center gap-2.5 rounded-[10px] text-bosque ${FOCO}`}
    >
      <span
        aria-hidden="true"
        className="flex h-[34px] w-[34px] items-center justify-center rounded-[10px] bg-bosque text-[15px] font-extrabold tracking-[.02em] text-menta"
      >
        AR
      </span>
      <span
        className={
          nombreSiempre
            ? "whitespace-nowrap text-[23px] font-extrabold tracking-[-0.02em]"
            : "hidden whitespace-nowrap text-[23px] font-extrabold tracking-[-0.02em] min-[520px]:inline"
        }
      >
        LiquidAR
      </span>
    </Link>
  );

  const botonDelMenu = conMenu ? (
    <button
      type="button"
      onClick={() => setOpen(!open)}
      aria-expanded={open}
      aria-controls="mobile-menu"
      className={`${BOTON_DEL_MENU} ${FOCO}`}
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
  const pildora = enEscenario ? PILDORA_DEL_ESCENARIO : PILDORA_DE_LA_BARRA;
  const fila = (
    <nav
      aria-label="Principal"
      className={
        conMenu
          ? "hidden items-center gap-1 md:flex"
          : enEscenario
          ? "flex flex-wrap items-center gap-1"
          : "flex min-w-0 items-center gap-0.5 min-[520px]:gap-1"
      }
    >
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
        {botonDelMenu}
        {fila}
        {menu}
      </header>
    );
  }

  return (
    <header
      data-variante="barra"
      className="sticky top-0 z-20 border-b border-linea bg-white shadow-[0_1px_2px_rgba(11,61,46,0.04)] print:hidden"
    >
      {/* El mismo tope que el contenido (1600 px), para que la marca y el menú queden alineados con él. */}
      <div className="mx-auto max-w-[1600px] px-4 sm:px-6 lg:px-8">
        <div className="flex h-[var(--h-header)] items-center justify-between gap-2 min-[520px]:gap-6">
          {marca}
          {botonDelMenu}
          {fila}
        </div>
        {menu}
      </div>
    </header>
  );
}
