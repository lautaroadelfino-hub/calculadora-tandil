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
"use client";
import { usePathname } from "next/navigation";
import Header from "./Header";

export default function Marco({ children }) {
  const pathname = usePathname() || "/";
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
