# CampoNumero

El campo numérico de la calculadora: un input de texto con teclado decimal, de 48 px y letra de 16, que se pinta de rosa con error.

- Acepta coma o punto; lo escrito se pasa a número al calcular, no al tipear. Nunca deja que el navegador frene el envío sin decir por qué.
- Props: `id`, `label`, `value`, `onChange`, `ayuda`, `error`, `ancho` (`completo`, o `corto` para un número al lado de su texto, como la alícuota de ART o los renglones de "Viáticos y otras remuneraciones") y `placeholder`.
- Los errores son cortos y dicen el límite: "El máximo es 48 hs, la jornada completa.", "999 días en un mes no es posible (máximo 31)."
- La letra de 16 px no se achica: con menos, el celular agranda la página al tocar el campo.
