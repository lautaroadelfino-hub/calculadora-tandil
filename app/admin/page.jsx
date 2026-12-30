"use client";
// Panel de administración con secciones:
//   Mensajes · Visitas · Escalas paritarias · Convenios (reglas) · Ganancias · Contribuciones · Acuerdos · Novedades · Calificaciones
// Cada sección vive en components/admin/*.jsx.
//
// Mensajes va primero y es la que se abre al entrar: lo que escribió la gente
// (los reportes y los comentarios de las calificaciones) no avisa por ningún
// otro lado (components/admin/MensajesTab.jsx). Visitas va segunda, a la vista
// también en el celular, donde las demás se deslizan. En la compu las pestañas
// pasan a dos renglones (29/12/2026): con ocho ya no entraban y las últimas
// quedaban escondidas.
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { collection, getDocs } from "firebase/firestore";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { db, auth } from "@/lib/firebase";
import { marcarSesion, borrarMarcaDeSesion } from "@/lib/sesion";

import MensajesTab from "@/components/admin/MensajesTab";
import VisitasTab from "@/components/admin/VisitasTab";
import EscalasTab from "@/components/admin/EscalasTab";
import ConveniosTab from "@/components/admin/ConveniosTab";
import GananciasTab from "@/components/admin/GananciasTab";
import ContribucionesTab from "@/components/admin/ContribucionesTab";
import NovedadesTab from "@/components/admin/NovedadesTab";
import AcuerdosTab from "@/components/admin/AcuerdosTab";
import CalificacionesTab from "@/components/admin/CalificacionesTab";

const TABS = [
  { id: "mensajes", label: "Mensajes", icon: "✉️" },
  { id: "visitas", label: "Visitas", icon: "📈" },
  { id: "escalas", label: "Escalas paritarias", icon: "📊" },
  { id: "convenios", label: "Convenios", icon: "⚙️" },
  { id: "ganancias", label: "Ganancias", icon: "💰" },
  { id: "contribuciones", label: "Contribuciones", icon: "🏢" },
  { id: "acuerdos", label: "Acuerdos", icon: "📄" },
  { id: "novedades", label: "Novedades", icon: "📰" },
  { id: "calificaciones", label: "Calificaciones", icon: "⭐" },
];

export default function AdminPage() {
  const router = useRouter();

  const [verificando, setVerificando] = useState(true);
  const [accesoPermitido, setAccesoPermitido] = useState(false);
  const [convenios, setConvenios] = useState([]);
  const [tabActiva, setTabActiva] = useState("mensajes");

  useEffect(() => {
    if (!auth) return;
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user) {
        marcarSesion();
        setAccesoPermitido(true);
        cargarConveniosActivos();
      } else {
        borrarMarcaDeSesion();
        router.push("/login");
      }
      setVerificando(false);
    });
    return () => unsubscribe();
  }, [router]);

  // Trae TODOS los convenios, incluidos los inactivos.
  //
  // Antes filtraba por activo == true, y esa lista es la única que recibe la
  // pestaña de Escalas. El efecto era una trampa: si creabas un convenio
  // inactivo para cargarle las escalas antes de mostrarlo -que es lo
  // prudente- no aparecía en el desplegable y no podías cargarle nada.
  // Estabas obligado a publicarlo activo primero, y mientras cargabas, la
  // home mostraba una tarjeta que llevaba a una calculadora vacía.
  const cargarConveniosActivos = async () => {
    try {
      const querySnapshot = await getDocs(collection(db, "convenios"));
      const lista = [];
      querySnapshot.forEach((doc) => lista.push({ id: doc.id, ...doc.data() }));
      lista.sort((a, b) => {
        if ((a.activo !== false) !== (b.activo !== false)) return a.activo !== false ? -1 : 1;
        return String(a.nombre || a.id).localeCompare(String(b.nombre || b.id));
      });
      setConvenios(lista);
    } catch (error) {
      console.error(error);
    }
  };

  const cerrarSesion = async () => {
    try {
      await signOut(auth);
      borrarMarcaDeSesion();
      router.push("/");
    } catch (error) {
      console.error(error);
    }
  };

  if (verificando)
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-gray-500 font-medium animate-pulse text-lg">Verificando credenciales...</div>
      </div>
    );
  if (!accesoPermitido) return null;

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-8 mt-6 mb-20">
      {/* Encabezado */}
      <div className="flex flex-col md:flex-row md:justify-between md:items-center mb-6 gap-4">
        <div>
          <h1 className="text-3xl font-bold text-gray-800">Panel de Administración</h1>
          <p className="text-gray-500 text-sm mt-1">Mensajes, visitas, escalas, convenios, impuestos, contribuciones patronales, acuerdos, novedades y calificaciones</p>
        </div>
        <button
          onClick={cerrarSesion}
          type="button"
          className="bg-red-50 hover:bg-red-100 text-red-600 font-semibold py-2 px-4 border border-red-200 rounded-lg text-sm self-start md:self-auto"
        >
          Cerrar Sesión
        </button>
      </div>

      {/* Navegación por pestañas */}
      <div className="flex gap-1 sm:flex-wrap sm:gap-2 border-b border-gray-200 mb-6 overflow-x-auto sm:overflow-visible">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setTabActiva(tab.id)}
            className={`px-4 py-2.5 text-sm font-semibold rounded-t-lg whitespace-nowrap transition-colors border-b-2 -mb-px ${
              tabActiva === tab.id
                ? "border-emerald-600 text-emerald-700 bg-emerald-50/60"
                : "border-transparent text-gray-500 hover:text-gray-800 hover:bg-gray-50"
            }`}
          >
            <span className="mr-1.5">{tab.icon}</span>
            {tab.label}
          </button>
        ))}
      </div>

      {/* Contenido de la pestaña activa */}
      <div className="bg-white rounded-xl shadow-lg border border-gray-200 p-4 sm:p-6">
        {tabActiva === "mensajes" && <MensajesTab convenios={convenios} />}
        {tabActiva === "visitas" && <VisitasTab convenios={convenios} />}
        {tabActiva === "escalas" && <EscalasTab convenios={convenios} />}
        {tabActiva === "convenios" && (
          <ConveniosTab convenios={convenios} onConveniosChanged={cargarConveniosActivos} />
        )}
        {tabActiva === "ganancias" && <GananciasTab />}
        {tabActiva === "contribuciones" && <ContribucionesTab />}
        {tabActiva === "acuerdos" && <AcuerdosTab convenios={convenios} />}
        {tabActiva === "novedades" && <NovedadesTab convenios={convenios} />}
        {tabActiva === "calificaciones" && <CalificacionesTab convenios={convenios} />}
      </div>
    </div>
  );
}
