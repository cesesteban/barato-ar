# Implementation Plan: Fix Carrefour Flyer Ingestion (B-19)

**Branch**: `023-fix-carrefour-flyer-parser` | **Date**: 2026-12-14 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/023-fix-carrefour-flyer-parser/spec.md`

## Summary

Investigación completa (2026-12-14, fetch real sin tocar DB) confirmó que
`parseCarrefourFlyer()` nunca pudo extraer data del sitio real de Carrefour:
busca `article.product-card` (markup de fixture) contra páginas VTEX reales
que usan `valtech-carrefourar-offline-promotions-0-x-*`. El fetcher sí
encuentra el link hoy; el problema es 100% del lado del parser + de la
suposición de qué tipo de página es `/folletos`.

Esto es una **decisión de producto antes que un fix de código**: ¿vale la
pena reescribir un scraper VTEX frágil para una fuente que nunca aportó una
sola fila, cuando Carrefour ya está 100% cubierto por PCL/SEPA?

## Technical Context

**Language/Version**: TypeScript 5.6 strict (Node 20)

**Primary Dependencies**: Cheerio 1.x (parsing), undici + robots-parser (fetch, vía `politeFetch`)

**Storage**: Neon PostgreSQL — `IngestionRun` (chainId=carrefour, source=flyer)

**Testing**: Vitest — `tests/fixtures/flyers/carrefour/*.html` (fixture actual **no proviene del sitio real**, es la causa raíz)

**Target Platform**: GitHub Actions (`ingest-flyers.yml`, cron) + `pnpm ingest carrefour` manual

**Project Type**: ingestion worker dentro del monorepo Next.js

**Performance Goals**: no aplica — fuente de bajo volumen, no es hot path

**Constraints**:
- No tocar `src/ingestion/pcl/*` (fuente que sí funciona, cubre Carrefour al 100%)
- `politeFetch` ya respeta robots.txt + 1 req/s — no cambiar
- Cualquier fixture nuevo debe venir de una captura real de `/folletos`, documentada con fecha

**Scale/Scope**: 1 cadena (Carrefour), 1 fuente (`flyer`), código acotado a 2 archivos (`fetcher.ts`, `parser.ts`) + su test

## Constitution Check

- ✅ **I. SEO-First**: no aplica — ingesta interna, no afecta URLs públicas
- ⚠️ **II. Data honesty**: justamente lo que está en juego — mantener una
  fuente que simula funcionar (status "success", 0 rows) sin dar visibilidad
  es una forma sutil de falta de honestidad de datos. Cualquier opción que
  elijamos debe dejar esto *observable*, no solo "andando".
- ✅ **III. TypeScript strict + testability**: la opción B (rewrite) agrega
  fixture real + test; la opción A (retiro) reduce superficie de código sin
  tests que puedan mentir.
- ✅ **IV. Privacy**: no aplica
- ✅ **V. Performance**: no aplica (bajo volumen, no hot path)
- ✅ **VI. Legality**: scraping de `/folletos` ya pasa por `robots.txt` — sin cambios
- ✅ **VII. Operational simplicity**: la opción A (retiro) es la que más
  simplifica; la opción B agrega mantenimiento recurrente (markup VTEX
  puede volver a cambiar)
- ✅ **VIII. Accesibilidad**: no aplica

**Gate**: ✅ pasa, con la advertencia de Data Honesty arriba — cualquiera sea
la opción elegida, debe resolverla explícitamente (no dejar un "success" que
mienta por omisión).

## Phase 0 — Outline & Research

### Unknowns resueltos en la investigación del 2026-12-14

**U-1: ¿Por qué falló el run del 11/11?**
- Decision: no se puede determinar con certeza retroactiva — el link
  existe hoy con el regex original, así que probablemente fue transitorio
  (semana sin folleto listado, blip de red, o el regex sí falló esa semana
  puntual por un wording distinto). No es el problema real.
- Rationale: reproducir el fetch hoy encuentra `/folletos` con el regex
  *original* (`folleto|revista`), sin necesitar el regex ampliado.
- Alternatives: instrumentar logging del HTML crudo en cada fallo para
  diagnosticar la próxima vez que pase. Se puede agregar barato (guardar
  `promoHtml` en `IngestionRun.metadata` cuando `fetch()` falla) — considerar
  en Opción B.

**U-2: ¿Qué tipo de página es `/folletos` realmente?**
- Decision: es un listado VTEX ("offline promotions app") que muestra tarjetas
  de promociones impresas/offline vigentes, o un mensaje vacío si no hay
  ninguna. **No es** una grilla de productos con precio individual como
  asumía el parser original.
- Rationale: inspección directa del HTML real — único componente presente
  es `valtech-carrefourar-offline-promotions-0-x-cardBox`, con mensaje
  `"No hay promociones vigentes"` en el momento de la captura.
- Alternatives: puede que cuando SÍ hay promoción activa, la card tenga un
  link a un PDF o a una imagen del folleto (no HTML estructurado por
  producto). Esto cambiaría el enfoque de parsing por completo (de "leer
  productos del HTML" a "descargar un PDF y correr OCR/extracción", mucho
  más caro). **No pudimos confirmarlo porque hoy no hay promoción activa** —
  es un unknown real que persiste.

**U-3: ¿Vale la pena seguir invirtiendo en esta fuente?**
- Decision: **recomendación → Opción A (retirar/pausar) por ahora**, con
  reconsideración futura si surge evidencia de que el PDF/imagen del folleto
  trae ofertas que SEPA no tiene.
- Rationale:
  - Carrefour ya tiene 36,478 productos / 137,237 precios vía PCL — cobertura
    completa sin este scraper.
  - El valor incremental del flyer (ofertas puntuales tipo 2x1 no reflejadas
    en SEPA) es una hipótesis sin validar — nunca se confirmó porque el
    parser jamás funcionó.
  - El posible Unknown U-2 (folleto real como PDF/imagen) implicaría un
    rework mucho más caro que "ajustar selectores CSS" — no es un fix chico.
  - Prioridad ya es P2, no bloquea launch — no urge resolver ahora.
- Alternatives consideradas: Opción B (reescribir ya) y Opción C (dejarlo
  roto tal cual, solo documentado) — ver abajo.

**Output**: ver Opciones A/B/C abajo — research se resuelve con una decisión
del usuario antes de generar tasks.md ejecutables.

## Opciones (requieren decisión antes de tasks.md)

### Opción A — Retirar la fuente `flyer` de Carrefour (recomendada)

**Qué implica**: sacar `carrefour` de las cadenas soportadas por `pnpm ingest
<chain>` (fuente flyer) y del cron `ingest-flyers.yml` si está ahí; dejar el
código del parser/fetcher como está (no se borra, por si se retoma) pero
marcado `@deprecated` con referencia a este doc; actualizar `docs/AUDIT.md` /
`docs/ESTADO_ACTUAL.md` (F003) para que diga "Carrefour cubierto vía PCL,
flyer no mantenido" en vez de "parcial/roto".

**Esfuerzo**: ~1-2 h (código + docs + sin tocar tests existentes salvo
marcarlos `.skip` con comentario).

**Riesgo**: ninguno — Carrefour no pierde cobertura real (ya la tiene por PCL).

### Opción B — Reescribir el parser contra el markup VTEX real

**Qué implica**:
1. Capturar manualmente el HTML real de `/folletos` en una semana con
   promoción activa (hoy no hay — hay que esperar o buscar otra cadena VTEX
   comparable para inferir estructura, con riesgo de equivocarse igual).
2. Reescribir `parseCarrefourFlyer()` contra esa estructura real (que podría
   ser "link a PDF" en vez de "grid de productos" — ver U-2, unknown sin
   resolver).
3. Si es un PDF: evaluar `pdf-parse` (ya es dependencia del proyecto, usado
   en otra cadena) en vez de Cheerio — esto es un cambio de alcance, no un
   ajuste de selectores.
4. Nuevo fixture real + test unit.
5. Agregar alerta Sentry tras N corridas consecutivas con 0 rows (ver spec.md).

**Esfuerzo**: 4-8 h si es HTML estructurado; bastante más (días) si termina
siendo extracción de PDF — **no se puede estimar con precisión hasta resolver
U-2**, que requiere esperar una semana con promoción activa o conseguir una
captura de archivo (ej. Wayback Machine) de cuando sí había una.

**Riesgo**: alto de volver a quedar desactualizado — VTEX puede cambiar el
markup de nuevo. Requiere mantenimiento continuo para una fuente que ya es
redundante con PCL.

### Opción C — No tocar nada, solo dejarlo documentado

**Qué implica**: el estado actual queda tal cual (código del regex ampliado
ya se descartó sin commitear). B-19 queda documentado en AUDIT.md como
"known broken, no priorizado". Cero esfuerzo.

**Riesgo**: el `IngestionRun` seguirá generando ruido (failed o success-con-0
según la semana) sin que nadie actúe — mismo problema de observabilidad que
ya identificamos, sin mitigar.

## Recomendación

**Opción A**, con reconsideración futura (reabrir B-19 como Opción B) solo si
aparece evidencia concreta de que el folleto trae ofertas valiosas que PCL no
tiene — lo cual hoy es una hipótesis sin validar, no un hecho. Es la opción
que más baja la deuda técnica con menos esfuerzo y sin riesgo de regresión,
dado que la fuente nunca aportó valor real.

## Phase 1 — Design & Contracts (condicional a elegir Opción A)

### Cambios de código

- `src/ingestion/core/cli.ts`: el `<chain>` argument ya no debería aceptar
  `carrefour` apuntando al parser de flyer (o debe emitir un warning claro
  "usá pcl, esta fuente está deprecada" en vez de intentar correr igual).
- `src/ingestion/chains/carrefour/fetcher.ts` y `parser.ts`: agregar
  comentario `@deprecated` apuntando a `specs/023-fix-carrefour-flyer-parser/`
  y a B-19 en `docs/AUDIT.md`. No se borra el código (reversible si se
  retoma Opción B más adelante).
- `.github/workflows/ingest-flyers.yml` (si incluye `carrefour` en la
  matrix): sacarlo o comentarlo con referencia a B-19.
- Tests existentes de `carrefour/parser.test.ts` (si matchean contra el
  fixture viejo que no refleja la realidad): marcar con `.skip` + comentario,
  no borrar — documentan el contrato original por si se retoma.

### Docs a actualizar (regla no-negociable del CLAUDE.md)

- `docs/AUDIT.md` B-19: agregar la decisión final y el commit que la aplica.
- `docs/ESTADO_ACTUAL.md` F003: pasar de 🔴 a reflejar "Carrefour cubierto
  100% por PCL; fuente flyer deprecada, no mantenida (B-19 Opción A)".

## Progress Tracking

- [x] Phase 0: Research — investigación de causa raíz completa (2026-12-14)
- [x] Decisión del usuario: **Opción A** (2026-12-14) — retirar la fuente flyer de Carrefour
- [x] Phase 1: Design — implementado (2026-12-14): registro vacío en `chains/index.ts`,
      `@deprecated` en `fetcher.ts`/`parser.ts`/`carrefour/index.ts`, test `.skip`,
      matrix vacía + cron deshabilitado en `ingest-flyers.yml`, docs actualizados
- [x] tasks.md generado post-decisión

## Harness planning metadata

- Generated/updated at: 2026-12-14T15:39:39.565053+00:00
- Source agent: unknown
- Stack profile: node-fullstack
- Required next gates: analyze, implementation, verification, release
