# Aviso

Una caja de aviso de radio 14: ámbar (`atencion`) para lo que hay que revisar, rosa (`error`) para lo que frena, y sobre `hoja` lo informativo (`info`) y lo que salió bien (`exito`).

- Es lo que usa el recibo para decir que faltó una tabla, que se usó la de otro mes o que un dato no se usó.
- Props: `tono`, `titulo` (una frase corta en negrita al principio, como "Ojo:"), `children` y `accion` (un botón a la derecha, opcional).
- Una frase, lo justo: qué pasó y, si hace falta, qué hacer. Sin disculpas ni relleno. Del sitio: "Link copiado.", "Error al enviar. Probá nuevamente.", "Este convenio no usa la antigüedad: los años que cargaste no cambian el resultado."
- Colores: `amber-50` con borde `amber-300` y texto `amber-800`; `rose-50` con borde `rose-300` y texto `rose-800`; `hoja` con texto `tinta`.
- El de error se anuncia como alerta; los demás, como estado.
