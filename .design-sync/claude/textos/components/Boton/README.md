# Boton

El botón de LiquidAR, en píldora: el lleno (`primario`) es la acción principal de la pantalla; el de borde (`secundario`), las demás; `enlace` es sólo texto subrayado.

- Uno lleno por pantalla o por tarjeta: "Calcular liquidación", "Enviar reporte". Lo demás va con borde: "Copiar link", "Imprimir o guardar en PDF", "Cancelar".
- `tamano="md"` mide 52 px (el de calcular, a todo el ancho con `ancho`); `sm`, 44. Nada que se toque mide menos de 44.
- El texto dice lo que hace, con un verbo. Ningún botón lleva una flecha escrita.
- Props: `variante` (`primario` · `secundario` · `enlace`), `tamano` (`md` · `sm`), `ancho`, `children`, y los de un `<button>` (`onClick`, `disabled`, `type`, que es `button` si no se dice).
- Lleno: `principal` con el texto en `sobre-principal`, y `principal-hover` con el mouse encima. Con borde: `papel`, borde de 1,5 px en `borde-pildora`, y `hoja-hover` con `borde-hover` con el mouse encima.
- Cambia de color en 0,18 s y al apretarlo se achica al 98 %; el foco es un contorno de 3 px de `principal`. Deshabilitado, al 60 %.
