// components/EncabezadoNovedades.jsx
// El encabezado de las páginas de novedades (/novedades y /novedades/<convenio>):
// el título y una píldora por convenio, con "Todas" primero. La de la página
// en la que se está va llena, en el color principal, como en la barra.
// Componente de servidor: no tiene estado ni eventos.
//
// POR QUÉ EXISTE (30/11/2026): la página de un convenio llevaba el encabezado
// del convenio (Calcular, Acuerdos, Novedades) y la única forma de volver a
// todas era un link chico al pie. El dueño: "cuando hago clic en por convenio
// o algún convenio nada me facilita volver atrás, tengo que darle a novedades
// y arrancar de cero". Ahora las dos páginas llevan las mismas píldoras, y
// "Todas" está siempre arriba.
import Link from "@/components/Link";

// Las cadenas de clases van enteras: Tailwind las encuentra leyendo el texto.
const FOCO = "focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-principal";
const PILDORA =
  "flex h-11 items-center whitespace-nowrap rounded-full px-[18px] text-[15px] font-semibold transition-[background-color,border-color] duration-[180ms] motion-reduce:transition-none";
const ACTIVA = "bg-principal text-sobre-principal";
const OTRA = "border-[1.5px] border-borde-pildora bg-papel text-tinta hover:border-borde-hover hover:bg-hoja-hover";

/**
 * El ancho de las páginas de novedades: el del contenido de la barra de arriba
 * (1600 px con su margen de 32 a cada lado), así la grilla empieza y termina
 * donde empiezan la marca y el último link.
 */
export const ANCHO_DE_NOVEDADES = "mx-auto w-full max-w-[1536px] min-h-[calc(100svh-var(--h-header))]";

/**
 * @param titulo     el h1 de la página
 * @param secciones  [{ id, nombre }]: los convenios que tienen novedades, en orden
 * @param activa     el id del convenio de la página; null en la de todas
 */
export default function EncabezadoNovedades({ titulo, secciones = [], activa = null }) {
  const pildora = (clave, href, texto, esActiva) => (
    <Link key={clave} href={href} aria-current={esActiva ? "page" : undefined} className={`${PILDORA} ${esActiva ? ACTIVA : OTRA} ${FOCO}`}>
      {texto}
    </Link>
  );
  return (
    <header className="mb-[22px]">
      <h1 className="text-balance text-[clamp(34px,4.2vw,48px)] font-semibold leading-[1.05] tracking-[-0.03em] [overflow-wrap:anywhere]">{titulo}</h1>
      {secciones.length ? (
        <nav aria-label="Novedades por convenio" className="mt-5 flex flex-wrap gap-2">
          {pildora("todas", "/novedades", "Todas", activa === null)}
          {secciones.map((c) => pildora(c.id, `/novedades/${encodeURIComponent(c.id)}`, c.nombre, c.id === activa))}
        </nav>
      ) : null}
    </header>
  );
}
