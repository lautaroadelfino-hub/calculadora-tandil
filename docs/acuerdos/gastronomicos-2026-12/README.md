# Gastronómicos: diciembre 2026, todavía sin acuerdo nuevo

> **Reemplazada el 22/12/2026** por el acuerdo que se firmó el 16/12/2026:
> `docs/acuerdos/gastronomicos-2026-12-16/`. Lo que sigue es lo que rigió en el
> sitio hasta ese día.

El CSV de esta carpeta es la escala de Gastronómicos (UTHGRA–FEHGRA, CCT
389/04) de **diciembre 2026**. Es la misma de octubre y noviembre: al
15/12/2026 UTHGRA y FEHGRA no firmaron el segundo tramo, así que siguen
rigiendo los básicos de la cláusula SEGUNDO del acta del 24/7/2026
(septiembre + 8,03 %, sin suma no remunerativa). La cuenta, el acta y contra
qué se controló están en `docs/acuerdos/gastronomicos-2026-10/README.md`.

**Está publicada en el sitio desde el 15/12/2026**, por la API de cargas
(huella `e150b6bc…`, respaldo `cargas/20261215T225937Z-e150b6bc`), por
decisión del dueño de ese día. La calculadora arranca en diciembre, con el
básico de noviembre y el FAL. Los fixtures ya se recapturaron.

## Por qué cargar un mes igual al anterior

Sin diciembre, la calculadora de Gastronómicos arranca en noviembre y usa la
tabla de contribuciones de noviembre. Desde diciembre rige el FAL
(`docs/acuerdos/contribuciones-2026-12/`): con la escala de diciembre
cargada, el recibo sale con el mes y las contribuciones que corresponden.

## Qué se revisó el 15/12/2026

- **UTHGRA** ([escalas](http://www.uthgra.org.ar/institucional/accion-gremial/escalas/)):
  el último documento del CCT 389/04 sigue siendo el acta del primer tramo
  (subida el 31/7/2026). La última nota del sitio es del 3/11/2026: la
  movilización para pedir la homologación de los acuerdos.
- **UTHGRA CABA** ([389/04](https://www.uthgracap.com/web/389-04-fehgra.html))
  y **FEHGRA**: tampoco tienen escala ni acuerdo posteriores.
- En los medios del sector no hay noticia de un acuerdo firmado en noviembre
  ni en diciembre.

## Cómo se carga

```
node scripts/cargarMes.mjs docs/acuerdos/gastronomicos-2026-12 --por-api
```

El ensayo del 15/12/2026 contra producción dio:

```
crea       convenios/gastronomicos-cct-389-04/escalas/2026-12  —  escala 2026-12 "Diciembre 2026" (14 categorías)
reemplaza  convenios/gastronomicos-cct-389-04  —  convenio gastronomicos-cct-389-04: escalas hasta 2026-12 "Diciembre 2026"
```

y el aviso de que las 14 categorías tienen el mismo básico que en noviembre.
Es lo esperado. Después de aplicar, `node scripts/capturarFixtures.mjs
gastronomicos-cct-389-04`.

## Pendiente

- **El acuerdo de verdad.** Salió el 16/12/2026 (ver arriba). Lo que se había
  anotado: cuando se firme el segundo tramo, manda ese acuerdo; se corrigen
  octubre, noviembre y diciembre si cambia la base, y el acta avisa que puede
  haber diferencias retroactivas al 1/10/2026.
