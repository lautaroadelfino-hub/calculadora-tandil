// @vitest-environment jsdom
// test/ui/header.test.jsx
// La barra de arriba (components/Header.jsx): los links en píldoras, las dos
// variantes (la del escenario de la portada y la pegada del resto del sitio)
// y el menú del celular.
//
// QUÉ CAMBIÓ Y POR QUÉ (28/11/2026): con el rediseño "Portada D", con hasta
// tres links van en fila también en el celular y ya no hay menú que abrir. El
// menú desplegable queda para el día en que haya cuatro links o más, así que
// sus tests (que no cambiaron lo que exigen) ahora dibujan la barra con
// cuatro: con los tres de hoy ese botón no existe.

import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, within, fireEvent, cleanup, act } from "@testing-library/react";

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

import Header, { LINKS_EN_FILA } from "../../components/Header.jsx";
import { LINKS_NAVEGACION } from "../../lib/herramientas.js";

afterEach(() => {
  cleanup();
  ruta.actual = "/";
});

// Un link más que los que entran en fila: con esto aparece el menú del celular.
const CON_UNO_DE_MAS = [...LINKS_NAVEGACION, { href: "/aguinaldo", texto: "Aguinaldo" }];

const botonDelMenu = () => screen.getByRole("button", { name: /menú/ });

describe("los links, en fila", () => {
  it("con los tres links de hoy no hay menú que abrir: van en fila también en el celular", () => {
    expect(LINKS_NAVEGACION.length).toBeLessThanOrEqual(LINKS_EN_FILA);
    render(<Header />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(document.getElementById("mobile-menu")).toBeNull();
    // Una sola navegación, con los links una sola vez y en el orden de siempre.
    const navegacion = screen.getByRole("navigation", { name: "Principal" });
    expect(within(navegacion).getAllByRole("link").map((a) => [a.getAttribute("href"), a.textContent])).toEqual(
      LINKS_NAVEGACION.map((l) => [l.href, l.texto])
    );
  });

  it("hasta tres links van en fila; con uno más, el celular usa el menú", () => {
    expect(LINKS_EN_FILA).toBe(3);
    const links = (cuantos) => Array.from({ length: cuantos }, (_, i) => ({ href: `/pagina-${i}`, texto: `Página ${i}` }));
    for (const variante of ["barra", "escenario"]) {
      render(<Header variante={variante} links={links(LINKS_EN_FILA)} />);
      expect(screen.queryByRole("button", { name: /menú/ }), variante).toBeNull();
      expect(screen.getAllByRole("navigation")).toHaveLength(1);
      cleanup();

      render(<Header variante={variante} links={links(LINKS_EN_FILA + 1)} />);
      expect(screen.getByRole("button", { name: /menú/ }), variante).toBeTruthy();
      // La fila de la compu y el menú del celular: los mismos links en los dos.
      expect(screen.getAllByRole("navigation", { hidden: true })).toHaveLength(2);
      cleanup();
    }
  });

  it("el link de la página en la que se está lo dice (aria-current)", () => {
    const actual = () => screen.getAllByRole("link").filter((a) => a.getAttribute("aria-current") === "page").map((a) => a.textContent);
    render(<Header />);
    expect(actual()).toEqual(["Calculadora"]);
    cleanup();

    // Una calculadora es parte de "Calculadora"; la página de un convenio, de su sección.
    for (const [donde, link] of [
      ["/calcular/comercio-cct-130-75", "Calculadora"],
      ["/acuerdos", "Acuerdos"],
      ["/acuerdos/camioneros-cct-40-89", "Acuerdos"],
      ["/novedades/comercio-cct-130-75", "Novedades"],
    ]) {
      ruta.actual = donde;
      render(<Header />);
      expect(actual(), donde).toEqual([link]);
      cleanup();
    }

    // En una página que no es de ninguna sección, ninguno.
    ruta.actual = "/login";
    render(<Header />);
    expect(actual()).toEqual([]);
  });
});

describe("la marca", () => {
  it("lleva al inicio y se llama LiquidAR", () => {
    render(<Header />);
    const marca = screen.getByRole("link", { name: "LiquidAR, inicio" });
    expect(marca.getAttribute("href")).toBe("/");
    expect(marca.textContent).toBe("ARLiquidAR");
  });

  it("el isotipo es texto, no una imagen, y un lector de pantalla no lo lee", () => {
    const { container } = render(<Header />);
    expect(container.querySelector("img")).toBeNull();
    const isotipo = within(screen.getByRole("link", { name: "LiquidAR, inicio" })).getByText("AR");
    expect(isotipo.getAttribute("aria-hidden")).toBe("true");
  });
});

describe("las dos variantes", () => {
  it("sin decirle nada es la barra del sitio; la portada le pide la del escenario", () => {
    render(<Header />);
    expect(screen.getByRole("banner").dataset.variante).toBe("barra");
    cleanup();
    render(<Header variante="escenario" />);
    expect(screen.getByRole("banner").dataset.variante).toBe("escenario");
  });

  it("las dos llevan la marca y los mismos links", () => {
    for (const variante of ["barra", "escenario"]) {
      render(<Header variante={variante} />);
      expect(screen.getByRole("link", { name: "LiquidAR, inicio" })).toBeTruthy();
      expect(within(screen.getByRole("navigation", { name: "Principal" })).getAllByRole("link")).toHaveLength(LINKS_NAVEGACION.length);
      cleanup();
    }
  });
});

// La barra va pegada: abierto, el menú seguía tapando la página mientras se
// la desplazaba, y sólo se cerraba con su botón o eligiendo un link.
describe("el menú del celular", () => {
  it("se abre con su botón y se cierra con Escape", () => {
    render(<Header links={CON_UNO_DE_MAS} />);
    expect(botonDelMenu().getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(botonDelMenu());
    expect(botonDelMenu().getAttribute("aria-expanded")).toBe("true");
    fireEvent.keyDown(window, { key: "Escape" });
    expect(botonDelMenu().getAttribute("aria-expanded")).toBe("false");
  });

  it("se cierra al desplazar la página: no queda tapándola", () => {
    render(<Header links={CON_UNO_DE_MAS} />);
    fireEvent.click(botonDelMenu());
    expect(botonDelMenu().getAttribute("aria-expanded")).toBe("true");
    act(() => window.dispatchEvent(new Event("scroll")));
    expect(botonDelMenu().getAttribute("aria-expanded")).toBe("false");
  });

  it("cerrado, desplazar o apretar Escape no hace nada", () => {
    render(<Header links={CON_UNO_DE_MAS} />);
    act(() => window.dispatchEvent(new Event("scroll")));
    fireEvent.keyDown(window, { key: "Escape" });
    expect(botonDelMenu().getAttribute("aria-expanded")).toBe("false");
  });

  it("plegado queda inerte: sus links no reciben el foco", () => {
    render(<Header links={CON_UNO_DE_MAS} />);
    const menu = document.getElementById("mobile-menu");
    expect(menu.hasAttribute("inert")).toBe(true);
    expect(menu.getAttribute("aria-hidden")).toBe("true");
    fireEvent.click(botonDelMenu());
    expect(menu.hasAttribute("inert")).toBe(false);
    expect(menu.getAttribute("aria-hidden")).toBe("false");
  });

  it("elegir un link del menú lo cierra", () => {
    render(<Header links={CON_UNO_DE_MAS} />);
    fireEvent.click(botonDelMenu());
    const menu = document.getElementById("mobile-menu");
    const link = menu.querySelector('a[href="/aguinaldo"]');
    link.addEventListener("click", (e) => e.preventDefault()); // jsdom no navega
    fireEvent.click(link);
    expect(botonDelMenu().getAttribute("aria-expanded")).toBe("false");
  });

  it("existe en las dos variantes cuando los links no entran en fila", () => {
    for (const variante of ["barra", "escenario"]) {
      render(<Header variante={variante} links={CON_UNO_DE_MAS} />);
      expect(botonDelMenu()).toBeTruthy();
      expect(document.getElementById("mobile-menu").querySelectorAll("a")).toHaveLength(CON_UNO_DE_MAS.length);
      cleanup();
    }
  });
});
