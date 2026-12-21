# Google: qué está indexado y qué trae visitas

Lo que se ve en Search Console sobre liquidar.ar, con la fecha de cada
revisión, para poder comparar la siguiente. La propiedad es de dominio
(`liquidar.ar`, verificada por DNS) y está en la cuenta `info@liquidar.ar`.

## Cómo se revisa

En [Search Console](https://search.google.com/search-console), con esa cuenta:

- **Indexación → Páginas**: cuántas están indexadas y, de las que no, el
  motivo. Cada motivo se abre y lista las URLs.
- **Indexación → Sitemaps**: que `sitemap.xml` diga "Correcto", cuándo lo
  leyó Google por última vez y cuántas páginas encontró.
- **Rendimiento**, con la solapa Páginas y la solapa Consultas: de dónde
  vienen los clics. Es lo que dice si una página sin indexar importa.
- **Enlaces**: cuántos sitios enlazan a liquidar.ar.
- **Inspección de URLs** (la barra de arriba): el estado de una página y
  "Probar URL publicada", que dice si Google puede leerla hoy.

Los motivos que se van a ver siempre y no son un problema: "Página con
redirección" (`www.liquidar.ar` y `http://` redirigen a `https://liquidar.ar`)
y "No se ha encontrado (404)" para direcciones que nadie enlaza.

## Revisión del 27/11/2026

El informe de páginas tenía datos al 22/11. Google empezó a indexar el sitio
a mediados de octubre de 2026.

| | Páginas | Cuáles |
|---|---|---|
| Indexadas | 14 | La portada, las 3 calculadoras, `/acuerdos`, la lista de acuerdos de cada convenio y 6 acuerdos sueltos |
| Descubierta: actualmente sin indexar | 19 | Todas acuerdos sueltos. Google las conocía por el sitemap y nunca las visitó |
| Rastreada: actualmente sin indexar | 6 | `/novedades` y las tres `/novedades/<convenio>`, que estaban vacías; la escala de Camioneros de mayo 2026; `/favicon.ico` |
| Página con redirección | 2 | `www` y `http` |
| No se ha encontrado (404) | 2 | `/&` y `/$` |

El sitemap se leyó el 26/11 sin errores, con 40 URLs. La prueba en vivo de
un acuerdo sin indexar dio "la página se puede indexar": no había ningún
bloqueo técnico.

**De dónde venían los 184 clics** (desde mediados de octubre):

| Página | Clics | Impresiones | Posición media |
|---|---|---|---|
| `/calcular/camioneros-cct-40-89` | 142 | 1.050 | 4,9 |
| `/calcular/gastronomicos-cct-389-04` | 23 | 437 | 7,8 |
| `/` | 8 | 188 | 18,2 |
| `/calcular/comercio-cct-130-75` | 2 | 299 | 10,5 |
| Los 6 acuerdos sueltos indexados, sumados | 3 | 199 | casi todos en segunda página |

Las tres calculadoras traían 167 de los 184 clics. Las búsquedas eran
"calculadora camioneros", "calculadora sueldo camioneros" y "simulador recibo
de sueldo camioneros". **Enlaces externos: 0.**

### Lo que se concluyó

No era un problema de indexación: todo lo que traía visitas ya estaba
indexado. Las páginas de acuerdos no mostraban ningún número (el título, la
fecha y el botón del PDF), así que ni Google tenía por qué indexarlas ni la
gente por qué quedarse. Y el sitio es nuevo y nadie lo enlaza, que es la
situación en la que Google deja las páginas internas en "Descubierta".

### Lo que se cambió

- **La página de cada acuerdo muestra la escala de sus meses**: los básicos
  por categoría, la variación respecto del mes anterior y los viáticos. La
  regla de qué mes va en qué página está en `lib/escalasDeAcuerdo.js`.
- **Las novedades llevan un detalle** debajo del título, para contar qué
  cambió con cada acuerdo y cada escala. Una página de novedades vacía ya no
  se indexa ni va al sitemap. El mismo 27/11 se publicaron las primeras 11
  (4 de Camioneros, 3 de Comercio, 2 de Gastronómicos y 2 generales), cada
  una con el enlace a su acuerdo, y las cuatro páginas volvieron al sitemap
  con contenido.
- **El sitemap no mueve fechas solo.** La calculadora de Comercio decía que
  había cambiado "recién" en cada lectura, porque su escala más nueva era de
  un mes futuro y esa fecha se reemplazaba por la hora del pedido. Ahora va
  el primer día del mes en curso. Y las páginas de acuerdos que pasaron a
  mostrar la escala llevan la fecha de ese cambio.
- **Se corrigieron dos básicos de Comercio de junio de 2026** que estaban
  mal cargados desde mayo y que la tabla nueva dejaba a la vista (el detalle
  está en `docs/acuerdos/comercio-2026-10-27/README.md`, "Pendiente").

### La indexación que se pidió a mano

El 27/11/2026, con las páginas ya publicadas, se pidió en Inspección de URLs
la indexación de 11 páginas, y Google las aceptó:

- Camioneros: las escalas de julio, agosto, septiembre, octubre y noviembre
  de 2026.
- Comercio: "Escalas salariales octubre 2026 a mayo 2027", "Escalas
  salariales abril a julio 2026" y el acuerdo del 22 de julio.
- Gastronómicos: el acuerdo de julio a septiembre de 2026.
- `/novedades` y `/novedades/camioneros-cct-40-89`.

La solicitud número 12 dio "Cuota superada": Google admite alrededor de una
docena por día. Quedaron sin pedir las novedades de Comercio y las de
Gastronómicos, que igual están en el sitemap. No hay que repetir esto con
cada carga: es un empujón para las páginas que cambiaron de golpe.

### Lo que quedó pendiente

- **Enlaces.** Es lo que más pesa y no se arregla desde el código: la web del
  estudio, perfiles, colegas.
- **La calculadora de Comercio** tiene muchas impresiones y casi ningún clic
  (posición 10,5). Es el convenio más grande y el que peor rinde.
- **Gastronómicos, octubre y noviembre de 2026**: están en la calculadora
  pero no en ninguna página de acuerdos, porque salen del acta de julio y no
  de un documento propio.

## Las notas (21/12/2026)

Una novedad puede tener su nota, en `/novedades/nota/<id>`: una página con
título, copete, texto, tablas y normativa (`lib/notas.js`). La pidió el dueño
para que el sitio aparezca cuando alguien busca el tema: "algo piola tipo
portal de noticias como Errepar, Ignacio Online […] sobre todo para que
aparezca en Google cuando la gente lo busque". Una tarjeta de tres renglones
no alcanza para eso.

- Cada nota va al sitemap, con el día en que salió o el de su última
  corrección.
- Lleva su `canonical`, su título y, de descripción, el copete; y los datos
  de `NewsArticle`, con la fecha en hora de Argentina.
- La primera que se escribió es la de la versión 48 de SICOSS
  (`docs/acuerdos/sicoss-48-2026-12`; su README dice cuándo se publicó).

## Revisión del 21/12/2026

| | Últimos 28 días | Los 28 anteriores |
|---|---|---|
| Clics | 435 | 149 |
| Impresiones | 9.880 | 1.620 |

En tres meses: 600 clics, 11.800 impresiones, 5,1 % de los que ven el sitio
entran, y la posición media es 7,2.

| Página (tres meses) | Clics | Impresiones | Entran | Posición media |
|---|---|---|---|---|
| `/calcular/camioneros-cct-40-89` | 181 | 2.075 | 8,7 % | 4,3 |
| `/calcular/gastronomicos-cct-389-04` | 144 | 2.520 | 5,7 % | 5,5 |
| La escala de Camioneros de noviembre de 2026 | 36 | 1.776 | 2 % | 4,8 |
| `/calcular/comercio-cct-130-75` | 32 | 1.518 | 2,1 % | 6,8 |
| `/acuerdos/comercio-cct-130-75` | 7 | 305 | 2,3 % | 13,5 |
| `/acuerdos/camioneros-cct-40-89` | 0 | 67 | 0 % | 21,6 |

La escala de Camioneros de diciembre de 2026, publicada el 1/12, no había
salido ni una vez. Las consultas que más se repiten son variantes de "cuánto
está la hora de empleado de comercio 2026".

Indexación, con datos al 17/12: 23 páginas indexadas y 22 sin indexar, 14 de
ellas en "Descubierta: actualmente sin indexar". El sitemap, "Correcto", con
41 páginas. **Enlaces externos: 0.** En Métricas web principales, la
interacción en el celular (INP) daba 361 ms desde el 15/12; lo bueno es hasta
200.

Y la portada mandaba su título y su descripción al final del cuerpo, no en el
`<head>` (en 5 de 5 pedidos). En Cloudflare, Next.js manda la metadata aparte
si la página termina antes que ella; las demás páginas no tenían el problema
porque la metadata y la página esperan la misma lectura de Firestore.

### Lo que se concluyó

- La página de cada mes arranca de cero en Google: la de noviembre de
  Camioneros tenía 1.776 impresiones y la de diciembre, ninguna. La página
  del convenio es siempre la misma dirección, pero no mostraba ni un importe.
- La gente busca cuánto vale la hora, y el texto de la calculadora no lo
  decía.
- Los títulos no decían el mes, que es lo que la gente escribe.

### Lo que se cambió

- **`/acuerdos/<convenio>` empieza por la escala que rige**: el mes de hoy y,
  al lado, el que sigue si ya está cargado o, si no, el anterior
  (`mesesVigentes` en `lib/escalasDeAcuerdo.js`). Los acuerdos siguen abajo.
  El título es "Escala salarial Camioneros diciembre 2026 y acuerdos (CCT
  40/89)" y la descripción empieza por el básico de la categoría de
  referencia. En el sitemap lleva la fecha del mes que rige y prioridad 0,8.
- **Las calculadoras dicen el mes en el título** ("Calculadora de sueldo
  Camioneros diciembre 2026 (CCT 40/89)"), tienen la pregunta "¿Cuánto vale
  la hora…?" con la hora de la categoría de referencia, la más baja y la más
  alta, y la de las horas extras dice cuánto vale la hora al 50 % y al 100 %.
  El texto enlaza la escala salarial del convenio.
- **La página de cada acuerdo** lleva el convenio y el mes en el título
  ("Escala salarial Camioneros diciembre 2026 (CCT 40/89)") y la descripción
  empieza por el básico.
- **La portada** comparte la lectura entre la metadata y la página, como las
  demás: el título vuelve al `<head>`.
- **La calculadora responde antes al tocar**: el recibo se dibuja después de
  pintar la respuesta, y no se vuelve a dibujar si no cambió. Medido en esta
  PC como un celular (390 px, la CPU seis veces más lenta), "Calcular
  liquidación" pasó de 400 a 32 ms en Gastronómicos y de 408 a 40 ms en
  Camioneros.
- **Las tablas de escala no se cortan en el celular.** A 360 px las de
  Comercio y Gastronómicos se salían de la pantalla y el último mes quedaba
  cortado, sin poder deslizarlo.

### La indexación que se pidió a mano

El 21/12/2026, antes de publicar esto, Google aceptó cuatro pedidos: la
escala de Camioneros de diciembre de 2026, la nota de SICOSS 48, el acuerdo
de Comercio del 27/10/2026 y `/novedades/comercio-cct-130-75`.

## Para la próxima revisión

Mirar primero Rendimiento → Páginas: si los acuerdos sueltos empiezan a
sumar impresiones y clics, el cambio sirvió. El número de "sin indexar"
importa menos: va a bajar solo, y despacio.

Y si las notas (`/novedades/nota/…`) suman impresiones, y con qué consultas.

Desde el 21/12/2026: si `/acuerdos/<convenio>` sale para "escala salarial
<convenio> <mes>", y si la calculadora de Comercio sale para "cuánto está la
hora". El INP de Métricas web principales es el de los últimos 28 días: la
mejora se ve recién a mediados de enero.
