# Plegable

Una parte del formulario que se abre y se cierra (`details` y `summary`), con "Ver" y "Ocultar" al costado del título.

- Guarda lo que ya tiene un valor razonable, para que no se interponga entre la persona y el botón de calcular: Ganancias, lo que paga el empleador.
- `tono="indigo"` es lo que paga el empleador (`indigo-50` con borde `indigo-200` y el título en `indigo-700`); `neutro`, lo demás (borde `linea`).
- `anidado` va adentro de una parte que ya tiene su marco: sin marco y con el título de 15 px. Es "Otros conceptos", lo que casi nadie cobra, en el bloque "Viáticos y otras remuneraciones".
- Props: `titulo`, `textoPlegado` ("Ver"), `textoAbierto` ("Ocultar"), `abierto` (arranca abierto si no se dice), `tono`, `anidado` y `children`.
- Radio 18, título de 17 px en 600. La fila de arriba mide 44 px y lleva el foco de 3 px.
