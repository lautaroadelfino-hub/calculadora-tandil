// app/layout.js
import "./globals.css";
import { Suspense } from "react";
import { Figtree } from "next/font/google";
import AuthNavFloating from "../components/AuthNavFloating";
import AvisoDeVisita from "../components/AvisoDeVisita";
import Marco from "../components/Marco";
import { IMAGEN_PARA_COMPARTIR } from "../lib/metadataConvenio";
import { COLOR_DEL_NAVEGADOR, GUION_DEL_TEMA } from "../lib/tema";

// El sitio vive detrás de Cloudflare, así que carga rápido, que es algo que
// Google premia. Lo que faltaba era decirle DE QUÉ se trata: el título era
// "LiquidAR" a secas y la descripción "Cálculo rápido de tu sueldo", que no
// es lo que nadie escribe en el buscador. Un contador busca "calculadora
// sueldo empleados de comercio 2026".
//
// QUÉ CAMBIÓ Y POR QUÉ (10/10/2026): Google tenía indexada UNA sola página,
// la portada. Acá había un canonical "/" y un openGraph con la url de la
// portada que heredaban todas las páginas sin metadata propia: /novedades le
// decía a Google que era una copia de la portada, y al compartir cualquier
// página salía el título general. Ahora cada página declara su canonical y su
// url (lib/metadataConvenio.js, metadataDePagina) y acá queda sólo lo común.
// También se fueron los íconos PNG que no existían en public/brand/ y la
// fuente Inter, que se descargaba y no se usaba (globals.css fijaba la del
// sistema).
//
// QUÉ CAMBIÓ Y POR QUÉ (28/11/2026): el sitio tiene fuente propia, Figtree,
// por el rediseño que eligió el dueño ("Portada D", docs/diseno.md). Esta vez
// sí se usa: next/font la baja al compilar y la sirve desde el mismo dominio
// (el navegador no le pide nada a Google), y la deja en la variable
// --font-figtree, que app/globals.css toma como la fuente del sitio
// (--font-sans). Es variable, con los pesos de 300 a 900 en un solo archivo.
// `swap`: el texto se ve enseguida con la fuente del sistema y cambia cuando
// llega Figtree.
const figtree = Figtree({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-figtree",
});

export const metadata = {
  metadataBase: new URL("https://liquidar.ar"),
  title: {
    default: "LiquidAR — Calculadora de sueldos por convenio colectivo",
    template: "%s — LiquidAR",
  },
  description:
    "Calculadora de sueldo por convenio colectivo: Camioneros (CCT 40/89), Empleados de Comercio (CCT 130/75) y Gastronómicos UTHGRA (CCT 389/04). Escalas actualizadas, antigüedad, horas extras, aguinaldo, aportes y costo del empleador. Gratis y sin registro.",
  twitter: {
    card: "summary_large_image",
  },
  robots: { index: true, follow: true },
  // Los íconos y la imagen para compartir viven en public/brand/ como archivos
  // estáticos: el adaptador de Cloudflare no acepta app/apple-icon.png ni
  // app/opengraph-image.png (los toma como rutas sin runtime edge).
  icons: {
    icon: [
      { url: "/brand/favicon.svg", type: "image/svg+xml" },
      { url: "/favicon.ico", sizes: "any" },
    ],
    apple: [{ url: "/brand/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    type: "website",
    locale: "es_AR",
    siteName: "LiquidAR",
    images: [IMAGEN_PARA_COMPARTIR],
  },
};

// 👇 Next 16: themeColor va en viewport, no en metadata
// Blanco, como el fondo de la página: el verde de antes (#10B981) ya no es el
// de la marca (28/11/2026). De noche lo cambia lib/tema.js por el del fondo
// oscuro (29/11/2026).
export const viewport = {
  themeColor: COLOR_DEL_NAVEGADOR.dia,
};

// QUÉ CAMBIÓ Y POR QUÉ (29/11/2026): modo noche (lib/tema.js). El servidor no
// sabe qué eligió cada persona (queda guardado en su navegador), así que
// manda siempre la página de día y un guion mínimo en el <head> que, si
// corresponde, le pone data-tema="noche" al <html> ANTES de que el navegador
// pinte nada: sin eso, quien lo tiene prendido vería un fogonazo blanco en
// cada carga. Por ese atributo que React no escribió, el <html> lleva
// suppressHydrationWarning (es lo que indica la guía de Next,
// "preventing flash before hydration"). El guion va con dangerouslySetInnerHTML
// porque es texto nuestro, fijo, sin nada que venga de afuera.
// Lleva data-cfasync="false" (30/11/2026): si alguna vez se prende Rocket
// Loader en Cloudflare, que demora los guiones hasta después de cargar la
// página, a éste lo deja correr en su lugar. Demorado, vuelve el fogonazo.
export default function RootLayout({ children }) {
  return (
    <html lang="es" className={figtree.variable} suppressHydrationWarning>
      <head>
        <script data-cfasync="false" dangerouslySetInnerHTML={{ __html: GUION_DEL_TEMA }} />
      </head>
      <body className="font-sans antialiased min-h-screen overflow-x-hidden">
        {/* Primera parada del tabulador: saltar la barra e ir al contenido. */}
        <a
          href="#contenido"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[70] focus:rounded-full focus:bg-papel focus:px-4 focus:py-2.5 focus:font-semibold focus:text-tinta focus:shadow-buscador focus:outline-[3px] focus:outline-offset-[3px] focus:outline-principal"
        >
          Saltar al contenido
        </a>
        {/* 👇 Envuelto en Suspense para que no rompa el /404 */}
        <Suspense fallback={null}>
          <AuthNavFloating />
        </Suspense>

        {/* La barra y el <main id="contenido"> los pone el marco, según la
            página: la portada lleva la barra adentro de su escenario y el
            resto del sitio, pegada arriba (components/Marco.jsx, 28/11/2026). */}
        <Marco>{children}</Marco>
        {/* El contador de visitas del sitio (lib/visitas.js). */}
        <AvisoDeVisita />
      </body>
    </html>
  );
}
