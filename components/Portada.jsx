// components/Portada.jsx
// La portada es un DIRECTORIO: el visitante viene a encontrar SU convenio.
// Recibe los convenios y la fecha del último acuerdo de cada uno, ya leídos por
// app/page.js en el servidor: el HTML llega con las tarjetas puestas y el
// navegador no trae el SDK de Firebase (antes la grilla aparecía casi dos
// segundos después que la página).
//
// QUÉ CAMBIÓ Y POR QUÉ (30/11/2026): la noche pasó del verde al grafito (lo
// eligió el dueño: "me hace ruido todo verde"). De noche el escenario gris
// lleva dos luces: la de siempre, que de noche es menta y se mueve, y una
// lila fija abajo a la izquierda (`escenario-luz-dos`). La lila es sólo de
// noche (`hidden noche:block`): de día el escenario queda como estaba.
//
// QUÉ CAMBIÓ Y POR QUÉ (29/11/2026): modo noche. La portada no pregunta por
// el tema: sus colores se nombran por su función (`papel`, `tinta`,
// `principal`, `escenario`; app/globals.css) y son ésos los que cambian de
// valor de noche. Las sombras de las tarjetas, que de noche no se ven, pasan
// a ser un filo de 1 px (también desde globals.css). El interruptor está en la
// barra (components/Header.jsx).
//
// QUÉ CAMBIÓ Y POR QUÉ (29/11/2026): sin buscador. Al ver la portada nueva
// con muchos convenios el dueño decidió que no lleva barra de búsqueda: se
// muestran todos siempre, en la misma grilla. Con el buscador se fueron el
// aviso de "no encontramos ningún convenio" y la lupa, que era el único ícono
// de la portada.
//
// QUÉ CAMBIÓ Y POR QUÉ (28/11/2026): rediseño "Portada D", elegido por el
// dueño entre varias maquetas (docs/diseno.md).
// - Un "escenario" verde menta, redondeado y con una luz suave, lleva la
//   barra, el título y "Elegí tu convenio". Las tarjetas son blancas y pisan
//   el borde de abajo del escenario: 212 px sobre el verde las grandes y 150
//   las compactas.
// - Una sola grilla en orden alfabético. Se fueron los grupos por sector y el
//   color por sector: todos los convenios del sitio son del sector privado y
//   ese rótulo no distinguía nada. Con 7 convenios o más las tarjetas pasan a
//   ser compactas (cuatro por fila en una compu); el umbral vive en
//   lib/directorio.js.
// - Los datos de cada convenio son renglones ("Escalas hasta", "Último
//   acuerdo") en vez de chips de colores, y "Acuerdos" y "Novedades" son
//   píldoras con borde, sin ícono: se entiende que son botones.
// - Sin dibujos ni íconos.
// - La portada trae su propio marco (components/Marco.jsx no le agrega nada):
//   la barra va adentro del escenario y el <main id="contenido"> es de acá.
//
// QUÉ CAMBIÓ Y POR QUÉ (10/10/2026):
// - Se fueron las tarjetas "Últimas novedades", "Acuerdos recientes" y
//   "Próximas actualizaciones" del panel inferior, y la hoja flotante que las
//   repetía en el celular. El sitio pasa a publicar los acuerdos y las
//   novedades POR CONVENIO: cada tarjeta lleva a su calculadora y, abajo, a
//   sus acuerdos y a sus novedades. La información reciente se ve entrando al
//   sindicato, no en un costado de la portada.
//
// QUÉ CAMBIÓ Y POR QUÉ (13/9/2026):
// - Las tarjetas ya no imprimen el sector ("SECTOR PRIVADO", "TRANSPORTE Y
//   LOGÍSTICA"). Era la línea más grande de la tarjeta y no es lo que la
//   persona busca: el protagonista es el nombre del convenio.
// - Se fue el line-clamp-2. Truncar "Escalas hasta Agosto 2026" con puntos
//   suspensivos escondía justo el dato que dice si el cálculo sirve. Acá no
//   hay ni un line-clamp, ni un truncate, ni un overflow-hidden sobre texto:
//   todo envuelve.
"use client";
import { useState, useEffect, useMemo, useRef } from "react";
import Link from "@/components/Link";

import Header from "../components/Header";
import ReportModal from "../components/ReportModal";
import { herramientasDisponibles } from "@/lib/herramientas";
import { fechaCorta } from "@/lib/fechas";
import { ordenarConvenios, esGrillaCompacta } from "@/lib/directorio";

// La versión del pie va a mano. Pasó de v1.5.0 a v2.0.0 el 30/11/2026, con el
// rediseño "Portada D" (la portada, la marca, el modo noche y las novedades):
// el dueño pidió cambiarla.
const APP_VERSION = "v2.0.0";

// ---------------------------------------------------------------------------
// Las clases, escritas enteras: Tailwind v4 las encuentra leyendo el texto del
// archivo, así que ninguna se arma por concatenación de pedazos. Los valores
// son los de la maqueta que aprobó el dueño; no se redondean.
// ---------------------------------------------------------------------------

/** El ancho del contenido: 1232 px como máximo, centrado, con su margen. */
const ANCHO = "relative mx-auto w-full max-w-[1232px] px-[clamp(18px,3.4vw,40px)]";

const FOCO = "focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-principal";

// El escenario y las tarjetas comparten una grilla de cuatro filas: la barra,
// el título, la franja en la que las tarjetas pisan el verde y el resto. El
// escenario ocupa las tres primeras; las tarjetas arrancan en la tercera.
const MARCO_GRANDE = "grid grid-cols-[minmax(0,1fr)] grid-rows-[auto_auto_212px_auto]";
const MARCO_COMPACTO = "grid grid-cols-[minmax(0,1fr)] grid-rows-[auto_auto_150px_auto]";

// Hasta 3 columnas con tarjetas grandes; con compactas, 4 desde 1200 px.
const GRILLA_GRANDE = "grid grid-cols-[repeat(auto-fit,minmax(min(300px,100%),1fr))] gap-5";
const GRILLA_COMPACTA = "grid grid-cols-[repeat(auto-fill,minmax(min(250px,100%),1fr))] gap-[18px]";

// Al cargar, las tarjetas suben 22 px, las cuatro primeras escalonadas. Sólo
// con `transform` (nunca con opacidad): una captura o un robot de Google
// nunca ve tarjetas invisibles. Con animaciones reducidas no hay entrada.
const ENTRADA =
  "motion-safe:animate-subir nth-2:[animation-delay:80ms] nth-3:[animation-delay:160ms] nth-4:[animation-delay:240ms]";

const TARJETA = "flex min-w-0 flex-col bg-papel transition-[translate,box-shadow] duration-[280ms] ease-suave hover:-translate-y-[6px] hover:shadow-tarjeta-arriba motion-reduce:transition-none";
const PILDORA = "flex cursor-pointer items-center justify-center rounded-full [transition:background-color_.18s,border-color_.18s,scale_.12s] active:scale-[.98] motion-reduce:transition-none";
const PRINCIPAL = "bg-principal font-bold text-sobre-principal hover:bg-principal-hover group-hover/cuerpo:bg-principal-hover";
const SUAVE = "border-[1.5px] border-borde-pildora bg-papel font-semibold text-tinta hover:border-borde-hover hover:bg-hoja-hover";
const NOMBRE = "font-bold [overflow-wrap:anywhere] first:mt-0";
const CHIP = "self-start rounded-full bg-hoja font-bold [overflow-wrap:anywhere]";
const RENGLON = "flex justify-between border-t border-linea";

const PIEZAS = {
  grande: {
    tarjeta: `${TARJETA} rounded-tarjeta p-[26px] shadow-tarjeta`,
    chip: `${CHIP} px-3 py-1.5 text-[13px]`,
    nombre: `${NOMBRE} mt-[18px] text-[25px] leading-[1.15] tracking-[-0.02em]`,
    datos: "mt-auto pt-4",
    renglon: `${RENGLON} gap-3 py-[11px] text-[15px]`,
    principal: `${PILDORA} ${PRINCIPAL} mt-4 h-[50px] text-[16px]`,
    dos: "mt-2.5 grid grid-cols-2 gap-2.5",
    suave: `${PILDORA} ${SUAVE} h-11 text-[14px]`,
    descripcion: "mt-2 text-[15px] text-tinta-suave [overflow-wrap:anywhere]",
  },
  compacta: {
    tarjeta: `${TARJETA} rounded-tarjeta-compacta border border-linea p-[22px] shadow-tarjeta-compacta`,
    chip: `${CHIP} px-[11px] py-[5px] text-[13px]`,
    nombre: `${NOMBRE} mt-[14px] text-[20px] leading-[1.2] tracking-[-0.015em]`,
    datos: "mt-auto pt-[14px]",
    renglon: `${RENGLON} gap-2.5 py-[9px] text-[14px]`,
    principal: `${PILDORA} ${PRINCIPAL} mt-2.5 h-[46px] text-[15px]`,
    dos: "mt-2 grid grid-cols-2 gap-2",
    // La maqueta las dibuja de 40 px y los botones del sitio se tocan en 44 o
    // más: se ven de 40, y un borde invisible arriba y abajo (el `after`)
    // completa los 44 de la zona que se toca. Se cuenta desde adentro del borde
    // de 1,5 px: por eso 3,5 y no 2, que daba 41 (3/12/2026).
    suave: `${PILDORA} ${SUAVE} relative h-10 text-[13.5px] after:absolute after:inset-x-0 after:-inset-y-[3.5px] after:content-['']`,
    descripcion: "mt-2 text-[14px] text-tinta-suave [overflow-wrap:anywhere]",
  },
};

/** El recuadro blanco de los avisos: sin resultados y sin convenios. */
const AVISO = "rounded-tarjeta-compacta border border-linea bg-papel p-[26px] text-[16px] shadow-tarjeta-compacta";

/**
 * Tarjeta de convenio. El nombre es el título. Ningún texto se trunca:
 * [overflow-wrap:anywhere] parte una palabra larguísima antes que desbordar, y
 * `mt-auto` empareja el pie de todas las tarjetas de una misma fila aunque una
 * tenga el nombre más largo.
 *
 * Tres links y ninguno adentro de otro (un <a> dentro de un <a> es HTML
 * inválido): el principal, "Calcular", ocupa todo el cuerpo de la tarjeta; el
 * pie lleva "Acuerdos" y "Novedades", a las páginas del convenio. Cada link
 * del pie dice de qué convenio es en su aria-label: tres tarjetas con un
 * "Acuerdos" idéntico no se distinguen con un lector de pantalla.
 *
 * Si el dato no está, no aparece: un convenio sin escalas cargadas o sin
 * acuerdos publicados no dibuja ese renglón. No se inventa nada.
 */
function TarjetaConvenio({ convenio, ultimoAcuerdo, piezas }) {
  return (
    <article className={`${piezas.tarjeta} ${ENTRADA}`}>
      <Link href={`/calcular/${convenio.id}`} className={`group/cuerpo flex min-w-0 flex-1 flex-col ${FOCO}`}>
        {convenio.cct ? <span className={piezas.chip}>CCT {convenio.cct}</span> : null}
        <h3 className={piezas.nombre}>{convenio.nombre}</h3>
        <div className={piezas.datos}>
          {convenio.ultimo_periodo_nombre ? (
            <div className={piezas.renglon}>
              <span className="text-tinta-suave">Escalas hasta</span>
              <span className="whitespace-nowrap font-semibold">{convenio.ultimo_periodo_nombre}</span>
            </div>
          ) : null}
          {ultimoAcuerdo ? (
            <div className={piezas.renglon}>
              <span className="text-tinta-suave">Último acuerdo</span>
              <span className="whitespace-nowrap font-semibold">{fechaCorta(ultimoAcuerdo)}</span>
            </div>
          ) : null}
          <span className={piezas.principal}>Calcular</span>
        </div>
      </Link>

      <div className={piezas.dos}>
        <Link
          href={`/acuerdos/${convenio.id}`}
          aria-label={`Acuerdos de ${convenio.nombre}`}
          className={`${piezas.suave} ${FOCO}`}
        >
          Acuerdos
        </Link>
        <Link
          href={`/novedades/${convenio.id}`}
          aria-label={`Novedades de ${convenio.nombre}`}
          className={`${piezas.suave} ${FOCO}`}
        >
          Novedades
        </Link>
      </div>
    </article>
  );
}

/** La misma tarjeta para las herramientas de lib/herramientas.js: toda ella es el link. */
function TarjetaHerramienta({ herramienta, piezas }) {
  return (
    <Link href={herramienta.href} className={`group/cuerpo ${piezas.tarjeta} ${ENTRADA} ${FOCO}`}>
      <h3 className={piezas.nombre}>{herramienta.nombre}</h3>
      {herramienta.descripcion ? <p className={piezas.descripcion}>{herramienta.descripcion}</p> : null}
      <div className={piezas.datos}>
        <span className={piezas.principal}>{herramienta.accion || "Abrir"}</span>
      </div>
    </Link>
  );
}

/**
 * @param ultimosAcuerdos  { convenioId: "AAAA-MM-DD" } con la fecha del último
 *   acuerdo publicado de cada convenio (lib/acuerdosPublicados.js).
 * @param fallo  Los convenios no se pudieron leer. Un error de red no es lo
 *   mismo que "todavía no hay convenios publicados", y el visitante tiene que
 *   poder distinguirlos: en un caso recarga, en el otro no tiene nada que hacer.
 */
export default function Portada({ convenios = [], ultimosAcuerdos = {}, fallo = false }) {
  // Quien llega desde /empleador (un link viejo) recibe una explicación en vez
  // de una redirección muda.
  const [vieneDelEmpleador, setVieneDelEmpleador] = useState(false);
  useEffect(() => {
    if (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("desde") === "empleador") {
      setVieneDelEmpleador(true);
    }
  }, []);

  // Modal de reporte
  const [showReport, setShowReport] = useState(false);
  const reportBtnRef = useRef(null);

  // Orden alfabético siempre: el orden en que Firestore devuelve los
  // documentos no significa nada para quien busca el suyo.
  const activos = useMemo(() => ordenarConvenios(convenios), [convenios]);

  const herramientas = herramientasDisponibles();

  // Se muestran todos, siempre: la portada no tiene buscador (dueño,
  // 29/11/2026). Con muchos, lo que cambia es el tamaño de las tarjetas.
  const compacta = esGrillaCompacta(activos.length);
  const piezas = compacta ? PIEZAS.compacta : PIEZAS.grande;
  const grilla = compacta ? GRILLA_COMPACTA : GRILLA_GRANDE;

  // Lo único que se anuncia debajo de "Elegí tu convenio" es que la lista no cargó.
  const estado = fallo ? "No pudimos cargar el listado." : "";

  return (
    // Sin fondo propio: lo pone el body (app/globals.css), blanco de día. El
    // margen es mínimo a propósito: el escenario llega casi hasta el borde.
    <div className="flex min-h-dvh flex-col p-[clamp(8px,1.2vw,16px)] leading-[normal]">
      <div className={compacta ? MARCO_COMPACTO : MARCO_GRANDE}>
        {/* El escenario: sólo el fondo verde y su luz. Es un dibujo, no
            contenido: la barra y el título van encima, en la misma grilla. */}
        <div
          aria-hidden="true"
          className="pointer-events-none relative col-start-1 row-start-1 row-end-4 overflow-hidden rounded-[clamp(20px,2.4vw,32px)] bg-escenario"
        >
          <div className="absolute -top-[45%] -right-[12%] h-[120%] w-[70%] bg-radial-[closest-side] from-escenario-luz/95 to-escenario-luz/0 motion-safe:animate-deriva" />
          {/* La segunda luz, lila y quieta, con su centro en la esquina de
              abajo a la izquierda. Sólo de noche. */}
          <div className="absolute -bottom-[70%] -left-[55%] hidden h-[140%] w-[110%] bg-radial-[closest-side] from-escenario-luz-dos/35 to-escenario-luz-dos/0 noche:block" />
        </div>

        <Header variante="escenario" />

        {/* El <main> de la portada. Toma las filas de la grilla de arriba
            (subgrid): así el escenario puede terminar justo 212 px (o 150)
            debajo de donde empiezan las tarjetas sin que el título y las
            tarjetas dejen de ser, las dos cosas, el contenido principal. En un
            navegador sin subgrid (anterior a 2023) el verde termina en otro
            lado, pero no se pierde ni se tapa nada. */}
        <main id="contenido" className="col-start-1 row-start-2 row-end-5 grid grid-cols-[minmax(0,1fr)] grid-rows-subgrid">
          {/* Sólo el título. Los párrafos que explicaban qué hace la
              herramienta y para quién sirve se sacaron a pedido del dueño
              (24/9/2026): el directorio de abajo ya lo dice solo. */}
          <div className={compacta ? `${ANCHO} row-start-1 pt-[clamp(32px,4.4vw,60px)] pb-10` : `${ANCHO} row-start-1 pt-[clamp(32px,4.4vw,60px)] pb-[22px]`}>
            <h1 className="max-w-[11em] text-balance text-[clamp(38px,4.6vw,66px)] font-semibold leading-[1.02] tracking-[-0.035em]">
              Simulá tu recibo de sueldo
            </h1>

            <div className="mt-[clamp(22px,2.6vw,34px)]">
              <h2 id="titulo-convenios" className="text-[20px] font-semibold text-sobre-escenario">
                Elegí tu convenio
              </h2>
              <p className="mt-1 min-h-5 text-[15px] text-sobre-escenario" aria-live="polite">
                {estado}
              </p>
            </div>
          </div>

          {/* Las tarjetas. Arrancan en la franja de 212 px (o 150) que todavía
              es del escenario y siguen sobre el blanco. */}
          <div className={`${ANCHO} z-[1] row-start-2 row-end-4 pb-9`}>
            {vieneDelEmpleador && (
              <div role="status" className="mb-5 rounded-tarjeta-compacta border border-amber-300 bg-amber-50 px-[22px] py-4 text-[15px] text-amber-900">
                <b>El panel del empleador ahora está dentro de cada calculadora.</b> Elegí el convenio y calculá.
              </div>
            )}

            {/* DIRECTORIO: el producto principal de la portada. */}
            {fallo ? (
              <div className="rounded-tarjeta-compacta border border-amber-200 bg-amber-50 p-[26px] text-[16px] text-amber-900 shadow-tarjeta-compacta">
                No pudimos cargar los convenios. Revisá tu conexión y volvé a cargar la página.
              </div>
            ) : activos.length === 0 ? (
              <div className={AVISO}>Todavía no hay convenios publicados.</div>
            ) : (
              <section aria-labelledby="titulo-convenios" className={grilla}>
                {activos.map((conv) => (
                  <TarjetaConvenio key={conv.id} convenio={conv} ultimoAcuerdo={ultimosAcuerdos[conv.id]} piezas={piezas} />
                ))}
              </section>
            )}

            {/* Herramientas: salen de lib/herramientas.js. Antes la del Panel
                Empleador era un <Link> escrito a mano acá, así que sumar una
                calculadora nueva implicaba editar la portada. Hoy no hay ninguna
                disponible, así que esta sección directamente no se dibuja: no
                queda un título huérfano. */}
            {herramientas.length > 0 ? (
              <section aria-labelledby="titulo-herramientas" className="mt-10">
                <h2 id="titulo-herramientas" className="text-[20px] font-semibold">
                  Otras herramientas
                </h2>
                <div className={`mt-4 ${grilla}`}>
                  {herramientas.map((h) => (
                    <TarjetaHerramienta key={h.id} herramienta={h} piezas={piezas} />
                  ))}
                </div>
              </section>
            ) : null}

            {/* Sólo el botón: el título y los dos párrafos que lo rodeaban se
                sacaron (24/9/2026), no decían nada que el botón no diga. */}
            <button
              ref={reportBtnRef}
              type="button"
              onClick={() => setShowReport(true)}
              className={`${PILDORA} ${SUAVE} mt-8 h-[46px] w-fit px-5 text-[15px] ${FOCO}`}
            >
              Reportar error / sugerencia
            </button>

            {/* (ReportModal reenvía una lista fija de campos y `pagina` no está en
                esa lista; se deja igual que antes para no cambiarle el contrato
                al modal.) */}
            <ReportModal
              open={showReport}
              onClose={() => setShowReport(false)}
              triggerRef={reportBtnRef}
              context={{ pagina: "Home Principal" }}
            />
          </div>
        </main>
      </div>

      <footer className={`${ANCHO} mt-auto`}>
        <div className="flex flex-wrap gap-x-[22px] gap-y-2 border-t border-linea pt-[14px] pb-2.5 text-[14px] text-tinta-suave">
          <span>© {new Date().getFullYear()} LiquidAR.ar.</span>
          <span>Versión {APP_VERSION}</span>
          <Link href="/acuerdos" className={`underline ${FOCO}`}>Acuerdos y escalas</Link>
          <Link href="/novedades" className={`underline ${FOCO}`}>Novedades</Link>
        </div>
      </footer>
    </div>
  );
}
