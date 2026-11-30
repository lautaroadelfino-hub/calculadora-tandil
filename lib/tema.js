// lib/tema.js
// El modo noche: qué eligió la persona, dónde queda guardado y cómo se aplica.
//
// POR QUÉ EXISTE (29/11/2026): el dueño pidió un interruptor arriba para
// prender y apagar el modo noche. Cómo funciona:
// - La elección se guarda en este navegador (localStorage, "liquidar:tema").
//   Sin nada guardado el sitio se ve de día, como lo diseñó el dueño: no
//   sigue al modo oscuro del teléfono, se prende con el interruptor.
// - De noche el <html> lleva data-tema="noche". De ese atributo cuelgan todos
//   los colores de noche (app/globals.css): ninguna pantalla pregunta por el
//   tema.
// - Para que la página no parpadee en blanco al cargar, el atributo lo pone un
//   guion mínimo en el <head> (GUION_DEL_TEMA, lo incluye app/layout.js), que
//   corre antes de que el navegador pinte nada. React llega después.
// - El panel de administración no tiene modo noche: se ve siempre igual.
//
// Nada de acá toca el recibo que se imprime: los colores de noche son sólo de
// pantalla.

export const CLAVE_DEL_TEMA = "liquidar:tema";
export const ATRIBUTO_DEL_TEMA = "data-tema";

/** El color que el celular le pone a la barra del navegador (meta theme-color): el del fondo de la página. */
export const COLOR_DEL_NAVEGADOR = { dia: "#FFFFFF", noche: "#0E0F11" };

// De día vale el <meta name="theme-color"> que manda el servidor
// (app/layout.js). De noche se agrega OTRO, con este id y primero en el
// <head>: el navegador toma el primero que encuentra. No se le cambia el valor
// al del servidor porque ese meta es de React, que al navegar lo vuelve a
// dejar en blanco (pasó en las pruebas del 29/11/2026, al ir de /admin a
// /login con la noche elegida).
export const META_DE_NOCHE = "color-del-navegador-de-noche";

/** El panel de administración se ve siempre de día. */
export function sinModoNoche(pathname) {
  const ruta = pathname || "";
  return ruta === "/admin" || ruta.startsWith("/admin/");
}

// Si el navegador no deja guardar (modo privado estricto, almacenamiento
// bloqueado o lleno), la elección dura lo que dura la página abierta: queda
// acá. Cuando sí se pudo guardar, esto vuelve a null y manda lo guardado.
//
// QUÉ CAMBIÓ Y POR QUÉ (30/11/2026): antes lo de acá valía también cuando el
// navegador guardaba bien y no había nada guardado. Si la persona borraba los
// datos del sitio con la noche prendida, la pestaña abierta seguía de noche:
// leía "nada guardado" y caía en la noche que había quedado acá (lo encontró
// la revisión del 29/11/2026).
let sinPoderGuardar = null;

/** Lo que eligió la persona: "noche" o "dia". Sin nada elegido, "dia". */
export function temaElegido() {
  if (sinPoderGuardar) return sinPoderGuardar;
  try {
    return window.localStorage.getItem(CLAVE_DEL_TEMA) === "noche" ? "noche" : "dia";
  } catch {
    return "dia";
  }
}

export function guardarTema(tema) {
  const elegido = tema === "noche" ? "noche" : "dia";
  try {
    window.localStorage.setItem(CLAVE_DEL_TEMA, elegido);
    sinPoderGuardar = null;
  } catch {
    sinPoderGuardar = elegido;
  }
}

/** ¿La página se está viendo de noche? Lo dice el atributo del <html>. */
export function estaDeNoche() {
  return typeof document !== "undefined" && document.documentElement.getAttribute(ATRIBUTO_DEL_TEMA) === "noche";
}

const oyentes = new Set();

/** Para enterarse de cada cambio de día a noche o al revés. Devuelve cómo dejar de escuchar. */
export function alCambiarElTema(oyente) {
  oyentes.add(oyente);
  return () => oyentes.delete(oyente);
}

/**
 * Deja la página de día o de noche: el atributo del <html> y el color de la
 * barra del navegador. Devuelve si quedó de noche.
 * @param tema      "noche" o "dia" (lo elegido).
 * @param pathname  La página: en el panel de administración queda siempre de día.
 */
export function aplicarTema(tema, pathname = window.location.pathname) {
  const noche = tema === "noche" && !sinModoNoche(pathname);
  const raiz = document.documentElement;
  const estaba = estaDeNoche();
  if (noche) raiz.setAttribute(ATRIBUTO_DEL_TEMA, "noche");
  else raiz.removeAttribute(ATRIBUTO_DEL_TEMA);

  let meta = document.getElementById(META_DE_NOCHE);
  if (noche) {
    if (!meta) {
      meta = document.createElement("meta");
      meta.id = META_DE_NOCHE;
      meta.name = "theme-color";
      meta.content = COLOR_DEL_NAVEGADOR.noche;
    }
    // Primero en el <head>, también si React agregó algo adelante.
    if (document.head.firstChild !== meta) document.head.prepend(meta);
  } else if (meta) {
    meta.remove();
  }

  if (estaba !== noche) for (const oyente of [...oyentes]) oyente();
  return noche;
}

/**
 * Hace un cambio de tema con un fundido corto de toda la página, donde el
 * navegador lo sabe hacer (document.startViewTransition); si no, o si la
 * persona pidió menos movimiento, de golpe. Es para el clic en el
 * interruptor: sin esto la página saltaba de un color al otro mientras las
 * píldoras, que tienen su propia transición, cambiaban más despacio.
 * El fundido tapa la página unos 250 ms; el cambio se hace igual aunque el
 * navegador lo cancele.
 */
export function conFundido(cambio) {
  let conMenosMovimiento = false;
  try {
    conMenosMovimiento = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    /* sin matchMedia no hay a quién preguntarle */
  }
  if (conMenosMovimiento || typeof document.startViewTransition !== "function") {
    cambio();
    return;
  }
  let hecho = false;
  const unaVez = () => {
    if (hecho) return;
    hecho = true;
    cambio();
  };
  try {
    const fundido = document.startViewTransition(unaVez);
    // Si el navegador cancela el fundido (otro clic enseguida, la pestaña
    // escondida) estas promesas fallan: no es un error, el cambio ya se hizo.
    for (const promesa of [fundido?.ready, fundido?.finished, fundido?.updateCallbackDone]) promesa?.catch?.(() => {});
  } catch {
    unaVez();
  }
}

/**
 * Lo mismo que aplicarTema(temaElegido()), escrito como texto para el <head>:
 * corre mientras el navegador lee la página, antes del primer pintado, y por
 * eso no puede importar nada. Si algo falla (sin localStorage), la página
 * queda de día. test/ui/modoNoche.test.jsx comprueba que haga lo mismo que
 * las funciones de arriba.
 */
export const GUION_DEL_TEMA = `(function(){try{var d=document,p=location.pathname;if(localStorage.getItem(${JSON.stringify(
  CLAVE_DEL_TEMA
)})==="noche"&&p!=="/admin"&&p.indexOf("/admin/")!==0){d.documentElement.setAttribute(${JSON.stringify(
  ATRIBUTO_DEL_TEMA
)},"noche");var m=d.createElement("meta");m.id=${JSON.stringify(META_DE_NOCHE)};m.name="theme-color";m.content=${JSON.stringify(
  COLOR_DEL_NAVEGADOR.noche
)};d.head.prepend(m)}}catch(e){}})()`;
