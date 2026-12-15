# Tasks: Fix Carrefour Flyer Ingestion (B-19)

Status: done
Feature ID: 023-fix-carrefour-flyer-parser
Decisión: **Opción A** — retirar la fuente `flyer` de Carrefour (ver `plan.md`)

## Tasks

- [x] T001 Vaciar `REGISTRY` en `src/ingestion/chains/index.ts` (sacar `carrefour`)
- [x] T002 Marcar `@deprecated` con referencia a B-19/specs/023 en
      `src/ingestion/chains/carrefour/{index,fetcher,parser}.ts` (código se conserva,
      sin uso activo)
- [x] T003 Actualizar comentarios desactualizados en `src/ingestion/core/cli.ts`
      (ya no lista `carrefour` como cadena soportada de folleto)
- [x] T004 Marcar `describe.skip` en `tests/unit/ingestion/carrefour-parser.test.ts`
      con comentario explicando por qué (fixture no refleja el sitio real)
- [x] T005 Vaciar `matrix.chain` y deshabilitar el `schedule` (cron) en
      `.github/workflows/ingest-flyers.yml`, dejando `workflow_dispatch` manual
      para si se retoma
- [x] T006 Validar: `pnpm typecheck` sin errores
- [x] T007 Validar: `pnpm test` — 240 passed, 6 skipped (los de Carrefour, esperado)
- [x] T008 Validar: `SKIP_ENV_VALIDATION=1 pnpm build` exitoso
- [x] T009 Actualizar `docs/AUDIT.md` B-19 con la decisión final (Opción A)
- [x] T010 Actualizar `docs/ESTADO_ACTUAL.md` F003 reflejando que Carrefour está
      100% cubierto vía PCL y que la fuente flyer quedó deprecada/no mantenida

## Fuera de alcance (explícito)

- No se tocó `src/ingestion/pcl/*` ni ninguna otra cadena.
- No se corrió `pnpm ingest` contra producción en ningún momento de esta feature.
- No se borró código de Carrefour (fetcher/parser quedan como referencia histórica
  por si se reabre con Opción B en el futuro).
