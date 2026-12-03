# Modal

El cartel de LiquidAR, el de "Reportar error / sugerencia": un velo negro al 50 % y una tarjeta de radio 24 con `shadow-tarjeta-arriba` que sube al abrirse.

- Arriba, el título (22 px, 24 en la compu, 600) con la ✕ en un botón redondo de 44 px con borde; debajo, una línea en `tinta-suave`, el contenido y las acciones a la derecha: "Cancelar" con borde y la principal llena.
- Los campos de adentro son los de la calculadora (48 px, letra de 16).
- Props: `abierto` (cerrado no dibuja nada), `titulo`, `descripcion`, `onCerrar`, `children` y `acciones`.
- El velo es el único negro del sitio y lo único semitransparente: sin esmerilar.
- En la app se monta en `document.body`, por encima de la barra.
