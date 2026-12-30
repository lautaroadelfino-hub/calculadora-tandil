"use client";
// components/AvisoDeVisita.jsx
// Avisa que alguien entró al sitio, para el contador de visitas
// (lib/visitas.js). No dibuja nada. Va en el layout: vale para todas las
// páginas.
//
// Avisa cuando la página está a la vista, y no apenas carga: el navegador
// puede preparar una página que nadie llega a abrir, y una pestaña que quedó
// abierta de ayer cuenta hoy cuando la persona vuelve a ella.
import { useEffect } from "react";
import { avisarEntrada } from "../lib/avisoDeVisita";

export default function AvisoDeVisita() {
  useEffect(() => {
    const siEstaALaVista = () => {
      if (document.visibilityState === "visible") avisarEntrada();
    };
    siEstaALaVista();
    document.addEventListener("visibilitychange", siEstaALaVista);
    return () => document.removeEventListener("visibilitychange", siEstaALaVista);
  }, []);
  return null;
}
