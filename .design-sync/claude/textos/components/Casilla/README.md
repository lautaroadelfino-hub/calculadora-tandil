# Casilla

Una casilla de verificación con su texto, que tildada toma el color `principal`.

- `conMarco`: vive en un recuadro del alto de un campo (48 px, radio 14, borde de 1,5 px en `borde-pildora`). Así van las preguntas de sí o no del convenio, con la pregunta como label arriba y "Sí, aplicar" en la casilla.
- Sin marco es una línea suelta de 44 px: "Incluir SAC (medio aguinaldo)", "Cónyuge / conviviente a cargo".
- Con `descripcion` es un renglón del bloque "Viáticos y otras remuneraciones": "Chofer de larga distancia" y, abajo, cómo se cuenta. La casilla se alinea con el primer renglón.
- Props: `id`, `label`, `checked`, `onChange`, `descripcion` (una línea chica debajo, en `tinta-suave`) y `conMarco`.
- El foco es el contorno de 3 px de `principal`, no el del navegador.
