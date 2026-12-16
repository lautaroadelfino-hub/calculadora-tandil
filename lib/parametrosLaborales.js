// lib/parametrosLaborales.js
// Las constantes de ley que valen para CUALQUIER convenio, en un solo lugar.
//
// NO IMPORTA NADA DE data/ (Regla 3 del criterio), y por eso el motor puede
// importarlo. Lo que cambia por período (bases del art. 9, alícuotas de las
// contribuciones, detracción) NO va acá: va a Firestore con su pestaña en
// /admin (colección parametros_contribuciones, el mismo patrón que Ganancias)
// y le llega al motor en la tabla del período. Hasta septiembre de 2026 las
// bases del art. 9 vivían en un JSON del código y este archivo las importaba;
// eso era exactamente lo que impedía que el motor lo usara.
//
// POR QUÉ EXISTE: el motor del recibo y el panel del empleador eran dos mundos
// que no compartían ni una constante, y se contradecían sobre la misma ley:
//
//   | Concepto              | motorLiquidacion.js      | calculoEmpleador.js      |
//   |-----------------------|--------------------------|--------------------------|
//   | Topes art. 9          | no los aplicaba          | los aplica y documenta   |
//   | Alícuotas de aportes  | escritas en el código    | en un JSON               |
//   | Divisor de jornada    | 48 semanales / 200 hs    | horas tipeadas a mano    |
//   | Días del mes          | /25 y /150               | /30                      |
//
// Tener dos verdades sobre la misma norma dentro de la misma aplicación es el
// problema; que una esté bien y la otra mal es la consecuencia.

/**
 * Aportes personales del trabajador. Son de ley (Ley 24.241, Ley 19.032, Ley
 * 23.660), iguales para todo convenio. Cada uno dice sobre qué base va
 * (`remunerativo` = la remuneración sujeta a aportes; `obra_social` = la base
 * propia de la obra social, que incluye lo no remunerativo) y a qué rubro del
 * Decreto 407/2026 pertenece, para la composición del costo laboral.
 *
 * Lo que un convenio NO puede hacer todavía es declarar otros (una caja
 * provincial, una obra social con otro porcentaje): está anotado en la tabla
 * de deuda de docs/criterio.md.
 */
export const APORTES_PERSONALES = [
  { id: "jubilacion", label: "Jubilación (11%)", porcentaje: 0.11, base: "remunerativo", rubro: "seguridad_social" },
  { id: "pami", label: "Ley 19.032 PAMI (3%)", porcentaje: 0.03, base: "remunerativo", rubro: "inssjp" },
  { id: "obra_social", label: "Obra Social (3%)", porcentaje: 0.03, base: "obra_social", rubro: "obra_social" },
];

/**
 * El medio aguinaldo (arts. 121 y 122 LCT): la mitad de la mayor remuneración
 * mensual del semestre, "devengada por todo concepto". En la simulación es el
 * mes que se liquida, con todo lo remunerativo (el dueño, 2/12/2026).
 */
export const AGUINALDO = {
  proporcionDeLaMejorRemuneracion: 0.5,
  // Los días corridos de cada semestre: contra eso se prorratea el aguinaldo
  // de quien no lo trabajó entero ("proporcional al tiempo trabajado", art. 1°
  // del Decreto 1078/84, que reglamenta la Ley 23.041). No 180.
  diasDelPrimerSemestre: 181,
  diasDelPrimerSemestreBisiesto: 182,
  diasDelSegundoSemestre: 184,
};

/**
 * Los días del semestre de un período "AAAA-MM": 181 de enero a junio (182 en
 * año bisiesto) y 184 de julio a diciembre. Null si no es un período.
 */
export function diasDelSemestre(periodo) {
  const partes = /^(\d{4})-(\d{2})$/.exec(String(periodo || ""));
  if (!partes) return null;
  const anio = Number(partes[1]);
  const mes = Number(partes[2]);
  if (mes < 1 || mes > 12) return null;
  if (mes > 6) return AGUINALDO.diasDelSegundoSemestre;
  const bisiesto = (anio % 4 === 0 && anio % 100 !== 0) || anio % 400 === 0;
  return bisiesto ? AGUINALDO.diasDelPrimerSemestreBisiesto : AGUINALDO.diasDelPrimerSemestre;
}

/**
 * Los recargos de la hora extra (art. 201 LCT): 50% en días comunes y 100% en
 * sábados después de las 13, domingos y feriados. Son el piso legal; hay
 * convenios que pagan más, y todavía no pueden declararlo (docs/criterio.md).
 */
export const RECARGOS_HORA_EXTRA = { al50: 1.5, al100: 2.0 };

/**
 * El feriado nacional trabajado (art. 166 LCT): quien trabaja ese día cobra "la
 * remuneración normal de los días laborables más una cantidad igual". Al
 * mensualizado el día ya se lo paga el sueldo, así que lo que se agrega al
 * recibo es UN día más por cada feriado trabajado. El día no laborable no
 * agrega nada (art. 167). Cuánto vale el día sale de `DIVISORES.diaDeFeriado`,
 * salvo que el convenio declare otro divisor. Decidido con el dueño el
 * 1/12/2026 (docs/criterio.md).
 *
 * El feriado NO trabajado paga el "plus feriado" (decidido con el dueño el
 * 2/12/2026): la diferencia entre el día de ley y el día que el sueldo ya trae
 * pago (`DIVISORES.diaYaPagoEnElSueldo`). Es la misma cuenta del plus
 * vacacional.
 */
export const FERIADO_TRABAJADO = { diasAdicionales: 1 };

/**
 * Divisores de uso general. La jornada completa y el divisor de horas NO están
 * acá: son del convenio (`reglas_calculo.jornada`), con el valor más común en
 * `POR_DEFECTO` del vocabulario.
 */
export const DIVISORES = {
  // Días del mes para el costo diario informativo del empleador. No es de ley:
  // es el criterio que usaba el panel del empleador y se conservó.
  diasDelMes: 30,
  // Un día de vacaciones se paga sobre base/25 en vez de base/30 (art. 155
  // LCT); el "plus" por día equivale entonces a base/150. Es el de ley: con
  // otro divisor de días sale de `divisorDelPlusVacacional`.
  divisorVacaciones: 150,
  // El día del feriado trabajado: el sueldo mensual dividido 25. El art. 169
  // LCT manda calcular el feriado como las vacaciones, y el art. 155 inc. a)
  // divide el sueldo mensual por 25. Es el de ley: vale cuando el convenio no
  // declara el suyo (`jornada.divisor_dias_mensuales`; Camioneros, 24).
  diaDeFeriado: 25,
  // El día que el sueldo mensual ya trae pago: el sueldo dividido 30. El "plus"
  // de un feriado no trabajado es el día de ley menos éste (con 25, base/150:
  // la misma cuenta de `divisorVacaciones`).
  diaYaPagoEnElSueldo: 30,
};

/**
 * Por cuánto se divide lo fijo del mes para sacar el plus de UN día de
 * vacaciones, según el divisor de días: el día de vacaciones (base dividida
 * por ese divisor) menos el que el sueldo ya trae pago (base dividida 30).
 * Con 25, el de ley, da 150; con 24, el de Camioneros, 120. Con 30 o más no
 * hay plus: devuelve null.
 */
export function divisorDelPlusVacacional(divisorDias = DIVISORES.diaDeFeriado) {
  const d = Number(divisorDias);
  if (!(d > 0) || d >= DIVISORES.diaYaPagoEnElSueldo) return null;
  return (d * DIVISORES.diaYaPagoEnElSueldo) / (DIVISORES.diaYaPagoEnElSueldo - d);
}

/**
 * Aplica los topes mínimo y máximo del art. 9 de la Ley 24.241 a una base de
 * aportes. Las bases son dato del período: vienen en la tabla de contribuciones
 * (`bases_art9`), no de acá.
 *
 * Decidido con el dueño el 13/9/2026: el recibo del empleado SÍ los aplica a
 * jubilación, PAMI y obra social, encendido por defecto con el criterio
 * `tope_art9_en_aportes` de la tabla (se apaga desde /admin, sin desplegar).
 * Con los sueldos de convenio de jornada completa no cambia nada: la
 * diferencia aparece en jornadas muy reducidas (por el mínimo) y en sueldos
 * altos (por el máximo). Las contribuciones del empleador no se topean.
 */
export function aplicarTopeArt9(base, { minima, maxima }) {
  return Math.min(maxima, Math.max(minima, base));
}
