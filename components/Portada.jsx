// components/Portada.jsx
// La portada: en una pantalla, las tres cosas que tiene el sitio. Simular el
// recibo, las novedades y los valores del mes para liquidar; más abajo, la
// escala que rige en cada convenio y sus acuerdos.
// Recibe todo ya leído por app/page.js en el servidor (lib/datosPortada.js):
// el HTML llega con las tarjetas puestas y el navegador no trae el SDK de
// Firebase (antes la grilla aparecía casi dos segundos después que la página).
//
// QUÉ CAMBIÓ Y POR QUÉ (22/12/2026): la portada era un directorio: el título
// "Simulá tu recibo de sueldo" y una tarjeta por convenio. El dueño dijo que
// "no transmite lo que quiero, o informa poco o no informa nada": quiere una
// web donde el empleado simule su sueldo, un estudio contable tenga toda la
// info y las novedades del sector estén a la vista.
// - El título dice lo que hay, y el renglón de abajo, para quién es.
// - Las tarjetas que pisan el escenario ya no son una por convenio sino una
//   por cosa que se viene a hacer: "Simulá tu recibo", con todos los
//   convenios, y "Novedades". Debajo de la primera van los valores del mes.
// - Cada convenio sigue teniendo su tarjeta, más abajo, ahora con los
//   importes de su escala.
// - Con 7 convenios o más, "Simulá tu recibo" va a todo el ancho y en
//   columnas: en una sola quedaba mucho más larga que las novedades.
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
import { BOTON_SUAVE, CHIP, FOCO, LINK_DE_TEXTO } from "@/components/piel";
import { herramientasDisponibles } from "@/lib/herramientas";
import { fechaCorta, fechaLarga } from "@/lib/fechas";
import { ordenarConvenios, esGrillaCompacta } from "@/lib/directorio";

// La versión del pie va a mano. Pasó de v1.5.0 a v2.0.0 el 30/11/2026, con el
// rediseño "Portada D" (la portada, la marca, el modo noche y las novedades):
// el dueño pidió cambiarla.
const APP_VERSION = "v2.0.0";

// ---------------------------------------------------------------------------
// Las clases, escritas enteras: Tailwind v4 las encuentra leyendo el texto del
// archivo, así que ninguna se arma por concatenación de pedazos.
// ---------------------------------------------------------------------------

/** El ancho del contenido: 1232 px como máximo, centrado, con su margen. */
const ANCHO = "relative mx-auto w-full max-w-[1232px] px-[clamp(18px,3.4vw,40px)]";

// El escenario y las tarjetas comparten una grilla de cuatro filas: la barra,
// el título, la franja en la que las tarjetas pisan el verde y el resto. El
// escenario ocupa las tres primeras; las tarjetas arrancan en la tercera.
const MARCO = "grid grid-cols-[minmax(0,1fr)] grid-rows-[auto_auto_212px_auto]";

// Al cargar, las tarjetas suben 22 px, escalonadas. Sólo con `transform` (nunca
// con opacidad): una captura o un robot de Google nunca ve tarjetas
// invisibles. Con animaciones reducidas no hay entrada.
const ENTRADA =
  "motion-safe:animate-subir nth-2:[animation-delay:80ms] nth-3:[animation-delay:160ms] nth-4:[animation-delay:240ms]";

/** Las que pisan el escenario. Quietas: adentro hay varias cosas para tocar. */
const RECUADRO = "min-w-0 rounded-tarjeta p-[22px] sm:p-[28px]";
/** La de un convenio y la de una herramienta: suben con el mouse. Van sobre el fondo de la página: sin el borde se perdía el filo de arriba. */
const TARJETA = "flex min-w-0 flex-col rounded-tarjeta border border-linea bg-papel p-[22px] shadow-tarjeta-compacta transition-[translate,box-shadow] duration-[280ms] ease-suave hover:-translate-y-[6px] hover:shadow-tarjeta-arriba motion-reduce:transition-none sm:p-[24px]";
const PILDORA = "flex cursor-pointer items-center justify-center rounded-full [transition:background-color_.18s,border-color_.18s,scale_.12s] active:scale-[.98] motion-reduce:transition-none";
const PRINCIPAL = "bg-principal font-bold text-sobre-principal hover:bg-principal-hover group-hover/fila:bg-principal-hover";
const SUAVE = "border-[1.5px] border-borde-pildora bg-papel font-semibold text-tinta hover:border-borde-hover hover:bg-hoja-hover";
const RENGLON = "flex items-baseline justify-between gap-3 border-t border-linea py-[11px] text-[15px]";

const TITULO = "text-[22px] font-semibold leading-[1.2] tracking-[-0.015em]";
// Un link de texto que se toca en 44 px aunque el renglón mida menos.
const LINK = `${LINK_DE_TEXTO} ${FOCO} relative whitespace-nowrap text-[15px] after:absolute after:inset-x-0 after:-inset-y-[13px] after:content-['']`;

/** El aviso de que los convenios no se pudieron leer: va adentro de "Simulá tu recibo". */
const AVISO_DE_FALLO = "mt-4 rounded-tarjeta-compacta border border-amber-200 bg-amber-50 p-[18px] text-[15px] text-amber-900";

/** Un convenio en "Simulá tu recibo": el renglón entero es el link a su calculadora. */
function RenglonDeCalculadora({ convenio }) {
  return (
    <li className="border-t border-linea">
      <Link href={`/calcular/${convenio.id}`} className={`group/fila -mx-2.5 flex min-h-[76px] items-center justify-between gap-4 rounded-[16px] px-2.5 py-3 ${FOCO}`}>
        <span className="min-w-0">
          <span className="block text-[18px] font-bold leading-[1.25] tracking-[-0.01em] [overflow-wrap:anywhere]">{convenio.nombre}</span>
          {convenio.cct ? <span className="mt-0.5 block text-[14px] text-tinta-suave">CCT {convenio.cct}</span> : null}
        </span>
        <span className={`${PILDORA} ${PRINCIPAL} h-11 shrink-0 px-5 text-[15px]`}>Calcular</span>
      </Link>
    </li>
  );
}

/** Adónde lleva una novedad. Afuera del sitio, en otra pestaña. Sin precarga, como en /novedades. */
const afuera = (destino) => (/^https?:\/\//i.test(destino) ? { target: "_blank", rel: "noopener noreferrer" } : {});

/** La más nueva, entera: de qué convenio es, la fecha, el título, lo que cambió y el botón. */
function NovedadPrincipal({ novedad }) {
  return (
    <article className="mt-4">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        {novedad.seccion ? <span className={CHIP}>{novedad.seccion}</span> : null}
        <time dateTime={novedad.fecha} className="whitespace-nowrap text-[14px] text-tinta-suave">{fechaLarga(novedad.fecha)}</time>
      </div>
      <h3 className="mt-3.5 text-pretty text-[clamp(21px,2vw,26px)] font-bold leading-[1.2] tracking-[-0.015em] [overflow-wrap:anywhere]">{novedad.titulo}</h3>
      {novedad.detalle ? <p className="mt-2 text-[16px] leading-normal text-tinta-suave [overflow-wrap:anywhere]">{novedad.detalle}</p> : null}
      {novedad.boton ? (
        <a href={novedad.destino} {...afuera(novedad.destino)} className={`${BOTON_SUAVE} ${FOCO} mt-4`}>{novedad.boton}</a>
      ) : null}
    </article>
  );
}

/** Las que siguen: la fecha, el título y de qué convenio es. Se toca el renglón entero. */
function RenglonDeNovedad({ novedad }) {
  return (
    <li className="group/novedad relative flex flex-col gap-x-5 border-t border-linea py-3.5 last:pb-0 sm:flex-row">
      <time dateTime={novedad.fecha} className="w-[88px] shrink-0 whitespace-nowrap text-[14px] leading-[1.6] text-tinta-suave">{fechaLarga(novedad.fecha)}</time>
      <div className="min-w-0">
        <a
          href={novedad.destino}
          {...afuera(novedad.destino)}
          className={`rounded-[4px] text-[16px] font-semibold leading-[1.35] text-tinta underline decoration-transparent underline-offset-4 group-hover/novedad:decoration-tinta ${FOCO} after:absolute after:inset-0 after:content-['']`}
        >
          {novedad.titulo}
        </a>
        {novedad.seccion ? <p className="mt-0.5 text-[14px] text-tinta-suave">{novedad.seccion}</p> : null}
      </div>
    </li>
  );
}

/**
 * La tarjeta de un convenio: la escala que rige, hasta cuándo hay y el último
 * acuerdo. Si un dato no está, no aparece: no se inventa nada. Ningún texto se
 * trunca: [overflow-wrap:anywhere] parte una palabra larguísima antes que
 * desbordar.
 */
function TarjetaConvenio({ convenio, ultimoAcuerdo, escala }) {
  return (
    <article className={TARJETA}>
      {convenio.cct ? <span className={`self-start ${CHIP}`}>CCT {convenio.cct}</span> : null}
      <h3 className="mt-3.5 text-[22px] font-bold leading-[1.2] tracking-[-0.015em] [overflow-wrap:anywhere] first:mt-0">{convenio.nombre}</h3>
      {escala ? (
        <dl className="mt-4">
          <dt className="text-[14px] text-tinta-suave">Básicos de {escala.mes}</dt>
          <dd className="mt-0.5 text-[17px] font-bold leading-[1.35]">{escala.basicos}</dd>
          {escala.cambio ? <dd className="mt-0.5 text-[14px] text-tinta-suave">{escala.cambio}</dd> : null}
          {escala.noRemunerativo ? (
            <>
              <dt className="mt-3.5 text-[14px] text-tinta-suave">No remunerativo de {escala.mes}</dt>
              <dd className="mt-0.5 text-[17px] font-bold leading-[1.35]">{escala.noRemunerativo}</dd>
            </>
          ) : null}
        </dl>
      ) : null}
      <div className="mt-auto pt-4">
        {convenio.ultimo_periodo_nombre ? (
          <div className={RENGLON}>
            <span className="text-tinta-suave">Escalas hasta</span>
            <span className="whitespace-nowrap font-semibold">{convenio.ultimo_periodo_nombre}</span>
          </div>
        ) : null}
        {ultimoAcuerdo ? (
          <div className={RENGLON}>
            <span className="text-tinta-suave">Último acuerdo</span>
            <span className="whitespace-nowrap font-semibold">{fechaCorta(ultimoAcuerdo)}</span>
          </div>
        ) : null}
        <div className="mt-2 grid grid-cols-2 gap-2.5">
          <Link href={`/acuerdos/${convenio.id}`} aria-label={`${escala ? "Ver la escala" : "Acuerdos"} de ${convenio.nombre}`} className={`${PILDORA} ${SUAVE} ${FOCO} h-11 text-[14px]`}>
            {escala ? "Ver la escala" : "Acuerdos"}
          </Link>
          <Link href={`/novedades/${convenio.id}`} aria-label={`Novedades de ${convenio.nombre}`} className={`${PILDORA} ${SUAVE} ${FOCO} h-11 text-[14px]`}>
            Novedades
          </Link>
        </div>
      </div>
    </article>
  );
}

/** Las herramientas de lib/herramientas.js: toda la tarjeta es el link. */
function TarjetaHerramienta({ herramienta }) {
  return (
    <Link href={herramienta.href} className={`group/fila ${TARJETA} ${FOCO}`}>
      <h3 className="text-[22px] font-bold leading-[1.2] tracking-[-0.015em] [overflow-wrap:anywhere]">{herramienta.nombre}</h3>
      {herramienta.descripcion ? <p className="mt-2 text-[15px] text-tinta-suave [overflow-wrap:anywhere]">{herramienta.descripcion}</p> : null}
      <span className={`${PILDORA} ${PRINCIPAL} mt-auto h-[46px] text-[15px]`}>{herramienta.accion || "Abrir"}</span>
    </Link>
  );
}

/**
 * @param ultimosAcuerdos  { convenioId: "AAAA-MM-DD" } con la fecha del último
 *   acuerdo publicado de cada convenio (lib/acuerdosPublicados.js).
 * @param novedades  las más nuevas primero (novedadesDeLaPortada, lib/portada.js).
 * @param escalas    { convenioId: resumen } (resumenDeEscala, lib/portada.js).
 * @param valores    { mes, filas } (valoresParaLiquidar, lib/portada.js) o null.
 * @param fallo  Los convenios no se pudieron leer. Un error de red no es lo
 *   mismo que "todavía no hay convenios publicados", y el visitante tiene que
 *   poder distinguirlos: en un caso recarga, en el otro no tiene nada que hacer.
 */
export default function Portada({ convenios = [], ultimosAcuerdos = {}, novedades = [], escalas = {}, valores = null, fallo = false }) {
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
  // 29/11/2026). Con muchos, la lista va a todo el ancho y en columnas.
  const enColumnas = esGrillaCompacta(activos.length);
  // Cuántas novedades acompañan a la lista: con más convenios la columna de la
  // izquierda es más larga, y la de al lado la sigue.
  const cuantas = 5 + (enColumnas ? 0 : Math.max(0, activos.length - 3));
  const [principal, ...siguientes] = novedades.slice(0, cuantas);

  // Dónde va cada tarjeta en la compu. En el celular van una abajo de la otra,
  // en el orden en que están escritas.
  const lugarDeNovedades = enColumnas ? "lg:col-start-2 lg:row-start-2" : "lg:col-start-2 lg:row-start-1 lg:row-span-2";
  const lugarDeValores = principal ? (enColumnas ? "lg:col-start-1 lg:row-start-2 lg:self-start" : "lg:col-start-1 lg:row-start-2") : "";
  // Sola en su fila (con muchos convenios, o sin nada para poner al lado).
  const aTodoElAncho = enColumnas || (!principal && !valores);

  return (
    // Sin fondo propio: lo pone el body (app/globals.css), blanco de día. El
    // margen es mínimo a propósito: el escenario llega casi hasta el borde.
    <div className="flex min-h-dvh flex-col p-[clamp(8px,1.2vw,16px)] leading-[normal]">
      <div className={MARCO}>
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
            (subgrid): así el escenario puede terminar justo 212 px debajo de
            donde empiezan las tarjetas sin que el título y las tarjetas dejen
            de ser, las dos cosas, el contenido principal. En un navegador sin
            subgrid (anterior a 2023) el verde termina en otro lado, pero no se
            pierde ni se tapa nada. */}
        <main id="contenido" className="col-start-1 row-start-2 row-end-5 grid grid-cols-[minmax(0,1fr)] grid-rows-subgrid">
          <div className={`${ANCHO} row-start-1 pt-[clamp(28px,3.4vw,50px)] pb-[clamp(24px,2.4vw,34px)]`}>
            <h1 className="text-balance text-[clamp(36px,3.9vw,56px)] font-semibold leading-[1.04] tracking-[-0.035em]">
              Sueldos, escalas y novedades por convenio
            </h1>
            <p className="mt-3 text-balance text-[clamp(17px,1.5vw,20px)] font-medium leading-[1.35] text-sobre-escenario">
              Para quien cobra el sueldo y para quien lo liquida.
            </p>
          </div>

          {/* Las tarjetas. Arrancan en la franja de 212 px que todavía es del
              escenario y siguen sobre el blanco. */}
          <div className={`${ANCHO} z-[1] row-start-2 row-end-4 pb-9`}>
            {vieneDelEmpleador && (
              <div role="status" className="mb-5 rounded-tarjeta-compacta border border-amber-300 bg-amber-50 px-[22px] py-4 text-[15px] text-amber-900">
                <b>El panel del empleador ahora está dentro de cada calculadora.</b> Elegí el convenio y calculá.
              </div>
            )}

            <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:grid-rows-[auto_1fr]">
              <section aria-labelledby="titulo-convenios" className={`${RECUADRO} bg-papel shadow-tarjeta ${ENTRADA} ${aTodoElAncho ? "lg:col-span-2" : ""}`}>
                <h2 id="titulo-convenios" className={TITULO}>Simulá tu recibo</h2>
                {fallo ? (
                  <div className={AVISO_DE_FALLO}>No pudimos cargar los convenios. Revisá tu conexión y volvé a cargar la página.</div>
                ) : activos.length === 0 ? (
                  <p className="mt-4 text-[16px]">Todavía no hay convenios publicados.</p>
                ) : (
                  <ul className={enColumnas ? "mt-3 -mb-3 grid grid-cols-[minmax(0,1fr)] gap-x-10 sm:-mb-3.5 sm:grid-cols-2 lg:grid-cols-3" : "mt-3 -mb-3 sm:-mb-3.5"}>
                    {activos.map((c) => <RenglonDeCalculadora key={c.id} convenio={c} />)}
                  </ul>
                )}
              </section>

              {principal ? (
                <section aria-labelledby="titulo-novedades" className={`${RECUADRO} bg-papel shadow-tarjeta ${ENTRADA} ${lugarDeNovedades}`}>
                  <div className="flex items-baseline justify-between gap-4">
                    <h2 id="titulo-novedades" className={TITULO}>Novedades</h2>
                    <Link href="/novedades" className={LINK}>Ver todas</Link>
                  </div>
                  <NovedadPrincipal novedad={principal} />
                  {siguientes.length ? (
                    <ul className="mt-6">
                      {siguientes.map((n) => <RenglonDeNovedad key={n.id} novedad={n} />)}
                    </ul>
                  ) : null}
                </section>
              ) : null}

              {valores ? (
                <section aria-labelledby="titulo-valores" className={`${RECUADRO} bg-hoja ${ENTRADA} ${lugarDeValores}`}>
                  <h2 id="titulo-valores" className={TITULO}>Para liquidar {valores.mes}</h2>
                  <dl className="mt-3 -mb-3 gap-x-10 sm:grid sm:grid-cols-2 lg:block">
                    {valores.filas.map((f) => (
                      <div key={f.nombre} className="flex items-baseline justify-between gap-4 border-t border-borde-pildora py-[11px] text-[15px]">
                        <dt className="text-tinta-suave">{f.nombre}</dt>
                        <dd className="whitespace-nowrap font-semibold">{f.valor}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
              ) : null}
            </div>

            {activos.length ? (
              <section aria-labelledby="titulo-escalas" className="mt-[clamp(40px,4.4vw,60px)]">
                <div className="flex items-baseline justify-between gap-4">
                  <h2 id="titulo-escalas" className="text-[clamp(24px,2.2vw,30px)] font-semibold leading-[1.15] tracking-[-0.025em]">Escalas y acuerdos</h2>
                  <Link href="/acuerdos" className={LINK}>Ver todos</Link>
                </div>
                <div className={enColumnas ? "mt-5 grid grid-cols-[repeat(auto-fill,minmax(min(260px,100%),1fr))] gap-[18px]" : "mt-5 grid grid-cols-[repeat(auto-fit,minmax(min(280px,100%),1fr))] gap-5"}>
                  {activos.map((c) => (
                    <TarjetaConvenio key={c.id} convenio={c} ultimoAcuerdo={ultimosAcuerdos[c.id]} escala={escalas[c.id]} />
                  ))}
                </div>
              </section>
            ) : null}

            {/* Herramientas: salen de lib/herramientas.js. Antes la del Panel
                Empleador era un <Link> escrito a mano acá, así que sumar una
                calculadora nueva implicaba editar la portada. Hoy no hay ninguna
                disponible, así que esta sección directamente no se dibuja: no
                queda un título huérfano. */}
            {herramientas.length > 0 ? (
              <section aria-labelledby="titulo-herramientas" className="mt-10">
                <h2 id="titulo-herramientas" className={TITULO}>
                  Otras herramientas
                </h2>
                <div className="mt-4 grid grid-cols-[repeat(auto-fit,minmax(min(300px,100%),1fr))] gap-5">
                  {herramientas.map((h) => (
                    <TarjetaHerramienta key={h.id} herramienta={h} />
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
