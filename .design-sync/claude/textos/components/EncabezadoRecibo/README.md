# EncabezadoRecibo

La cabecera del recibo: una banda sobre `hoja` con "Simulación de recibo" y, debajo, el convenio y el período con el que se calculó.

- Con `desactualizado` aparece la franja ámbar "Cambiaste datos." con "Recalcular", una píldora de `principal`: quien la muestra atenúa el detalle de abajo.
- Props: `titulo`, `subtitulo` ("Camioneros · Noviembre 2026"), `desactualizado` y `onRecalcular`.
- Va arriba de la tarjeta del recibo (`rounded-tarjeta` con `overflow-hidden`), que sigue con `BandaResumen`.
