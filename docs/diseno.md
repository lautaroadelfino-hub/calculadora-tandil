# Diseño de LiquidAR

Reglas de diseño del sitio público. Si vas a tocar una pantalla, leé esto primero.
Lo decidió el dueño el 27 y 28/11/2026; lo que no esté acá, preguntalo.

## Qué es
Un escenario verde menta redondeado, tarjetas blancas que se salen por abajo,
todo en píldoras, un solo color de marca. Limpio y amable, con movimiento corto.

## Fundamentos
- Colores: los tokens de `app/globals.css` (menta, bosque, musgo, línea, hoja).
  Nunca clases `slate-` ni `emerald-` en pantallas públicas (salvo el recibo oficial).
- Tipografía: Figtree. Títulos en 600, nombres y botones en 700. Importes y
  fechas siempre con `tabular-nums`.
- Formas: tarjetas de 24 px de radio (22 en compactas), botones y chips en
  píldora, sombras en dos capas teñidas de verde.
- Movimiento: `cubic-bezier(.2,.8,.2,1)`; las tarjetas suben 6 px con el mouse;
  las entradas se animan solo con `transform`; con animaciones reducidas, nada.
- Foco: contorno bosque de 3 px.

## Lo que no va
- Dibujos, ilustraciones, pictogramas, emojis e íconos decorativos.
- Degradés (salvo la luz del escenario), vidrio esmerilado, fondos semitransparentes.
- Títulos gigantes o negros, líneas finas tipo formulario, tablas en la portada.
- Rótulos en mayúsculas chiquitas, chips de colores, "→" pegado a un link.
- Grupos por sector y buscador en la portada: es una sola grilla alfabética
  que muestra todos los convenios siempre (el buscador lo sacó el dueño el
  29/11/2026).
- Texto nuevo que el dueño no pidió.

## Lo que no se toca
- El recibo oficial (`ReciboOficial.jsx`): es el modelo del Anexo III.
- Los colores con significado de la calculadora: índigo (empleador), celeste
  (no remunerativo), rosa (descuentos y errores), ámbar (avisos).

## Cómo verificar
Capturas a 1440 y 390 px, con el mouse encima y navegando con Tab, antes de
dar algo por terminado.
