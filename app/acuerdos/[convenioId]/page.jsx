// app/acuerdos/[convenioId]/page.jsx
// La escala que rige en un convenio y, abajo, sus acuerdos paritarios y
// escalas, con el archivo de cada uno para descargar. Se arma en el servidor (edge de Cloudflare) leyendo el
// convenio y la colección "acuerdos" por la API REST de Firestore; el navegador
// no baja el SDK de Firebase.
//
// El 404 de un convenio inexistente se decide acá, antes de empezar a mandar la
// página: este segmento no tiene loading.js a propósito, porque con una
// frontera de Suspense el código HTTP ya no se puede cambiar. notFound() lanza,
// así que se llama FUERA del try: adentro, el catch se lo tragaría.
//
// `runtime = "edge"` figura como deprecado en Next 16; se mantiene porque el
// despliegue en Cloudflare Pages lo necesita (ver docs/continuidad.md).
//
// QUÉ CAMBIÓ Y POR QUÉ (1/12/2026): la piel del rediseño (Fase 4). La página
// va al ancho de la barra de arriba, como la calculadora y las novedades: el
// encabezado del convenio ya no salta de lugar al pasar de "Calcular" a
// "Acuerdos". La lista pasó a tarjetas (components/ListaAcuerdos.jsx).
//
// QUÉ CAMBIÓ Y POR QUÉ (21/12/2026): la página se llamaba "Acuerdos y
// escalas" y no mostraba ni un importe: había que bajarse el PDF. Quien
// buscaba "escala salarial comercio diciembre 2026" no nos encontraba, y en
// Google la página estaba en segunda. Ahora empieza por los básicos del mes
// que rige y los de al lado (mesesVigentes, en lib/escalasDeAcuerdo.js), con
// la misma tabla que la página de un acuerdo, y se pone al día sola cuando se
// carga un mes. Los acuerdos siguen abajo, a un toque del botón "Ver los N
// acuerdos". La escala es un agregado: si no se puede leer, o el convenio
// todavía no tiene ninguna, la página es la de antes.
import { notFound } from "next/navigation";
import { convenioCacheado, acuerdosCacheados, cargarEscalaVigente, escalasListadas, esIdDeConvenio } from "@/lib/datosCalculadora";
import { metadataDeAcuerdos } from "@/lib/metadataConvenio";
import { fraseDelBasico } from "@/lib/textoConvenio";
import { jsonLdMigas } from "@/lib/jsonLd";
import { acuerdosPublicados } from "@/lib/acuerdosPublicados";
import EncabezadoConvenio from "@/components/EncabezadoConvenio";
import EscalaDeAcuerdo from "@/components/EscalaDeAcuerdo";
import JsonLd from "@/components/JsonLd";
import ListaAcuerdos from "@/components/ListaAcuerdos";
import SinDatos from "@/components/SinDatos";
import { ANCHO_DE_PAGINA, BOTON_SUAVE, FOCO, TITULO_DE_SECCION } from "@/components/piel";

export const runtime = "edge";

/**
 * La escala que rige, o nada si no se pudo leer: no tumba la página de los
 * acuerdos. Los meses cargados se piden junto con el convenio, no después:
 * no lo necesitan, y es una vuelta menos a la base.
 */
async function escalaDe(convenioId) {
  try {
    const [convenio] = await Promise.all([convenioCacheado(convenioId), escalasListadas(convenioId)]);
    if (!convenio) return { periodo: null, vista: null };
    return await cargarEscalaVigente(convenio, convenioId);
  } catch (error) {
    console.error("Los acuerdos salen sin la escala que rige:", error);
    return { periodo: null, vista: null };
  }
}

export async function generateMetadata({ params }) {
  const { convenioId } = await params;
  let convenio = null;
  try {
    if (esIdDeConvenio(convenioId)) [convenio] = await Promise.all([convenioCacheado(convenioId), escalasListadas(convenioId).catch(() => null)]);
  } catch {
    // Sin red: queda "Acuerdos y escalas", que es verdad igual.
  }
  if (!convenio) return metadataDeAcuerdos(null, convenioId);
  const { periodo, vista } = await escalaDe(convenioId);
  return metadataDeAcuerdos(convenio, convenioId, vista ? { periodo, basico: fraseDelBasico(convenio, vista, periodo) } : {});
}

export default async function PaginaAcuerdos({ params }) {
  const { convenioId } = await params;
  if (!esIdDeConvenio(convenioId)) notFound();
  let convenio;
  let acuerdos;
  try {
    [convenio, acuerdos] = await Promise.all([convenioCacheado(convenioId), acuerdosCacheados(), escalasListadas(convenioId).catch(() => null)]);
  } catch (error) {
    console.error("No se pudieron leer los acuerdos:", error);
    return <SinDatos titulo="No pudimos traer los acuerdos" destino={`/acuerdos/${encodeURIComponent(convenioId)}`} />;
  }
  if (!convenio) notFound();

  const lista = acuerdosPublicados(acuerdos, { convenioId });
  const { vista } = await escalaDe(convenioId);
  return (
    <div className={ANCHO_DE_PAGINA}>
      <JsonLd
        datos={jsonLdMigas([
          { nombre: "Inicio", url: "/" },
          { nombre: "Acuerdos y escalas", url: "/acuerdos" },
          { nombre: convenio.nombre, url: `/acuerdos/${encodeURIComponent(convenioId)}` },
        ])}
      />
      {vista ? (
        <>
          <EncabezadoConvenio convenio={convenio} convenioId={convenioId} activa="acuerdos" titulo={`Escala salarial y acuerdos de ${convenio.nombre}`} />
          <EscalaDeAcuerdo
            vista={vista}
            convenio={convenio}
            convenioId={convenioId}
            accion={
              // La tabla de Camioneros tiene 43 filas: quien viene por un
              // documento llega a la lista sin bajarla entera.
              lista.length ? (
                <a href="#acuerdos" className={`${BOTON_SUAVE} ${FOCO}`}>
                  Ver {lista.length === 1 ? "el acuerdo" : `los ${lista.length} acuerdos`}
                </a>
              ) : null
            }
          />
          <h2 id="acuerdos" className={`mb-4 mt-10 scroll-mt-[calc(var(--h-header)+1rem)] ${TITULO_DE_SECCION}`}>Acuerdos y escalas</h2>
        </>
      ) : (
        <EncabezadoConvenio convenio={convenio} convenioId={convenioId} seccion="Acuerdos y escalas" activa="acuerdos" />
      )}
      {lista.length === 0 ? (
        <p className="text-[15px] text-tinta-suave">Todavía no hay acuerdos cargados.</p>
      ) : (
        <ListaAcuerdos acuerdos={lista} convenioId={convenioId} nivel={vista ? 3 : 2} />
      )}
    </div>
  );
}
