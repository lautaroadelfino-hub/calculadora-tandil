// @vitest-environment jsdom
// test/ui/login.test.jsx
// El acceso al panel (/login) y el panelcito flotante de admin, con la piel
// del rediseño (Fase 4, 2/12/2026). La regla de la fase: cambia la piel, no
// los textos ni lo que hace. Acá se mira eso: que dice lo mismo, que entra y
// falla igual que antes, y lo que la piel trajo (cada etiqueta atada a su
// campo, el error anunciado, los campos y botones del sitio).
//
// Firebase y la navegación se reemplazan enteros: nada sale a la red.

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";

const navegacion = vi.hoisted(() => ({ push: vi.fn(), params: new URLSearchParams() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: navegacion.push }),
  useSearchParams: () => navegacion.params,
}));
const firebase = vi.hoisted(() => ({ entrar: vi.fn(), usuario: null }));
vi.mock("firebase/auth", () => ({
  signInWithEmailAndPassword: firebase.entrar,
  onAuthStateChanged: (_auth, avisar) => {
    avisar(firebase.usuario);
    return () => {};
  },
  signOut: vi.fn(async () => {}),
}));
vi.mock("@/lib/firebase", () => ({ auth: { deMentira: true } }));
const sesion = vi.hoisted(() => ({ marcada: false, marcar: vi.fn(), borrar: vi.fn() }));
vi.mock("@/lib/sesion", () => ({
  marcarSesion: sesion.marcar,
  haySesionMarcada: () => sesion.marcada,
  borrarMarcaDeSesion: sesion.borrar,
}));

import Login from "../../app/login/page.jsx";
import AuthNavFloating from "../../components/AuthNavFloating.jsx";

afterEach(cleanup);
beforeEach(() => {
  navegacion.push.mockClear();
  navegacion.params = new URLSearchParams();
  firebase.entrar.mockReset();
  firebase.usuario = null;
  sesion.marcada = false;
  sesion.marcar.mockClear();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("el acceso al panel (/login)", () => {
  const cargar = (email, clave) => {
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: email } });
    fireEvent.change(screen.getByLabelText("Contraseña"), { target: { value: clave } });
    fireEvent.click(screen.getByRole("button", { name: "Ingresar al Panel" }));
  };

  it("dice lo mismo que antes: el título, las dos etiquetas, los ejemplos y el botón", () => {
    render(<Login />);
    expect(screen.getByRole("heading", { level: 1, name: "Acceso Administrador" })).toBeTruthy();
    expect(screen.getByLabelText("Email").getAttribute("placeholder")).toBe("admin@ejemplo.com");
    expect(screen.getByLabelText("Contraseña").getAttribute("placeholder")).toBe("••••••••");
    expect(screen.getByRole("button", { name: "Ingresar al Panel" }).getAttribute("type")).toBe("submit");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("cada etiqueta está atada a su campo, y los dos siguen siendo obligatorios y de su tipo", () => {
    render(<Login />);
    const email = screen.getByLabelText("Email");
    const clave = screen.getByLabelText("Contraseña");
    expect(email.getAttribute("type")).toBe("email");
    expect(clave.getAttribute("type")).toBe("password");
    expect(email.required).toBe(true);
    expect(clave.required).toBe(true);
  });

  it("con los datos bien: entra con Firebase, marca la sesión y va al panel", async () => {
    firebase.entrar.mockResolvedValue({});
    render(<Login />);
    cargar("alguien@ejemplo.com", "una-clave-de-prueba");
    await vi.waitFor(() => expect(navegacion.push).toHaveBeenCalledWith("/admin"));
    expect(firebase.entrar).toHaveBeenCalledWith({ deMentira: true }, "alguien@ejemplo.com", "una-clave-de-prueba");
    expect(sesion.marcar).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("con los datos mal: no entra, y lo dice con el mismo texto, anunciado", async () => {
    firebase.entrar.mockRejectedValue(new Error("auth/invalid-credential"));
    render(<Login />);
    cargar("alguien@ejemplo.com", "otra-clave");
    const aviso = await screen.findByRole("alert");
    expect(aviso.textContent).toBe("Email o contraseña incorrectos.");
    expect(navegacion.push).not.toHaveBeenCalled();
    expect(sesion.marcar).not.toHaveBeenCalled();
  });

  it("al volver a intentar, el aviso de antes se va", async () => {
    firebase.entrar.mockRejectedValueOnce(new Error("auth/invalid-credential")).mockResolvedValueOnce({});
    render(<Login />);
    cargar("alguien@ejemplo.com", "otra-clave");
    await screen.findByRole("alert");
    cargar("alguien@ejemplo.com", "una-clave-de-prueba");
    await vi.waitFor(() => expect(navegacion.push).toHaveBeenCalledWith("/admin"));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("lleva la piel del sitio: campos de 48 px con letra de 16, botón en píldora a todo el ancho y los colores por función", () => {
    const { container } = render(<Login />);
    for (const campo of [screen.getByLabelText("Email"), screen.getByLabelText("Contraseña")]) {
      expect(campo.className).toContain("min-h-12");
      expect(campo.className).toContain("text-[16px]");
      expect(campo.className).toContain("border-borde-pildora");
      expect(campo.className).toContain("focus-visible:outline-principal");
    }
    const boton = screen.getByRole("button", { name: "Ingresar al Panel" });
    for (const clase of ["rounded-full", "bg-principal", "text-sobre-principal", "w-full", "min-h-12", "focus-visible:outline-principal"]) expect(boton.className).toContain(clase);
    const tarjeta = screen.getByRole("heading", { level: 1 }).parentElement;
    for (const clase of ["bg-papel", "border-linea", "shadow-tarjeta-compacta"]) expect(tarjeta.className).toContain(clase);
    // Nada de la piel de antes.
    expect(container.innerHTML).not.toMatch(/gray-|slate-|blue-|shadow-lg/);
  });
});

describe("el panelcito flotante de admin", () => {
  it("cerrado no dibuja nada: no deja botones invisibles en el camino del Tab", () => {
    const { container } = render(<AuthNavFloating />);
    expect(container.innerHTML).toBe("");
  });

  it("abierto con ?admin=1 y sin sesión: un solo link, 'Ingresar', a /login", () => {
    navegacion.params = new URLSearchParams("admin=1");
    render(<AuthNavFloating />);
    const link = screen.getByRole("link", { name: "Ingresar" });
    expect(link.getAttribute("href")).toBe("/login");
    expect(screen.queryByRole("link", { name: "Admin" })).toBeNull();
    for (const clase of ["rounded-full", "border-borde-pildora", "bg-papel", "min-h-11", "focus-visible:outline-principal"]) expect(link.className).toContain(clase);
  });

  it("abierto y con sesión: 'Admin' (el botón lleno) y 'Salir'", async () => {
    navegacion.params = new URLSearchParams("panel=auth");
    sesion.marcada = true;
    firebase.usuario = { uid: "de-prueba" };
    render(<AuthNavFloating />);
    const admin = await screen.findByRole("link", { name: "Admin" });
    expect(admin.getAttribute("href")).toBe("/admin");
    for (const clase of ["rounded-full", "bg-principal", "text-sobre-principal"]) expect(admin.className).toContain(clase);
    const salir = screen.getByRole("button", { name: "Salir" });
    expect(salir.className).toContain("border-borde-pildora");
    expect(screen.queryByRole("link", { name: "Ingresar" })).toBeNull();
  });

  it("es una píldora de papel pegada abajo a la derecha, sin los colores de antes", () => {
    navegacion.params = new URLSearchParams("admin=1");
    const { container } = render(<AuthNavFloating />);
    const fija = container.firstElementChild;
    for (const clase of ["fixed", "bottom-3", "right-3"]) expect(fija.className).toContain(clase);
    for (const clase of ["rounded-full", "border-linea", "bg-papel"]) expect(fija.firstElementChild.className).toContain(clase);
    expect(container.innerHTML).not.toMatch(/gray-|emerald-|bg-white\//);
  });
});
