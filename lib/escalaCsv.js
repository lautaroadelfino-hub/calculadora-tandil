// lib/escalaCsv.js
// Lectura y escritura del CSV de escalas salariales.
//
// POR QUÉ EXISTE: esta lógica vivía dentro de components/admin/EscalasTab.jsx,
// que es la pestaña más vieja del panel ("Lógica portada sin cambios desde la
// versión anterior", dice su propio comentario) y la que se usa todos los
// meses. Al estar dentro del componente no se podía probar, y acumuló varios
// errores que hacían perder datos sin avisar:
//
//   - La presencia de zona se decidía mirando SÓLO el primer elemento de la
//     lista ordenada alfabéticamente. Si esa fila no tenía zona, la columna se
//     ignoraba entera y la calculadora después no encontraba ninguna categoría.
//   - Una categoría con una coma en el nombre ("Vendedor, Rama A") corría las
//     columnas y el sueldo se leía como texto -> 0.
//   - Subir un CSV con menos categorías que las cargadas borraba el resto, sin
//     decir nada, porque el guardado pisa el período entero.

import { parsearNumero } from "./numeros.js";
import { campoDeSuma, esCampoDeSuma, sumasConImporte, TOPE_DE_SUMAS } from "./sumasSinIncidencia.js";

export const SEPARADOR_CLAVE = "|";

/** Una clave de escala es "Zona|Categoría" o simplemente "Categoría". */
export function armarClave(zona, categoria) {
  const z = String(zona || "").trim();
  const c = String(categoria || "").trim();
  return z ? `${z}${SEPARADOR_CLAVE}${c}` : c;
}

export function leerClave(clave) {
  const partes = String(clave || "").split(SEPARADOR_CLAVE);
  return partes.length > 1
    ? { zona: partes[0].trim(), categoria: partes.slice(1).join(SEPARADOR_CLAVE).trim() }
    : { zona: null, categoria: partes[0].trim() };
}

/** ¿Alguna de estas claves tiene zona? (antes se miraba sólo la primera) */
export function tieneZonas(claves = []) {
  return claves.some((c) => String(c).includes(SEPARADOR_CLAVE));
}

/** Parte una línea de CSV respetando las comillas dobles. */
export function partirLinea(linea, separador) {
  const campos = [];
  let actual = "";
  let entreComillas = false;

  for (let i = 0; i < linea.length; i++) {
    const ch = linea[i];
    if (ch === '"') {
      if (entreComillas && linea[i + 1] === '"') { actual += '"'; i++; }
      else entreComillas = !entreComillas;
    } else if (ch === separador && !entreComillas) {
      campos.push(actual);
      actual = "";
    } else {
      actual += ch;
    }
  }
  campos.push(actual);
  return campos.map((c) => c.trim());
}

export function detectarSeparador(header) {
  const punto = (header.match(/;/g) || []).length;
  const coma = (header.match(/,/g) || []).length;
  return punto > coma ? ";" : ",";
}

/**
 * Lee un CSV de escala.
 *
 * Columnas aceptadas: [zona,] categoria, basico, no_remunerativo
 *   [, no_remunerativo_sin_incidencia [, no_remunerativo_sin_incidencia_2 …]]
 * La zona se detecta por el encabezado, y si no hay encabezado reconocible se
 * infiere por la cantidad de columnas. Las sumas sin incidencia son opcionales
 * y SÓLO se leen si el encabezado las declara: son las sumas no remunerativas
 * de algunos acuerdos (la "asignación extraordinaria" de Comercio, las cuatro
 * de Gastronómicos de diciembre de 2026) que no generan antigüedad ni
 * presentismo y no pagan aportes ni contribuciones (lib/sumasSinIncidencia.js).
 *
 * @returns {{sueldos: Object, claves: string[], errores: string[], advertencias: string[]}}
 */
export function parsearCsvEscala(texto) {
  const errores = [];
  const advertencias = [];
  const sueldos = {};
  const claves = [];

  const lineas = String(texto || "").replace(/\r/g, "").split("\n").filter((l) => l.trim() !== "");
  if (lineas.length < 2) {
    return { sueldos, claves, errores: ["El archivo no tiene filas de datos."], advertencias };
  }

  const header = lineas[0].toLowerCase();
  const separador = detectarSeparador(header);
  const columnasHeader = partirLinea(header, separador);
  // La zona se declara en el encabezado. Se acepta "escala" como sinónimo
  // porque así lo nombra el convenio gastronómico ("Escala A" / "Escala B").
  // Antes, si el encabezado no la declaraba, se adivinaba por la cantidad de
  // columnas: un archivo con una columna de más publicaba zonas inventadas
  // sin avisar (auditoría del 23/9/2026). Ahora manda el encabezado, y una
  // fila con más columnas que las declaradas frena.
  const headerDeclaraZona = columnasHeader[0] === "zona" || columnasHeader[0] === "escala";
  // Las sumas sin incidencia van pegadas a no_remunerativo y en orden. Un
  // número salteado o una columna corrida cruzaría los importes de dos sumas:
  // frena.
  const primeraSuma = (headerDeclaraZona ? 1 : 0) + 3;
  const sumasDeclaradas = columnasHeader.filter(esCampoDeSuma);
  if (sumasDeclaradas.length > TOPE_DE_SUMAS || sumasDeclaradas.some((c, i) => c !== campoDeSuma(i + 1) || columnasHeader[primeraSuma + i] !== c)) {
    errores.push(
      `Las columnas de las sumas sin incidencia van después de no_remunerativo y en orden, sin saltear ninguna: ${campoDeSuma(1)}, ${campoDeSuma(2)}, ${campoDeSuma(3)}… Entran hasta ${TOPE_DE_SUMAS}.`
    );
    return { sueldos, claves, errores, advertencias };
  }
  const columnasEsperadas = primeraSuma + sumasDeclaradas.length;

  lineas.slice(1).forEach((linea, idx) => {
    const nroFila = idx + 2; // +1 por el encabezado, +1 porque el humano cuenta desde 1
    const col = partirLinea(linea, separador);

    // Una columna de más no se interpreta: se frena y se pide que el
    // encabezado la declare (columnas vacías al final, como las deja Excel, no cuentan).
    const usadas = col.length - [...col].reverse().findIndex((c) => c !== "");
    if (usadas > columnasEsperadas) {
      errores.push(
        `Fila ${nroFila}: tiene ${usadas} columnas y el encabezado declara ${columnasEsperadas}. ` +
          (headerDeclaraZona ? "Revisá el archivo." : 'Si la primera columna es la zona, el encabezado tiene que empezar con "zona".')
      );
      return;
    }

    const conZona = headerDeclaraZona;
    const desplazamiento = conZona ? 1 : 0;
    const zona = conZona ? col[0] : null;
    const categoria = col[desplazamiento];
    const textoBasico = col[desplazamiento + 1];
    const textoNr = col[desplazamiento + 2];

    if (!categoria) {
      advertencias.push(`Fila ${nroFila}: no tiene categoría, se saltea.`);
      return;
    }
    if (categoria.includes(SEPARADOR_CLAVE) || String(zona || "").includes(SEPARADOR_CLAVE)) {
      errores.push(`Fila ${nroFila}: el nombre no puede contener el carácter "${SEPARADOR_CLAVE}".`);
      return;
    }

    const basico = parsearNumero(textoBasico);
    const nr = parsearNumero(textoNr);
    const sumas = sumasDeclaradas.map((_, i) => parsearNumero(col[primeraSuma + i]));

    if (!basico.ok) {
      errores.push(`Fila ${nroFila} ("${categoria}"): el básico no se entiende (${basico.motivo}).`);
      return;
    }
    if (!nr.ok) {
      errores.push(`Fila ${nroFila} ("${categoria}"): el no remunerativo no se entiende (${nr.motivo}).`);
      return;
    }
    const malLeida = sumas.findIndex((s) => !s.ok);
    if (malLeida >= 0) {
      errores.push(`Fila ${nroFila} ("${categoria}"): la suma sin incidencia${sumas.length > 1 ? ` ${malLeida + 1}` : ""} no se entiende (${sumas[malLeida].motivo}).`);
      return;
    }
    if (basico.valor === null) {
      errores.push(`Fila ${nroFila} ("${categoria}"): falta el sueldo básico.`);
      return;
    }

    const clave = armarClave(zona, categoria);
    if (sueldos[clave]) {
      advertencias.push(`Fila ${nroFila}: "${clave}" está repetida; queda el último valor.`);
    } else {
      claves.push(clave);
    }
    sueldos[clave] = { basico: basico.valor, no_remunerativo: nr.valor ?? 0 };
    sumas.forEach((s, i) => { sueldos[clave][campoDeSuma(i + 1)] = s.valor ?? 0; });
  });

  if (claves.length === 0 && errores.length === 0) {
    errores.push("El archivo no tiene ninguna fila con datos válidos.");
  }

  return { sueldos, claves: claves.sort((a, b) => a.localeCompare(b)), errores, advertencias };
}

/** Arma el CSV de un período ya cargado, para bajarlo y editarlo. */
export function generarCsvEscala(claves = [], sueldos = {}) {
  const conZona = tieneZonas(claves);
  // Las columnas de las sumas sin incidencia sólo se escriben si alguna
  // categoría las tiene: así el archivo de un convenio que no las usa sigue
  // siendo el de siempre. Van hasta la última con importe, sin saltear ninguna.
  const ultimaSuma = Math.max(0, ...sumasConImporte(claves.map((c) => sueldos[c])));
  const columnasDeSumas = Array.from({ length: ultimaSuma }, (_, i) => campoDeSuma(i + 1));
  const cabecera = [conZona ? "zona,categoria,basico,no_remunerativo" : "categoria,basico,no_remunerativo", ...columnasDeSumas].join(",");
  const escapar = (v) => (String(v).includes(",") ? `"${String(v).replace(/"/g, '""')}"` : String(v));

  const filas = claves.map((clave) => {
    const { zona, categoria } = leerClave(clave);
    const s = sueldos[clave] || {};
    const celdas = conZona
      ? [zona ?? "", categoria, s.basico ?? 0, s.no_remunerativo ?? 0]
      : [categoria, s.basico ?? 0, s.no_remunerativo ?? 0];
    columnasDeSumas.forEach((campo) => celdas.push(s[campo] ?? 0));
    return celdas.map(escapar).join(",");
  });

  return [cabecera, ...filas].join("\n");
}

/**
 * Plantilla para un convenio NUEVO, que todavía no tiene ninguna categoría.
 * Antes esto bajaba sólo el encabezado, sin una sola fila: el usuario tenía que
 * adivinar el formato, que existía únicamente en el código.
 */
export function plantillaEjemplo(conZona = false) {
  return conZona
    ? [
        "zona,categoria,basico,no_remunerativo",
        "Escala A,Nivel 1,1000000,50000",
        "Escala A,Nivel 2,1100000,50000",
        "Escala B,Nivel 1,900000,40000",
        "Escala B,Nivel 2,990000,40000",
      ].join("\n")
    : [
        "categoria,basico,no_remunerativo",
        "Categoria de ejemplo A,1000000,50000",
        "Categoria de ejemplo B,1100000,50000",
        "Categoria de ejemplo C,1250000,50000",
      ].join("\n");
}

/** Formato de id de período. El mismo que ya validaba la pestaña de Ganancias. */
export const FORMATO_PERIODO = /^\d{4}-\d{2}$/;

export function validarPeriodo(periodo) {
  const p = String(periodo || "").trim();
  if (!p) return "Escribí el período, con el formato AAAA-MM. Por ejemplo: 2026-09.";
  if (!FORMATO_PERIODO.test(p)) {
    return `"${p}" no tiene el formato AAAA-MM. Escribí por ejemplo 2026-09, con el mes en dos dígitos: si ponés 2026-9 los períodos se ordenan mal y la calculadora elige el mes equivocado.`;
  }
  const mes = Number(p.slice(5, 7));
  if (mes < 1 || mes > 12) return `"${p}" tiene un mes que no existe.`;
  return null;
}

/**
 * Las claves de "valores del período" que el convenio necesita para liquidar:
 * cada adicional por unidad (comida por día, kilómetros) toma su importe de la
 * escala del mes por esa clave. Si falta una, el motor frena a quien cargue
 * ese concepto (y a todos, si es uno que va siempre). Lo que se paga en
 * jornales no pide ninguna: sale del básico.
 */
export function valoresQueNecesita(convenio) {
  const porUnidad = (convenio && convenio.reglas_calculo && convenio.reglas_calculo.adicionales_por_unidad) || {};
  const claves = [];
  for (const [id, regla] of Object.entries(porUnidad)) {
    if (regla && regla.jornales !== undefined && regla.jornales !== null && regla.jornales !== "") continue;
    const clave = String((regla && regla.valor) || id).trim();
    if (clave && !claves.some((c) => c.clave === clave)) claves.push({ clave, adicional: (regla && regla.label) || id });
  }
  return claves;
}

/**
 * Las categorías que el convenio necesita en cada escala además de las que
 * elige la gente: las que una regla nombra para sacar de su básico un jornal
 * (`jornal_de`, 18/12/2026). Si un mes no la trae, quien cargue ese concepto
 * se queda sin recibo.
 */
export function categoriasQueNecesita(convenio) {
  const porUnidad = (convenio && convenio.reglas_calculo && convenio.reglas_calculo.adicionales_por_unidad) || {};
  const categorias = [];
  for (const [id, regla] of Object.entries(porUnidad)) {
    const categoria = String((regla && regla.jornal_de) || "").trim();
    if (categoria && !categorias.some((c) => c.categoria === categoria)) categorias.push({ categoria, adicional: (regla && regla.label) || id });
  }
  return categorias;
}

/**
 * Revisa una escala antes de publicarla. Devuelve los motivos por los que
 * conviene frenar, y los que sólo ameritan avisar.
 *
 * Con `convenio` controla que estén todos los valores del período que sus
 * adicionales por unidad usan (publicar sin ellos dejaba la calculadora de
 * ese mes tirando error para todos, auditoría del 23/9/2026). Con
 * `escalaAnterior` ({ periodo, categorias, valores_del_periodo }) compara
 * importe por importe con el mes anterior y avisa lo raro: categorías que no
 * cambian, que bajan o que suben más de la mitad, y valores del período que
 * el mes anterior tenía y este no.
 */
export function revisarEscalaAntesDePublicar({
  claves = [],
  sueldos = {},
  clavesPrevias = [],
  convenio = null,
  valoresDelPeriodo = {},
  escalaAnterior = null,
}) {
  const errores = [];
  const advertencias = [];

  if (claves.length === 0) {
    errores.push("No hay ninguna categoría para publicar.");
    return { errores, advertencias, desaparecen: [] };
  }

  // Lo que el convenio necesita sí o sí para liquidar este mes.
  for (const { clave, adicional } of valoresQueNecesita(convenio)) {
    if (!(clave in (valoresDelPeriodo || {})) || !Number.isFinite(Number(valoresDelPeriodo[clave]))) {
      errores.push(`Falta el valor del período "${clave}", que usa el adicional "${adicional}". Sin él la calculadora de este mes no funciona.`);
    }
  }

  // La categoría de la que sale un jornal tiene que venir, con su básico (en
  // un convenio con zonas, en alguna).
  for (const { categoria, adicional } of categoriasQueNecesita(convenio)) {
    const viene = claves.some((c) => (c === categoria || c.endsWith(`|${categoria}`)) && Number(sueldos[c] && sueldos[c].basico) > 0);
    if (!viene) errores.push(`Falta la categoría "${categoria}" con su básico: de ahí sale el jornal del adicional "${adicional}".`);
  }

  // Contra el mes anterior, si lo hay.
  if (escalaAnterior && escalaAnterior.categorias) {
    const anteriores = escalaAnterior.categorias;
    const nombre = escalaAnterior.periodo ? `el período ${escalaAnterior.periodo}` : "el período anterior";
    const noCambian = [];
    const bajan = [];
    const suben = [];
    const disparan = [];
    for (const c of claves) {
      const ahora = Number(sueldos[c] && sueldos[c].basico) || 0;
      const antes = Number(anteriores[c] && anteriores[c].basico) || 0;
      if (!(ahora > 0) || !(antes > 0)) continue;
      const variacion = ahora / antes - 1;
      if (Math.abs(variacion) < 1e-9) noCambian.push(c);
      else if (variacion < 0) bajan.push(`${c} (${(variacion * 100).toFixed(1)}%)`);
      else if (variacion > 0.5) disparan.push(`${c} (+${(variacion * 100).toFixed(0)}%)`);
      else suben.push(variacion);
    }
    const lista = (xs) => xs.slice(0, 5).join(", ") + (xs.length > 5 ? "…" : "");
    if (suben.length) {
      const min = Math.min(...suben) * 100;
      const max = Math.max(...suben) * 100;
      advertencias.push(`Respecto de ${nombre}: ${suben.length} categoría(s) suben entre ${min.toFixed(1)}% y ${max.toFixed(1)}%.`);
    }
    if (noCambian.length) advertencias.push(`Respecto de ${nombre}, ${noCambian.length} categoría(s) tienen el MISMO básico: ${lista(noCambian)}. ¿Es un mes sin aumento, o quedó el importe viejo?`);
    if (bajan.length) advertencias.push(`Respecto de ${nombre}, ${bajan.length} categoría(s) BAJAN: ${lista(bajan)}. Revisalas.`);
    if (disparan.length) advertencias.push(`Respecto de ${nombre}, ${disparan.length} categoría(s) suben más de la mitad: ${lista(disparan)}. Puede ser un cero de más.`);

    const valoresAntes = Object.keys(escalaAnterior.valores_del_periodo || {});
    const faltan = valoresAntes.filter((k) => !(k in (valoresDelPeriodo || {})));
    if (faltan.length) advertencias.push(`${nombre[0].toUpperCase() + nombre.slice(1)} tenía ${faltan.length} valor(es) del período que este mes no trae: ${lista(faltan)}.`);
  }

  const conBasico = claves.filter((c) => Number(sueldos[c]?.basico) > 0);
  if (conBasico.length === 0) {
    errores.push("Todas las categorías tienen el sueldo básico en cero. Revisá el archivo antes de publicar.");
  }

  const enCero = claves.filter((c) => !(Number(sueldos[c]?.basico) > 0));
  if (enCero.length > 0 && conBasico.length > 0) {
    advertencias.push(`Hay ${enCero.length} categoría(s) con el básico en cero: ${enCero.slice(0, 5).join(", ")}${enCero.length > 5 ? "…" : ""}`);
  }

  // Lo que estaba cargado y no viene en el archivo nuevo se va a borrar,
  // porque al publicar se reemplaza el período entero.
  const desaparecen = clavesPrevias.filter((c) => !claves.includes(c));
  if (desaparecen.length > 0) {
    advertencias.push(
      `Se van a borrar ${desaparecen.length} categoría(s) que hoy están cargadas y no vienen en el archivo: ${desaparecen.slice(0, 5).join(", ")}${desaparecen.length > 5 ? "…" : ""}`
    );
  }

  return { errores, advertencias, desaparecen };
}
