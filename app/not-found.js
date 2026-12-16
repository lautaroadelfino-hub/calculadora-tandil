// app/not-found.js
import Link from "@/components/Link";
import { FOCO } from "@/components/piel";
// La página que no existe, con la cara del sitio. Antes salía la pantalla
// negra del framework, en inglés, sin ningún camino de vuelta.
//
// QUÉ CAMBIÓ Y POR QUÉ (1/12/2026): la piel del rediseño "Portada D" (Fase 4
// del plan, docs/diseno.md). "Error 404" deja de ir en mayúsculas chiquitas,
// el título va en 600 y el botón es una píldora del color principal. Los
// colores se nombran por su función: de noche cambian solos.
export const metadata = { title: "Página no encontrada", robots: { index: false } };

export default function NoEncontrada() {
  return (
    <div className="mx-auto max-w-xl px-4 py-16 text-center sm:px-6">
      <p className="text-[15px] font-semibold text-tinta-suave">Error 404</p>
      <h1 className="mt-2 text-balance text-[clamp(28px,3.4vw,40px)] font-semibold leading-[1.1] tracking-[-0.025em] text-tinta">No encontramos esta página</h1>
      <Link
        href="/"
        className={`mt-6 inline-flex h-12 items-center rounded-full bg-principal px-6 text-[16px] font-bold text-sobre-principal transition-[background-color] duration-[180ms] hover:bg-principal-hover motion-reduce:transition-none ${FOCO}`}
      >
        Ver las calculadoras
      </Link>
    </div>
  );
}
