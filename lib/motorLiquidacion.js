// lib/motorLiquidacion.js

import { calcularGananciasMensual } from "./calculoGanancias.js";
import { calcularContribuciones, resumenPorRubro } from "./calculoContribuciones.js";
import { POR_DEFECTO, RUBROS_DEL_COSTO_LABORAL, CANTIDADES_UNIVERSALES, reglasEnOrden } from "./vocabularioConvenios.js";
import { fraccionDeRegla } from "./numeros.js";
import { campoDeSuma, nombreDeSuma, NUMEROS_DE_SUMA } from "./sumasSinIncidencia.js";
import {
  aplicarTopeArt9, diasDelSemestre, APORTES_PERSONALES, AGUINALDO, RECARGOS_HORA_EXTRA, FERIADO_TRABAJADO, DIVISORES, divisorDelPlusVacacional,
} from "./parametrosLaborales.js";

/**
 * Porcentaje TOTAL de antiguedad que corresponde a una cantidad de anios.
 *
 * Dos modos:
 *  - "lineal" (el default): porcentaje_por_anio multiplicado por los anios.
 *    Es lo que usa Comercio: 1% por anio.
 *  - "tramos": una tabla de {desde_años, porcentaje} donde el porcentaje es
 *    el TOTAL del tramo y NO se multiplica por los anios. Asi funcionan los
 *    convenios gastronomicos: a los 5 anios corresponde 4% del basico, no 5%.
 *
 * El motor anterior de gastronomicos (lib/calculoFEHGRA.js, borrado en la
 * limpieza de julio de 2026) tenia estos tramos y se perdieron al migrar al
 * motor unico: desde entonces ese convenio aproxima su antiguedad con un
 * porcentaje lineal, que paga de mas y cada vez mas a mayor antiguedad.
 */
/** El tramo de antigüedad que corresponde a estos años (modo tramos), o null. */
export function tramoDeAntiguedad(regla, años) {
  if (!regla || regla.modo !== "tramos" || !Array.isArray(regla.tramos)) return null;
  const anios = Number(años) || 0;
  let elegido = null;
  for (const tramo of [...regla.tramos].sort((a, b) => (Number(a.desde_años) || 0) - (Number(b.desde_años) || 0))) {
    if (anios >= (Number(tramo.desde_años) || 0)) elegido = tramo;
  }
  return elegido;
}

/** Cómo se nombra, en el recibo, la base de una retención sindical. */
const NOMBRE_BASE_RETENCION = {
  remunerativo: "remunerativo",
  remunerativo_mas_no_remunerativo: "remunerativo + no remunerativo con incidencia",
  no_remunerativo: "no remunerativo con incidencia",
  remunerativo_habitual: "remuneración habitual: lo fijo del mes, sin horas extras, feriados, SAC, vacaciones ni lo que se paga por km, día o viaje",
};

export function porcentajeAntiguedad(regla, años) {
  if (!regla) return 0;
  const anios = Number(años) || 0;
  if (anios <= 0) return 0;

  if (regla.modo === "tramos") {
    const tramos = Array.isArray(regla.tramos) ? regla.tramos : [];
    if (tramos.length === 0) {
      throw new Error(
        "El convenio dice que la antiguedad se calcula por tramos, pero no tiene ningun tramo cargado. Revisalo en el panel de administracion."
      );
    }
    const ordenados = [...tramos].sort((a, b) => (Number(a.desde_años) || 0) - (Number(b.desde_años) || 0));
    let porcentaje = 0;
    for (const tramo of ordenados) {
      if (anios >= (Number(tramo.desde_años) || 0)) porcentaje = fraccionDeRegla(tramo.porcentaje, `El tramo de antigüedad desde ${tramo.desde_años} años`);
    }
    return porcentaje;
  }

  // Modo lineal. Antes, si faltaba el porcentaje se usaba 0.01 (el de
  // Comercio): un convenio mal cargado se liquidaba como un Comercio
  // disfrazado y nadie se enteraba. Ahora avisa.
  if (regla.porcentaje_por_año === undefined || regla.porcentaje_por_año === null) {
    throw new Error(
      "El convenio tiene una regla de antiguedad pero no tiene cargado el porcentaje por anio. Revisalo en el panel de administracion."
    );
  }
  return fraccionDeRegla(regla.porcentaje_por_año, "La antigüedad") * anios;
}

/**
 * Resuelve sobre que monto se aplica un adicional, segun `aplica_sobre`.
 * Antes este campo se guardaba desde el panel pero el motor lo IGNORABA y
 * usaba siempre una base fija: un convenio con presentismo solo sobre el
 * basico se guardaba "bien" y liquidaba mal, en silencio.
 */
/**
 * ¿Corresponde aplicar esta regla, según lo que contestó la persona?
 *
 * Una regla que depende de la situación del empleado no puede estar siempre
 * prendida: tiene que preguntarse. El caso que lo destapó fue la asistencia
 * perfecta de gastronómicos, que sumaba un 10% TODOS los meses, hubiera
 * faltado o no. En el motor anterior era opcional y se perdió en la migración.
 *
 * La regla dice `depende_de: "<id de una pregunta>"` y, si quiere, `cuando:
 * false` para invertirla. La pregunta se declara en `inputs_requeridos` y la
 * pantalla ya la dibuja sola.
 *
 * `condicion: "solo_afiliado"` es la versión vieja de lo mismo, atada a mano a
 * la pregunta `afiliado_sindicato`. Se sigue aceptando.
 *
 * `salvo_con: ["<id>", ...]` (18/12/2026) la apaga si la persona dijo que sí a
 * alguna de esas preguntas, corresponda o no por lo demás. Es para lo que un
 * convenio paga "salvo que cobre otro": el 10 % de profesionalidad del chofer
 * de larga distancia de Camioneros, que es para quien no tiene un adicional
 * de rama, y el 16 % de expresos y mudanzas, que no se suma al 18 % del
 * chofer de reparto.
 */
export function reglaCorresponde(regla, valoresUsuario, convenio, queEs) {
  const declarada = (id) => (convenio.inputs_requeridos || []).some((i) => i.id === id);

  // Una pregunta de `salvo_con` que el convenio no hace valdría siempre "no":
  // la regla quedaría prendida y se pagaría dos veces. Se avisa, y siempre,
  // no sólo cuando la regla iba a aplicarse.
  const salvoCon = regla.salvo_con === undefined || regla.salvo_con === null ? [] : regla.salvo_con;
  if (!Array.isArray(salvoCon)) {
    throw new Error(`${queEs} tiene mal cargado con qué respuestas no va. Revisalo en el panel de administración.`);
  }
  for (const id of salvoCon) {
    if (!declarada(id)) {
      throw new Error(
        `${queEs} no va con la pregunta "${id}", que este convenio no le hace al usuario. ` +
          `Agregala en el panel de administración o sacala de la regla.`
      );
    }
  }
  if (salvoCon.some((id) => Boolean(valoresUsuario[id]))) return false;

  if (regla.condicion === "solo_afiliado") return Boolean(valoresUsuario.afiliado_sindicato);
  if (regla.condicion === "solo_no_afiliado") return !valoresUsuario.afiliado_sindicato;

  if (!regla.depende_de) return true;

  // Si la pregunta no está declarada, la respuesta sería siempre "no" y el
  // concepto desaparecería del recibo sin que nadie se entere. Eso no se
  // adivina: se avisa.
  if (!declarada(regla.depende_de)) {
    throw new Error(
      `${queEs} depende de la pregunta "${regla.depende_de}", que este convenio no le hace al usuario. ` +
        `Agregala en el panel de administración o sacale la condición.`
    );
  }

  const activaCon = regla.cuando === undefined ? true : Boolean(regla.cuando);
  return Boolean(valoresUsuario[regla.depende_de]) === activaCon;
}

/** Cómo se nombra cada unidad de los adicionales por unidad en el recibo. */
const UNIDADES_POR_UNIDAD = {
  dia: { singular: "día", plural: "días" },
  km: { singular: "km", plural: "km" },
  viaje: { singular: "viaje", plural: "viajes" },
  // Lo que se paga cada vez que pasa algo que no es un día ni un viaje: el
  // cruce de frontera y la limpieza de pozos de Camioneros (18/12/2026).
  vez: { singular: "vez", plural: "veces" },
  mes: { singular: "mes", plural: "meses" },
};

/** Una cantidad en el nombre de un renglón: los decimales con coma ("7,5 hs") y sin punto de miles. */
const enCantidad = (n) => Number(n).toLocaleString("es-AR", { maximumFractionDigits: 2, useGrouping: false });

function baseSegunRegla(aplicaSobre, bases, porDefecto) {
  const elegida = aplicaSobre || porDefecto;
  if (!(elegida in bases)) {
    throw new Error(
      `El convenio dice que un adicional se calcula sobre "${elegida}", que el motor no conoce. Revisalo en el panel de administracion.`
    );
  }
  return bases[elegida];
}


/**
 * Arma el recibo de un mes.
 *
 * @param convenio        el documento del convenio (reglas_calculo, inputs_requeridos).
 * @param datosEscala     la escala del mes: { categorias: { [clave]: { basico, no_remunerativo } } },
 *                        más las sumas sin incidencia y sus nombres, si las hay (lib/sumasSinIncidencia.js).
 * @param valoresUsuario  lo que la persona contestó en pantalla.
 * @param paramsGanancias la tabla de Ganancias del período, o null si no hay.
 * @param opciones        { periodo, tablaContribuciones, periodoContribuciones }
 *   - periodo: el mes que se liquida, "AAAA-MM". El motor no lo usa para elegir
 *     nada (la escala y las tablas ya vienen elegidas): lo expone en `metodo`
 *     para que el recibo diga de qué mes es la cuenta.
 *   - tablaContribuciones: el documento de parametros_contribuciones del
 *     período, para la sección del empleador (art. 140 inc. j) LCT). Tres
 *     estados, a propósito: un documento = se calcula; null = la pantalla lo
 *     buscó y no hay, así que se avisa; undefined = quien llama no pidió la
 *     sección (tests, otras herramientas) y no se dice nada.
 *   - periodoContribuciones: de qué período salió esa tabla, para decirlo.
 */
export function procesarRecibo(convenio, datosEscala, valoresUsuario, paramsGanancias = null, opciones = {}) {
  const categoriaElegida = valoresUsuario.categoria;
  const zonaElegida = valoresUsuario.zona;

  // Búsqueda inteligente: Cruza Zona + Categoría. Si no hay Zona, busca solo Categoría.
  let claveBusqueda = zonaElegida ? `${zonaElegida}|${categoriaElegida}` : categoriaElegida;
  let sueldoBase = datosEscala.categorias[claveBusqueda];

  // Fallback por seguridad (por si en la base está guardado sin zona)
  if (!sueldoBase) {
    sueldoBase = datosEscala.categorias[categoriaElegida];
  }

  if (!sueldoBase) {
    throw new Error("La categoría y escala seleccionada no existe en los registros de este mes.");
  }

  let lineasRecibo = [];

  // Cosas que el usuario cargó y el recibo NO usó. Antes esto pasaba en
  // silencio: un convenio sin regla de antigüedad igual pedía los años, la
  // persona escribía 20, el neto no se movía un peso y no había ni un aviso.
  // Quien lo notaba no podía saber si el dato no contaba o la cuenta estaba
  // mal, y eso es lo peor que le puede pasar a una calculadora que se ofrece
  // como referencia.
  const avisos = [];

  // --- 1. PRORRATEO ---
  // La jornada completa sale del convenio. Estuvo clavada en 48 desde siempre,
  // y eso la hacía parecer universal: no lo es. Un convenio de 44 o de 36 horas
  // prorrateaba mal, porque su escala está publicada para SU jornada completa,
  // no para 48. El motor gastronómico que se borró en julio de 2026 ya tenía el
  // divisor de horas como parámetro, con 200 apenas como valor por defecto.
  const jornada = {
    ...POR_DEFECTO.jornada,
    ...(convenio.reglas_calculo.jornada || {}),
  };
  const horasCompletas = Number(jornada.horas_semanales_completas) || 0;
  if (horasCompletas <= 0) {
    throw new Error(
      "El convenio tiene cargada una jornada completa de cero horas semanales. Revisalo en el panel de administración."
    );
  }

  // Las horas del puesto. Por debajo de la jornada completa se prorratea; por
  // encima NO se liquida: lo que excede la jornada son horas extras, y van en
  // su campo. Hasta el 13/9/2026 el prorrateo funcionaba para arriba (60 hs en
  // Comercio daban básico × 60/48); después se calculaba por jornada completa
  // con un aviso que decía "el resto como horas extras" y no sumaba ninguna
  // (auditoría del 2/12/2026). El dueño: "bloqueá, el máximo es 48, nunca
  // puede superar la jornada completa". La pantalla lo frena antes
  // (lib/validacionEntradas.js); acá es la segunda línea. Vacío o cero:
  // jornada completa, y se avisa, porque la pantalla mostraba un dato que la
  // persona no había cargado.
  const cargaHorariaPedida =
    valoresUsuario.carga_horaria === "" || valoresUsuario.carga_horaria === null || valoresUsuario.carga_horaria === undefined
      ? null
      : Number(valoresUsuario.carga_horaria);
  let cargaHoraria = horasCompletas;
  if (cargaHorariaPedida === null || !(cargaHorariaPedida > 0)) {
    if (valoresUsuario.carga_horaria !== undefined) {
      avisos.push(
        `No cargaste las horas semanales: se calculó por jornada completa, ${horasCompletas} hs.`
      );
    }
  } else if (cargaHorariaPedida > horasCompletas) {
    throw new Error(`El máximo es ${enCantidad(horasCompletas)} hs, la jornada completa.`);
  } else {
    cargaHoraria = cargaHorariaPedida;
  }
  const factorCH = cargaHoraria / horasCompletas;

  // --- 2. SUELDOS BASE ---
  // Un importe con texto daba un recibo en NaN, y un básico en cero un neto
  // negativo, sin avisar (auditoría del 23/9/2026). Ahora frena.
  const nombreCategoria = sueldoBase === datosEscala.categorias[claveBusqueda] ? claveBusqueda : categoriaElegida;
  const mesEscala = datosEscala.mes_vigencia || "este mes";
  const importeDeEscala = (campo, nombre) => {
    const crudo = sueldoBase[campo];
    if (crudo === undefined || crudo === null || crudo === "") return 0;
    const n = Number(crudo);
    if (!Number.isFinite(n) || n < 0) {
      throw new Error(`La escala de ${mesEscala} tiene mal cargado el ${nombre} de "${nombreCategoria}": ${crudo}. Revisala en el panel de administración.`);
    }
    return n;
  };
  const basicoSinProrratear = importeDeEscala("basico", "básico");
  const nrSinProrratear = importeDeEscala("no_remunerativo", "no remunerativo");
  if (basicoSinProrratear === 0 && nrSinProrratear === 0) {
    throw new Error(`La escala de ${mesEscala} no tiene cargado el básico de "${nombreCategoria}". Revisala en el panel de administración.`);
  }

  const basico = basicoSinProrratear * factorCH;
  const noRemuFijo = nrSinProrratear * factorCH;

  // Las sumas no remunerativas SIN incidencia: no generan antigüedad,
  // presentismo ni adicionales, y no entran en ninguna base (obra social,
  // sindicales, contribuciones). Van derecho al neto. La primera fue la
  // "asignación extraordinaria por única vez" de los acuerdos de Comercio, que
  // convive con la suma no remunerativa de siempre, que sí genera adicionales.
  // Desde el 22/12/2026 un mes puede traer varias, cada una con su nombre y su
  // renglón (lib/sumasSinIncidencia.js): el acuerdo de Gastronómicos del
  // 16/12/2026 paga cuatro en diciembre. Se prorratean por la jornada, como
  // todo lo de la escala.
  const sumasSinIncidencia = NUMEROS_DE_SUMA.map((n) => ({ n, base: importeDeEscala(campoDeSuma(n), "no remunerativo sin incidencia") }))
    .filter((s) => s.base > 0)
    .map((s) => ({ ...s, monto: s.base * factorCH }));
  const noRemuSinIncidencia = sumasSinIncidencia.reduce((total, s) => total + s.monto, 0);

  // ¿Las sumas no remunerativas de la escala generan antigüedad, presentismo y
  // adicionales, o sólo lo hace el básico?
  //
  // Es una decisión contable, no técnica, y cambia según el convenio y según
  // la paritaria. El art. 11.3.3 del CCT 389/04, por ejemplo, dice que la base
  // de la antigüedad son "únicamente los salarios básicos correspondientes a
  // la categoría"; otras paritarias dicen expresamente que las sumas no
  // remunerativas no generan adicionales.
  //
  // Por eso es un dato del convenio y no una regla del código. El valor por
  // defecto es `true`, que es lo que el motor venía haciendo: así ningún
  // convenio ya cargado cambia hasta que se lo configure a propósito.
  const nrGeneraAdicionales = convenio.reglas_calculo.no_remunerativo_genera_adicionales !== false;
  const nrParaAdicionales = nrGeneraAdicionales ? noRemuFijo : 0;
  const nrParaAdicionalesSinProrratear = nrGeneraAdicionales ? nrSinProrratear : 0;

  // Cada línea lleva un `detalle` con la cuenta que la produjo (base,
  // porcentaje, cantidad): la pantalla lo muestra debajo del concepto. Es lo
  // que la auditoría del 13/9/2026 pidió para poder confiar en el recibo.
  const detalleEscala = (base) => ({ tipo: "escala", base, factor: factorCH, horas: cargaHoraria, horasCompletas });
  lineasRecibo.push({ concepto: "Sueldo Básico", tipo: "remunerativo", monto: basico, detalle: detalleEscala(basicoSinProrratear) });

  // --- 3. ADICIONALES FIJOS (Comercio / General) ---
  let antiguedad = 0; let antiguedadNR = 0;
  let antiguedadSinProrratear = 0;    let antiguedadNrSinProrratear = 0;

  const reglaAntiguedad = convenio.reglas_calculo.antiguedad;
  if (!reglaAntiguedad && Number(valoresUsuario.antiguedad_años) > 0) {
    avisos.push(
      "Este convenio no usa la antigüedad: los años que cargaste no cambian el resultado."
    );
  }
  // Sobre qué se calcula la antigüedad. Camioneros (ítem 6.1.5 del CCT 40/89) la
  // calcula "sobre todos los conceptos remunerativos": básico más adicionales. En
  // ese caso se calcula DESPUÉS de los adicionales (sección 3.8), y ningún
  // adicional puede a su vez calcularse sobre la antigüedad.
  const antiguedadSobre = baseSegunRegla(
    reglaAntiguedad && reglaAntiguedad.aplica_sobre,
    { basico: "basico", basico_mas_adicionales: "basico_mas_adicionales" },
    "basico"
  );
  const antiguedadDiferida = antiguedadSobre === "basico_mas_adicionales";
  let pctAnt = 0;
  const añosAntiguedad = Number(valoresUsuario.antiguedad_años) || 0;
  // Años enteros (el dueño, 2/12/2026: "sólo año entero"). Con 4,7 años el
  // porcentaje por año pagaba 4,7%, y ningún convenio lo cuenta así: Comercio
  // va por años cumplidos y Camioneros (ítem 6.1.5) cuenta como año entero la
  // fracción de más de seis meses. La pantalla no deja escribir decimales.
  if (!Number.isInteger(añosAntiguedad)) {
    throw new Error("La antigüedad va en años enteros.");
  }
  if (reglaAntiguedad && añosAntiguedad > 0) {
    // pctAnt ya es el porcentaje TOTAL: en modo tramos no se multiplica por anios.
    pctAnt = porcentajeAntiguedad(reglaAntiguedad, añosAntiguedad);
  }
  // Cómo se llegó al porcentaje: por tramos (el tramo que tocó) o lineal (tanto
  // por año × años). Va en el detalle de la línea y en `metodo`.
  const comoAntiguedad = !reglaAntiguedad
    ? null
    : reglaAntiguedad.modo === "tramos"
      ? { modo: "tramos", tramo: tramoDeAntiguedad(reglaAntiguedad, añosAntiguedad), tramos: reglaAntiguedad.tramos, años: añosAntiguedad, porcentajeTotal: pctAnt }
      : { modo: "lineal", porAño: Number(reglaAntiguedad.porcentaje_por_año) || 0, años: añosAntiguedad, porcentajeTotal: pctAnt };
  const detalleAntiguedad = (base, baseLabel) => ({
    tipo: "porcentaje",
    alicuota: pctAnt,
    base,
    baseLabel,
    años: añosAntiguedad,
    ...(comoAntiguedad && comoAntiguedad.modo === "tramos" ? { tramo: comoAntiguedad.tramo } : { porAño: comoAntiguedad ? comoAntiguedad.porAño : undefined }),
  });
  if (pctAnt > 0 && !antiguedadDiferida) {
    antiguedad = basico * pctAnt;
    antiguedadNR = nrParaAdicionales * pctAnt;
    antiguedadSinProrratear = basicoSinProrratear * pctAnt;
    antiguedadNrSinProrratear = nrParaAdicionalesSinProrratear * pctAnt;
    if (antiguedad > 0) {
      lineasRecibo.push({ concepto: "Antigüedad", tipo: "remunerativo", monto: antiguedad, detalle: detalleAntiguedad(basico, "el básico") });
    }
  }

  let presentismo = 0; let presentismoNR = 0;
  let presentismoSinProrratear = 0;      let presentismoNrSinProrratear = 0;
  let pctPres = 0;
  let basePresentismoLabel = "";

  const reglaPresentismo = convenio.reglas_calculo.presentismo;
  if (reglaPresentismo && antiguedadDiferida && reglaPresentismo.aplica_sobre === "basico_mas_antiguedad") {
    throw new Error(
      "El convenio calcula la antigüedad sobre básico más adicionales y el presentismo sobre básico más antigüedad: las dos cosas a la vez no se pueden. Revisalo en el panel de administración."
    );
  }
  // El presentismo puede colgarse de una pregunta, como cualquier adicional
  // (el dueño, 2/12/2026: "agregar la pregunta" en Comercio): el art. 40 del
  // CCT 130/75 lo quita con más de una falta en el mes, y hasta ese día el
  // recibo lo pagaba siempre. Sin `depende_de` sigue yendo siempre.
  if (reglaPresentismo && reglaCorresponde(reglaPresentismo, valoresUsuario, convenio, "El presentismo")) {
    // Antes, si faltaba el porcentaje se usaba 0.08333 (el de Comercio).
    if (reglaPresentismo.porcentaje === undefined || reglaPresentismo.porcentaje === null) {
      throw new Error(
        "El convenio tiene una regla de presentismo pero no tiene cargado el porcentaje. Revisalo en el panel de administracion."
      );
    }
    pctPres = fraccionDeRegla(reglaPresentismo.porcentaje, "El presentismo");
    basePresentismoLabel = (reglaPresentismo.aplica_sobre || "basico_mas_antiguedad") === "basico" ? "el básico" : "básico + antigüedad";
    // `aplica_sobre` ahora se respeta de verdad.
    const basesPres = (rem, nr, ant, antNr) => ({
      basico: { rem, nr },
      basico_mas_antiguedad: { rem: rem + ant, nr: nr + antNr },
    });
    const realPres = baseSegunRegla(
      reglaPresentismo.aplica_sobre,
      basesPres(basico, nrParaAdicionales, antiguedad, antiguedadNR),
      "basico_mas_antiguedad"
    );
    const jornadaPres = baseSegunRegla(
      reglaPresentismo.aplica_sobre,
      basesPres(basicoSinProrratear, nrParaAdicionalesSinProrratear, antiguedadSinProrratear, antiguedadNrSinProrratear),
      "basico_mas_antiguedad"
    );
    presentismo = realPres.rem * pctPres;
    presentismoNR = realPres.nr * pctPres;
    presentismoSinProrratear = jornadaPres.rem * pctPres;
    presentismoNrSinProrratear = jornadaPres.nr * pctPres;
    if (presentismo > 0) {
      lineasRecibo.push({
        concepto: "Presentismo", tipo: "remunerativo", monto: presentismo,
        detalle: { tipo: "porcentaje", alicuota: pctPres, base: realPres.rem, baseLabel: basePresentismoLabel },
      });
    }
  }

  // --- 3.5 ADICIONALES DINÁMICOS (Para Gastronómicos y futuros gremios) ---
  let extraAdicionalesRem = 0;
  let extraAdicionalesNR = 0;
  let adicionalesSinProrratear = 0;
  let adicionalesNrSinProrratear = 0;
  let lineasNRDinamicas = [];

  if (convenio.reglas_calculo.adicionales_remunerativos) {
    const adicionales = convenio.reglas_calculo.adicionales_remunerativos;
    for (const [id_adicional, regla] of reglasEnOrden(adicionales)) {
      // Antes, todo adicional se aplicaba siempre. Ahora puede colgarse de una
      // pregunta, que es lo que corresponde cuando depende del empleado.
      if (!reglaCorresponde(regla, valoresUsuario, convenio, `El adicional "${regla.label || id_adicional}"`)) continue;

      if (antiguedadDiferida && regla.aplica_sobre === "basico_mas_antiguedad") {
        throw new Error(
          `El adicional "${regla.label || id_adicional}" se calcula sobre básico más antigüedad, pero en este convenio la antigüedad se calcula sobre básico más adicionales: es circular. Revisalo en el panel de administración.`
        );
      }
      let pct = fraccionDeRegla(regla.porcentaje, `El adicional "${regla.label || id_adicional}"`);
      const basesAdicional = {
        basico: { rem: basico, nr: nrParaAdicionales, remSinProrratear: basicoSinProrratear, nrSinProrratear: nrParaAdicionalesSinProrratear },
        basico_mas_antiguedad: {
          rem: basico + antiguedad, nr: nrParaAdicionales + antiguedadNR,
          remSinProrratear: basicoSinProrratear + antiguedadSinProrratear, nrSinProrratear: nrParaAdicionalesSinProrratear + antiguedadNrSinProrratear,
        },
      };
      const baseAdicional = baseSegunRegla(regla.aplica_sobre, basesAdicional, "basico");
      let monto = baseAdicional.rem * pct;
      let montoNR = baseAdicional.nr * pct;

      if (monto > 0) {
        const baseAdicionalLabel = (regla.aplica_sobre || "basico") === "basico" ? "el básico" : "básico + antigüedad";
        lineasRecibo.push({
          concepto: regla.label || id_adicional, tipo: "remunerativo", monto: monto,
          detalle: { tipo: "porcentaje", alicuota: pct, base: baseAdicional.rem, baseLabel: baseAdicionalLabel },
        });
        extraAdicionalesRem += monto;
        extraAdicionalesNR += montoNR;
        adicionalesSinProrratear += baseAdicional.remSinProrratear * pct;
        adicionalesNrSinProrratear += baseAdicional.nrSinProrratear * pct;

        // Se guarda el desglose No Remunerativo para inyectarlo ordenado abajo
        if (montoNR > 0) {
          lineasNRDinamicas.push({
            concepto: `${regla.label || id_adicional} s/ No Remunerativo`, tipo: "no_remunerativo", monto: montoNR,
            detalle: { tipo: "porcentaje", alicuota: pct, base: baseAdicional.nr, baseLabel: "la suma no remunerativa" },
          });
        }
      }
    }
  }

  // --- 3.7 ADICIONALES POR UNIDAD (por día, por km, por viaje, por vez, por mes) ---
  // La comida, el viático especial, la pernoctada y los kilómetros de
  // Camioneros: un importe que fija cada planilla, multiplicado por una cantidad
  // que la persona informa (días trabajados, km recorridos, pernoctes). El
  // importe vive en la escala del período; la regla, en el convenio. Si la
  // escala no trae el importe, se frena: no hay número razonable que inventar.
  // Sin cantidad no hay renglón y no se pide el importe (18/12/2026): un
  // concepto que casi nadie carga no puede frenarle el recibo a todos en un
  // mes que no lo trae. Con cantidad, frena como siempre.
  // Con `jornales` (18/12/2026) el importe no viene de la planilla: es esa
  // cantidad de jornales de la categoría, y el jornal es el básico dividido el
  // divisor de días del convenio (Camioneros, 24: ítem 6.1.6 del CCT 40/89; si
  // no lo declara, el de ley, 25). Va sobre el básico de la escala, sin
  // adicionales ni antigüedad, que es como lo imprime la planilla de la
  // Federación (el control de descarga del 4.2.6 es el básico de primera
  // dividido 24), y sin proporcionar por la jornada, como todo lo que se paga
  // por día o por viaje.
  // El jornal es el de la categoría de la persona, salvo que la regla nombre
  // otra con `jornal_de` (18/12/2026): el transporte de automóviles paga "un
  // jornal diario del Chofer de Primera Categoría" (ítem 4.2.9), y la planilla
  // imprime ese mismo importe, el básico de primera dividido 24, para el
  // control de descarga (4.2.6) y el calentamiento de asfalto (5.5.2), sea
  // cual sea la categoría. La limpieza de pozos (6.2.1) son dos jornales "de
  // acuerdo a su categoría profesional" y no lo lleva.
  // No se prorratean por la jornada: son por día o por km efectivos. La
  // excepción es el importe fijo por mes remunerativo (un adicional mensual que
  // fija la paritaria, como el premio asistencia de Camioneros: es un adicional
  // mensual del convenio, no un "premio" en el sentido del Decreto 612/2026,
  // ver docs/criterio.md): decidido con el dueño el 15/10/2026, va como el
  // presentismo. Se proporciona por la jornada, es remuneración habitual (SAC,
  // plus vacacional, solidaria) y entra en el valor hora.
  let porUnidadRem = 0;
  let porUnidadRemFijoDelMes = 0;
  // Lo remunerativo que se paga por día de vacaciones (el adicional del ítem
  // 3.3.2 del CCT 40/89; el dueño, 2/12/2026: "sumarlo, con aportes"). Es
  // parte de lo que se cobra por las vacaciones: su renglón va con ellas y
  // cuenta para el aguinaldo, a diferencia de lo que se paga por km.
  let porUnidadRemDeVacaciones = 0;
  const lineasDeVacacionesPorUnidad = [];
  let porUnidadNRConIncidencia = 0;
  let porUnidadNRSinIncidencia = 0;
  const lineasNRPorUnidad = [];
  const valoresDelPeriodo = datosEscala.valores_del_periodo || {};
  // El divisor de días: el del jornal, el de los feriados y el de las
  // vacaciones. El del convenio si lo declara, y si no el de ley.
  const divisorDiasDelConvenio = jornada.divisor_dias_mensuales;
  const elConvenioDeclaraElDivisorDeDias = divisorDiasDelConvenio !== undefined && divisorDiasDelConvenio !== null && divisorDiasDelConvenio !== "";
  const divisorDias = elConvenioDeclaraElDivisorDeDias ? Number(divisorDiasDelConvenio) : DIVISORES.diaDeFeriado;
  if (convenio.reglas_calculo.adicionales_por_unidad) {
    for (const [id_unidad, regla] of reglasEnOrden(convenio.reglas_calculo.adicionales_por_unidad)) {
      const queEs = `El adicional "${regla.label || id_unidad}"`;
      if (!reglaCorresponde(regla, valoresUsuario, convenio, queEs)) continue;
      if (!(regla.unidad in UNIDADES_POR_UNIDAD)) {
        throw new Error(`${queEs} tiene la unidad "${regla.unidad}", que el motor no conoce. Revisalo en el panel de administración.`);
      }
      if (regla.naturaleza !== "remunerativo" && regla.naturaleza !== "no_remunerativo") {
        throw new Error(`${queEs} tiene la naturaleza "${regla.naturaleza}", que el motor no conoce. Revisalo en el panel de administración.`);
      }
      const porJornal = regla.jornales !== undefined && regla.jornales !== null && regla.jornales !== "";
      const jornales = porJornal ? Number(regla.jornales) : 0;
      if (porJornal && !(Number.isFinite(jornales) && jornales > 0)) {
        throw new Error(`${queEs} dice que paga "${regla.jornales}" jornales, que no es una cantidad. Revisalo en el panel de administración.`);
      }
      if (porJornal && !(divisorDias > 0)) {
        throw new Error(
          `${queEs} se paga en jornales y el convenio tiene cargado un divisor de días de cero o que no es un número. Revisalo en el panel de administración.`
        );
      }
      const jornalDe = regla.jornal_de === undefined || regla.jornal_de === null || regla.jornal_de === "" ? null : String(regla.jornal_de);
      if (jornalDe && !porJornal) {
        throw new Error(`${queEs} dice de qué categoría es el jornal ("${jornalDe}") y no cuántos jornales paga. Revisalo en el panel de administración.`);
      }
      let cantidad = 1;
      // La cantidad sale de una pregunta del convenio (días trabajados, km) o de
      // un campo que la calculadora pregunta siempre: los días de vacaciones.
      const deVacaciones = regla.unidad !== "mes" && regla.cantidad_de === "dias_vacaciones";
      if (regla.unidad !== "mes") {
        if (!regla.cantidad_de) {
          throw new Error(`${queEs} se paga por ${UNIDADES_POR_UNIDAD[regla.unidad].singular} pero no dice de qué pregunta sale la cantidad. Revisalo en el panel de administración.`);
        }
        const declarada =
          CANTIDADES_UNIVERSALES.includes(regla.cantidad_de) || (convenio.inputs_requeridos || []).some((i) => i.id === regla.cantidad_de);
        if (!declarada) {
          throw new Error(`${queEs} toma la cantidad de la pregunta "${regla.cantidad_de}", que este convenio no le hace al usuario. Agregala en el panel de administración.`);
        }
        cantidad = Number(valoresUsuario[regla.cantidad_de]) || 0;
      }
      if (!(cantidad > 0)) continue;
      if (!porJornal && !(regla.valor in valoresDelPeriodo)) {
        throw new Error(
          `${queEs} usa el valor "${regla.valor}" y la escala de este período no lo trae. Cargalo en /admin → Escalas paritarias → Valores del período.`
        );
      }
      // El básico del que sale el jornal: el de la persona o el de la
      // categoría que nombra la regla, en la zona de la persona si hay zonas.
      let baseJornal = basicoSinProrratear;
      if (jornalDe) {
        const deEsaCategoria = (zonaElegida && datosEscala.categorias[`${zonaElegida}|${jornalDe}`]) || datosEscala.categorias[jornalDe];
        const basicoDeEsaCategoria = deEsaCategoria ? Number(deEsaCategoria.basico) : NaN;
        if (!(Number.isFinite(basicoDeEsaCategoria) && basicoDeEsaCategoria > 0)) {
          throw new Error(
            `${queEs} se paga con el jornal de "${jornalDe}", y la escala de este período no trae el básico de esa categoría. Revisalo en el panel de administración.`
          );
        }
        baseJornal = basicoDeEsaCategoria;
      }
      const valorUnitario = porJornal ? (baseJornal / divisorDias) * jornales : Number(valoresDelPeriodo[regla.valor]) || 0;
      const fijoDelMes = regla.unidad === "mes" && regla.naturaleza === "remunerativo";
      const monto = valorUnitario * cantidad * (fijoDelMes ? factorCH : 1);
      if (monto <= 0) continue;
      const detallePorUnidad = fijoDelMes
        ? detalleEscala(valorUnitario)
        : {
            tipo: "por_unidad", cantidad, unidad: regla.unidad, valorUnitario,
            // De quién es el jornal se dice sólo si no es el de la persona.
            ...(porJornal ? { jornales, baseJornal, divisor: divisorDias, ...(jornalDe && jornalDe !== categoriaElegida ? { jornalDe } : {}) } : {}),
          };
      const u = UNIDADES_POR_UNIDAD[regla.unidad];
      const etiqueta = regla.unidad === "mes" ? (regla.label || id_unidad) : `${regla.label || id_unidad} (${enCantidad(cantidad)} ${cantidad === 1 ? u.singular : u.plural})`;
      if (regla.naturaleza === "remunerativo") {
        porUnidadRem += monto;
        if (fijoDelMes) porUnidadRemFijoDelMes += monto;
        const linea = { concepto: etiqueta, tipo: "remunerativo", monto, porUnidad: true, detalle: detallePorUnidad };
        if (deVacaciones) {
          porUnidadRemDeVacaciones += monto;
          lineasDeVacacionesPorUnidad.push(linea);
        } else {
          lineasRecibo.push(linea);
        }
      } else if (regla.con_incidencia === true) {
        porUnidadNRConIncidencia += monto;
        lineasNRPorUnidad.push({ concepto: etiqueta, tipo: "no_remunerativo", monto, porUnidad: true, detalle: detallePorUnidad });
      } else {
        porUnidadNRSinIncidencia += monto;
        lineasNRPorUnidad.push({ concepto: etiqueta, tipo: "no_remunerativo", monto, porUnidad: true, sinIncidencia: true, detalle: detallePorUnidad });
      }
    }
  }

  // --- 3.8 ANTIGÜEDAD SOBRE BÁSICO MÁS ADICIONALES ---
  // Recién ahora están todos los adicionales remunerativos. Los variables
  // (horas extras, SAC, vacaciones) no entran: se calculan después y sobre
  // una base que ya incluye la antigüedad.
  // La parte de la antigüedad que sale de lo que se paga por día, km o viaje va
  // como eso (decidido con el dueño el 15/10/2026): paga aportes, pero no es
  // remuneración habitual, así que no entra en el SAC, el plus vacacional, la
  // solidaria, el valor hora ni el ajuste de la obra social a jornada completa.
  // Es la misma regla que el dueño fijó el 5/10/2026 para los km mismos.
  // Lo que el convenio paga por día de vacaciones también lleva antigüedad (es
  // un rubro remunerativo), y esa parte va con las vacaciones: tampoco es
  // remuneración habitual, pero cuenta para el aguinaldo.
  let antiguedadSobreVariables = 0;
  let antiguedadDeLasVacacionesPorUnidad = 0;
  if (pctAnt > 0 && antiguedadDiferida) {
    antiguedad = (basico + extraAdicionalesRem + porUnidadRem) * pctAnt;
    antiguedadDeLasVacacionesPorUnidad = porUnidadRemDeVacaciones * pctAnt;
    antiguedadSobreVariables = (porUnidadRem - porUnidadRemFijoDelMes - porUnidadRemDeVacaciones) * pctAnt;
    antiguedadNR = nrParaAdicionales * pctAnt;
    antiguedadSinProrratear = (basicoSinProrratear + adicionalesSinProrratear + porUnidadRem) * pctAnt;
    antiguedadNrSinProrratear = nrParaAdicionalesSinProrratear * pctAnt;
    if (antiguedad > 0) {
      // Va justo después del básico, donde la espera cualquiera que lea un recibo.
      lineasRecibo.splice(1, 0, {
        concepto: "Antigüedad", tipo: "remunerativo", monto: antiguedad,
        detalle: detalleAntiguedad(basico + extraAdicionalesRem + porUnidadRem, "básico + adicionales remunerativos"),
      });
    }
  }

  // Lo fijo del mes: lo que entra en el valor hora, en la remuneración habitual
  // (SAC, plus vacacional, solidaria) y en el ajuste de la obra social a
  // jornada completa. Ni lo que se paga por día, km o viaje, ni su antigüedad.
  const antiguedadHabitual = antiguedad - antiguedadSobreVariables - antiguedadDeLasVacacionesPorUnidad;
  const remuneracionFijaDelMes = basico + antiguedadHabitual + presentismo + extraAdicionalesRem + porUnidadRemFijoDelMes;
  // Lo mismo del lado no remunerativo: la suma de la escala con su antigüedad,
  // su presentismo y sus adicionales (lo que tiene incidencia y es fijo). De
  // acá salen, donde el convenio lo declara, el SAC, las horas extras y el
  // plus vacacional de esas sumas. No entran las sumas sin incidencia ni lo que
  // se paga por unidad.
  const noRemunerativoHabitual = noRemuFijo + antiguedadNR + presentismoNR + extraAdicionalesNR;
  // Las horas extras y las vacaciones de las sumas no remunerativas (el dueño,
  // 2/12/2026, después del SAC: "sí" a sumarlas a las dos). El acuerdo de
  // Comercio del 26/3/2026 (cláusula tercera) manda tomar esas sumas en cuenta
  // para el SAC, las horas extraordinarias y la licencia por vacaciones. Cada
  // una la declara el convenio; por defecto no, que es lo que el motor hacía
  // (la hora extra iba sin no remunerativos desde el 5/10/2026). Van aparte y
  // como no remunerativo, igual que el feriado y el SAC de esas sumas.
  const nrGeneraHorasExtras = convenio.reglas_calculo.no_remunerativo_genera_horas_extras === true;
  const nrGeneraVacaciones = convenio.reglas_calculo.no_remunerativo_genera_vacaciones === true;

  // --- 4. HORAS EXTRAS ---
  let montoHorasExtras50 = 0;
  let montoHorasExtras100 = 0;
  let montoHorasExtrasTotal = 0;
  let valorHora = null;
  let horasMensuales = null;
  let montoHorasExtrasNR = 0;
  let valorHoraNR = null;
  const lineasHorasExtrasNR = [];

  const horas50 = valoresUsuario.horas_extras_50 ? Number(valoresUsuario.horas_extras_50) : 0;
  const horas100 = valoresUsuario.horas_extras_100 ? Number(valoresUsuario.horas_extras_100) : 0;

  if (horas50 > 0 || horas100 > 0) {
    const divisorHoras = Number(jornada.divisor_horas_mensuales) || 0;
    if (divisorHoras <= 0) {
      throw new Error(
        "El convenio tiene cargado un divisor de horas mensuales de cero. Revisalo en el panel de administración."
      );
    }
    horasMensuales = divisorHoras * factorCH;

    // Valor hora calculado sobre el total de fijos. Los conceptos variables
    // (kilómetros, otras horas extras, SAC, vacaciones) no entran.
    const baseHora = remuneracionFijaDelMes;
    valorHora = horasMensuales > 0 ? (baseHora / horasMensuales) : 0;
    const detalleHora = (horas, recargo) => ({ tipo: "hora_extra", cantidad: horas, valorHora, recargo, baseHora, divisor: horasMensuales });

    if (horas50 > 0) {
      montoHorasExtras50 = valorHora * RECARGOS_HORA_EXTRA.al50 * horas50;
      lineasRecibo.push({ concepto: `Horas Extras 50% (${enCantidad(horas50)} hs)`, tipo: "remunerativo", monto: montoHorasExtras50, detalle: detalleHora(horas50, RECARGOS_HORA_EXTRA.al50) });
    }

    if (horas100 > 0) {
      montoHorasExtras100 = valorHora * RECARGOS_HORA_EXTRA.al100 * horas100;
      lineasRecibo.push({ concepto: `Horas Extras 100% (${enCantidad(horas100)} hs)`, tipo: "remunerativo", monto: montoHorasExtras100, detalle: detalleHora(horas100, RECARGOS_HORA_EXTRA.al100) });
    }

    montoHorasExtrasTotal = montoHorasExtras50 + montoHorasExtras100;

    // La parte de las sumas no remunerativas: el mismo divisor y los mismos
    // recargos, sobre lo no remunerativo fijo del mes.
    if (nrGeneraHorasExtras && noRemunerativoHabitual > 0) {
      valorHoraNR = noRemunerativoHabitual / horasMensuales;
      const detalleHoraNR = (horas, recargo) => ({ tipo: "hora_extra", cantidad: horas, valorHora: valorHoraNR, recargo, baseHora: noRemunerativoHabitual, divisor: horasMensuales });
      for (const [horas, recargo, nombre] of [[horas50, RECARGOS_HORA_EXTRA.al50, "50%"], [horas100, RECARGOS_HORA_EXTRA.al100, "100%"]]) {
        if (!(horas > 0)) continue;
        const monto = valorHoraNR * recargo * horas;
        montoHorasExtrasNR += monto;
        lineasHorasExtrasNR.push({ concepto: `Horas Extras ${nombre} No Remunerativo (${enCantidad(horas)} hs)`, tipo: "no_remunerativo", monto, detalle: detalleHoraNR(horas, recargo) });
      }
    }
  }

  // --- 4.2 FERIADOS: EL TRABAJADO Y EL NO TRABAJADO ---
  // Decidido con el dueño el 1/12/2026, después de leer la ley y los tres
  // convenios (docs/criterio.md). Hasta ese día el motor no tenía el feriado:
  // sólo las horas extras al 100%, y quien cargaba ahí las 8 horas de un
  // feriado cobraba dos días en vez de uno.
  // - Por cada feriado trabajado, UN día más (art. 166 LCT).
  // - Por cada feriado NO trabajado, el "plus feriado" (el dueño, 2/12/2026):
  //   el sueldo mensual ya trae pago ese día, dividido 30; se suma la
  //   diferencia hasta el día de abajo. Con 25 es lo fijo del mes dividido
  //   150, la misma cuenta del plus vacacional. Las sumas no remunerativas no
  //   pagan este plus: el acuerdo de Comercio las nombra para las vacaciones
  //   y no para los feriados, y el dueño lo dejó así (2/12/2026).
  // - El día es lo fijo del mes (la misma base del valor hora) dividido por
  //   el divisor de días: el del convenio si lo declara (Camioneros, 24: ítem
  //   6.1.6 del CCT 40/89) y si no el de ley, 25 (arts. 169 y 155 inc. a LCT).
  //   `metodo` dice cuál se usó.
  // - Es remunerativo y variable, como las horas extras: paga aportes y
  //   contribuciones y entra en Ganancias, pero no es remuneración habitual
  //   (plus vacacional, valor hora, solidaria con el tope del Decreto
  //   612/26). En el aguinaldo sí entra, desde el 2/12/2026: es la mitad de
  //   todo lo remunerativo del mes.
  // - Donde las sumas no remunerativas de la escala generan adicionales
  //   (`no_remunerativo_genera_adicionales`; hoy, Comercio), también generan
  //   su feriado trabajado, que va aparte y es no remunerativo con incidencia, como la
  //   antigüedad y el presentismo de esas sumas. El dueño: "le pagaría como
  //   feriado trabajado no remunerativo, sí en Comercio". La suma sin
  //   incidencia no entra: no genera nada.
  // - Las horas que ese día pasan la jornada siguen yendo como horas extras
  //   al 100% (art. 201 LCT), aparte.
  let montoFeriados = 0;
  let montoFeriadosNR = 0;
  let plusFeriadosNoTrabajados = 0;
  let valorDiaFeriado = null;
  let plusPorFeriadoNoTrabajado = null;
  const feriadosTrabajados = valoresUsuario.feriados_trabajados ? Number(valoresUsuario.feriados_trabajados) : 0;
  const feriadosNoTrabajados = valoresUsuario.feriados_no_trabajados ? Number(valoresUsuario.feriados_no_trabajados) : 0;
  const enDias = (n) => `${n.toLocaleString("es-AR", { maximumFractionDigits: 2 })} ${n === 1 ? "día" : "días"}`;
  let lineaFeriadoNR = null;
  const diasVac = valoresUsuario.dias_vacaciones ? Number(valoresUsuario.dias_vacaciones) : 0;
  if (feriadosTrabajados > 0 || feriadosNoTrabajados > 0 || diasVac > 0) {
    if (!(divisorDias > 0)) {
      throw new Error(
        "El convenio tiene cargado un divisor de días de cero o que no es un número (el de los feriados y las vacaciones). Revisalo en el panel de administración."
      );
    }
  }
  if (feriadosTrabajados > 0 || feriadosNoTrabajados > 0) {
    valorDiaFeriado = remuneracionFijaDelMes / divisorDias;
  }
  if (feriadosTrabajados > 0) {
    const diasPagados = feriadosTrabajados * FERIADO_TRABAJADO.diasAdicionales;
    const cuantos = enDias(feriadosTrabajados);
    const detalleFeriado = (base, baseLabel) => ({
      tipo: "feriado", cantidad: diasPagados, valorDia: base / divisorDias, base, divisor: divisorDias, baseLabel,
    });
    montoFeriados = valorDiaFeriado * diasPagados;
    // Una categoría sin básico (sólo suma no remunerativa) no tiene renglón
    // remunerativo de feriado: un renglón en cero no dice nada.
    if (montoFeriados > 0) {
      lineasRecibo.push({
        concepto: `Feriado trabajado (${cuantos})`, tipo: "remunerativo", monto: montoFeriados,
        detalle: detalleFeriado(remuneracionFijaDelMes, "lo fijo del mes"),
      });
    }
    // La parte no remunerativa: la suma de la escala que genera adicionales,
    // con su antigüedad, su presentismo y sus adicionales.
    const noRemunerativoFijoDelMes = nrParaAdicionales + antiguedadNR + presentismoNR + extraAdicionalesNR;
    if (noRemunerativoFijoDelMes > 0) {
      montoFeriadosNR = (noRemunerativoFijoDelMes / divisorDias) * diasPagados;
      lineaFeriadoNR = {
        concepto: `Feriado trabajado No Remunerativo (${cuantos})`, tipo: "no_remunerativo", monto: montoFeriadosNR,
        detalle: detalleFeriado(noRemunerativoFijoDelMes, "la suma no remunerativa y sus adicionales"),
      };
    }
    // El error que esto corrige era cargar la jornada del feriado como horas
    // al 100%. Las horas al 100% también pueden ser de un sábado a la tarde o
    // de un domingo: por eso es un aviso y no un freno.
    if (horas100 > 0) {
      avisos.push(
        "Cargaste feriados trabajados y horas extras al 100%. El feriado ya se paga con su día de más: en las horas al 100% van sólo las que pasaron la jornada de ese día, o las de un sábado a la tarde o un domingo."
      );
    }
  }
  if (feriadosNoTrabajados > 0) {
    const diaYaPago = remuneracionFijaDelMes / DIVISORES.diaYaPagoEnElSueldo;
    // Con un divisor de 30 o más no hay diferencia que pagar: el plus es cero,
    // nunca un descuento.
    plusPorFeriadoNoTrabajado = Math.max(0, valorDiaFeriado - diaYaPago);
    plusFeriadosNoTrabajados = plusPorFeriadoNoTrabajado * feriadosNoTrabajados;
    if (plusFeriadosNoTrabajados > 0) {
      lineasRecibo.push({
        concepto: `Plus feriado no trabajado (${enDias(feriadosNoTrabajados)})`, tipo: "remunerativo", monto: plusFeriadosNoTrabajados,
        detalle: {
          tipo: "plus_feriado", cantidad: feriadosNoTrabajados, plusPorDia: plusPorFeriadoNoTrabajado,
          valorDia: valorDiaFeriado, divisor: divisorDias,
          valorDiaYaPago: diaYaPago, divisorYaPago: DIVISORES.diaYaPagoEnElSueldo,
          base: remuneracionFijaDelMes, baseLabel: "lo fijo del mes",
        },
      });
    }
  }

  // --- 4.5 VACACIONES Y SAC (MEDIO AGUINALDO) ---
  // Conceptos opcionales que el usuario activa para simular un mes concreto
  // (SAC se cobra en junio/diciembre; el plus vacacional, el mes de vacaciones).
  // Las vacaciones se calculan primero porque cuentan para el aguinaldo; en el
  // recibo el SAC sigue yendo antes.
  const baseHabitual = remuneracionFijaDelMes;

  // LAS VACACIONES. Tres cuentas:
  // - El plus: el día de vacaciones se paga sobre lo fijo del mes dividido por
  //   el divisor de días (25 de ley, art. 155 inc. a LCT; el del convenio si lo
  //   declara) y el sueldo ya lo trae pago dividido 30. Con 25 es lo fijo
  //   dividido 150. Hasta el 2/12/2026 el 150 era fijo y Camioneros pagaba el
  //   día de vacaciones con 25 y el de feriado con 24; el dueño: "24, como el
  //   feriado" (ítem 6.1.6 del CCT 40/89: el jornal es el sueldo dividido 24 "a
  //   todos los efectos").
  // - Las horas extras: la ley suma el promedio de lo variable del año o de
  //   los últimos seis meses (art. 155 incs. c y d LCT). La calculadora ve un
  //   solo mes, y el dueño eligió (2/12/2026) tomar las horas extras de ese mes
  //   como si fueran el promedio: su importe dividido por el divisor de días,
  //   por cada día de vacaciones. No es un plus: en vacaciones no se hacen
  //   horas extras, así que va el día entero. Las horas por km de Camioneros
  //   no entran (decidido el 5/10/2026).
  // - Lo que el convenio paga por día de vacaciones (por unidad, arriba).
  // Las sumas no remunerativas pagan lo suyo donde el convenio lo declara.
  let plusVacacional = 0;
  let plusVacacionalNR = 0;
  let horasExtrasEnVacaciones = 0;
  let horasExtrasEnVacacionesNR = 0;
  let divisorPlusVacacional = null;
  const lineasDeVacaciones = [];
  const lineasDeVacacionesNR = [];
  if (diasVac > 0) {
    const cuantos = enDias(diasVac);
    divisorPlusVacacional = divisorDelPlusVacacional(divisorDias);
    // Con un divisor de 30 o más no hay diferencia que pagar: nunca un descuento.
    const plusPorDia = divisorPlusVacacional ? baseHabitual / divisorPlusVacacional : 0;
    plusVacacional = plusPorDia * diasVac;
    lineasDeVacaciones.push({
      concepto: `Plus vacacional (${cuantos})`, tipo: "remunerativo", monto: plusVacacional,
      detalle: { tipo: "vacaciones", cantidad: diasVac, valorUnitario: plusPorDia, baseLabel: `remuneración habitual / ${enCantidad(divisorPlusVacacional || 0)}` },
    });
    if (montoHorasExtrasTotal > 0) {
      const porDia = montoHorasExtrasTotal / divisorDias;
      horasExtrasEnVacaciones = porDia * diasVac;
      lineasDeVacaciones.push({
        concepto: `Horas extras en vacaciones (${cuantos})`, tipo: "remunerativo", monto: horasExtrasEnVacaciones,
        detalle: { tipo: "vacaciones", cantidad: diasVac, valorUnitario: porDia, baseLabel: `las horas extras del mes / ${enCantidad(divisorDias)}` },
      });
    }
    // La parte de las sumas no remunerativas, donde el convenio lo declara.
    if (nrGeneraVacaciones && noRemunerativoHabitual > 0) {
      const plusPorDiaNR = divisorPlusVacacional ? noRemunerativoHabitual / divisorPlusVacacional : 0;
      plusVacacionalNR = plusPorDiaNR * diasVac;
      lineasDeVacacionesNR.push({
        concepto: `Plus vacacional No Remunerativo (${cuantos})`, tipo: "no_remunerativo", monto: plusVacacionalNR,
        detalle: { tipo: "vacaciones", cantidad: diasVac, valorUnitario: plusPorDiaNR, baseLabel: `las sumas no remunerativas del mes / ${enCantidad(divisorPlusVacacional || 0)}` },
      });
    }
    if (nrGeneraVacaciones && montoHorasExtrasNR > 0) {
      const porDiaNR = montoHorasExtrasNR / divisorDias;
      horasExtrasEnVacacionesNR = porDiaNR * diasVac;
      lineasDeVacacionesNR.push({
        concepto: `Horas extras en vacaciones No Remunerativo (${cuantos})`, tipo: "no_remunerativo", monto: horasExtrasEnVacacionesNR,
        detalle: { tipo: "vacaciones", cantidad: diasVac, valorUnitario: porDiaNR, baseLabel: `las horas extras no remunerativas del mes / ${enCantidad(divisorDias)}` },
      });
    }
  }

  // EL SAC. La mitad de TODO lo remunerativo del mes (el dueño, 2/12/2026:
  // "contar todo lo del mes"): lo fijo, las horas extras, los feriados y las
  // vacaciones. Es lo que dice el art. 122 LCT, "la mayor remuneración mensual
  // devengada por todo concepto"; en la simulación, el mes que se liquida.
  // Hasta ese día era la mitad de lo fijo y las horas extras no lo movían.
  // Siguen afuera, como decidió el 5 y el 15/10/2026, lo que se paga por km,
  // día o viaje y la antigüedad que sale de eso. Lo que el convenio paga por
  // día de vacaciones es parte de las vacaciones: entra, con su antigüedad.
  const porUnidadFueraDelSac = porUnidadRem - porUnidadRemFijoDelMes - porUnidadRemDeVacaciones;
  const baseSac =
    remuneracionFijaDelMes + montoHorasExtrasTotal + montoFeriados + plusFeriadosNoTrabajados +
    plusVacacional + horasExtrasEnVacaciones + porUnidadRemDeVacaciones + antiguedadDeLasVacacionesPorUnidad;
  //
  // Desde el 15/12/2026 (el dueño: "si vos tuviste un mejor sueldo otro mes no
  // se puede calcular") la persona puede cargar dos cosas más:
  // - el mejor sueldo bruto del semestre, si no fue el de este mes. El
  //   aguinaldo va sobre el mayor de los dos: si carga uno más bajo que el del
  //   mes, vale el del mes y el recibo lo avisa.
  // - los días trabajados en el semestre, si no lo trabajó entero: sale en
  //   proporción a los días corridos del semestre (art. 1° del Decreto
  //   1078/84; 181, 182 o 184, no 180).
  // Y puede pedir el recibo del aguinaldo solo (`solo_sac`), que es como se
  // paga en diciembre: más abajo, en las bases.
  const conSac = Boolean(valoresUsuario.incluir_sac);
  const soloSac = conSac && valoresUsuario.solo_sac === true;
  const mejorSueldoCargado = conSac ? Number(valoresUsuario.sac_mejor_sueldo) || 0 : 0;
  const mejorRemuneracion = Math.max(baseSac, mejorSueldoCargado);
  const diasTrabajadosEnElSemestre = conSac ? Number(valoresUsuario.sac_dias_trabajados) || 0 : 0;
  const diasDeEsteSemestre = diasDelSemestre(opciones.periodo);
  let proporcionDelSemestre = 1;
  if (diasTrabajadosEnElSemestre > 0) {
    if (!diasDeEsteSemestre) {
      throw new Error("Para calcular el aguinaldo en proporción a los días trabajados hace falta el período que se liquida.");
    }
    if (diasTrabajadosEnElSemestre > diasDeEsteSemestre) {
      throw new Error(`El semestre tiene ${diasDeEsteSemestre} días: no se pueden haber trabajado ${diasTrabajadosEnElSemestre}.`);
    }
    proporcionDelSemestre = diasTrabajadosEnElSemestre / diasDeEsteSemestre;
  }
  // Lo que va en el detalle de la línea si el aguinaldo es proporcional.
  const diasDelSac = proporcionDelSemestre < 1 ? { dias: diasTrabajadosEnElSemestre, diasDelPeriodo: diasDeEsteSemestre } : {};
  let sac = 0;
  let lineaSac = null;
  if (conSac) {
    sac = mejorRemuneracion * AGUINALDO.proporcionDeLaMejorRemuneracion * proporcionDelSemestre;
    const delMes = porUnidadFueraDelSac > 0 ? "todo lo remunerativo del mes, sin lo que se paga por km, día o viaje" : "todo lo remunerativo del mes";
    lineaSac = {
      concepto: "SAC (medio aguinaldo)", tipo: "remunerativo", monto: sac,
      detalle: {
        tipo: "proporcion", alicuota: AGUINALDO.proporcionDeLaMejorRemuneracion, base: mejorRemuneracion,
        baseLabel: mejorSueldoCargado > baseSac ? "el mejor sueldo del semestre" : delMes,
        ...diasDelSac,
      },
    };
    lineasRecibo.push(lineaSac);
    if (mejorSueldoCargado > 0 && mejorSueldoCargado < baseSac) {
      avisos.push("El mejor sueldo que cargaste es menor que el de este mes: se usó el de este mes.");
    }
  }
  lineasDeVacaciones.forEach((linea) => lineasRecibo.push(linea));
  lineasDeVacacionesPorUnidad.forEach((linea) => lineasRecibo.push(linea));

  // El SAC de las sumas no remunerativas (el dueño, 2/12/2026: "sumemos en
  // empleados de comercio el sac sobre el no remunerativo"). Los acuerdos de
  // Comercio cuentan esas sumas para el aguinaldo. Lo declara el convenio
  // (`no_remunerativo_genera_sac`); por defecto no, que es lo que el motor
  // hacía. Es la misma cuenta del SAC, del lado no remunerativo: la mitad de
  // lo no remunerativo con incidencia del mes (la suma de la escala con su
  // antigüedad, su presentismo y sus adicionales, más sus horas extras, su
  // feriado y sus vacaciones). No entran las sumas sin incidencia ni lo que se
  // paga por unidad. Va aparte y es no remunerativo, como la suma de la que
  // sale: paga obra social, sindicales y contribuciones.
  //
  // Donde el convenio no lo declara, la ley no dice nada y lo habitual es
  // pagarlo (el dueño, 15/12/2026: "normalmente la gente paga SAC por los no
  // remunerativos"): lo decide la persona, con `sac_sobre_no_remunerativo`.
  // El motor no lo supone: sin esa respuesta, no va.
  //
  // Y como el sueldo, lo no remunerativo puede haber sido mejor otro mes (el
  // dueño, 16/12/2026: "¿y mejor sueldo no rem?"): en diciembre, las sumas que
  // se cobraron hasta septiembre. La persona carga el mejor no remunerativo
  // del semestre (`sac_mejor_no_remunerativo`) y va sobre el mayor de los dos,
  // con el mismo aviso si carga uno más bajo que el del mes.
  const elConvenioPagaSacNR = convenio.reglas_calculo.no_remunerativo_genera_sac === true;
  const nrGeneraSac = elConvenioPagaSacNR || valoresUsuario.sac_sobre_no_remunerativo === true;
  const baseSacNR = noRemunerativoHabitual + montoHorasExtrasNR + montoFeriadosNR + plusVacacionalNR + horasExtrasEnVacacionesNR;
  const mejorNoRemunerativoCargado = conSac && nrGeneraSac ? Number(valoresUsuario.sac_mejor_no_remunerativo) || 0 : 0;
  const mejorNoRemunerativo = Math.max(baseSacNR, mejorNoRemunerativoCargado);
  let sacNR = 0;
  let lineaSacNR = null;
  if (conSac && nrGeneraSac) {
    sacNR = mejorNoRemunerativo * AGUINALDO.proporcionDeLaMejorRemuneracion * proporcionDelSemestre;
    if (sacNR > 0) {
      lineaSacNR = {
        concepto: "SAC No Remunerativo", tipo: "no_remunerativo", monto: sacNR,
        detalle: {
          tipo: "proporcion", alicuota: AGUINALDO.proporcionDeLaMejorRemuneracion, base: mejorNoRemunerativo,
          baseLabel: mejorNoRemunerativoCargado > baseSacNR ? "el mejor no remunerativo del semestre" : "las sumas no remunerativas del mes",
          ...diasDelSac,
        },
      };
    }
    if (mejorNoRemunerativoCargado > 0 && mejorNoRemunerativoCargado < baseSacNR) {
      avisos.push("El mejor no remunerativo que cargaste es menor que el de este mes: se usó el de este mes.");
    }
  }

  const extrasVariables = montoHorasExtrasTotal + montoFeriados + plusFeriadosNoTrabajados + sac + plusVacacional + horasExtrasEnVacaciones;

  // --- 5. DESGLOSE NO REMUNERATIVO ---
  if (noRemuFijo > 0) lineasRecibo.push({ concepto: "Asignación No Remunerativa Base", tipo: "no_remunerativo", monto: noRemuFijo, detalle: detalleEscala(nrSinProrratear) });
  if (antiguedadNR > 0) lineasRecibo.push({ concepto: "Antigüedad No Remunerativa", tipo: "no_remunerativo", monto: antiguedadNR, detalle: detalleAntiguedad(nrParaAdicionales, "la suma no remunerativa") });
  if (presentismoNR > 0) lineasRecibo.push({ concepto: "Presentismo No Remunerativo", tipo: "no_remunerativo", monto: presentismoNR, detalle: { tipo: "porcentaje", alicuota: pctPres, base: presentismoNR / pctPres, baseLabel: "la suma no remunerativa" + (basePresentismoLabel === "el básico" ? "" : " + su antigüedad") } });

  lineasNRDinamicas.forEach(linea => lineasRecibo.push(linea));
  lineasHorasExtrasNR.forEach((linea) => lineasRecibo.push(linea));
  if (lineaFeriadoNR) lineasRecibo.push(lineaFeriadoNR);
  if (lineaSacNR) lineasRecibo.push(lineaSacNR);
  lineasDeVacacionesNR.forEach((linea) => lineasRecibo.push(linea));
  lineasNRPorUnidad.forEach((linea) => lineasRecibo.push(linea));

  for (const s of sumasSinIncidencia) {
    lineasRecibo.push({
      concepto: nombreDeSuma(datosEscala, s.n),
      tipo: "no_remunerativo",
      monto: s.monto,
      sinIncidencia: true,
      detalle: detalleEscala(s.base),
    });
  }

  // --- 6. CONSTRUCCIÓN DE LAS BASES EXACTAS ---
  // Lo del mes entero, con el aguinaldo si se pidió. Lo no remunerativo "con
  // incidencia" es lo que entra en las bases (obra social, sindicales,
  // contribuciones); las sumas sin incidencia sólo se cobran.
  const REM_REAL = basico + antiguedad + presentismo + extraAdicionalesRem + extrasVariables + porUnidadRem;
  const NR_CON_INCIDENCIA_REAL =
    noRemunerativoHabitual + montoHorasExtrasNR + montoFeriadosNR + sacNR + plusVacacionalNR + horasExtrasEnVacacionesNR + porUnidadNRConIncidencia;

  // EL RECIBO DEL AGUINALDO SOLO (el dueño, 15/12/2026: en diciembre "la
  // mayoría lo paga en recibos separados", el 18). El mes se calculó entero
  // igual, porque de ahí sale el aguinaldo; al recibo van sólo sus dos líneas
  // y lo que pagan: los aportes con el tope del SAC, lo del sindicato que va
  // en porcentaje y las contribuciones sobre el aguinaldo. Las sumas fijas del
  // mes (la solidaria fija, el FFEP, el seguro de vida) ya van con el sueldo.
  // Los dos recibos por separado suman lo mismo que el sueldo con el aguinaldo
  // adentro: hay un test que lo exige.
  if (soloSac) lineasRecibo = [lineaSac, lineaSacNR].filter(Boolean);
  const totalRemunerativo = soloSac ? sac : REM_REAL;
  const totalNoRemunerativoConIncidencia = soloSac ? sacNR : NR_CON_INCIDENCIA_REAL;
  const totalNoRemunerativo = soloSac ? sacNR : NR_CON_INCIDENCIA_REAL + noRemuSinIncidencia + porUnidadNRSinIncidencia;

  // --- 6.5 LA TABLA DEL PERÍODO Y LOS CRITERIOS CONTABLES ---
  // La tabla de contribuciones (parametros_contribuciones) trae, además de las
  // alícuotas del empleador, las bases del art. 9 y tres criterios contables
  // que el dueño puede cambiar desde /admin sin desplegar. Tres estados, a
  // propósito: un documento = se usa; null = la pantalla la buscó y no hay;
  // undefined = quien llama no pidió la sección del empleador.
  const pideSeccionEmpleador = opciones.tablaContribuciones !== undefined;
  const tablaContribuciones = opciones.tablaContribuciones || null;
  const criteriosContables = (tablaContribuciones && tablaContribuciones.criterios_contables) || {};
  // Decidido con el dueño (13/9/2026): el SAC paga contribuciones.
  const sacIntegraBaseContribuciones = criteriosContables.sac_integra_base_contribuciones !== false;
  // Decidido con el dueño (5/10/2026): la obra social, el 3% del trabajador y
  // el 6% del empleador, va siempre sobre la remuneración de jornada completa
  // de la categoría (art. 92 ter inc. 4 LCT). No es un criterio de la tabla:
  // el viejo `obra_social_trabajador_prorratea_jornada` se ignora. Lo fijo del
  // mes se lleva a jornada completa; lo variable (horas extras, por unidad,
  // SAC, vacaciones) va como se cobró. En jornada completa no suma nada.
  const llevarAJornadaCompleta = factorCH > 0 && factorCH < 1 ? 1 / factorCH - 1 : 0;
  const faltaRemJornadaCompleta = remuneracionFijaDelMes * llevarAJornadaCompleta;
  const faltaNrJornadaCompleta = noRemunerativoHabitual * llevarAJornadaCompleta;
  // Decidido con el dueño: los topes mínimo y máximo del art. 9 (Ley 24.241) se
  // aplican a los aportes del trabajador. Las bases son dato del período: sin
  // tabla no hay bases, no se aplica, y `metodo` lo dice.
  const basesDelPeriodo = tablaContribuciones && tablaContribuciones.bases_art9;
  const topeArt9 =
    criteriosContables.tope_art9_en_aportes !== false && basesDelPeriodo && Number(basesDelPeriodo.maxima) > 0
      ? { minima: Number(basesDelPeriodo.minima) || 0, maxima: Number(basesDelPeriodo.maxima) }
      : null;
  const conTope = (base) => (topeArt9 ? aplicarTopeArt9(base, topeArt9) : base);

  // La base de los aportes de ley y la de la obra social, con el tope si hay.
  // TOTAL_REAL ya trae remunerativo + no remunerativo de la jornada del puesto,
  // con las horas extras; la obra social le suma lo que falta para la jornada completa.
  // El SAC tiene su propio tope, la mitad de la base máxima, y no lleva mínimo
  // (decidido con el dueño el 5/10/2026): se topea el mes y, aparte, el SAC.
  // Si el aguinaldo es proporcional, su tope también: "el proporcional diario
  // del tope… por la cantidad de días por los que corresponda el pago"
  // (Decreto 433/94, reglamentación del art. 9 de la Ley 24.241).
  // En la base de la obra social el SAC es el remunerativo más el de las sumas
  // no remunerativas, si el convenio lo paga.
  const topeDelSac = (sacDeEsaBase) => (topeArt9 ? Math.min(sacDeEsaBase, (topeArt9.maxima / 2) * proporcionDelSemestre) : sacDeEsaBase);
  const topeSac = (base, sacDeEsaBase) => (topeArt9 ? conTope(base - sacDeEsaBase) + topeDelSac(sacDeEsaBase) : base);

  // --- 7 y 8. LOS DESCUENTOS: LOS DE LEY Y LOS DEL SINDICATO ---
  // Es una función porque se hace más de una vez: con todo lo del mes (lo que
  // va al recibo) y, si se cobra el aguinaldo, también sin él, que es lo que
  // Ganancias necesita para el "1/12 por mes" (más abajo). `soloAguinaldo` son
  // los del recibo del aguinaldo solo: lo que el aguinaldo le suma a los del
  // mes. Sin mínimo del art. 9, sin llevar a jornada completa y sin las sumas
  // fijas ni la solidaria sobre lo habitual, que son del sueldo.
  //
  // Los aportes de ley son constantes de parametrosLaborales.js (Regla 2 del
  // criterio: ningún número suelto adentro del motor). Cada uno dice sobre qué
  // base va y a qué rubro del Decreto 407/2026 pertenece, para la composición
  // del costo laboral que el recibo muestra al final (lo que pone cada lado).
  //
  // Los del sindicato van siempre en el mismo orden, por su nombre.
  const descuentos = ({ sinAguinaldo = false, soloAguinaldo = false } = {}) => {
    const sacRem = sinAguinaldo ? 0 : sac;
    const sacNoRem = sinAguinaldo ? 0 : sacNR;
    const remunerativo = soloAguinaldo ? sac : REM_REAL - (sac - sacRem);
    const noRemunerativoConIncidencia = soloAguinaldo ? sacNR : NR_CON_INCIDENCIA_REAL - (sacNR - sacNoRem);
    const todo = remunerativo + noRemunerativoConIncidencia;
    const baseAportes = soloAguinaldo ? topeDelSac(sac) : topeSac(remunerativo, sacRem);
    const baseOS = soloAguinaldo ? topeDelSac(sac + sacNR) : topeSac(todo + faltaRemJornadaCompleta + faltaNrJornadaCompleta, sacRem + sacNoRem);
    const lineas = [];
    let total = 0;

    for (const aporte of APORTES_PERSONALES) {
      let base;
      if (aporte.base === "remunerativo") base = baseAportes;
      else if (aporte.base === "obra_social") base = baseOS;
      else throw new Error(`El aporte "${aporte.label}" se calcula sobre "${aporte.base}", que el motor no conoce.`);
      const monto = base * aporte.porcentaje;
      const baseLabel =
        (aporte.base === "remunerativo" ? "remunerativo" : "remunerativo + no remunerativo con incidencia") +
        (aporte.base === "obra_social" && llevarAJornadaCompleta > 0 && !soloAguinaldo ? ", de jornada completa" : "") +
        (topeArt9 ? (soloAguinaldo ? ", con el tope del aguinaldo (art. 9)" : ", con los topes del art. 9") : "");
      lineas.push({
        concepto: aporte.label, tipo: "retencion", monto, rubro: aporte.rubro,
        detalle: { tipo: "porcentaje", alicuota: aporte.porcentaje, base, baseLabel },
      });
      total += monto;
    }

    for (const [id_retencion, regla] of reglasEnOrden(convenio.reglas_calculo.retenciones_sindicales)) {
      // Esta retencion reemplaza la obra social del 3%, asi que no se suma.
      // El flag explicito es el que manda; el id "obra_social_extra" se sigue
      // aceptando por compatibilidad con los convenios ya cargados, pero es
      // fragil: si alguien borra esa retencion en el panel y la vuelve a
      // agregar, el id se regenera a partir del nombre y deja de coincidir,
      // con lo cual la obra social se descontaria dos veces.
      if (regla.reemplaza_obra_social === true || id_retencion === "obra_social_extra") continue;
      if (!reglaCorresponde(regla, valoresUsuario, convenio, `La retención "${regla.label || id_retencion}"`)) continue;

      // La base de la retención. Una palabra que no se conoce FRENA: antes caía
      // callada al remunerativo.
      let baseCalculo = remunerativo;
      if (regla.base === "remunerativo_mas_no_remunerativo") baseCalculo = todo;
      else if (regla.base === "no_remunerativo") baseCalculo = noRemunerativoConIncidencia;
      // Los conceptos mensuales normales y habituales, sin horas extras, SAC ni
      // vacaciones: la base de la contribución solidaria con el tope del
      // Decreto 612/26.
      else if (regla.base === "remunerativo_habitual") baseCalculo = soloAguinaldo ? 0 : baseHabitual;
      else if (regla.base && regla.base !== "remunerativo") {
        throw new Error(
          `La retención "${regla.label || id_retencion}" se calcula sobre "${regla.base}", que el motor no conoce. Revisala en el panel de administración.`
        );
      }

      let monto = 0;
      if (regla.valor_fijo) {
        monto = soloAguinaldo ? 0 : regla.valor_fijo;
      } else {
        monto = baseCalculo * fraccionDeRegla(regla.porcentaje, `La retención "${regla.label || id_retencion}"`);
      }

      if (monto > 0) {
        let nombreConcepto = regla.label || id_retencion.replace(/_/g, ' ').toUpperCase();
        const detalle = regla.valor_fijo
          ? { tipo: "suma_fija", baseLabel: regla.condicion === "solo_afiliado" ? "sólo afiliados" : regla.condicion === "solo_no_afiliado" ? "sólo no afiliados" : "" }
          : { tipo: "porcentaje", alicuota: fraccionDeRegla(regla.porcentaje, "La retención"), base: baseCalculo, baseLabel: NOMBRE_BASE_RETENCION[regla.base || "remunerativo"] + (regla.condicion === "solo_afiliado" ? "; sólo afiliados" : regla.condicion === "solo_no_afiliado" ? "; sólo no afiliados" : "") };
        // El rubro de la composición del costo laboral: sindical salvo que la
        // regla diga otro (el aporte fijo a la obra social es obra social).
        const rubroRetencion = regla.rubro || "sindical";
        if (!RUBROS_DEL_COSTO_LABORAL.some((r) => r.id === rubroRetencion)) {
          throw new Error(
            `La retención "${nombreConcepto}" tiene el rubro "${regla.rubro}", que el motor no conoce. Revisala en el panel de administración.`
          );
        }
        lineas.push({ concepto: nombreConcepto, tipo: "retencion", monto: monto, rubro: rubroRetencion, detalle });
        total += monto;
      }
    }
    return { lineas, total };
  };

  const descuentosDelMes = descuentos({ soloAguinaldo: soloSac });
  descuentosDelMes.lineas.forEach((linea) => lineasRecibo.push(linea));
  let totalRetenciones = descuentosDelMes.total;

  // --- 9. IMPUESTO A LAS GANANCIAS (estimación mensual, automática) ---
  // Se aplica SIEMPRE que haya tablas cargadas para el período (desde Firestore).
  // Si el sueldo no supera el mínimo, el impuesto da 0 y no se muestra línea.
  // Los aportes ya calculados (jubilación, PAMI, OS, sindicato) son deducibles.
  // El SAC (RG 5531/2024, decidido con el dueño el 5/10/2026): por defecto se
  // suma 1/12 cada mes y el SAC cobrado no entra; "al_cobrar" lo suma entero
  // el mes que se cobra.
  //
  // Con "1/12 por mes", cobrar o no el aguinaldo ese mes no cambia el
  // impuesto: se toma el mes sin el aguinaldo (lo que se cobra y lo que se
  // descuenta) y a las dos cosas se les suma una doceava parte. Hasta el
  // 2/12/2026 los descuentos sin aguinaldo se estimaban en proporción al
  // bruto, y no dan así: la solidaria no alcanza al aguinaldo, el aguinaldo
  // tiene su tope y lo no remunerativo paga lo suyo. Tildar el SAC movía el
  // impuesto (auditoría de ese día; el dueño: "arreglalo").
  const gananciasSac = valoresUsuario.ganancias_sac === "al_cobrar" ? "al_cobrar" : "doceava";
  //
  // Ganancias mira siempre el mes entero, también en el recibo del aguinaldo
  // solo. Lo que ese recibo retiene: con "1/12 por mes", nada, porque el
  // aguinaldo ya pagó mes a mes; con "al cobrar", lo que el aguinaldo le suma
  // al impuesto del mes.
  const descuentosConAguinaldo = soloSac ? descuentos().total : totalRetenciones;
  const descuentosSinAguinaldo = sac > 0 || sacNR > 0 ? descuentos({ sinAguinaldo: true }).total : descuentosConAguinaldo;
  const paraGanancias = {
    doceava: { bruto: ((REM_REAL - sac) * 13) / 12, deducibles: (descuentosSinAguinaldo * 13) / 12 },
    al_cobrar: { bruto: REM_REAL, deducibles: descuentosConAguinaldo },
  };
  const brutoGanancias = paraGanancias[gananciasSac].bruto;
  const deduciblesGanancias = paraGanancias[gananciasSac].deducibles;
  // ¿El sueldo llega a pagar Ganancias? Se mira sin cónyuge ni hijos y con las
  // dos formas de tomar el aguinaldo: si así no paga, no paga de ninguna
  // manera, y la pantalla no muestra las opciones de Ganancias (el dueño,
  // 2/12/2026: "si el monto no llega a ganancias... que no aparezca el panel").
  // null: no hay tabla del período.
  const llegaAGanancias = paramsGanancias
    ? Object.values(paraGanancias).some(
        (g) => calcularGananciasMensual({ gananciaBrutaMensual: g.bruto, aportesDeduciblesMensual: g.deducibles, params: paramsGanancias, cargas: {} }).impuesto > 0
      )
    : null;
  let gananciasInfo = null;
  if (paramsGanancias) {
    gananciasInfo = calcularGananciasMensual({
      gananciaBrutaMensual: brutoGanancias,
      aportesDeduciblesMensual: deduciblesGanancias,
      params: paramsGanancias,
      cargas: {
        conyuge: valoresUsuario.conyuge,
        hijos: valoresUsuario.hijos,
        hijosIncapacitados: valoresUsuario.hijos_incapacitados,
      },
    });
    if (soloSac) {
      const sinElAguinaldo = gananciasSac === "al_cobrar"
        ? calcularGananciasMensual({
            gananciaBrutaMensual: REM_REAL - sac,
            aportesDeduciblesMensual: descuentosSinAguinaldo,
            params: paramsGanancias,
            cargas: { conyuge: valoresUsuario.conyuge, hijos: valoresUsuario.hijos, hijosIncapacitados: valoresUsuario.hijos_incapacitados },
          }).impuesto
        : gananciasInfo.impuesto;
      const delAguinaldo = Math.max(0, gananciasInfo.impuesto - sinElAguinaldo);
      gananciasInfo = { ...gananciasInfo, impuesto: delAguinaldo, aplica: delAguinaldo > 0, delMes: gananciasInfo.impuesto };
    }
    if (gananciasInfo.impuesto > 0) {
      lineasRecibo.push({
        concepto: "Impuesto a las Ganancias (estimado)",
        tipo: "retencion",
        monto: gananciasInfo.impuesto,
        detalle: { tipo: "ganancias", alicuota: gananciasInfo.alicuotaTramo, base: gananciasInfo.baseImponible },
      });
      totalRetenciones += gananciasInfo.impuesto;
    }
  }

  // --- 10. CONTRIBUCIONES DEL EMPLEADOR (art. 140 inc. j) LCT) ---
  // Desde el Decreto 407/2026 el recibo tiene que mostrar lo que el empleador
  // paga por este trabajador, antes del bruto. La aritmética vive en
  // lib/calculoContribuciones.js, que recibe la tabla del período como
  // Ganancias recibe la suya. Acá se lee del convenio lo que es del convenio
  // (la ART típica y las contribuciones propias del CCT) y se decide la base.

  // La ART: la persona la escribe en porcentaje (3 = 3%), como la ve; el
  // convenio guarda la típica de su actividad en fracción. Manda la persona.
  const reglaArt = convenio.reglas_calculo.art;
  const artDelUsuario = valoresUsuario.art_alicuota;
  const artInformada = artDelUsuario !== undefined && artDelUsuario !== null && artDelUsuario !== "";
  const artTipica = reglaArt && reglaArt.alicuota_tipica != null ? Number(reglaArt.alicuota_tipica) : null;
  const artAlicuota = artInformada ? (Number(artDelUsuario) || 0) / 100 : artTipica;
  // La pantalla prefija el campo con la típica: si la persona la dejó como
  // estaba, el recibo dice que es la del convenio, no que la informó ella.
  const artLaInformoLaPersona = artInformada && (artTipica === null || Math.abs(artAlicuota - artTipica) > 1e-9);

  // Lo que el convenio manda pagar al empleador. El rubro se valida acá, como
  // todo lo que viene del convenio: si no es uno de los siete, se frena.
  const contribucionesDelConvenio = reglasEnOrden(convenio.reglas_calculo.contribuciones_convenio).map(
    ([id_contribucion, regla]) => {
      if (!RUBROS_DEL_COSTO_LABORAL.some((r) => r.id === regla.rubro)) {
        throw new Error(
          `La contribución "${regla.label || id_contribucion}" del convenio tiene el rubro "${regla.rubro}", ` +
            `que el motor no conoce. Revisala en el panel de administración.`
        );
      }
      return {
        id: id_contribucion,
        label: regla.label || id_contribucion.replace(/_/g, " ").toUpperCase(),
        porcentaje: regla.porcentaje,
        valor_fijo: regla.valor_fijo,
        base: regla.base,
        rubro: regla.rubro,
      };
    }
  );

  let contribuciones = { lineas: [], total: 0, regimen: null, detraccion: null, avisos: [] };
  if (pideSeccionEmpleador) {
    contribuciones = calcularContribuciones({
      remunerativo: totalRemunerativo - (sacIntegraBaseContribuciones ? 0 : sac),
      noRemunerativo: totalNoRemunerativoConIncidencia - (sacIntegraBaseContribuciones ? 0 : sacNR),
      basico: soloSac ? 0 : basico,
      factorJornada: factorCH,
      conSac: sac > 0 && sacIntegraBaseContribuciones,
      proporcionSac: proporcionDelSemestre,
      soloSac,
      obraSocialJornadaCompleta: soloSac ? null : {
        remunerativo: faltaRemJornadaCompleta,
        noRemunerativo: faltaNrJornadaCompleta,
        basico: basico * llevarAJornadaCompleta,
      },
      tabla: tablaContribuciones,
      regimenId: valoresUsuario.regimen_contribuciones || null,
      art: { alicuota: artAlicuota, sumaFija: Number(valoresUsuario.art_suma_fija) || 0 },
      delConvenio: contribucionesDelConvenio,
    });
    contribuciones.lineas.forEach((l) => lineasRecibo.push(l));
    contribuciones.avisos.forEach((a) => avisos.push(a));
  }
  const totalContribuciones = contribuciones.total;
  const costoLaboral = totalRemunerativo + totalNoRemunerativo + totalContribuciones;
  const horasMensualesDelPuesto = (Number(jornada.divisor_horas_mensuales) || 0) * factorCH;

  const netoAPagar = totalRemunerativo + totalNoRemunerativo - totalRetenciones;
  if (netoAPagar < 0) {
    throw new Error("Los descuentos superan lo que cobra: el neto da negativo. Revisá las horas y la categoría.");
  }

  return {
    detalle: lineasRecibo,
    totales: {
      bruto: totalRemunerativo,
      retenciones: totalRetenciones,
      noRemunerativo: totalNoRemunerativo,
      neto: netoAPagar,
      // Del lado del empleador. Claves planas a propósito: `totales` es un
      // objeto de números y hay un invariante que lo exige.
      contribuciones: totalContribuciones,
      costoEmpleador: costoLaboral,
    },
    ganancias: gananciasInfo,
    // La sección del empleador, o null si no hay tabla para el período.
    costoEmpleador: contribuciones.regimen
      ? {
          regimen: contribuciones.regimen,
          periodoTabla: opciones.periodoContribuciones || null,
          detraccion: contribuciones.detraccion,
          totalContribuciones,
          costoLaboral,
          porcentajeSobreBruto: totalRemunerativo > 0 ? (totalContribuciones / totalRemunerativo) * 100 : 0,
          // El recibo del aguinaldo solo no es un mes de trabajo: no tiene costo por hora ni por día.
          costoPorHora: horasMensualesDelPuesto > 0 && !soloSac ? costoLaboral / horasMensualesDelPuesto : null,
          costoPorDia: soloSac ? null : costoLaboral / DIVISORES.diasDelMes,
          // Los siete rubros del decreto, con lo que pone cada lado, el % sobre
          // el total de las cargas y el % sobre el costo laboral (no son lo
          // mismo, y la auditoría encontró que el recibo los confundía).
          rubros: resumenPorRubro(lineasRecibo, costoLaboral).rubros,
          totalCargas: resumenPorRubro(lineasRecibo, costoLaboral).total,
          art: { alicuota: artAlicuota, estimada: true, pendiente: artAlicuota === null },
          sacIntegraBase: sacIntegraBaseContribuciones,
        }
      : null,
    avisos,
    // Con qué supuestos se hizo la cuenta. El criterio pide que, cuando un
    // parámetro puede venir del convenio, el recibo diga cuál se usó: si no,
    // no hay forma de saber por qué dos convenios dan distinto.
    metodo: {
      jornadaCompletaSemanal: horasCompletas,
      jornadaDelPuesto: cargaHoraria,
      jornadaPedida: cargaHorariaPedida,
      divisorHorasMensuales: Number(jornada.divisor_horas_mensuales) || null,
      laDeclaraElConvenio: Boolean(convenio.reglas_calculo.jornada),
      noRemunerativoGeneraAdicionales: nrGeneraAdicionales,
      // El SAC de las sumas no remunerativas: si va (porque el convenio lo paga
      // o porque lo pidió la persona) y cuánto dio (0 si no se incluyó el SAC).
      noRemunerativoGeneraSac: nrGeneraSac,
      // Si lo manda el convenio (no se pregunta) o lo eligió la persona.
      sacNoRemunerativoLoDeclaraElConvenio: elConvenioPagaSacNR,
      // Lo no remunerativo con incidencia de este mes, sobre lo que va ese
      // aguinaldo si la persona no cargó uno mejor; el que cargó, y el mayor
      // de los dos, que es el que se usó (null sin el SAC o si no va).
      baseSacNoRemunerativo: baseSacNR,
      mejorNoRemunerativoCargado,
      mejorNoRemunerativoDelSemestre: conSac && nrGeneraSac ? mejorNoRemunerativo : null,
      sacNoRemunerativo: sacNR,
      // Lo mismo con las horas extras y las vacaciones de esas sumas: si el
      // convenio las paga, el valor de la hora (null si no hubo horas extras o
      // no las paga) y el plus vacacional que dio (0 si no hubo vacaciones).
      noRemunerativoGeneraHorasExtras: nrGeneraHorasExtras,
      noRemunerativoGeneraVacaciones: nrGeneraVacaciones,
      valorHoraNoRemunerativo: valorHoraNR,
      horasExtrasNoRemunerativas: montoHorasExtrasNR,
      // Las vacaciones de esas sumas: el plus y, si hubo horas extras, su parte.
      plusVacacionalNoRemunerativo: plusVacacionalNR + horasExtrasEnVacacionesNR,
      // Las vacaciones: por cuánto se dividió lo fijo del mes para el plus
      // (150 con el divisor de ley; null si no cargó vacaciones) y cuánto
      // sumaron las horas extras del mes, tomadas como promedio.
      divisorPlusVacacional,
      horasExtrasEnVacaciones,
      // El aguinaldo: sobre qué se calculó (todo lo remunerativo del mes) y
      // cuánto quedó afuera por pagarse por km, día o viaje.
      baseSac,
      porUnidadFueraDelSac,
      // El recibo es sólo del aguinaldo; el mejor sueldo sobre el que se
      // calculó (el del mes o el que cargó la persona) y, si no trabajó el
      // semestre entero, los días (null si lo trabajó entero).
      soloSac,
      mejorRemuneracionDelSemestre: conSac ? mejorRemuneracion : null,
      mejorSueldoCargado,
      sacProporcional: proporcionDelSemestre < 1 ? { dias: diasTrabajadosEnElSemestre, diasDelSemestre: diasDeEsteSemestre } : null,
      // Lo que hay en este recibo: el del aguinaldo solo no lleva sumas sin incidencia.
      noRemunerativoSinIncidencia: soloSac ? 0 : noRemuSinIncidencia + porUnidadNRSinIncidencia,
      noRemunerativoConIncidencia: totalNoRemunerativoConIncidencia,
      antiguedadSobre,
      antiguedad: comoAntiguedad,
      // La parte de la antigüedad que sale de lo que se paga por día, km o viaje.
      antiguedadSobreVariables,
      valorHora,
      horasMensualesDelPuesto: horasMensuales,
      // Los feriados: cuántos trabajó y cuántos no, cuánto vale el día y con
      // qué divisor (el del convenio o el de ley), y el plus de cada no
      // trabajado. `valorDiaFeriado` es null si no cargó ninguno de los dos, y
      // `plusPorFeriadoNoTrabajado`, si no cargó no trabajados.
      feriadosTrabajados,
      feriadosNoTrabajados,
      valorDiaFeriado,
      plusPorFeriadoNoTrabajado,
      divisorDiasMensuales: divisorDias,
      divisorDiasLoDeclaraElConvenio: elConvenioDeclaraElDivisorDeDias,
      periodo: opciones.periodo || null,
      // Del lado del empleador.
      periodoTablaContribuciones: opciones.periodoContribuciones || null,
      regimenContribuciones: contribuciones.regimen ? contribuciones.regimen.id : null,
      artAlicuota,
      artLaInformoLaPersona,
      sacIntegraBaseContribuciones,
      // Del lado del trabajador (criterios de la tabla, encendidos por defecto).
      obraSocialJornadaCompleta: true,
      gananciasSac,
      // Si el sueldo llega a pagar Ganancias, mirado sin cónyuge ni hijos
      // (null: no hay tabla). La pantalla muestra sus opciones sólo si llega.
      llegaAGanancias,
      topeArt9: topeArt9 ? { minima: topeArt9.minima, maxima: topeArt9.maxima } : null,
    },
  };
}