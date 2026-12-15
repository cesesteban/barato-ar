# Feature Specification: Fix Carrefour Flyer Ingestion (B-19)

**Feature Branch**: `023-fix-carrefour-flyer-parser`
**Created**: 2026-12-14
**Status**: Draft
**Type**: Bug fix (P2) — no bloquea launch
**Blocks**: nada crítico — es una fuente de data secundaria (F003 "ingesta folletos")
**Depends on**: F003 (ingesta folletos), F004 (ingesta PCL — fuente alternativa que ya cubre Carrefour)

## Overview

El pipeline de ingesta de folleto (`source=flyer`) de Carrefour nunca produjo
data real en producción. El síntoma visible era un `IngestionRun` con
`status=failed` desde 2026-11-11 (`"no se encontró link a folleto semanal
en /promociones"`), pero la investigación del 2026-12-14 encontró que el
problema real es más profundo:

1. **`fetchCarrefourFlyer()` (`src/ingestion/chains/carrefour/fetcher.ts`)
   sí encuentra el link** contra el sitio real hoy (`https://www.carrefour.com.ar/promociones`
   → `/folletos`), incluso con el regex original (`folleto|revista`). La falla
   del 11/11 pudo ser transitoria.
2. **`parseCarrefourFlyer()` (`src/ingestion/chains/carrefour/parser.ts`)
   nunca puede extraer nada del sitio real.** Busca `article.product-card`
   con clases `.product-name`, `.price-current`, `.promo-label`, etc. — una
   estructura que no existe en el VTEX real de Carrefour (usa componentes
   `valtech-carrefourar-offline-promotions-0-x-*`). Contra el HTML real
   descargado hoy (1.38 MB), `$("article.product-card")` da **0 matches**.
3. **Hoy, además, no hay contenido que parsear**: la sección renderiza
   server-side `"No hay promociones vigentes"` — Carrefour no tiene folleto
   offline activo en este momento.
4. El parser fue escrito y testeado solo contra el fixture local
   (`tests/fixtures/flyers/carrefour/*.html`), que no refleja el markup real
   de producción. Nunca se validó end-to-end contra el sitio real.

**Mitigante clave**: esto NO bloquea el producto. La data de Carrefour en
Neon (36,478 productos / 137,237 precios) viene de la fuente PCL/SEPA
(`src/ingestion/pcl/`), no del flyer. El flyer era, en el diseño original de
F003, una fuente *adicional* para ofertas semanales específicas no cubiertas
por SEPA — pero nunca llegó a aportar ni una fila real.

## Problem

Barato.ar no tiene forma de capturar ofertas específicas del folleto
semanal de Carrefour (promos tipo 2x1, descuentos puntuales que no están en
el feed SEPA de precios de referencia). El código que debería resolver esto
existe pero apunta a una estructura HTML que nunca existió en producción, así
que la fuente está efectivamente muerta desde que se escribió (no desde
11/11 — esa fecha es solo cuando un run quedó registrado como `failed` en vez
de simplemente devolver 0 rows silenciosamente).

## Goal

Decidir, de forma informada, si vale la pena seguir invirtiendo en la fuente
"flyer" de Carrefour — y si la respuesta es sí, dejarla funcionando contra el
sitio real con test de regresión que la hubiera agarrado antes de llegar a
producción.

## Scope

### In scope

- Diagnóstico ya completado (este doc + `docs/AUDIT.md` B-19).
- Decisión arquitectónica: reescribir el parser vs. dar de baja la fuente
  flyer para Carrefour (ver Opciones en `plan.md`).
- Si se reescribe: parser nuevo contra el markup VTEX real + fixture de test
  actualizado desde HTML real (no inventado).
- Si se da de baja: remover `source=flyer` del runner para Carrefour (o
  dejarlo deshabilitado explícitamente) + actualizar docs (F003 scorecard).
- Agregar salvaguarda: que un run con 0 items parseados quede como
  `status=partial` o genere alerta, no silencioso ni "failed" engañoso.

### Out of scope

- Flyers de otras cadenas (Coto, Día, Jumbo, Vea) — mismo problema potencial,
  pero fuera de este spec; se audita aparte si aplica.
- Cualquier fix de B-01 a B-18 (ya resueltos o trackeados aparte).
- Cambios al pipeline PCL/SEPA — es la fuente que SÍ funciona y no se toca.

## User stories and acceptance criteria

### Decisión (P2, bloqueante del resto del spec)

- Como mantenedor del proyecto, quiero una recomendación clara sobre si
  reescribir o dar de baja la ingesta de flyer de Carrefour, con el costo y
  el valor de cada opción, para no invertir tiempo en una fuente que no
  aporta valor real.
- Acceptance criteria:
  - Given el contexto de este documento, When se lee `plan.md`, Then hay 2-3
    opciones concretas con esfuerzo estimado y una recomendación.

### Si se reescribe el parser (condicional a la decisión)

- Como sistema de ingesta, quiero extraer productos y precios reales desde
  `/folletos` de Carrefour cuando haya contenido activo, para que esas
  ofertas lleguen a Neon.
- Acceptance criteria:
  - Given el HTML real de `/folletos` con al menos una promoción activa,
    When corre `parseCarrefourFlyer`, Then devuelve `items.length > 0` con
    `productName`, `price` válidos.
  - Given el HTML real sin promociones activas (`"No hay promociones
    vigentes"`), When corre el parser, Then devuelve `items.length === 0`
    sin lanzar error (0 rows es un resultado válido, no una falla).
  - Given un fixture nuevo capturado del HTML real (no inventado a mano),
    When corre el test unit, Then pasa contra ese fixture.

### Salvaguarda de observabilidad (aplica en ambos casos)

- **Hallazgo de la investigación de `plan.md`**: `src/ingestion/core/runner.ts`
  ya maneja bien el caso simple — si `parser.parse()` no lanza excepción y
  devuelve 0 items, el run queda `status="success"` con `rowsIngested=0`
  (no `"failed"`). El `status="failed"` actual viene de que `fetcher.ts`
  lanza una excepción cuando no encuentra *ningún* link en `/promociones`.
  Eso está bien para un layout realmente roto — el riesgo real es otro:
  **una vez que el parser esté roto de forma permanente (matchea 0 cards
  siempre), cada corrida futura quedará `status="success"` con 0 rows,
  indistinguible de "esta semana no hay promos"**. Nadie lo va a notar.
- Como operador, quiero poder distinguir "el parser está roto" de
  "legítimamente no hay promos esta semana", para no repetir este bug
  silencioso otra vez.
- Acceptance criteria:
  - Given N corridas consecutivas (N a definir, ej. 4 = 1 mes si es semanal)
    de `source=flyer`/`carrefour` con `rowsIngested === 0`, When termina la
    N-ésima, Then se dispara `Sentry.captureMessage` (ya existe el guard de
    B-anterior) con contexto, para que un humano revise si el parser sigue
    vivo.
  - Given se agrega un fixture capturado del HTML real (no inventado), When
    corre `pnpm test`, Then un cambio de markup que rompa el parser hace
    fallar ese test — no se entera recién en prod.

## Risks and constraints

- **Riesgo de scraping**: VTEX puede cambiar el markup de nuevo sin aviso
  (ya pasó, aparentemente, desde que se escribió el parser original). Un
  test contra fixture real reduce pero no elimina este riesgo — requiere
  re-captura periódica del fixture.
- **Riesgo de anti-bot**: fetch directo a VTEX podría eventualmente ser
  bloqueado (rate-limit, captcha). `politeFetch` ya respeta `robots.txt` y
  1 req/s — mitigación ya presente, no se toca.
- **Valor incierto**: no sabemos cuánto valor real aportaría tener el flyer
  funcionando — Carrefour ya tiene cobertura completa vía PCL. Esto pesa a
  favor de la opción "dar de baja" en `plan.md`.
- **No tocar PCL/SEPA**: cualquier cambio debe quedar aislado a
  `src/ingestion/chains/carrefour/{fetcher,parser}.ts` y su registro en el
  runner — no debe afectar la fuente PCL que sí funciona.
