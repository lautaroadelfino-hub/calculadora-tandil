// components/AuthNavFloating.jsx
"use client";
import React from "react";
import { useSearchParams } from "next/navigation";
import { haySesionMarcada, borrarMarcaDeSesion } from "@/lib/sesion";
import { BOTON_PRINCIPAL, BOTON_SUAVE, FOCO } from "@/components/piel";

export default function AuthNavFloating() {
  const [user, setUser] = React.useState(null);
  const [loading, setLoading] = React.useState(true);
  const [signingOut, setSigningOut] = React.useState(false);
  const [open, setOpen] = React.useState(false);
  const params = useSearchParams();

  // Sesión de Firebase (la misma que usa /admin y /login)
  // Firebase Auth se carga sólo en el navegador donde alguien entró a /admin
  // (ver lib/sesion.js): el resto de los visitantes no baja el SDK.
  React.useEffect(() => {
    if (!haySesionMarcada()) { setLoading(false); return; }
    let desuscribir = () => {};
    let vigente = true;
    Promise.all([import("@/lib/firebase"), import("firebase/auth")])
      .then(([{ auth }, { onAuthStateChanged }]) => {
        if (!vigente) return;
        if (!auth) { setLoading(false); return; }
        desuscribir = onAuthStateChanged(auth, (u) => {
          setUser(u || null);
          setLoading(false);
          if (!u) borrarMarcaDeSesion();
        });
      })
      .catch(() => { if (vigente) setLoading(false); });
    return () => { vigente = false; desuscribir(); };
  }, []);

  // Abrir con query secreta (?admin=1 o ?panel=auth)
  React.useEffect(() => {
    if (params.get("admin") === "1" || params.get("panel") === "auth") setOpen(true);
  }, [params]);

  // Atajo de teclado: Ctrl/⌘ + Alt + L
  React.useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.altKey && e.key.toLowerCase() === "l") {
        setOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const handleLogout = React.useCallback(async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      const [{ auth }, { signOut }] = await Promise.all([import("@/lib/firebase"), import("firebase/auth")]);
      await signOut(auth);
    } catch (_) {
      // ignore
    } finally {
      borrarMarcaDeSesion();
      if (typeof window !== "undefined") window.location.replace("/");
    }
  }, [signingOut]);

  if (loading) return null;

  // Cerrada, no se dibuja. Antes quedaba con opacidad 0 y pointer-events none,
  // pero sus botones seguían en el orden de tabulación: las dos primeras
  // paradas del Tab en todo el sitio eran un "Admin" y un "Salir" invisibles
  // (lo encontraron cuatro de las seis personas de la auditoría del 13/9/2026).
  // Se abre igual con Ctrl/⌘ + Alt + L o con ?admin=1.
  if (!open) return null;

  // La piel del rediseño (2/12/2026, Fase 4): era un recuadro casi negro con un
  // botón verde esmeralda, lo último del sitio público con los colores de
  // antes. Ahora es una píldora de papel con los dos botones del sitio, y de
  // noche cambia sola. Dónde aparece y cómo se abre, igual que siempre.
  return (
    <div className="fixed bottom-3 right-3 z-[9999]">
      <div className="flex gap-1.5 rounded-full border border-linea bg-papel p-1.5 shadow-tarjeta-compacta">
        {user ? (
          <>
            <a href="/admin" className={`${BOTON_PRINCIPAL} ${FOCO}`}>
              Admin
            </a>
            <button
              type="button"
              onClick={handleLogout}
              disabled={signingOut}
              className={`${BOTON_SUAVE} ${FOCO} disabled:opacity-60`}
            >
              {signingOut ? "Saliendo…" : "Salir"}
            </button>
          </>
        ) : (
          <a href="/login" className={`${BOTON_SUAVE} ${FOCO}`}>
            Ingresar
          </a>
        )}
      </div>
    </div>
  );
}
