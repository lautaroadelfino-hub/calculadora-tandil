// app/calcular/[convenioId]/layout.js
// Decide, ANTES de empezar a mandar la página, si el convenio existe: el 404
// de un id inventado tiene que ser un 404 de verdad (código HTTP), y una vez
// que el servidor empezó a transmitir la página (loading.js la envuelve en
// una frontera de Suspense) el código ya no se puede cambiar. Acá también va
// la metadata, que usa la misma lectura. Si Firestore no responde, no se
// decide nada: la página muestra su aviso y ofrece recargar.
//
// QUÉ CAMBIÓ Y POR QUÉ (21/12/2026): el título lleva el mes que rige
// ("Calculadora de sueldo Camioneros diciembre 2026"), que sale de los meses
// con escala cargada. El layout espera esa lectura aunque no la use: en
// Cloudflare, Next manda el título aparte de la página
// (serveStreamingMetadata, siempre prendido en el runtime edge) y, si la
// página sale primero, el título, la descripción y el canonical quedan al
// final del <body>, donde Google no toma el canonical y WhatsApp no mira. Le
// pasaba a la portada en todos los pedidos. Esperando acá lo mismo que espera
// el título, llegan juntos y van en el <head>.
import { notFound } from "next/navigation";
import { convenioCacheado, esIdDeConvenio, periodoVigente } from "@/lib/datosCalculadora";
import { metadataDeConvenio } from "@/lib/metadataConvenio";

export const runtime = "edge";

/** El convenio y el mes que rige. Sin los meses, el título sale sin el mes. */
const convenioYMes = (convenioId) => Promise.all([convenioCacheado(convenioId), periodoVigente(convenioId).catch(() => null)]);

export async function generateMetadata({ params }) {
  const { convenioId } = await params;
  let convenio = null;
  let periodo = null;
  try {
    if (esIdDeConvenio(convenioId)) [convenio, periodo] = await convenioYMes(convenioId);
  } catch {
    // Sin red: queda "Calculadora", que es verdad igual.
  }
  return metadataDeConvenio(convenio, convenioId, { periodo });
}

export default async function LayoutCalculadora({ params, children }) {
  const { convenioId } = await params;
  if (!esIdDeConvenio(convenioId)) notFound();
  try {
    const [convenio] = await convenioYMes(convenioId);
    if (!convenio) notFound();
  } catch (error) {
    // notFound() se implementa lanzando: hay que dejarlo pasar. Lo demás es
    // Firestore que no respondió, y de eso se encarga la página.
    if (error && typeof error.digest === "string" && error.digest.startsWith("NEXT_")) throw error;
  }
  return children;
}
