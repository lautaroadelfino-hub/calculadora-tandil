// test/tarjetasDeNovedades.test.js
// Las novedades en tarjetas (components/ListaNovedades.jsx), el encabezado con
// las píldoras de los convenios (components/EncabezadoNovedades.jsx) y qué
// convenios llevan píldora (lib/novedadesPublicadas.js).
//
// QUÉ CAMBIÓ Y POR QUÉ (30/11/2026): antes este archivo era
// test/tapaDeNovedades.test.js y probaba la tapa de diario (la principal
// grande, los recuadros sin huecos). El dueño aprobó tarjetas iguales a todo
// el ancho, con un botón a lo que cuenta cada novedad, y pidió poder volver a
// "Todas" desde la página de un convenio.
//
// Desde el 21/12/2026 una novedad puede tener su nota (lib/notas.js): el
// botón de su tarjeta dice "Leer la nota".
//
// Desde el 22/12/2026 la página de un convenio muestra también las generales
// (lo pidió el dueño): llevan su chip y las del convenio, ninguno.

import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import ListaNovedades, { textoDelBoton } from "../components/ListaNovedades.jsx";
import EncabezadoNovedades, { ANCHO_DE_NOVEDADES } from "../components/EncabezadoNovedades.jsx";
import { seccionesDeNovedades } from "../lib/novedadesPublicadas.js";

const html = (componente, props) => renderToStaticMarkup(createElement(componente, props));

describe("el botón de cada novedad dice adónde lleva", () => {
  it.each([
    ["/acuerdos/camioneros-cct-40-89/escala-salarial-noviembre-2026", "Ver la escala"],
    ["/acuerdos/comercio-cct-130-75/escalas-salariales-octubre-2026-a-mayo-2027", "Ver la escala"],
    ["/acuerdos/comercio-cct-130-75/acuerdo-paritario-del-27-de-octubre-de-2026-octubre-noviembre-y-diciembre-2026", "Ver el acuerdo"],
    ["/acuerdos/comercio-cct-130-75/homologacion-del-acuerdo-del-27-de-octubre-de-2026", "Ver el acuerdo"],
    ["/acuerdos/camioneros-cct-40-89", "Ver los acuerdos"],
    ["/calcular/comercio-cct-130-75", "Calcular"],
    ["https://sindicato.org/planilla", "Ver la fuente"],
    ["/empleador", "Ver más"],
    // La nota de una novedad (21/12/2026): está debajo de /novedades, pero no es un índice.
    ["/novedades/nota/sicoss-48-fal-2026-12", "Leer la nota"],
    ["/novedades/nota/sicoss-48-fal-2026-12#empleadores-agrarios", "Leer la nota"],
  ])("%s: «%s»", (url, texto) => {
    expect(textoDelBoton(url)).toBe(texto);
  });

  it.each([[""], [null], ["/"], ["/acuerdos"], ["/acuerdos/"], ["/novedades"], ["/novedades/camioneros-cct-40-89"], ["/novedades/nota"], ["/novedades/nota/"], ["/calcular"]])(
    "%s: sin botón (no lleva a ningún lado, o lleva a un índice)",
    (url) => {
      expect(textoDelBoton(url)).toBeNull();
    }
  );
});

describe("las tarjetas", () => {
  const novedades = [
    { id: "n1", date: "2026-11-27", title: "La escala completa, en la página de cada acuerdo", detalle: "Sin abrir el PDF.", url: "/acuerdos", tag: "release" },
    { id: "n2", date: "2026-11-26", title: "Octubre y noviembre 2026: básicos 8,03 % más altos", tag: "aviso", convenioId: "gastronomicos-cct-389-04" },
    { id: "n3", date: "2026-11-26", title: "Escala de noviembre 2026", url: "https://sindicato.org/planilla", tag: "release", convenioId: "camioneros-cct-40-89" },
    { id: "n4", date: "2026-11-26", title: "Escala de noviembre 2026: +1,7 %", url: "/acuerdos/camioneros-cct-40-89/escala-salarial-noviembre-2026", tag: "acuerdo", convenioId: "camioneros-cct-40-89" },
  ];
  const nombres = { "gastronomicos-cct-389-04": "Gastronómicos (UTHGRA)", "camioneros-cct-40-89": "Camioneros" };

  it("son todas iguales, en una grilla que pone tantas columnas como entren", () => {
    const h = html(ListaNovedades, { novedades, nombresDeConvenio: nombres });
    expect(h).toMatch(/<ul class="grid grid-cols-\[repeat\(auto-fill,minmax\(min\(300px,100%\),1fr\)\)\]/);
    const tarjetas = h.match(/<li class="([^"]*)"/g);
    expect(tarjetas).toHaveLength(4);
    expect(new Set(tarjetas).size).toBe(1);
    // Ya no hay una principal más grande ni recuadros que ocupen dos columnas.
    expect(h).not.toMatch(/col-span|lg:text-5xl/);
  });

  it("en la página de todas, cada tarjeta dice de qué convenio es, o que es para todos", () => {
    const h = html(ListaNovedades, { novedades, nombresDeConvenio: nombres });
    // El dueño (22/12/2026): "eso de «el sitio» no me gusta, le pondría otro
    // nombre". Eligió "Todos los convenios".
    expect(h).toMatch(/>Todos los convenios<\/span>/);
    expect(h).not.toContain("El sitio");
    expect(h).toMatch(/>Gastronómicos \(UTHGRA\)<\/span>/);
    expect(h.match(/>Camioneros<\/span>/g)).toHaveLength(2);
    // El convenio no es un link: para eso están las píldoras de arriba.
    expect(h).not.toContain('href="/novedades/');
  });

  it("en la página de un convenio, las suyas van sin chip y las generales dicen que son de todos", () => {
    // El dueño (22/12/2026) pidió sumar las generales a la página de cada
    // convenio. El chip es lo que las distingue de las del convenio.
    const deCamioneros = novedades.filter((n) => !n.convenioId || n.convenioId === "camioneros-cct-40-89");
    const h = html(ListaNovedades, { novedades: deCamioneros, deUnConvenio: true });
    const tarjetas = h.split("<li ").slice(1);
    expect(tarjetas).toHaveLength(3);
    // La general es la primera (n1); las otras dos son de Camioneros.
    expect(tarjetas.map((t) => t.includes(">Todos los convenios</span>"))).toEqual([true, false, false]);
    // Las del convenio no llevan ningún chip: ni el nombre ni el id del
    // convenio. Ya lo dicen el título y la píldora.
    const chips = (t) => (t.match(/<span class="[^"]*rounded-full[^"]*"/g) || []).length;
    expect(tarjetas.map(chips)).toEqual([1, 0, 0]);
    expect(h).toMatch(/<time datetime="2026-11-26"/i);
  });

  it("el renglón de arriba mide lo mismo con chip y sin chip: mientras entre en una línea, los títulos de una fila quedan a la misma altura", () => {
    // En la página de un convenio hay tarjetas de las dos clases. Con la fecha
    // sola el renglón medía 21 px y con chip, 29,5: los títulos de una misma
    // fila quedaban 8,5 px desparejos (medido el 22/12/2026).
    const h = html(ListaNovedades, { novedades, deUnConvenio: true });
    const renglones = [...h.matchAll(/<li class="[^"]*"><div class="([^"]*)"/g)].map((m) => m[1].split(" "));
    expect(renglones).toHaveLength(4);
    const minimos = renglones.map((clases) => {
      expect(clases).toContain("items-center");
      return Number((clases.find((c) => c.startsWith("min-h-[")) || "").replace(/^min-h-\[|px\]$/g, ""));
    });
    expect(new Set(minimos).size).toBe(1);
    // El mínimo es lo que mide un chip: la letra por el interlineado de la
    // página (1,5; ningún chip trae el suyo) más el relleno de arriba y el de
    // abajo. Se mira en los dos chips que hay: el de todos y el de aviso.
    const chips = [...h.matchAll(/<span class="([^"]*rounded-full[^"]*)">/g)].map((m) => m[1].split(" "));
    expect(chips).toHaveLength(2);
    const px = (clases, prefijo) => Number(clases.find((c) => c.startsWith(`${prefijo}-[`)).slice(prefijo.length + 2, -3));
    for (const clases of chips) {
      expect(clases.some((c) => c.startsWith("leading-"))).toBe(false);
      expect(px(clases, "text") * 1.5 + 2 * px(clases, "py")).toBe(minimos[0]);
    }
  });

  it("la fecha va siempre a la derecha, también cuando no tiene un chip al lado", () => {
    // En la página de un convenio las generales llevan chip y las suyas no.
    // Sola, la fecha quedaba a la izquierda, y en una misma fila saltaba de
    // lado entre una tarjeta y la de al lado (visto el 22/12/2026).
    const h = html(ListaNovedades, { novedades, deUnConvenio: true });
    const fechas = h.split("<li ").slice(1).map((t) => ({
      conChip: /<span class="[^"]*rounded-full/.test(t),
      clases: t.match(/<time [^>]*class="([^"]*)"/)[1].split(" "),
    }));
    // n1 lleva el chip de todos y n2 el de aviso; n3 y n4, la fecha sola.
    expect(fechas.map((f) => f.conChip)).toEqual([true, true, false, false]);
    for (const f of fechas) {
      // Con un chip al lado la empuja el renglón (justify-between); sola, su margen.
      expect(f.clases.includes("ml-auto")).toBe(!f.conChip);
      expect(f.clases).toContain("whitespace-nowrap");
    }
    expect(h).toMatch(/<div class="[^"]*justify-between[^"]*"><span class="flex/);
  });

  it("si no se pudieron leer los nombres de los convenios, la página de todas va sin chips", () => {
    // Sin los nombres no hay chip en ninguna tarjeta, tampoco en una general
    // (la primera de la lista): por eso va la lista entera.
    const h = html(ListaNovedades, { novedades });
    expect(h).not.toContain("Todos los convenios");
    // Ningún chip de sección (son los que van sobre `hoja`); el de aviso sigue.
    expect(h).not.toMatch(/<span class="[^"]*bg-hoja/);
    expect(h.match(/>Aviso<\/span>/g)).toHaveLength(1);
    expect(h).toMatch(/<time datetime="2026-11-26"/i);
  });

  it("marca sólo los avisos, en ámbar: en esta página todo es una novedad, y un acuerdo ya lo dice el botón", () => {
    const h = html(ListaNovedades, { novedades, nombresDeConvenio: nombres });
    expect(h.match(/>Aviso<\/span>/g)).toHaveLength(1);
    expect(h).toMatch(/class="[^"]*bg-amber-50[^"]*text-amber-800[^"]*">Aviso</);
    expect(h).not.toContain(">Novedad<");
    expect(h).not.toContain("Acuerdo paritario");
  });

  it("el link va en el botón y no en el título; sin link útil, no hay botón", () => {
    const h = html(ListaNovedades, { novedades, nombresDeConvenio: nombres });
    expect(h).not.toMatch(/<h2[^>]*><a/);
    // La que lleva al índice de acuerdos (n1) y la que no lleva link (n2): sin botón.
    expect(h).not.toContain('href="/acuerdos"');
    expect(h.match(/<a /g)).toHaveLength(2);
    expect(h).toMatch(/<a href="\/acuerdos\/camioneros-cct-40-89\/escala-salarial-noviembre-2026" aria-describedby="novedad-n4" class="[^"]*">Ver la escala<\/a>/);
    expect(h).toContain('<h2 id="novedad-n4"');
  });

  it("el enlace de afuera abre en otra pestaña; el del sitio, no", () => {
    const h = html(ListaNovedades, { novedades, nombresDeConvenio: nombres });
    expect(h).toMatch(/<a href="https:\/\/sindicato\.org\/planilla" aria-describedby="novedad-n3" target="_blank" rel="noopener noreferrer"[^>]*>Ver la fuente<\/a>/);
    expect(h).not.toMatch(/href="\/acuerdos\/[^"]*"[^>]*target="_blank"/);
  });

  it("al llegar a una tarjeta por su dirección (#novedad-…), queda entera a la vista, debajo de la barra", () => {
    // Así llega "Más novedades", desde la página de una nota. La barra de
    // arriba va pegada y mide --h-header: sin este margen tapaba el título
    // (medido el 21/12/2026: el título quedaba en 0 px y la barra llega a 61).
    const h = html(ListaNovedades, { novedades, nombresDeConvenio: nombres });
    const titulos = [...h.matchAll(/<h2 id="novedad-[^"]*" class="([^"]*)"/g)].map((m) => m[1].split(/\s+/));
    expect(titulos).toHaveLength(4);
    for (const clases of titulos) expect(clases).toContain("scroll-mt-[calc(var(--h-header)+5rem)]");
  });

  it("el botón se toca en 44 px y su foco se ve", () => {
    const h = html(ListaNovedades, { novedades, nombresDeConvenio: nombres });
    const boton = /<a href="\/acuerdos[^"]*"[^>]*class="([^"]*)"/.exec(h)[1].split(/\s+/);
    expect(boton).toEqual(expect.arrayContaining(["min-h-11", "rounded-full", "focus-visible:outline-[3px]", "focus-visible:outline-principal"]));
  });
});

describe("el encabezado de las novedades", () => {
  const secciones = [
    { id: "camioneros-cct-40-89", nombre: "Camioneros" },
    { id: "comercio-cct-130-75", nombre: "Empleados de Comercio" },
  ];
  // next/link no escribe los atributos en un orden fijo: se leen de a uno.
  const pildoras = (h) =>
    [...h.matchAll(/<a ([^>]*)>([^<]*)<\/a>/g)].map(([, atributos, texto]) => ({
      href: /href="([^"]*)"/.exec(atributos)?.[1],
      activa: /aria-current="page"/.test(atributos),
      texto,
    }));
  const clasesDe = (atributos) => (/class="([^"]*)"/.exec(atributos)?.[1] || "").split(/\s+/);

  it("en la página de todas: el título, «Todas» marcada y una píldora por convenio", () => {
    const h = html(EncabezadoNovedades, { titulo: "Novedades", secciones });
    expect(h).toMatch(/<h1[^>]*>Novedades<\/h1>/);
    expect(h).toContain('aria-label="Novedades por convenio"');
    expect(pildoras(h)).toEqual([
      { href: "/novedades", activa: true, texto: "Todas" },
      { href: "/novedades/camioneros-cct-40-89", activa: false, texto: "Camioneros" },
      { href: "/novedades/comercio-cct-130-75", activa: false, texto: "Empleados de Comercio" },
    ]);
  });

  it("en la página de un convenio, «Todas» queda arriba para volver y se marca la del convenio", () => {
    const h = html(EncabezadoNovedades, { titulo: "Novedades de Camioneros", secciones, activa: "camioneros-cct-40-89" });
    expect(h).toMatch(/<h1[^>]*>Novedades de Camioneros<\/h1>/);
    const [todas, camioneros] = pildoras(h);
    expect(todas).toEqual({ href: "/novedades", activa: false, texto: "Todas" });
    expect(camioneros.activa).toBe(true);
    expect(pildoras(h).filter((p) => p.activa)).toHaveLength(1);
  });

  it("las píldoras se tocan en 44 px y la marcada va llena, en el color principal", () => {
    const h = html(EncabezadoNovedades, { titulo: "Novedades", secciones });
    const anclas = [...h.matchAll(/<a ([^>]*)>/g)].map((m) => m[1]);
    expect(anclas).toHaveLength(3);
    for (const atributos of anclas) expect(clasesDe(atributos)).toContain("h-11");
    expect(clasesDe(anclas.find((a) => a.includes('aria-current="page"')))).toContain("bg-principal");
    expect(clasesDe(anclas.find((a) => !a.includes("aria-current")))).toContain("border-borde-pildora");
  });

  it("sin convenios con novedades no hay píldoras", () => {
    expect(html(EncabezadoNovedades, { titulo: "Novedades", secciones: [] })).not.toContain("<nav");
  });

  it("las páginas van al ancho de la barra de arriba: ya no quedan en el medio", () => {
    expect(ANCHO_DE_NOVEDADES).toContain("max-w-[1536px]");
    expect(ANCHO_DE_NOVEDADES).not.toMatch(/max-w-(5xl|4xl|3xl)/);
  });
});

describe("qué convenios llevan píldora", () => {
  const convenios = [
    { id: "uocra", nombre: "UOCRA" },
    { id: "comercio", nombre: "Empleados de Comercio" },
    { id: "camioneros", nombre: "Camioneros" },
    { id: "sin-nombre" },
  ];
  const publicadas = [{ convenioId: "comercio" }, { convenioId: "camioneros" }, {}];

  it("los que tienen alguna novedad, en orden alfabético", () => {
    expect(seccionesDeNovedades(convenios, publicadas)).toEqual([
      { id: "camioneros", nombre: "Camioneros" },
      { id: "comercio", nombre: "Empleados de Comercio" },
    ]);
  });

  it("el de la página va siempre, aunque no tenga ninguna", () => {
    expect(seccionesDeNovedades(convenios, publicadas, "uocra").map((c) => c.id)).toEqual(["camioneros", "comercio", "uocra"]);
  });
});
