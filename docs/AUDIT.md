# Auditoría técnica · 2026-09-13 (actualizado 2026-12-14)

Snapshot honesto del estado real de la app en producción vs lo que dice el spec.
Base para el reordenamiento de `ESTADO_ACTUAL.md`.

**Método**: audit HTTP de todas las rutas + queries directas a Neon + inspección
visual de flujos clave + revisión del código de las últimas 20 iteraciones.

**Deploy auditado (snapshot original)**: commit `4990cfe` en `barato-ar.vercel.app`.
**Re-verificación 2026-12-14**: `pnpm tsx scripts/audit-data.ts` + `pnpm tsx scripts/audit-zones.ts`
contra Neon prod, HEAD en `f46c36d`.

## Resumen ejecutivo

- **12 features "✅ done" según spec** → **7 funcionan bien, 4 parcialmente, 1 con bug crítico**.
- **La data es más completa de lo que pensábamos**: ahora 11 cadenas con 50.8k productos y 428k precios en Neon (ver re-verificación 2026-12-14).
- ~~**Bug crítico**: TODOS los stores (954) tienen `zone_id = NULL`~~ → **✅ RESUELTO** (commit `0132b04`, 2026-11-08). Re-verificado 2026-12-14: 954/954 stores reales tienen `zone_id` seteado. Ver B-01.
- **B-19 (detectado y resuelto 2026-12-14)**: la ingesta de folleto de Carrefour nunca funcionó contra el sitio real; se decidió retirar la fuente (Opción A) en vez de reescribirla — Carrefour ya está 100% cubierto vía PCL. Ver `specs/023-fix-carrefour-flyer-parser/`.
- **Deuda visible**: 0% de productos con imagen, muchos nombres/marcas truncados por SEPA, home lenta (5.9s LCP, sin re-medir hoy).

## Data en Neon (real)

Snapshot original (2026-09-13):

```
chains: 11             products: 47,116
zones: 33              prices: 121,061
stores (real): 954     price_history: 121,061
stores (geo): 954      alerts: 0
                       reports: 0
                       ingestion_runs: 7
```

**Re-verificado 2026-12-14** (`audit-data.ts` + `audit-zones.ts` contra Neon prod):

```
chains: 11             products: 50,795
zones: 33              prices: 428,436
stores (total): 965    price_history: 428,436
stores (real): 954     alerts: 0
stores (geo): 954      reports: 0
stores con zone_id: 954 (0 sin zone_id) ← B-01 RESUELTO
                       ingestion_runs: 22
```

Zonas sin sucursales (3/33): `pba-gba-oeste`, `pba-tres-de-febrero`, `caba-microcentro`.
Productos sin marca (`brand` null): 7,111/50,795. Imágenes: 0/50,795 (0.0%) — sin cambios, ver B-08.

### Distribución por cadena

Original (2026-09-13) → **re-verificado 2026-12-14**:

| Cadena | Sucursales | Productos | Precios | Estado |
|---|---|---|---|---|
| carrefour | 35 | 33,590 → **36,478** | 34,956 → **137,237** | 🟢 completo vía PCL (fuente *flyer* retirada, B-19 Opción A) |
| coto | 106 | 14,255 → **15,499** | 26,598 → **106,605** | 🟢 completo |
| disco | 37 | 9,448 → **9,678** | 19,028 → **58,753** | 🟢 completo |
| jumbo | 23 | 9,975 → **10,225** | 14,268 → **47,635** | 🟢 completo |
| vea | 17 | 7,564 → **7,903** | 11,456 → **36,421** | 🟢 completo |
| dia | 734 | 4,367 → **4,711** | 7,580 → **20,124** | 🟡 sigue el ratio bajo sucursales/productos, sin resolver (B-07) |
| la-anonima | 2 | 7,052 → **7,986** | 7,175 → **21,661** | 🟡 sigue en 2 sucursales, sin resolver (B-06) |
| farmacity | 0 | 0 | 0 | ⚫ no ingest (no está en SEPA) |
| changomas | 0 | 0 | 0 | ⚫ no ingest (mapping podría ser wrong) |
| pedidosya | 0 | 0 | 0 | ⚫ deep-link only (spec) |
| rappi | 0 | 0 | 0 | ⚫ deep-link only (spec) |

**Última corrida** (original): `dia` status=partial rows=17,294 at 2026-09-13T01:16Z.
**Última corrida** (re-verificado 2026-12-14): `carrefour` source=flyer status=**failed** rows=0 at 2026-11-11T14:13Z — error: `"Carrefour: no se encontró link a folleto semanal en /promociones"`. Última corrida PCL exitosa (todas las cadenas): 2026-11-09.

## Bugs encontrados (por severidad)

### 🔴 Críticos (bloquean funcionalidad core)

**B-01 · Todos los stores con `zone_id = NULL`**
- 954/954 real stores tienen zone_id null en la DB.
- Consecuencia: sección "En tu zona" del detalle producto siempre está vacía. Solo funciona "Cerca de tu zona" (por distancia haversine).
- Root cause: en `src/ingestion/pcl/zones.ts` línea 184, la condición `isCaba` acepta `"caba"`, `"capital federal"`, `"ciudad autonoma..."` PERO no acepta el código SEPA `"AR-C"`. Idem para PBA acepta `"ar-b"` (ya agregado) pero de todas formas `resolveZoneId` puede haber retornado null en el momento de la ingesta previa.
- Fix estimado: 1 línea de código + script de repopulación de zone_id existentes basado en lat/lng → nearestZone.
- Prioridad: **P0**
- **Estado: ✅ RESUELTO** (commit `0132b04` "fix(ingest): PCL workflow + zone_id resolution for AR-C (B-01)", 2026-11-08). Re-verificado 2026-12-14 con `pnpm tsx scripts/audit-zones.ts`: 954/954 real stores con `zone_id` seteado, 0 sin zone_id.

**B-02 · Home page LCP 5.9s (target 2.5s)**
- Home rinde en ~5.9s en el primer request (curl time_total).
- Backup del budget de constitución (Ppio IV Performance: LCP < 2.5s p75 mobile 4G).
- Causas probables: cold Neon compute + query `safeFeed` sin cache + JSON-LD large + ISR revalidate expiró.
- Fix estimado: verificar cache Vercel + Upstash (no configurado) + query optimization + posiblemente Suspense en el feed grid.
- Prioridad: **P1**

### 🟡 Parciales (funciona pero con degradación visible)

**B-03 · Nombres de productos truncados** ✅ RESUELTO en F020 (2026-09-13)
- Ejemplos reales de Neon: "Gaseo Cola" (Gaseosa Coca Cola), "Gomit Regaliz Frutil", "Alfa Simple Choco", "Queso Muzzare Rectan", "Trapo de Piso Rayado".
- Root cause: SEPA source tiene nombres truncados en algunas cadenas (Coto notoriamente). `cleanProductName` no puede recuperar caracteres que no vinieron.
- Impacto UX: usuario ve nombres feos, dificulta identificar producto sin ver marca + tamaño.
- Fix posible: cross-reference con Open Food Facts por EAN para reemplazar nombre (post-integración R2). Sin OFF, no hay fix.
- Prioridad: **P2**

**B-04 · Marcas truncadas** ✅ RESUELTO en F020 (2026-09-13)
- Ejemplos: "Bulld" (Bulldog?), "Pesca" (Pescador?), "Smack", "Coca" (para Coca-Cola).
- Root cause: mismo que B-03 — SEPA source truncated.
- Impacto UX: display de marca en cards + brand chip en detalle.
- Fix posible: mapping manual de "top 50 marcas AR con nombres canónicos" en `text-cleanup.ts`, más OFF cross-ref.
- Prioridad: **P2**

**B-05 · Sitemap 4.2 MB (posiblemente demasiado)**
- `/sitemap.xml` devuelve 4.26 MB, con 20k productos + core pages + chains.
- Google recomienda sitemaps < 50 MB o < 50k URLs — está OK por eso.
- Pero: el fetch de 4MB frecuente puede impactar egress + performance.
- Fix opcional: split en múltiples sitemap indexed (`sitemap-products-1.xml`, `sitemap-products-2.xml`).
- Prioridad: **P3**

**B-06 · La Anónima solo 2 sucursales**
- La Anónima tiene ~350 sucursales nacionales, muchas en Buenos Aires. Que la ingesta haya tageado solo 2 en GBA sugiere que el filtro `isInGBA` es demasiado estricto para esta cadena O que sus lat/lng vienen mal en SEPA.
- Fix: revisar el CSV real de la última ingesta + ajustar `isInGBA` si aplica.
- Prioridad: **P2**

**B-07 · Día tiene 734 sucursales pero solo 4.367 productos**
- Cencosud/Coto/Carrefour tienen ratio ~200 productos/sucursal. Día tiene ~6.
- Puede indicar: catálogo real más chico en Día (posible), OR ingesta que se cortó a mitad.
- La última corrida fue `dia` status=`partial` — confirma parcial.
- Fix: re-run manual del workflow `ingest-pcl.yml` con `chain: dia`.
- Prioridad: **P2**

**B-08 · 0% de productos con imagen**
- 0 / 47116 productos tienen `imageUrl` seteado.
- Bloqueador: R2 no configurado + photo scraping (Open Food Facts) no implementado.
- Impacto UX: cards y detalle muestran placeholder SVG (bottle glyph) — sitio "look de wireframe".
- Prioridad: **P1** (mejora percibida enorme, ~3h de trabajo cuando R2 esté up)

**B-09 · Search returns "Gaseo Cola" con brand "Coca" al buscar "coca"**
- El search funciona pero devuelve nombres truncados (efecto de B-03).
- Adicionalmente: el ranking por `chainCount=6` sugiere que sí hay match multi-cadena — bueno. Pero el nombre display es feo.
- Fix: mismo que B-03.
- Prioridad: **P2**

### ⚫ No implementado / pendiente config externa

**B-10 · Alerts en prod NO funcionan para usuarios externos**

**B-18 · Store links con prefijo "S/d " rompen búsqueda en Carrefour (y demás VTEX)**
- Productos SEPA con nombre "S/d Grisines Panader a Semillas x 100 g" generan URL VTEX con slug `s%2Fd-grisines...` → 404 en Carrefour.
- Root cause: `vtexSearch()` en `src/lib/store-links.ts` usaba el nombre completo (incluyendo prefijo basura "S/d ") para armar tanto el slug del path como el query param `_q`.
- Fix: función `cleanForVTEX()` que strippea prefijos "S/d ", "S/d.", "Sin descripción ", "Sin desc. " y sufijos "x 100 g", "Pack 6", etc. antes de construir la URL. Aplica a todas las cadenas VTEX (Carrefour, Día, Jumbo, Vea, Disco, Changomas, Farmacity).
- Cambio adicional: VTEX usa ahora `/buscar?q=` (resultados directos) en lugar de `/_q=&map=ft` (solo pre-llena input). VTEX es SPA React y no puede auto-ejecutar búsqueda desde enlace externo; `/buscar` es el comportamiento alcanzable.
- Tests agregados cubren casos: "S/d ", "S/d.", "Sin descripción ", sufijo "x N g", y verificación multi-chain. E2E en `tests/e2e/product-outbound-links.spec.ts` valida `/buscar?q=` en producción.
- Prioridad: **P1** (bug visible en UX core).
- Estado: ✅ **RESUELTO** (commit `fix(store-links): clean S/d prefix from VTEX search URLs` + `fix(store-links): VTEX chains use /buscar?q= to show actual search results`)
- 0 alerts creadas en DB → nadie las probó (o el flujo falla).
- Resend en modo sandbox: solo envía a `ces.esteban@gmail.com`.
- Bloqueador: dominio verificado + Resend production mode (requiere DNS del dominio propio, que no tenemos porque `barato.ar` estaba ocupado).
- Prioridad: **P0** para launch — sin esto no hay engagement.

**B-11 · Reports NO probados**
- 0 reports en DB.
- Flujo posiblemente OK pero sin volumen no sabemos. Turnstile antispam NO implementado.
- Prioridad: **P2**

**B-12 · Analytics NO configurado**
- Plausible env `NEXT_PUBLIC_PLAUSIBLE_DOMAIN` vacía → sin métricas.
- Sin analytics: no sabemos qué está usando la gente ni podemos medir el norte star.
- Prioridad: **P0** para pre-launch (5 min de setup)

**B-13 · Sentry NO configurado**
- Sin observability de errores en producción.
- Prioridad: **P1**

**B-14 · Upstash Redis NO configurado**
- Cache stub in-memory funciona para desarrollo pero en Vercel cada instancia serverless tiene su propio cache → cache miss rate alto → costo Neon compute.
- Prioridad: **P1** para performance

**B-15 · R2 NO configurado**
- Bloquea fotos + manifest para SEPA (aunque no lo usamos).
- Prioridad: **P1** para calidad visual

### ⚫ Deuda de contenido / SEO

**B-16 · Contenido del sitio muy magro**
- `/sobre` es minimalista, sin FAQ.
- Sin blog, cero posts SEO.
- Sin Google Search Console verificado.
- Prioridad: **P2** para tracción orgánica.

**B-17 · Sin dominio propio**
- `barato-ar.vercel.app` funciona pero rompe branding.
- `barato.ar` ocupado (registrado por otra persona).
- Sin decisión sobre dominio alternativo (barato.com.ar / baratos.ar / etc.).
- Prioridad: **P1** para credibilidad + emails funcionales.

### 🔴 Detectado en re-verificación 2026-12-14

**B-19 · Ingesta de folleto Carrefour rota en prod — root cause real es más profundo de lo que parecía**

Síntoma original:
- Último `IngestionRun` de `carrefour`/`source=flyer`: `status=failed`, `rowsIngested=0`, `errorMessage="Carrefour: no se encontró link a folleto semanal en /promociones"` (2026-11-11T14:13Z). Hay otra corrida anterior que quedó en `status=running` sin `finishedAt` (2026-11-11T14:03Z) — posible proceso colgado/timeout sin manejo de error.

Investigación 2026-12-14 (fetch real contra `https://www.carrefour.com.ar/promociones` y `/folletos`, sin tocar la DB — ver metodología en `specs/B-19-carrefour-flyer-ingest/` una vez creado):

1. **El link SÍ se encuentra hoy** con el regex *original* (`folleto|revista`) — matchea `/folletos`. El regex ampliado (que se había preparado localmente, sin commitear) no era necesario para este caso puntual; la falla del 11/11 pudo ser transitoria (contenido ausente esa semana, bloqueo puntual, etc.), no un cambio de layout permanente en el link-discovery.
2. **Problema real, más grave**: `parseCarrefourFlyer()` (en `src/ingestion/chains/carrefour/parser.ts`) espera markup `article.product-card` con clases `.product-name`, `.price-current`, `.promo-label`, etc. — una estructura que **no existe en el sitio real**. Carrefour usa VTEX con componentes `valtech-carrefourar-offline-promotions-0-x-*`. `$("article.product-card")` da **0 matches** contra el HTML real descargado (1.38 MB).
3. Además, el contenido real de esa sección hoy es literalmente `"No hay promociones vigentes"` (renderizado server-side por VTEX) — es decir, aunque el parser matcheara, hoy no hay folleto offline activo para parsear.
4. **Conclusión**: el parser de Carrefour fue escrito contra el fixture de test (`tests/fixtures/flyers/carrefour/*.html`) y nunca se validó contra el markup real de producción. Esto es consistente con lo que ya decía la versión original de `ESTADO_ACTUAL.md`: *"F003 — Data: no probado en prod"*. Aparentemente nunca funcionó end-to-end contra el sitio real.

**Estado: ✅ RESUELTO (Opción A — fuente retirada)**, decidido y aplicado 2026-12-14. Ver plan completo en `specs/023-fix-carrefour-flyer-parser/` (spec.md, plan.md con 3 opciones evaluadas, tasks.md).

El cambio de regex que estaba en el working tree (`src/ingestion/chains/carrefour/fetcher.ts`) se descartó (`git checkout`) porque, aunque inofensivo, no resolvía el problema real. En vez de reescribir el parser contra un markup VTEX que hoy no se puede validar (no hay promo activa para capturar su estructura real — queda como Unknown sin resolver), se decidió **retirar la fuente**: Carrefour ya está 100% cubierto por PCL/SEPA (36,478 productos / 137,237 precios), y el valor incremental del flyer (ofertas puntuales tipo 2x1 que SEPA no reportaría) era una hipótesis que nunca llegó a validarse porque el parser jamás funcionó.

Cambios aplicados:
- `src/ingestion/chains/index.ts`: `REGISTRY` vacío (Carrefour sacado)
- `src/ingestion/chains/carrefour/{index,fetcher,parser}.ts`: marcados `@deprecated`, código conservado como referencia (no borrado, por si se reabre con Opción B)
- `tests/unit/ingestion/carrefour-parser.test.ts`: `describe.skip` con nota explicando por qué
- `.github/workflows/ingest-flyers.yml`: `matrix.chain` vacío, cron deshabilitado (queda `workflow_dispatch` manual)
- `pnpm typecheck` / `pnpm test` (240 passed, 6 skipped) / `pnpm build` validados antes de commitear

Impacto: ninguno sobre el producto — Carrefour no pierde cobertura real. Se cierra la deuda de observabilidad (un `IngestionRun` que fallaba o "tenía éxito" con 0 filas, generando ruido sin que nadie actuara).

Prioridad: **P2**, resuelto sin bloquear launch. Reabrir como Opción B solo si aparece evidencia concreta de que el folleto aporta valor que PCL no tiene.

**B-20 · El cron diario de ingesta PCL/SEPA está roto en CI desde hace ~2 meses — root cause: incompatibilidad `undici`/Node**

Detectado al revisar el historial de GitHub Actions (`gh run list --workflow ingest-pcl.yml`): **todas las corridas desde al menos 2026-10-14 hasta hoy (2026-12-14) fallan**, sin excepción — el cron corre todos los días (`0 12 * * *`) y falla todos los días.

Root cause confirmado (reproducido en Docker, sin tocar prod):
1. `package.json` tiene `"undici": "^8.10.2"` como dependencia directa, importada en `src/ingestion/core/http.ts` (`politeFetch`), usada por `src/ingestion/pcl/extractor.ts` — o sea, cualquier `pnpm ingest pcl` la carga.
2. `undici@8.10.2` declara `"engines": {"node": ">=22.19.0"}` en su propio `package.json`.
3. Todos los workflows de `.github/workflows/*.yml` fijaban `node-version: 20` — por debajo del mínimo real de `undici`.
4. Reproducido en contenedor `node:20`: `require('undici')` → `TypeError: webidl.util.markAsUncloneable is not a function` (crashea al importar, antes de llegar a cualquier lógica de negocio). En `node:22` carga sin problemas.
5. El `package.json` del proyecto declaraba `"engines": {"node": ">=20.0.0"}` — desactualizado/incorrecto respecto a lo que `undici` realmente requiere.

Por qué no se notó antes: el resto de los workflows (`ci.yml`, `alerts-scan.yml`, etc.) no importan `core/http.ts` en el mismo código path al momento de correr, así que no crasheaban — solo `ingest-pcl.yml` (y `ingest-flyers.yml`, ya deprecado por B-19) ejecutan ese import vía `pnpm ingest <chain>`. La web en Vercel tampoco lo toca en runtime (ningún route de `src/app` importa `core/http.ts`).

Consistente con lo que ya decía `ESTADO_ACTUAL.md`: "última corrida PCL exitosa de todas las cadenas: 2026-11-09" — esa corrida exitosa fue casi seguro manual, desde una máquina local con Node reciente, no vía el cron de GitHub Actions (que lleva roto ininterrumpidamente desde antes de esa fecha).

**Estado: ✅ RESUELTO (2026-12-14)**:
- `package.json`: `engines.node` corregido a `>=22.19.0` (coincide con el requisito real de `undici`)
- `.github/workflows/ingest-pcl.yml` y `ingest-flyers.yml`: `node-version: 20` → `22`
- Por consistencia (mismo riesgo podría reaparecer en cualquier workflow nuevo que toque `core/http.ts`), se bumpeó `node-version` a `22` en el resto de los workflows también (`ci.yml`, `alerts-scan.yml`, `db-migrate-prod.yml`, `lighthouse.yml`, `normalize-weekly.yml`, `refresh-materialized-views.yml`, `reports-purge.yml`) — ninguno de estos estaba roto, el bump es preventivo
- Validado: reproducción del crash en `node:20` + confirmación de fix en `node:22` (Docker, aislado, sin tocar DB), más `pnpm typecheck` / `pnpm test` (240 passed, 6 skipped) locales

**Pendiente**: esto corrige el código fuente, pero el cron solo vuelve a funcionar una vez que este fix esté pusheado a `main` (GitHub Actions ejecuta lo que está en el branch por defecto). Hasta entonces, el pipeline de precios sigue sin refrescarse automáticamente.

Impacto: **alto** — es el pipeline de datos principal del producto (F004, la fuente que sí funciona). Cada día sin este fix es un día más de precios potencialmente desactualizados en prod sin que nadie lo note (viola el espíritu del Principio II — Data Honesty del CLAUDE.md).

Prioridad: **P0** — más urgente que B-10/B-12/B-17, aunque no estaba en la lista original porque nadie lo había detectado hasta ahora.

### 🟡 Hallazgo relacionado, no resuelto (fuera de alcance de B-20)

`normalize-weekly.yml` (`pnpm normalize:full`) también falla sistemáticamente, pero por una causa distinta: no crashea, corre el `timeout-minutes: 20` completo y se cancela. No importa `core/http.ts` — es un problema de performance/alcance del normalizador (F005), no de Node/undici. Requiere investigación aparte; no se tocó en esta sesión.

## Features spec vs realidad

Reevaluación granular de F001-F012 basada en audit:

| F# | Spec dice | Realidad | Estado real |
|---|---|---|---|
| F001 | Foundation scaffold | Deploy OK, migrations OK, Docker OK | 🟢 Completo |
| F002 | Design system | 15+15 componentes, tokens, accesible | 🟢 Completo |
| F003 | Ingesta folletos super | Fuente *flyer* retirada por decisión (B-19, Opción A) — no se mantiene | ⚫ Retirado (necesidad de data cubierta por F004/PCL, no por esta feature) |
| F004 | Ingesta SEPA | v2 funciona, 7 cadenas con data | 🟡 Funciona pero data truncada + zone_id NULL |
| F005 | Normalizer | Existe la cola admin pero SIN candidatos porque el flujo automático no encoló nada | 🟡 Parcial (no probado a fondo) |
| F006 | Búsqueda pg_trgm | Funciona, devuelve nombres feos | 🟡 Funciona con degradación (B-03) |
| F007 | Comparación producto | Funciona; "En tu zona" ya puebla porque B-01 se resolvió (2026-11-08, re-verificado 2026-12-14) | 🟢 Completo |
| F008 | Feed ofertas | Funciona, filtros OK, distance filter fixed hoy | 🟢 Funciona (con radios ajustados) |
| F009 | Alertas email | Código completo, en sandbox Resend, 0 probadas | 🔴 No probado en real (B-10) |
| F010 | Charts historial | Matview OK, endpoint OK, chart renderiza | 🟢 Completo (limitado a 1 día de data por ahora) |
| F011 | Community reports | Form OK, admin queue OK, 0 reports probados | 🟡 No probado end-to-end |
| F012 | SEO + performance | Sitemap OK, JSON-LD OK, Lighthouse config OK. LCP roto (B-02) | 🟡 On-page OK, performance real ❌ |

**Score real (2026-09-13)**: 4 🟢 completo · 7 🟡 parcial · 1 🔴 no probado = **33% completo**, no 100% como decía el doc anterior.

**Re-verificado 2026-12-14**: F007 pasa a 🟢 porque B-01 se resolvió, y F003 pasa de 🟡 a ⚫ porque B-19 se resolvió retirando la fuente (Opción A) — la feature de folleto en sí no funciona ni se mantiene; la necesidad de data de Carrefour queda cubierta por F004/PCL, no por F003 → **5 🟢 completo · 5 🟡 parcial · 1 🔴 no probado · 1 ⚫ retirado**. El resto de las filas (F001-F002, F004-F006, F008-F012) no se volvió a auditar en profundidad esta sesión; solo se confirmó la data real en Neon (ver arriba) y el estado de B-01/B-19.

## Bugs cerrados post-audit

- **F020** (2026-09-13): calidad de nombres de productos. Pipeline extendido
  (cleanProductName + cleanBrand + brand-catalog nuevo) + repopulate script
  aplicado a los 47,116 products existentes en Neon. Métricas: " C "
  (con truncado) 828→0, " D " 114→0, Cerv/Choc/Gaseo/Alfa/Muzzare/Descrem/
  Semidescre/Rectan todos a 0, códigos SEPA (BOT/PCK/LAT) eliminados del name,
  32 marcas canonicalizadas (Guinn→Guinness, Coca→Coca-Cola, Stell→Stella
  Artois, etc.), 21 brands extraídas del name para productos sin marca raw.
  Búsqueda ahora encuentra "focaccia", "coca cola", "cerveza retornable"
  (0 hits antes). B-03 y B-04 del AUDIT resueltos.
  Ver `specs/020-product-naming-quality/`.

- **F019** (2026-09-13): "Ir a la tienda" ahora abre el sitio real de la cadena
  con búsqueda pre-cargada (VTEX + Coto/La Anónima custom + Farmacity + reuso F014
  para delivery + Google fallback). Antes caía a landing interna `/tienda/[slug]`.
  Ver `specs/019-store-product-links/`.

## Bugs fixed durante esta sesión (F013-F017.8)

Estos NO estaban documentados en la tabla de features, y son un ciclo entero de post-MVP:

| Ref | Descripción | Estado |
|---|---|---|
| F013 | Pipeline PCL reescrito para SEPA real | ✅ merged |
| F014 | Deep links delivery con afiliados | ✅ merged |
| F015 | Zone picker + localStorage + geolocation | ✅ merged |
| F016 | 18 localidades GBA fine-grained | ✅ merged |
| F017.1 | URLs preservan zone entre pages | ✅ merged |
| F017.2 | SSR fallback respeta zone del servidor | ✅ merged |
| F017.3 | localStorage → URL sync en mount | ✅ merged |
| F017.4 | REGIONAL_MAX_KM cap para bucket nacional | ✅ merged |
| F017.5 | Bounding box real en SQL para distance filter | ✅ merged |
| F017.6 | Radio 10 km en todo el sitio | ✅ merged |
| F017.7 | Deep links usan Google site search | ✅ merged |
| F017.8 | `buildDeliveryQuery` limpia códigos SEPA | ✅ merged |

Los 5 primeros (F013-F017.1) se hicieron en la sesión anterior. Los 7 últimos hoy.

## Recomendaciones priorizadas

### Antes del launch público (P0)

1. **Fix B-01**: agregar `"ar-c"` al isCaba + repopular zone_id existentes via nearestZone(lat, lng). ~30 min.
2. **Fix B-10**: registrar dominio (alternativa a barato.ar) + verificar Resend + salir de sandbox. ~2 h (excluye propagación DNS).
3. **Setup B-12**: Plausible (1 env var + 5 min de setup). ~10 min.
4. **Re-ingest Día completo** para llegar a ratio productos/sucursal razonable. ~30 min de espera.

### Post-launch inmediato (P1)

5. **Fix B-02**: profile del LCP + optimizar (Upstash Redis primero). ~2-3 h.
6. **Config B-15**: R2 + Open Food Facts para fotos. ~3 h.
7. **Config B-13**: Sentry. ~30 min.
8. **Config B-14**: Upstash Redis. ~15 min.
9. **Fix B-17**: comprar dominio alternativo. ~15 min + wait DNS.

### Medio plazo (P2)

10. **Fix B-03/B-04**: dictionary de marcas + OFF integration.
11. **Fix B-06/B-07**: revisar filtros de ingesta por cadena.
12. **B-16**: contenido, FAQ, GSC, blog posts iniciales.

## Métricas de calidad reales

Antes de decir "listo para launch":

| Métrica | Actual | Target |
|---|---|---|
| Features completos (🟢) | 5/12 (42%, re-verificado 2026-12-14; +1 ⚫ retirado por decisión, B-19) | 10/12 (83%) |
| Cadenas con data | 7/8 target | 8/8 |
| Sucursales geo-tagged con zone | **954/954** ✅ (re-verificado 2026-12-14) | > 800 |
| Productos con imagen | 0% (re-verificado 2026-12-14: 0/50,795) | > 40% |
| LCP p75 | ~5.9s (sin re-medir 2026-12-14) | < 2.5s |
| Alerts en prod | 0 (sandbox, sin re-verificar 2026-12-14) | funcional para cualquier email |
| Analytics | ninguno (sin re-verificar 2026-12-14) | Plausible activo |

## Sobre el proceso

**Aprendizaje**: la métrica "12/12 features ✅" del doc anterior era engañosa porque
medía "spec entregado" no "producto funcional end-to-end". Marcar features como
completos porque su spec fue implementado no significa que el sistema funciona
para el usuario final.

**Nueva heurística**: cada feature tiene 3 dimensiones que hay que checkear:
1. **Código**: ¿la lógica está implementada?
2. **Data**: ¿los datos que la feature consume existen y son correctos?
3. **Config**: ¿todos los env vars y servicios externos están conectados?

Un feature es 🟢 solo si las 3 están OK.
