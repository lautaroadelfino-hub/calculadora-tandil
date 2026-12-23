// app/page.js
// La portada se arma en el servidor (edge de Cloudflare): lee los convenios,
// sus acuerdos y escalas, las novedades y los valores del mes por la API REST
// de Firestore (lib/datosPortada.js) y entrega el HTML con las tarjetas
// puestas. El navegador no baja el SDK de Firebase para pintarla. Las
// lecturas se cachean en el edge un minuto (ver lib/firestoreRest.js).
//
// QUÉ CAMBIÓ Y POR QUÉ (21/12/2026): la metadata y la página comparten la
// lectura de los convenios (conveniosDePortada). Cada una hacía la suya y la
// página ganaba siempre: el título, la descripción y el canonical de la
// portada salían al final del <body> (medido en liquidar.ar, 5 de 5 pedidos;
// el porqué, en app/calcular/[convenioId]/layout.js).
import { cache } from "react";
import Portada from "@/components/Portada";
import JsonLd from "@/components/JsonLd";
import { listarColeccion } from "@/lib/firestoreRest";
import { cargarPortada } from "@/lib/datosPortada";
import { ordenarConvenios } from "@/lib/directorio";
import { metadataDePagina, tituloDeConvenio } from "@/lib/metadataConvenio";
import { jsonLdSitio } from "@/lib/jsonLd";

export const runtime = "edge";

// Lo que la portada usa de cada convenio; el resto del
// documento (reglas, inputs) pesa treinta veces más y acá no hace falta.
const CAMPOS_DE_TARJETA = ["nombre", "cct", "sector", "activo", "descripcion", "ultimo_periodo", "ultimo_periodo_nombre"];

/** Los convenios de la portada, leídos una sola vez por pedido: para la descripción y para las tarjetas. */
const conveniosDePortada = cache(() => listarColeccion("convenios", { campos: CAMPOS_DE_TARJETA }));

const DESCRIPCION_FIJA =
  "Calculadora de sueldo por convenio colectivo: Camioneros (CCT 40/89), Empleados de Comercio (CCT 130/75) y Gastronómicos UTHGRA (CCT 389/04). Escalas actualizadas, antigüedad, horas extras, aguinaldo, aportes y costo del empleador. Gratis y sin registro.";

/**
 * La descripción nombra los convenios que hay cargados, en vez de una lista
 * escrita a mano que envejece.
 */
export async function generateMetadata() {
  let description = DESCRIPCION_FIJA;
  try {
    const convenios = ordenarConvenios((await conveniosDePortada()).filter((c) => c.activo !== false));
    if (convenios.length) {
      const nombres = convenios.map((c) => tituloDeConvenio(c)).join(", ");
      const mes = convenios.find((c) => c.ultimo_periodo_nombre)?.ultimo_periodo_nombre;
      description = `Calculadora de sueldo por convenio colectivo: ${nombres}. Escalas ${mes ? `de ${mes}` : "actualizadas"}, antigüedad, horas extras, aguinaldo, aportes y costo del empleador. Gratis y sin registro.`;
    }
  } catch {
    // Sin red: queda la descripción fija.
  }
  return metadataDePagina({ description, canonical: "/" });
}

export default async function Home() {
  let datos = null;
  try {
    datos = await cargarPortada(conveniosDePortada);
  } catch (error) {
    // Un error de red no es lo mismo que "todavía no hay convenios publicados":
    // la portada lo distingue y ofrece recargar.
    console.error("No se pudieron leer los convenios:", error);
  }
  return (
    <>
      {/* Una portada sin datos por un fallo de red no es la portada: que Google no la indexe. */}
      {datos ? null : <meta name="robots" content="noindex, nofollow" />}
      <JsonLd datos={jsonLdSitio()} />
      <Portada {...(datos || { fallo: true })} />
    </>
  );
}
