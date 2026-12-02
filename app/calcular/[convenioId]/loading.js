// app/calcular/[convenioId]/loading.js
// Lo que se ve mientras el servidor arma la calculadora: al tocar una tarjeta
// de la portada, la pantalla responde en el acto en vez de quedarse muda hasta
// que el edge termine de leer Firestore. Es la silueta del encabezado, del
// formulario y del recibo, sin texto que después haya que reemplazar.
//
// QUÉ CAMBIÓ Y POR QUÉ (1/12/2026): la silueta era la de la calculadora de
// antes (gris, en una columna de 1152 px en el medio) y al llegar la de verdad
// todo cambiaba de lugar. Ahora tiene el ancho, las dos columnas, las píldoras
// y las tarjetas de la calculadora nueva (Fase 4, docs/diseno.md), con los
// colores por su función. Con animaciones reducidas no late.
export default function CargandoCalculadora() {
  return (
    <div className="mx-auto mb-16 w-full max-w-[1536px] animate-pulse motion-reduce:animate-none" aria-busy="true" aria-live="polite">
      <span className="sr-only">Cargando la calculadora…</span>
      {/* El título (en el celular ocupa dos renglones) y las tres píldoras del convenio. */}
      <div className="h-[4.5rem] w-[30rem] max-w-full rounded-[12px] bg-hoja sm:h-10" />
      <div className="mt-4 flex flex-wrap gap-2">
        <div className="h-11 w-[92px] rounded-full bg-hoja" />
        <div className="h-11 w-[104px] rounded-full bg-hoja" />
        <div className="h-11 w-[116px] rounded-full bg-hoja" />
      </div>
      {/* Las mismas dos columnas que la calculadora: el formulario y el recibo. */}
      <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,5fr)] xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="h-[30rem] rounded-tarjeta border border-linea bg-papel" />
        <div className="hidden h-[30rem] rounded-tarjeta border border-linea bg-papel lg:block" />
      </div>
    </div>
  );
}
