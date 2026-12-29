# Contribuciones patronales: diciembre 2026 (empieza el FAL)

El `carga.json` de esta carpeta publica la tabla de contribuciones de
**diciembre 2026**. No es una copia de noviembre con dos números nuevos: desde
el devengado de diciembre rige el **Fondo de Asistencia Laboral (FAL)** y
cambian las alícuotas de todos los regímenes.

**Está publicada en el sitio desde el 15/12/2026**, por la API de cargas
(huella `dc4860a5…`, respaldo `cargas/20261215T215344Z-dc4860a5`). Lo que
quedó en la base es idéntico, campo por campo, a lo que arma este
`carga.json`, y la calculadora de diciembre muestra los cuatro regímenes y
el renglón del FAL.

**El FFEP de diciembre ($2.063) está publicado desde el 29/12/2026.** Hasta
ese día la tabla llevaba el de noviembre ($2.010), porque la SRT no había
publicado la disposición. Se cambió desde `/admin` (Contribuciones → Editar
`2026-12`), después del respaldo `respaldos/2026-12-29-200952`. En la base
cambió ese importe y nada más: la tabla sigue siendo la que arma este
`carga.json`.

**La novedad que lo anuncia** ("El FFEP de diciembre es de $ 2.063", para
todos los convenios) se publicó ese mismo día, también desde `/admin` y con
el texto que aprobó el dueño: es `novedades/28RuvSFYPnD4vtc4x9d4`. No está en
el `carga.json` porque la API de cargas pide un id en minúsculas, y el que
pone el panel lleva mayúsculas: con otro id quedarían dos.

## Qué cambia

El FAL (Ley 27.802, Título II; Decreto 408/2026) es una contribución nueva
del empleador: **2,5 %** las MiPyME y las entidades sin fines de lucro,
**1 %** el resto del sector privado. No se suma a lo que ya se pagaba: sale
de las contribuciones a SIPA, asignaciones familiares, Fondo Nacional de
Empleo e INSSJP, que bajan en la misma medida. El empleador paga el mismo
total que en noviembre (18 % o 20,40 %); cambia cómo se reparte.

Como la rebaja depende del tamaño de la empresa, los dos regímenes de antes
pasan a ser cuatro. Son las cuatro filas del anexo de la Resolución General
ARCA 5907/2026, en %:

| Régimen (`id`) | SIPA | Asig. fam. | FNE | INSSJP | FAL | Suma |
|---|---|---|---|---|---|---|
| MiPyME y entidades sin fines de lucro (`resto_mipyme`), el predeterminado | 9,27 | 4,05 | 0,81 | 1,37 | 2,50 | 18,00 |
| Resto de actividades, empresas grandes (`resto_no_mipyme`) | 10,17 | 4,44 | 0,89 | 1,50 | 1,00 | 18,00 |
| Servicios y comercio, empresas grandes (`servicios_comercio_grande`) | 11,74 | 5,14 | 1,03 | 1,49 | 1,00 | 20,40 |
| Servicios y comercio, entidades sin fines de lucro (`servicios_comercio_sin_fines_de_lucro`) | 10,83 | 4,74 | 0,95 | 1,38 | 2,50 | 20,40 |

Los dos `id` de noviembre se conservan, así los links guardados siguen
abriendo el mismo régimen. La obra social (6 %) no cambia.

Ejemplo, conductor de primera de Camioneros con $1.221.799,57 remunerativos,
MiPyME 18 %:

| | Noviembre | Diciembre |
|---|---|---|
| SIPA | $130.833,52 | $112.611,58 |
| INSSJP | $19.193,78 | $16.642,70 |
| Asignaciones familiares | $57.095,41 | $49.199,23 |
| Fondo Nacional de Empleo | $11.540,56 | $9.839,85 |
| FAL | no existía | $30.369,90 |
| Total de contribuciones | $294.405,85 | $294.405,85 |

`test/contribucionesDeDiciembre2026.test.js` controla las cuatro filas
contra el anexo y que el total no cambie.

## De dónde salen los números

| Dato | Noviembre | Diciembre | Norma |
|---|---|---|---|
| Regímenes y alícuotas | dos regímenes, sin FAL | los cuatro de arriba | Anexo de la Resolución General ARCA 5907/2026 (IF-2026-03120430-ARCA-SGDADVCOAD#SDGINS), Boletín Oficial del 1/10/2026. Rige desde el devengado de diciembre 2026 por el Decreto 1228/2026 (Boletín Oficial del 20/10/2026), que corrió la fecha del Decreto 408/2026 |
| Base mínima del art. 9 (Ley 24.241) | $149.592,45 | **$152.838,61** | Resolución ANSES 327/2026, art. 3°, [Boletín Oficial del 1/12/2026](https://www.boletinoficial.gob.ar/detalleAviso/primera/351086/20261201) |
| Base máxima del art. 9 | $4.861.685,38 | **$4.967.183,95** | ídem |
| FFEP (suma fija por trabajador, rubro ART) | $2.010 | **$2.063** | Disposición SRT 12/2026 (DI-2026-12-APN-GCP#SRT), [Boletín Oficial del 28/12/2026](https://www.boletinoficial.gob.ar/detalleAviso/primera/352405/20261228) |

Lo demás se copia igual de noviembre: la detracción de la Ley 27.541
($7.003,68), el seguro colectivo de vida ($424,62) y los dos criterios
contables.

El anexo de ARCA está publicado como imagen; las alícuotas se leyeron de ahí
el 15/12/2026 y cada fila suma justo 18,00 o 20,40. Las bases se leyeron del
texto de la Resolución de ANSES ese mismo día. El FFEP se leyó del texto de
la disposición el 29/12/2026: es el del Régimen General para el devengado de
diciembre de 2026, y se paga desde enero de 2027.

## Lo que decidió el dueño (15/12/2026)

- Los cuatro nombres de los regímenes y su orden (primero el de MiPyME, que
  es el predeterminado).
- El FAL va en el rubro **Otros** del costo del empleador. La norma no dice
  en qué rubro del recibo va.
- El FAL se calcula sobre la misma base que SIPA, **con la detracción
  restada**. La Resolución dice "sobre la base imponible de las
  contribuciones patronales con destino al SIPA", sin nombrar la detracción.
  Lo confirmó un F.931 de diciembre el 21/12/2026 (ver más abajo).

## Cómo se carga

Por la API de cargas, desde cualquier lado (hace falta la clave de cargas):

```
node scripts/cargarMes.mjs docs/acuerdos/contribuciones-2026-12 --por-api
```

muestra qué haría y la huella del plan. El ensayo del 15/12/2026, contra la
base de producción, dio:

```
crea  parametros_contribuciones/2026-12  —  contribuciones 2026-12 "Diciembre 2026", a partir de 2026-11:
      FFEP 2010 → 2010; bases del art. 9 149592.45/4861685.38 → 152838.61/4967183.95;
      regímenes: resto_mipyme, resto_no_mipyme, servicios_comercio_grande, servicios_comercio_sin_fines_de_lucro
      (antes: servicios_comercio_grande, resto_mipyme)
```

más un aviso por régimen: dos que cambian y dos nuevos, con las alícuotas de
antes y las de ahora. Con `--aplicar --huella=<la del ensayo>` la publica.

**El título del ensayo tiene que decir "regímenes: …".** Si no lo dice, el
sitio todavía tiene el código anterior al 15/12/2026, que no leía `regimenes`
del `carga.json`, y publicaría diciembre con las alícuotas de noviembre, sin
FAL. En ese caso no se aplica.

**A mano, desde `/admin`:** Contribuciones → `2026-12` → Copiar del mes
anterior → el FFEP y las bases de la tabla de arriba → en cada régimen, las
alícuotas del anexo y el concepto FAL (porcentaje, sobre lo remunerativo, con
detracción, rubro Otros) → agregar los dos regímenes nuevos → Guardar y
publicar.

**No la vuelvas a correr si después cambiaste algo de diciembre a mano**:
la carga arma la tabla de nuevo desde la de noviembre y pisaría ese cambio.

## Lo que confirmó el primer F.931 (21/12/2026)

El dueño aportó un F.931 de diciembre hecho con la versión 48 de SICOSS, y
su nómina. No están en el repositorio: tienen los datos del empleador y del
trabajador.

- **El FAL va con la detracción restada.** El "FAL total a pagar" es justo
  el 2,5 % de la remuneración 10, la base que ya tiene restada la
  detracción. Era lo que faltaba confirmar de la decisión del 15/12/2026: el
  concepto FAL queda como está, con "aplica detracción" tildado. Antes
  apuntaban a lo mismo el
  [instructivo de ARCA](https://www.arca.gob.ar/genericos/organismosSegSocial/organismos/archivos/FAL_DDJJ_Determ_Instruct.pdf)
  para las entidades del FAL (noviembre de 2026), que define la "base
  imponible 10" como "base de cálculo de contribuciones con detracción", y
  el [CPCE de Córdoba](https://web.cpcecba.org.ar/rige-el-fal-como-se-debe-declarar-en-el-sistema-de-arca/)
  (4/12/2026), que dice que el FAL va en la base 2 o en la 10, la que tenga
  cada trabajador.
- **La detracción de diciembre es $7.003,68**, la que lleva la tabla.

## Pendiente

- **El reparto entre subsistemas, con más decimales que el anexo.** En el
  F.931 que aportó el dueño (ver arriba), que es del agro, ARCA repartió el FAL
  con la proporción sin redondear. El anexo trae dos decimales "a título
  expositivo", y son los que usa la tabla del sitio: el total de
  contribuciones es el mismo, pero SIPA, INSSJP, asignaciones familiares y
  Fondo de Empleo pueden diferir en algunas decenas de pesos por trabajador
  de los de la declaración. Falta verlo en un F.931 del régimen general
  antes de tocar la tabla.
- **Construcción y casas particulares** no pagan FAL. El sitio no tiene
  convenios de esas actividades; si se suma uno, necesita su régimen.
- **Enero 2027** se copia de diciembre: los regímenes ya quedan con el FAL.
