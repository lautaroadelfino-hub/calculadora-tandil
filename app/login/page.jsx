// ==========================
// app/login/page.jsx
// ==========================
// QUÉ CAMBIÓ Y POR QUÉ (2/12/2026): la piel del rediseño (Fase 4,
// docs/diseno.md). Era la última pantalla con la de antes: fondo gris, tarjeta
// con sombra pesada, campos de 42 px con el foco azul y un botón casi negro.
// Ahora usa la tarjeta, los campos de 48 px con letra de 16 (con menos, el
// iPhone agranda la página al tocarlos) y el botón en píldora del resto del
// sitio, con los colores por función: de noche cambia sola. No cambian los
// textos ni lo que hace. De paso, cada etiqueta quedó atada a su campo (antes
// un lector de pantalla no decía qué se estaba escribiendo) y el error se
// anuncia.
"use client";
import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { signInWithEmailAndPassword } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { marcarSesion } from "@/lib/sesion";
import { TARJETA, FOCO } from "@/components/piel";

/** Los campos, como los de la calculadora. */
const CAMPO =
  "min-h-12 w-full rounded-[14px] border-[1.5px] border-borde-pildora bg-papel px-3.5 text-[16px] text-tinta outline-none transition-[border-color] duration-[180ms] placeholder:text-tinta-suave hover:border-borde-hover focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-principal motion-reduce:transition-none";
const ETIQUETA = "mb-1.5 block text-[15px] font-medium text-tinta";
/** El botón lleno del sitio, a todo el ancho y con la altura de los campos. */
const BOTON =
  `mt-4 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-principal px-[18px] text-[16px] font-bold text-sobre-principal transition-[background-color] duration-[180ms] hover:bg-principal-hover motion-reduce:transition-none ${FOCO}`;

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState('');
  const router = useRouter();

  const submit = async (e) => {
    e.preventDefault();
    setMsg('');

    try {
      // 1. Le pasamos el mail y la contraseña directamente a los servidores de Firebase
      await signInWithEmailAndPassword(auth, email, password);
      marcarSesion();

      // 2. Si las credenciales son correctas, Firebase guarda la sesión y te manda al panel
      router.push('/admin');

    } catch (error) {
      console.error("Error al iniciar sesión:", error);
      // Firebase devuelve distintos errores (mail no existe, contraseña mal, etc)
      setMsg('Email o contraseña incorrectos.');
    }
  };

  return (
    <div className="flex min-h-[calc(100svh-var(--h-header)-5rem)] items-center justify-center">
      <div className={`${TARJETA} w-full max-w-md p-6 sm:p-8`}>
        <h1 className="mb-6 text-center text-[clamp(24px,3vw,30px)] font-semibold leading-[1.1] tracking-[-0.02em] text-tinta">Acceso Administrador</h1>

        <form onSubmit={submit} className="space-y-5">
          <div>
            <label htmlFor="email" className={ETIQUETA}>Email</label>
            <input
              id="email"
              className={CAMPO}
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="admin@ejemplo.com"
              type="email"
              required
            />
          </div>

          <div>
            <label htmlFor="password" className={ETIQUETA}>Contraseña</label>
            <input
              id="password"
              className={CAMPO}
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="••••••••"
              required
            />
          </div>

          <button type="submit" className={BOTON}>
            Ingresar al Panel
          </button>

          {msg && (
            <div role="alert" className="mt-4 rounded-[14px] border border-rose-300 bg-rose-50 px-3 py-2.5 text-center text-[14px] font-medium text-rose-800">
              {msg}
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
