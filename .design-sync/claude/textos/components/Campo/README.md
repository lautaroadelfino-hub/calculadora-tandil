# Campo

Un campo de formulario: el label arriba (15 px, 500, en `tinta`), el control, y el error debajo en `rose-700`.

- Envuelve cualquier control: un `select`, un `input`, un `textarea`. El control lleva la clase de los campos de la calculadora: `min-h-12 w-full rounded-[14px] border-[1.5px] border-borde-pildora bg-papel px-3.5 text-[16px] text-tinta hover:border-borde-hover`, con el foco `focus-visible:outline-[3px] focus-visible:outline-offset-2 focus-visible:outline-principal`. Con error: `border-rose-400 bg-rose-50` y el foco en `rose-400`.
- Props: `label`, `htmlFor` (el id del control), `ayuda` (una línea chica debajo del label, en `tinta-suave`), `error` y `children`.
- El error dice qué falta, en una frase: "Elegí el mes que querés liquidar." El control con error lleva `aria-invalid` y apunta al mensaje (`<id>-error`).
- Para números, `CampoNumero`.
