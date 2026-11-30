// components/Marco.jsx
// Lo que rodea a cada página: la barra de arriba y el margen del contenido.
//
// POR QUÉ EXISTE (28/11/2026): en el rediseño "Portada D" la portada llega
// casi hasta el borde de la pantalla y lleva la barra ADENTRO del escenario
// verde, así que no puede usar el marco del resto del sitio (la barra pegada
// arriba y el contenido con su margen). El layout no sabe en qué página está;
// este componente sí, porque lee la ruta. Las URLs no cambian.
// - En "/": no agrega nada. components/Portada.jsx trae su propio escenario,
//   su barra y su <main id="contenido">.
// - En el resto: la barra pegada y el <main id="contenido"> con margen, como
//   estaba en app/layout.js.
// En los dos casos queda UN solo <main id="contenido">, que es adonde lleva
// "Saltar al contenido".
//
// QUÉ CAMBIÓ Y POR QUÉ (29/11/2026): también cuida el modo noche (lib/tema.js),
// porque es lo único que está en todas las páginas y sabe la ruta.
// - Al cambiar de página vuelve a aplicar lo elegido: el panel de
//   administración se ve siempre de día, así que al entrar ahí el modo noche
//   se apaga y al salir vuelve. Va antes del pintado (useLayoutEffect) para
//   que no se vea un cuadro con los colores equivocados.
// - Si la persona lo cambia en otra pestaña, ésta la sigue; y si vuelve con
//   "atrás" a una página que el navegador tenía guardada, se pone al día.
"use client";
import { useEffect, useLayoutEffect } from "react";
import { usePathname } from "next/navigation";
import Header from "./Header";
import { CLAVE_DEL_TEMA, aplicarTema, temaElegido } from "@/lib/tema";

export default function Marco({ children }) {
  const pathname = usePathname() || "/";

  useLayoutEffect(() => {
    aplicarTema(temaElegido(), pathname);
  }, [pathname]);

  useEffect(() => {
    // `key` es null cuando se borra todo lo guardado del sitio.
    const alCambiarEnOtraPestaña = (e) => {
      if (e.key === null || e.key === CLAVE_DEL_TEMA) aplicarTema(temaElegido());
    };
    // Al volver con "atrás" el navegador puede mostrar la página tal como la
    // dejó, sin cargarla de nuevo (y sin haberle avisado de lo que pasó en
    // otra pestaña): se pone al día con lo elegido.
    const alVolver = (e) => {
      if (e.persisted) aplicarTema(temaElegido());
    };
    window.addEventListener("storage", alCambiarEnOtraPestaña);
    window.addEventListener("pageshow", alVolver);
    return () => {
      window.removeEventListener("storage", alCambiarEnOtraPestaña);
      window.removeEventListener("pageshow", alVolver);
    };
  }, []);

  if (pathname === "/") return children;

  return (
    <>
      <Header />
      {/* La barra es sticky y ya ocupa su lugar: acá no se le reserva altura.
          Antes había un pt-[var(--h-header)] que dejaba una banda vacía de
          más de 130 px debajo de la barra (C11 de la auditoría del 23/9/2026). */}
      <div className="relative z-0 w-full px-4 pt-6 pb-8 sm:px-6 lg:px-8 print:p-0">
        <main id="contenido" className="space-y-6">
          {children}
        </main>
      </div>
    </>
  );
}
