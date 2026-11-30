// test/configurar.js
// Se corre antes de cada archivo de tests (vitest.config.mjs, `setupFiles`).
//
// POR QUÉ EXISTE (30/11/2026): Cloudflare corre los tests antes de publicar,
// en máquinas más lentas que la nuestra y que las de GitHub. Ese día, dos
// veces, el sitio no se publicó por un test de interfaz que se pasó de tiempo,
// con el mismo código que en la corrida siguiente pasaba:
// - el primero de la calculadora (test/ui/calculadoraConvenio.test.jsx), que
//   paga la carga del componente entero, pasó los 5 s que da Vitest;
// - uno de la calificación (test/ui/calificarExperiencia.test.jsx) no vio la
//   pregunta siguiente dentro del segundo que espera Testing Library.
// Los tests no cambian: sólo tienen más margen. Acá, para lo que espera
// Testing Library (findBy…, waitFor) en los tests de jsdom; el resto, en
// vitest.config.mjs.
if (typeof document !== "undefined") {
  const { configure } = await import("@testing-library/dom");
  configure({ asyncUtilTimeout: 4000 });
}
