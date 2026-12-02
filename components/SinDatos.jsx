// components/SinDatos.jsx
// Firestore no respondió: se dice, y se ofrece reintentar en la MISMA
// dirección. No se indexa: una página sin datos no es la página. Lo usan las
// páginas de acuerdos y de novedades (la calculadora tiene el suyo en
// app/calcular/[convenioId]/page.jsx, con la simulación en la URL).
//
// QUÉ CAMBIÓ Y POR QUÉ (1/12/2026): la piel del rediseño (Fase 4), igual que
// el de la calculadora: el título en 600 y "Recargar" en píldora, con los
// colores por su función (de noche cambian solos).
import { FOCO } from "@/components/piel";

export default function SinDatos({ titulo, destino }) {
  return (
    <div className="mx-auto max-w-xl px-4 py-16 text-center sm:px-6">
      <meta name="robots" content="noindex, nofollow" />
      <h1 className="text-[28px] font-semibold leading-tight text-tinta">{titulo}</h1>
      <a
        href={destino}
        className={`mt-6 inline-flex h-12 items-center rounded-full bg-principal px-6 text-[16px] font-bold text-sobre-principal transition-[background-color] duration-[180ms] hover:bg-principal-hover motion-reduce:transition-none ${FOCO}`}
      >
        Recargar
      </a>
    </div>
  );
}
