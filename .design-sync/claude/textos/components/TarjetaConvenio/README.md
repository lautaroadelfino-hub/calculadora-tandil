# TarjetaConvenio

La tarjeta de un convenio en la portada: el chip del CCT, el nombre, hasta cuándo hay escalas y el último acuerdo, "Calcular" lleno y, abajo, "Acuerdos" y "Novedades" con borde.

- Hasta 6 convenios va la grande (radio 24, `shadow-tarjeta`, nombre de 25 px); desde 7, la `compacta` (radio 22, borde `linea`, `shadow-tarjeta-compacta`, cuatro por fila desde 1200 px).
- La portada es una sola grilla alfabética con todos los convenios: sin grupos por sector, sin el color del sector y sin buscador.
- Con el mouse encima sube 6 px en 0,28 s y toma `shadow-tarjeta-arriba`; al cargar, las cuatro primeras suben escalonadas, sólo con `transform`. Con animaciones reducidas, nada.
- Props: `nombre`, `cct` (sin "CCT"), `escalasHasta` ("Noviembre 2026"), `ultimoAcuerdo` ("01/11/26"), `compacta`, `href`, `hrefAcuerdos`, `hrefNovedades` y `accion` ("Calcular"). Lo que no se sabe no se dibuja.
- Son tres links, ninguno adentro de otro. Los de abajo de la compacta se ven de 40 px y se tocan en 44.
