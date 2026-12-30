// lib/avisoDeVisita.js
// La parte del contador de visitas que corre en el navegador: avisa que
// alguien entró o que vio un recibo. Qué se cuenta y cómo está explicado en
// lib/visitas.js; si suma o no lo decide el servidor (app/api/visitas/route.js).
//
// Lo cargan todas las páginas, así que no trae nada más que esto.
import { hoyArgentina } from "./periodos.js";
import { haySesionMarcada } from "./sesion.js";

export const RUTA = "/api/visitas";
/** Cuánto se espera al servidor antes de dar el aviso por perdido. */
const TOPE_MS = 15000;

// Lo que esta página ya avisó, y qué día: "entro" o el id de un convenio. El
// recibo se recalcula solo con cada cambio y no hay que avisar cada vez. Si un
// aviso se pierde (sin señal), no se repite: se cuenta en la página siguiente.
const avisados = new Map();
let fila = Promise.resolve();

/**
 * Lo que no se cuenta y sólo se sabe acá: el panel y quien lo tiene abierto
 * (el dueño mirando su sitio), un navegador manejado por un programa, y uno
 * que no guarda cookies (contaría como otra persona en cada página).
 */
function seCuenta() {
  return (
    !/^\/(admin|login)(\/|$)/.test(window.location.pathname) &&
    !haySesionMarcada() &&
    navigator.webdriver !== true &&
    navigator.cookieEnabled !== false
  );
}

function avisar(que, aviso) {
  const hoy = hoyArgentina();
  if (avisados.get(que) === hoy || !seCuenta()) return;
  avisados.set(que, hoy);
  const mandar = () =>
    fetch(RUTA, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(aviso),
      keepalive: true, // sale aunque la persona se vaya de la página
      signal: AbortSignal.timeout?.(TOPE_MS),
    });
  // De a uno, también entre pestañas: el segundo aviso tiene que llevar la
  // cookie que dejó el primero. Un link compartido avisa las dos cosas casi
  // juntas, y al abrir el navegador pueden volver varias pestañas a la vez:
  // sin la fila, la misma persona contaría dos veces.
  fila = fila.then(() => (navigator.locks ? navigator.locks.request("liquidar:visitas", mandar) : mandar())).catch(() => {});
}

/** Alguien entró al sitio. */
export const avisarEntrada = () => avisar("entro", {});

/** Alguien vio un recibo de este convenio. */
export const avisarCalculo = (convenioId) => avisar(convenioId, { convenio: convenioId });
