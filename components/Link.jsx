// components/Link.jsx
// El <Link> del sitio: el de Next, sin precarga.
//
// POR QUÉ EXISTE (16/12/2026): Next 16 precarga el destino de cada link que
// entra en pantalla, con un pedido que lleva la cabecera
// `next-router-segment-prefetch`. El adaptador con el que Cloudflare arma el
// sitio (@cloudflare/next-on-pages) reescribe ese pedido a
// `/pagina.segments/_tree.segment.rsc`, le saca el `.rsc` del final porque el
// archivo no existe, y ya no lo encuentra: responde la página de "No
// encontramos esta página". Cada visita dejaba un 404 en la consola por cada
// link a la vista (ese día, 11 en la portada y 20 en los acuerdos de
// Camioneros) y otras tantas llamadas de más al worker. Navegar anduvo
// siempre: al tocar un link, Next pide la página sin esa cabecera.
//
// Con `prefetch={false}` Next no precarga ni al entrar en pantalla ni con el
// mouse encima (node_modules/next/dist/docs, "Link Component"), y navegar
// sigue siendo del lado del cliente. Se apagan también las pocas precargas
// que sí llegaban (a otra página del mismo tipo que la que se está viendo,
// que Next pide sin esa cabecera): no traían nada que se viera antes. El día
// que el sitio cambie de adaptador (docs/continuidad.md) se saca de acá y la
// precarga vuelve en todos los links juntos.
//
// Todos los links internos pasan por acá: test/linksSinPrecarga.test.js no
// deja importar `next/link` desde otro archivo.
import LinkDeNext from "next/link";

export default function Link(props) {
  return <LinkDeNext {...props} prefetch={false} />;
}
