// @vitest-environment jsdom
// test/ui/marco.test.jsx
// El marco de cada página (components/Marco.jsx): la barra de arriba y el
// <main id="contenido">. La portada trae los suyos (la barra va adentro de su
// escenario); el resto del sitio usa los del marco. En cualquier página tiene
// que haber UNA barra y UN <main id="contenido">, que es adonde lleva "Saltar
// al contenido" (app/layout.js).

import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, within, cleanup } from "@testing-library/react";

const ruta = vi.hoisted(() => ({ actual: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => ruta.actual }));
// `prefetch` no pasa al <a>: el Link de Next tampoco lo escribe, y el del
// sitio (components/Link.jsx) lo manda siempre.
vi.mock("next/link", () => ({
  default: ({ href, children, prefetch, ...resto }) => (
    <a href={href} {...resto}>
      {children}
    </a>
  ),
}));

import Marco from "../../components/Marco.jsx";
import Portada from "../../components/Portada.jsx";

afterEach(() => {
  cleanup();
  ruta.actual = "/";
});

const CONVENIOS = [
  { id: "comercio-cct-130-75", nombre: "Empleados de Comercio", cct: "130/75", ultimo_periodo_nombre: "Diciembre 2026" },
  { id: "camioneros-cct-40-89", nombre: "Camioneros", cct: "40/89", ultimo_periodo_nombre: "Noviembre 2026" },
];

describe("en la portada", () => {
  it("el marco no agrega nada: ni barra ni <main>", () => {
    render(
      <Marco>
        <p>contenido de la portada</p>
      </Marco>
    );
    expect(screen.queryByRole("banner")).toBeNull();
    expect(screen.queryByRole("main")).toBeNull();
    expect(screen.getByText("contenido de la portada")).toBeTruthy();
  });

  it("con la portada adentro queda una sola barra (la del escenario) y un solo <main id=\"contenido\">", () => {
    render(
      <Marco>
        <Portada convenios={CONVENIOS} />
      </Marco>
    );
    expect(screen.getAllByRole("banner")).toHaveLength(1);
    expect(screen.getByRole("banner").dataset.variante).toBe("escenario");
    expect(screen.getAllByRole("main")).toHaveLength(1);
    expect(document.querySelectorAll("#contenido")).toHaveLength(1);
    expect(screen.getByRole("main").id).toBe("contenido");
  });
});

describe("en el resto del sitio", () => {
  const OTRAS = ["/acuerdos", "/acuerdos/camioneros-cct-40-89", "/novedades", "/calcular/comercio-cct-130-75", "/login", "/una-pagina-que-no-existe"];

  it.each(OTRAS)("%s lleva la barra pegada y el contenido adentro de <main id=\"contenido\">", (donde) => {
    ruta.actual = donde;
    render(
      <Marco>
        <h1>Una página</h1>
      </Marco>
    );
    expect(screen.getAllByRole("banner")).toHaveLength(1);
    expect(screen.getByRole("banner").dataset.variante).toBe("barra");
    const principal = screen.getByRole("main");
    expect(principal.id).toBe("contenido");
    expect(document.querySelectorAll("#contenido")).toHaveLength(1);
    expect(within(principal).getByRole("heading", { level: 1 }).textContent).toBe("Una página");
    // La barra va antes y afuera del contenido: es lo que "Saltar al contenido" saltea.
    expect(principal.contains(screen.getByRole("banner"))).toBe(false);
    expect(screen.getByRole("banner").compareDocumentPosition(principal) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
