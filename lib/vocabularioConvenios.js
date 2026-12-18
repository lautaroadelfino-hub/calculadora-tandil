// lib/vocabularioConvenios.js
//
// EL MODELO DE UN CONVENIO, ESCRITO EN UN SOLO LUGAR.
//
// Esto es la lista completa de lo que un convenio puede decir. No es
// documentación que acompaña al código: es la definición contra la que se
// verifica el código. Si algo no está acá, no existe.
//
// POR QUÉ EXISTE: el error más caro y más repetido del proyecto fue siempre el
// mismo — un campo que el panel guarda y el motor no lee, o al revés. Pasó con
// `aplica_sobre` del presentismo, con los `adicionales_remunerativos`, y con
// `aplica_sobre` de la antigüedad. Las tres veces el convenio se guardaba
// "bien" y liquidaba mal sin un solo mensaje.
//
// Mientras el modelo vivía repartido entre el formulario y el motor, no había
// forma de notar la diferencia. Ahora hay una sola lista, y test/vocabulario.test.js
// la usa para comprobar que los tres lados coinciden: lo que se guarda, lo que
// el motor lee, y lo que dice esta hoja.
//
// CÓMO SE AGREGA UNA REGLA NUEVA: primero se agrega acá. Si no está acá, el
// test se pone rojo apenas aparezca guardada en un convenio.

/**
 * Las reglas de cálculo que un convenio puede declarar.
 *
 * - `campos`: los campos propios de esa regla.
 * - `porCada`: para las reglas que son una lista (los nombres de cada ítem los
 *   pone el usuario, así que lo que se define es la forma de cada uno).
 * - `anidado`: la forma de un campo que a su vez es una lista de objetos.
 * - `opcionesDe`: para los campos que sólo aceptan ciertas palabras. El motor
 *   tiene que FRENAR con cualquier otra, nunca elegir una por su cuenta.
 * - `opcionesDeLista`: igual que `opcionesDe`, pero las opciones son una lista
 *   exportada de este archivo y se la nombra. El motor la importa y la usa.
 */
export const REGLAS_DE_CALCULO = {
  no_remunerativo_genera_adicionales: {
    descripcion:
      "Si las sumas no remunerativas de la escala generan antigüedad, presentismo " +
      "y adicionales, o si sólo los genera el básico. Por defecto sí, que es lo " +
      "que el motor venía haciendo. Es criterio contable y cambia por convenio.",
    campos: [],
  },
  no_remunerativo_genera_sac: {
    descripcion:
      "Si las sumas no remunerativas de la escala generan aguinaldo. Cuando la " +
      "persona incluye el SAC, se suma un renglón no remunerativo aparte (\"SAC " +
      "No Remunerativo\") con la mitad de esas sumas del mes, con su antigüedad, " +
      "su presentismo y sus adicionales. Por defecto no, que es lo que el motor " +
      "venía haciendo. Comercio sí: sus acuerdos las cuentan para el SAC (el " +
      "dueño, 2/12/2026).",
    campos: [],
  },
  no_remunerativo_genera_horas_extras: {
    descripcion:
      "Si las sumas no remunerativas de la escala cuentan para las horas extras. " +
      "Con horas extras cargadas, se suma un renglón no remunerativo por cada " +
      "recargo (\"Horas Extras 50% No Remunerativo\"), con el mismo divisor, sobre " +
      "esas sumas con su antigüedad, su presentismo y sus adicionales. Por " +
      "defecto no (la hora extra iba sin no remunerativos desde el 5/10/2026). " +
      "Comercio sí: el acuerdo del 26/3/2026 las cuenta para las horas " +
      "extraordinarias (el dueño, 2/12/2026).",
    campos: [],
  },
  no_remunerativo_genera_vacaciones: {
    descripcion:
      "Si las sumas no remunerativas de la escala cuentan para las vacaciones. " +
      "Con días de vacaciones cargados, se suma un renglón no remunerativo " +
      "(\"Plus vacacional No Remunerativo\") con la misma cuenta del plus, sobre " +
      "esas sumas con su antigüedad, su presentismo y sus adicionales. Por " +
      "defecto no. Comercio sí: el acuerdo del 26/3/2026 las cuenta para la " +
      "licencia por vacaciones (el dueño, 2/12/2026).",
    campos: [],
  },
  jornada: {
    descripcion:
      "La jornada completa del convenio y el divisor para el valor de la hora. " +
      "Si el convenio no la declara, se usan 48 horas semanales y divisor 200. " +
      "`divisor_dias_mensuales` es por cuánto se divide lo fijo del mes para " +
      "sacar el día de los feriados (el día de más del trabajado y el plus del " +
      "no trabajado) y el de las vacaciones (desde el 2/12/2026): si el convenio " +
      "no lo dice, vale el de " +
      "ley, 25 (arts. 169 y 155 inc. a LCT); Camioneros declara 24 (ítem 6.1.6 " +
      "del CCT 40/89: el jornal es el sueldo dividido 24 \"a todos los efectos\").",
    campos: ["horas_semanales_completas", "divisor_horas_mensuales", "divisor_dias_mensuales"],
  },
  antiguedad: {
    descripcion:
      "Cuánto suma la antigüedad. Sobre el básico, salvo que el convenio diga " +
      "`basico_mas_adicionales`: Camioneros (ítem 6.1.5 del CCT 40/89) la calcula " +
      "sobre todos los conceptos remunerativos, o sea básico más adicionales.",
    campos: ["porcentaje_por_año", "modo", "tramos", "aplica_sobre"],
    anidado: { tramos: ["desde_años", "porcentaje"] },
    opcionesDe: { modo: ["tramos"], aplica_sobre: ["basico", "basico_mas_adicionales"] },
  },
  presentismo: {
    descripcion:
      "El premio por asistencia, como porcentaje. Con `depende_de` se cuelga de " +
      "una pregunta de sí/no, como un adicional: si la persona dice que no, el " +
      "recibo sale sin presentismo (Comercio, art. 40 del CCT 130/75: se pierde " +
      "con más de una falta en el mes; el dueño, 2/12/2026).",
    campos: ["porcentaje", "aplica_sobre", "depende_de"],
    opcionesDe: { aplica_sobre: ["basico", "basico_mas_antiguedad"] },
  },
  adicionales_remunerativos: {
    descripcion:
      "Conceptos propios del convenio que suman al sueldo. Con `depende_de` se " +
      "cuelgan de una pregunta, en vez de aplicarse siempre; la pregunta puede " +
      "ser la suya o la de otra regla (el 10 % de profesionalidad de Camioneros " +
      "va con la casilla de larga distancia). Con `salvo_con`, una lista de " +
      "preguntas de sí/no, el adicional no va si la persona tildó alguna: es " +
      "para lo que se paga \"salvo que cobre otro\" (18/12/2026).",
    porCada: ["label", "porcentaje", "aplica_sobre", "depende_de", "cuando", "salvo_con"],
    opcionesDe: { aplica_sobre: ["basico", "basico_mas_antiguedad"] },
  },
  retenciones_sindicales: {
    descripcion:
      "Descuentos del gremio. La base `remunerativo_habitual` son los conceptos " +
      "mensuales normales y habituales, sólo lo fijo del mes (sin horas extras, feriados " +
      "(el trabajado ni el plus del no trabajado), SAC, vacaciones ni lo que se paga por km, día o viaje, con su antigüedad): la " +
      "del tope del Decreto 612/26 para las cuotas solidarias.",
    porCada: [
      "label", "porcentaje", "valor_fijo", "base", "condicion",
      "reemplaza_obra_social", "depende_de", "cuando", "rubro",
    ],
    opcionesDe: {
      base: ["remunerativo", "remunerativo_habitual", "remunerativo_mas_no_remunerativo", "no_remunerativo"],
      condicion: ["siempre", "solo_afiliado", "solo_no_afiliado"],
    },
    // En qué rubro del costo laboral (Decreto 407/2026) cae la retención. Si no
    // se dice, "sindical", que es lo que son casi todas; el aporte fijo a la
    // obra social (OSECAC en Comercio) es "obra_social".
    opcionesDeLista: { rubro: "RUBROS_DEL_COSTO_LABORAL" },
  },
  contribuciones_convenio: {
    descripcion:
      "Lo que el convenio manda pagar al EMPLEADOR por cada trabajador: aportes a " +
      "cámaras, fondos, seguros propios del CCT. La cara patronal de " +
      "retenciones_sindicales. Van al recibo en la sección del costo laboral.",
    porCada: ["label", "porcentaje", "valor_fijo", "base", "rubro"],
    opcionesDe: { base: ["remunerativo", "remunerativo_mas_no_remunerativo", "basico"] },
    // Los rubros son los siete del Decreto 407/2026, una lista con nombre.
    opcionesDeLista: { rubro: "RUBROS_DEL_COSTO_LABORAL" },
  },
  art: {
    descripcion:
      "La alícuota de ART típica de la actividad, en fracción (0.03 = 3%). Es el " +
      "valor por defecto de la pregunta: cada empleador negocia la suya y el " +
      "recibo la muestra siempre como estimada. Si el convenio no la declara y la " +
      "persona no la carga, la fila queda sin monto y se avisa: no se inventa.",
    campos: ["alicuota_tipica"],
  },
  adicionales_por_unidad: {
    descripcion:
      "Conceptos que se pagan por día trabajado, por kilómetro, por viaje, por vez o por " +
      "mes, con el importe que fija cada planilla: la comida, el viático especial, " +
      "la pernoctada y los kilómetros de Camioneros. El IMPORTE vive en la escala " +
      "del período (`valores_del_periodo`, por su clave); la regla, en el convenio. " +
      "Con `jornales` (18/12/2026) el importe no sale de la planilla: es esa " +
      "cantidad de jornales de la categoría, el básico dividido el divisor de " +
      "días del convenio (el control de descarga y los viajes de Camioneros), y " +
      "la regla no lleva `valor`. El jornal es el de la categoría de la persona, " +
      "salvo que la regla nombre otra con `jornal_de` (el transporte de " +
      "automóviles paga el jornal del conductor de primera, sea quien sea). " +
      "La cantidad la informa la persona en la pregunta `cantidad_de`, que es del " +
      "convenio o una de las que la calculadora hace siempre (`CANTIDADES_UNIVERSALES`: " +
      "los días de vacaciones, para el adicional por día de vacaciones del ítem " +
      "3.3.2 del CCT 40/89), salvo con " +
      "unidad `mes`, que es un importe fijo sin cantidad: remunerativo va como el " +
      "presentismo (se proporciona por la jornada y es remuneración habitual); no " +
      "remunerativo va entero. Los no remunerativos van sin incidencia (viáticos " +
      "del art. 106 LCT), salvo que la regla diga `con_incidencia`.",
    porCada: ["label", "valor", "jornales", "jornal_de", "unidad", "naturaleza", "con_incidencia", "cantidad_de", "depende_de", "cuando"],
    opcionesDe: { unidad: ["dia", "km", "viaje", "vez", "mes"], naturaleza: ["remunerativo", "no_remunerativo"] },
  },
};

/**
 * CÓMO SE CUELGA UNA REGLA DE UNA PREGUNTA
 *
 * Una regla que depende de la situación del empleado no puede estar siempre
 * prendida: tiene que preguntarse. El caso que lo destapó fue la asistencia
 * perfecta de gastronómicos, que sumaba un 10% TODOS los meses, hubiera faltado
 * o no. En el motor anterior era opcional y se perdió en la migración.
 *
 *   depende_de: "<id de una pregunta de sí/no que el convenio declare>"
 *   cuando:     true | false   (qué respuesta la activa; si falta, es `true`)
 *
 * La pregunta se declara en `inputs_requeridos` como cualquier otra, y la
 * pantalla ya la dibuja sola. Si una regla apunta a una pregunta que el convenio
 * no declara, el motor FRENA: sin la pregunta, la respuesta sería siempre "no" y
 * el concepto desaparecería del recibo sin que nadie se entere.
 *
 * `condicion: "solo_afiliado"` / `"solo_no_afiliado"` es la versión vieja de lo
 * mismo, atada a mano a la pregunta `afiliado_sindicato`. Se sigue aceptando
 * para no romper lo ya cargado.
 */
export const CAMPOS_DE_CONDICION = ["depende_de", "cuando", "condicion"];

/**
 * Las cantidades que un adicional por unidad puede tomar de un campo que la
 * calculadora pregunta siempre, sin que el convenio declare una pregunta
 * propia. Hoy, los días de vacaciones: lo que un convenio paga por cada día de
 * vacaciones va con las vacaciones (su renglón sale con ellas y cuenta para el
 * aguinaldo), no con lo que se paga por km, día o viaje trabajado.
 */
export const CANTIDADES_UNIVERSALES = ["dias_vacaciones"];

/**
 * Las reglas de un convenio que son una lista (adicionales, retenciones,
 * contribuciones), siempre en el mismo orden: por su nombre. Firestore las
 * guarda en un mapa y lo devuelve en un orden distinto en cada lectura: los
 * descuentos del sindicato cambiaban de lugar en el recibo de una carga de la
 * página a la otra, y las listas del panel también (el dueño, 2/12/2026: "sí,
 * orden fijo"). El motor y el panel las recorren con esto.
 */
export function reglasEnOrden(mapa) {
  return Object.entries(mapa || {}).sort(
    ([idA, a], [idB, b]) =>
      String((a && a.label) || idA).localeCompare(String((b && b.label) || idB), "es", { numeric: true }) || idA.localeCompare(idB)
  );
}

/**
 * Los valores que usa el motor cuando el convenio no dice nada.
 *
 * Viven acá y no en `parametrosLaborales.js` a propósito: son parte del modelo
 * del convenio (lo que vale cuando el convenio no lo dice), no constantes de
 * ley ni datos que cambian por período.
 *
 * OJO CON EL 48 Y EL 200: estuvieron escritos adentro del motor desde siempre y
 * eso los hacía parecer universales. No lo son. El motor gastronómico que se
 * borró en julio de 2026 tenía el divisor como PARÁMETRO, con 200 apenas como
 * valor por defecto. Son los valores más comunes, no los únicos.
 */
export const POR_DEFECTO = {
  jornada: {
    horas_semanales_completas: 48,
    divisor_horas_mensuales: 200,
  },
};

/**
 * Los siete rubros en que el Decreto 407/2026 (Anexo I, art. 5°) manda agrupar
 * la composición del costo laboral total en el recibo. Cada contribución —de
 * la tabla del período o del convenio— dice a cuál pertenece, y el motor arma
 * el resumen. No se inventan rubros: lo que no encaja en ninguno va a "otros".
 */
export const RUBROS_DEL_COSTO_LABORAL = [
  { id: "sindical", label: "Sindical" },
  { id: "seguridad_social", label: "Seguridad social" },
  { id: "obra_social", label: "Obra social" },
  { id: "inssjp", label: "I.N.S.S.J.P." },
  { id: "art", label: "A.R.T." },
  { id: "camaras", label: "Cámaras y entidades empresariales" },
  { id: "otros", label: "Otros" },
];

/** Los datos generales del documento, fuera de reglas_calculo. */
export const CAMPOS_GENERALES = [
  "id", "nombre", "cct", "activo", "sector",
  "inputs_requeridos",
  "ultimo_periodo", "ultimo_periodo_nombre",
];

/**
 * Las preguntas que la calculadora le hace a la persona.
 *
 * DEL CONVENIO: la respuesta sale del documento del convenio o de su escala.
 * Para saber cuánto vale hay que ir a /admin.
 *
 * UNIVERSAL: la respuesta sale de la ley y vale igual para todos los convenios.
 * Para saber cuánto vale hay que ir al Boletín Oficial.
 *
 * Un aviso que conviene tener presente: que un número esté escrito fijo adentro
 * del motor NO prueba que sea universal. Prueba que todavía nadie necesitó otro.
 */
// Una pregunta de `inputs_requeridos` puede llevar `ayuda`: un texto que la
// calculadora muestra abajo de su campo. El panel la escribe en la de los años
// (Camioneros: más de seis meses cuentan como un año, ítem 6.1.5) y, desde el
// 18/12/2026, en las de lo que se paga por unidad, que es la aclaración de
// cada renglón del bloque "Viáticos y otras remuneraciones". Esas también
// pueden llevar `plegada: true`: van en "Otros conceptos", que se abre con
// "Ver".
export const PREGUNTAS_DEL_CONVENIO = ["categoria", "zona", "antiguedad_años", "afiliado_sindicato"];

export const PREGUNTAS_UNIVERSALES = [
  "carga_horaria",
  "horas_extras_50",
  "horas_extras_100",
  "incluir_sac",
  // Lo que se pregunta al tildar el SAC (15 y 16/12/2026): el mejor sueldo
  // del semestre, si las sumas no remunerativas pagan aguinaldo donde el
  // convenio no lo dice, el mejor no remunerativo del semestre, los días
  // trabajados y el recibo del aguinaldo solo.
  "sac_mejor_sueldo",
  "sac_sobre_no_remunerativo",
  "sac_mejor_no_remunerativo",
  "sac_dias_trabajados",
  "solo_sac",
  "dias_vacaciones",
  // Los feriados nacionales que trabajó en el mes, en días (1/12/2026). El
  // feriado es de ley (art. 166 LCT); lo que puede ser del convenio es el
  // divisor del día (`jornada.divisor_dias_mensuales`).
  "feriados_trabajados",
  // Los que no trabajó, también en días (2/12/2026): pagan el "plus feriado",
  // la diferencia entre el día de ley y el que el sueldo ya trae pago.
  "feriados_no_trabajados",
  "conyuge",
  "hijos",
  "hijos_incapacitados",
  "ganancias_sac",
  // Del lado del empleador. El régimen se elige (MiPyME por defecto, desde la
  // tabla); la ART la escribe la persona en porcentaje y, si no, vale la típica
  // que el convenio declara en `art.alicuota_tipica`.
  "regimen_contribuciones",
  "art_alicuota",
  "art_suma_fija",
];

/**
 * Los tipos de línea que el motor produce en `detalle`. La pantalla dibuja cada
 * uno en su sección. Lo que no está acá no existe: una línea con otro tipo es
 * un error que tiene que verse, no desaparecer en silencio (que es lo que
 * pasaba: la pantalla filtraba por tres tipos sin `else`).
 */
export const TIPOS_DE_LINEA = ["remunerativo", "no_remunerativo", "retencion", "contribucion"];

/** Preguntas que no todo convenio tiene que declarar. */
export const PREGUNTAS_OPCIONALES = ["zona"];

/** Todos los campos estructurales que el modelo define, con su ruta. */
export function camposDelModelo() {
  const rutas = [];
  for (const [regla, forma] of Object.entries(REGLAS_DE_CALCULO)) {
    rutas.push(regla);
    for (const campo of forma.campos || []) rutas.push(`${regla}.${campo}`);
    for (const campo of forma.porCada || []) rutas.push(`${regla}.*.${campo}`);
    for (const [padre, hijos] of Object.entries(forma.anidado || {})) {
      for (const hijo of hijos) rutas.push(`${regla}.${padre}[].${hijo}`);
    }
  }
  return rutas;
}
