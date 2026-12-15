# Estado actual del proyecto

Snapshot original al **2026-09-13 · commit `4990cfe`**, re-verificado parcialmente
el **2026-12-14 · HEAD `f46c36d`** contra Neon prod (`pnpm tsx scripts/audit-data.ts`
+ `pnpm tsx scripts/audit-zones.ts`). Basado en auditoría real —
ver [AUDIT.md](AUDIT.md) para el detalle metodológico.

## TL;DR

**Un MVP funcional, con el bug crítico de zonas ya resuelto, pero con otros bugs pendientes antes del launch público.**

- ✅ Deploy en producción (`barato-ar.vercel.app`)
- ✅ 11 cadenas con **50.8k productos + 428k precios** en Neon (creció desde 47k/121k del snapshot de septiembre)
- ✅ **B-01 resuelto** (commit `0132b04`, 2026-11-08): 954/954 stores con `zone_id` seteado, re-verificado 2026-12-14 → "En tu zona" ya puebla
- 🟡 12 features implementados, ahora 5/12 realmente completos end-to-end (subió de 4/12 al resolverse B-01); F003 pasa a ⚫ retirado (B-19 Opción A), no cuenta como completo ni como roto
- ✅ **B-19 resuelto** (2026-12-14, Opción A): el parser de folleto Carrefour nunca funcionó contra el sitio real (VTEX, no fixture) — se retiró la fuente; Carrefour ya está 100% cubierto vía PCL. Ver `specs/023-fix-carrefour-flyer-parser/` y B-19 en AUDIT.md
- ✅ **B-20 resuelto** (2026-12-14): el cron diario de ingesta PCL/SEPA (`ingest-pcl.yml`) venía fallando **todos los días desde al menos 2026-10-14** por una incompatibilidad `undici@8.10.2` (requiere Node ≥22.19.0) vs `node-version: 20` fijado en los workflows. Reproducido y confirmado en Docker. Fix: `node-version: 22` en todos los workflows + `engines.node` corregido en `package.json`. **Pendiente de push** para que el cron real vuelva a andar — ver B-20 en AUDIT.md
- 🔴 Home LCP 5.9s (target 2.5s) — sin re-medir esta sesión
- ⚫ Sin dominio propio, sin fotos, sin analytics, alerts en sandbox Resend — sin re-verificar esta sesión

**Distancia estimada al launch público**: ~15-20 h de trabajo (fixes P0 restantes + configs P0-P1). B-01 ya no es parte de esa cuenta.

## Sistema de scoring

Cada feature/componente evaluado en **3 dimensiones**:

- **Código**: ¿la lógica está implementada?
- **Data**: ¿los datos que consume existen y son correctos?
- **Config**: ¿los env vars y servicios externos están conectados?

Estado: 🟢 Completo · 🟡 Parcial · 🔴 Roto · ⚫ No implementado / no configurado.

## Features (F001–F012 + F013–F017)

### Foundation

| # | Feature | Código | Data | Config | Estado |
|---|---|---|---|---|---|
| F001 | Foundation scaffold | 🟢 | — | 🟢 | 🟢 |
| F002 | Design system | 🟢 | — | 🟢 | 🟢 |

### Ingesta

| # | Feature | Código | Data | Config | Estado |
|---|---|---|---|---|---|
| F003 | Ingesta folletos | ⚫ (retirado por decisión, B-19 Opción A) | ⚫ (fuente no mantenida) | ⚫ | ⚫ Retirado — necesidad de data de Carrefour cubierta por F004/PCL, no por esta feature |
| F004 | Ingesta SEPA (v2) | 🟢 | 🟡 (7/8 cadenas, calidad variable; volumen creció a 428k precios) | 🟢 | 🟡 |

### Domain features

| # | Feature | Código | Data | Config | Estado |
|---|---|---|---|---|---|
| F005 | Normalizer | 🟢 | 🟡 (0 candidatos encolados) | 🟢 | 🟡 |
| F006 | Búsqueda | 🟢 | 🟡 (nombres truncados) | 🟢 | 🟡 |
| F007 | Comparación producto | 🟢 | 🟢 (zone_id resuelto, B-01, re-verificado 2026-12-14) | 🟢 | 🟢 |
| F008 | Feed ofertas | 🟢 | 🟡 (filtros ok, data limitada) | 🟢 | 🟢 |
| F009 | Alertas email | 🟢 | ⚫ (0 alerts) | 🔴 (Resend sandbox) | 🔴 |
| F010 | Charts historial | 🟢 | 🟡 (1 día de data) | 🟢 | 🟢 |
| F011 | Community reports | 🟢 | ⚫ (0 reports) | 🟡 (sin Turnstile) | 🟡 |
| F012 | SEO + performance | 🟢 | 🟢 | 🔴 (LCP 5.9s) | 🟡 |

### Post-MVP shipped (F013–F017)

Todos code-complete y mergeados:

| # | Descripción | Estado |
|---|---|---|
| F013 | PCL pipeline reescrito para SEPA real | 🟢 |
| F014 | Deep links delivery con afiliados | 🟢 |
| F015 | Zone picker + localStorage + geolocation | 🟢 |
| F016 | 18 localidades GBA fine-grained | 🟢 |
| F017 | Zone propagation across pages (7 sub-fixes) | 🟢 |
| F019 | "Ir a la tienda" externo (VTEX + custom + F014 reuso + Google fallback + tracking) | 🟢 |
| F020 | Calidad de nombres (brand-catalog + text-cleanup extendido + repopulate 47k) | 🟢 |

**Score real global (2026-09-13)**:
- 🟢 Completos: **6/17** (F001, F002, F008, F010, F013-F017 counted como 1)
- 🟡 Parciales: **8/17**
- 🔴 Bloqueados: **3/17** (F007, F009, F012)

**Re-verificado 2026-12-14**: F007 pasa de 🔴 a 🟢 (B-01 resuelto); F003 pasa de 🟡 a ⚫ (B-19 resuelto, Opción A — fuente flyer retirada, no cuenta como completa ni rota) → **7/17 🟢 · 7/17 🟡 · 2/17 🔴 (F009, F012) · 1/17 ⚫ (F003)**. El resto de F001-F017 no se re-auditó a fondo esta sesión, solo se confirmó data real + B-01/B-19.

## Data en producción (Neon)

Snapshot original (2026-09-13):

```
chains: 11             stores (real): 954
zones: 33              stores (geo-tagged): 954
products: 47,116       stores con zone_id: 0    ← BUG
prices: 121,061        alerts: 0
price_history: 121,061 reports: 0
                       ingestion_runs: 7
```

**Re-verificado 2026-12-14**:

```
chains: 11             stores (real): 954
zones: 33              stores (geo-tagged): 954
products: 50,795       stores con zone_id: 954 (0 sin)  ← B-01 RESUELTO
prices: 428,436        alerts: 0
price_history: 428,436 reports: 0
                       ingestion_runs: 22
```

### Distribución por cadena

Original (2026-09-13) → **re-verificado 2026-12-14**:

| Cadena | Sucursales | Productos | Precios | Estado data |
|---|---|---|---|---|
| carrefour | 35 | 33,590 → **36,478** | 34,956 → **137,237** | 🟢 completo vía PCL/SEPA (la ingesta de *flyer* nunca aportó data real, B-19) |
| coto | 106 | 14,255 → **15,499** | 26,598 → **106,605** | 🟢 completo |
| disco | 37 | 9,448 → **9,678** | 19,028 → **58,753** | 🟢 completo |
| jumbo | 23 | 9,975 → **10,225** | 14,268 → **47,635** | 🟢 completo |
| vea | 17 | 7,564 → **7,903** | 11,456 → **36,421** | 🟢 completo |
| dia | 734 | 4,367 → **4,711** | 7,580 → **20,124** | 🟡 ratio anómalo prod/sucursal, sin resolver |
| la-anonima | 2 | 7,052 → **7,986** | 7,175 → **21,661** | 🟡 sigue en 2 sucursales, sin resolver |
| farmacity | — | — | — | ⚫ no en SEPA |
| changomas | — | — | — | ⚫ mapping wrong / no ingest |
| pedidosya | — | — | — | ⚫ deep-link only |
| rappi | — | — | — | ⚫ deep-link only |

**Última ingesta** (original): dia · status=partial · 17,294 rows · 2026-09-13T01:16Z.
**Última ingesta** (re-verificado 2026-12-14): carrefour · source=flyer · status=**failed** · 0 rows · 2026-11-11T14:13Z — fuente retirada el mismo día (B-19, Opción A), no vuelve a correr. Última corrida PCL exitosa de todas las cadenas: 2026-11-09.

## Bugs actuales (top priorizados)

Detalle completo en [AUDIT.md](AUDIT.md).

### 🔴 P0 — bloquean launch

- **B-10** · Alerts en modo sandbox Resend (solo envía a mi email) — sin re-verificar 2026-12-14
- **B-12** · Analytics NO configurado (sin métricas de tracción) — sin re-verificar 2026-12-14
- **B-17** · Sin dominio propio (bloquea Resend + branding) — sin re-verificar 2026-12-14

### 🟡 P1 — impacto grande en calidad

- **B-02** · Home LCP 5.9s vs target 2.5s — sin re-medir 2026-12-14
- **B-08** · 0% de productos con imagen — re-verificado 2026-12-14: 0/50,795
- **B-13** · Sentry NO configurado — sin re-verificar 2026-12-14
- **B-14** · Upstash Redis NO configurado — sin re-verificar 2026-12-14
- **B-15** · R2 NO configurado — sin re-verificar 2026-12-14

### 🟢 RESUELTOS

- **B-01** · Todos los stores con `zone_id = NULL` — ✅ **RESUELTO** (commit `0132b04`, 2026-11-08; re-verificado 2026-12-14: 954/954 con zone_id)
- **B-18** · Store links con prefijo "S/d " rompen búsqueda en Carrefour/VTEX — fix en `src/lib/store-links.ts` (`cleanForVTEX`) + tests ✅
- **B-19** · Ingesta de folleto Carrefour (fuente `flyer`, no PCL) nunca funcionó contra el sitio real — `parseCarrefourFlyer()` busca markup `article.product-card` que no existe en el VTEX real (usa `valtech-carrefourar-offline-promotions-0-x-*`), escrito y testeado solo contra fixture local. **✅ RESUELTO (Opción A, 2026-12-14)**: se retiró la fuente en vez de reescribirla — Carrefour ya está 100% cubierto vía PCL/SEPA. Código marcado `@deprecated` (no borrado), cron deshabilitado. Ver `specs/023-fix-carrefour-flyer-parser/`.
- **B-20** · El cron diario `ingest-pcl.yml` (pipeline principal de precios) falla **todos los días desde al menos 2026-10-14** — `undici@8.10.2` requiere Node ≥22.19.0, todos los workflows fijaban `node-version: 20`. Reproducido y confirmado en Docker (crash exacto en `node:20`, OK en `node:22`). **✅ RESUELTO (2026-12-14)**: `node-version: 22` en todos los workflows + `engines.node` corregido en `package.json`. ⚠️ **Pendiente de push a `main`** para que el cron real deje de fallar — hasta que eso pase, los precios no se refrescan automáticamente.

### 🟢 P2 — mejoras iterativas

- **B-03** · Nombres truncados en algunas cadenas (SEPA source data)
- **B-04** · Marcas truncadas (SEPA source data)
- **B-05** · Sitemap 4.2 MB (podría split)
- **B-06** · La Anónima solo 2 sucursales — re-verificado 2026-12-14: sigue en 2
- **B-07** · Día partial (734 stores, solo ~4.7k productos) — re-verificado 2026-12-14: sin cambios
- **B-09** · Search devuelve nombres feos (efecto de B-03)
- **B-11** · Reports sin Turnstile antispam
- **B-16** · Contenido/blog vacío

## Infraestructura

| Servicio | Estado |
|---|---|
| Vercel Hobby | 🟢 activo, auto-deploy on push a main |
| Neon Postgres | 🟢 activo, `pg_trgm` + `vector` habilitadas |
| GitHub | 🟢 repo privado `cesesteban/barato-ar` |
| GitHub Actions | 🟢 8 workflows configurados |
| Resend | 🟡 API key OK, modo sandbox |
| Cloudflare R2 | ⚫ NO configurado (bloquea fotos) |
| Upstash Redis | ⚫ NO configurado (usa stub in-memory) |
| Sentry | ⚫ NO configurado |
| Plausible | ⚫ NO configurado |
| Dominio propio | ⚫ NO — `barato.ar` ocupado |
| MailPit (dev) | 🟢 local via docker-compose |

## Performance

Medidas reales (curl, primer request tras cold Neon):

| Ruta | Tiempo | Tamaño | Estado |
|---|---|---|---|
| `/` (home) | 5.9s | 78 KB | 🔴 sobre budget |
| `/ofertas` | 1.4s | 99 KB | 🟢 |
| `/buscar?q=cerveza` | 0.7s | 60 KB | 🟢 |
| `/producto/[slug]` | ~1s | ~150 KB | 🟢 |
| `/tienda/coto` | 2.6s | 122 KB | 🟡 |
| `/tienda/carrefour` | 1.1s | 139 KB | 🟢 |
| `/sitemap.xml` | 1.3s | 4.26 MB | 🟡 (peso) |

Budget de constitución: LCP < 2.5s p75 mobile 4G. **La home rompe el budget**.

## Tests

**Total**: 246 unit tests pasando (`pnpm test`) + 12 E2E tests de navegación saliente (`tests/e2e/product-outbound-links.spec.ts`) vs producción.

**Cobertura**:
- ✅ Ingesta PCL: schemas, zones, geo, EAN dedup
- ✅ Comparison: bucketing, dedup por chain
- ✅ Deep links: URLs con/sin afiliado, cleanup queries SEPA
- ✅ Zone catalog: 33 zonas, nearest matching
- ✅ Utils: tokens HMAC, format-price, promo parsing
- ✅ E2E: Playwright configurado — `tests/e2e/product-outbound-links.spec.ts` (12 tests vs `barato-ar.vercel.app`, cobertura: "Ir a la tienda" por chain + delivery PY/Rappi/ML + click abre pestaña + rel nofollow/noopener)
- ⚫ Visual regression: no configurado

## Deuda técnica reconocida

Ordenada por impacto:

1. **Fix B-01** (zone_id NULL) — bloquea el flujo core de "productos cerca tuyo"
2. **Setup dominio + Resend prod** — habilita monetización futura + alerts reales
3. **Profile LCP home** — puede requerir cache Upstash + query dedicada + Suspense
4. **Photo scraping (OFF + R2)** — cambia percepción del sitio de "wireframe" a "producto real"
5. **Dictionary de marcas AR + OFF cross-ref** — arregla nombres/marcas truncados
6. **Content**: FAQ + 3-5 blog posts SEO — necesario para tracción orgánica
7. **Turnstile antispam** en /reportar — necesario si abrimos community reports públicamente
8. **Rate limiting** en `/api/*` — necesario si tenemos volumen
9. **E2E tests** con Playwright — para regressions cuando la superficie crezca

## Métricas objetivo pre-launch

Para poder decir "listo para lanzamiento público":

| Métrica | Actual | Target | Bloqueador |
|---|---|---|---|
| Features 🟢 completos | 7/17 (41%, re-verificado 2026-12-14) | ≥13/17 (76%) | Fixes P0 |
| Cadenas con data completa | 5/8 SEPA | ≥7/8 | Re-ingest día + la-anonima |
| Sucursales con zone_id | **954/954** ✅ (re-verificado 2026-12-14) | ≥800/954 | — (B-01 resuelto) |
| Productos con imagen | 0% (re-verificado 2026-12-14: 0/50,795) | ≥40% | R2 + OFF |
| LCP p75 mobile | 5.9s (sin re-medir 2026-12-14) | <2.5s | B-02 |
| Alerts funcional prod | ❌ (sin re-verificar 2026-12-14) | ✅ | Dominio + Resend |
| Analytics activo | ❌ (sin re-verificar 2026-12-14) | ✅ | Plausible env |
| Al menos 1 canal afiliado | ⚫ (sin re-verificar 2026-12-14) | ✅ | MLA registration |
| Ingesta flyer Carrefour | ✅ Resuelto — fuente retirada (B-19 Opción A, 2026-12-14) | N/A | — (Carrefour cubierto 100% vía PCL) |

## Roadmap sugerido a la luz del audit

**Semana 1 (P0)**:
1. Fix B-01 (zone_id) + repopular via script + re-verify → 1h
2. Registrar dominio alternativo (`barato.com.ar` o `baratos.ar` en Cloudflare Registrar) → 30min + wait DNS
3. Verificar dominio en Resend → 30min + wait DNS
4. Registrarse en MLA Afiliados + pegar ID en Vercel → 20min
5. Activar Plausible → 10min
6. Re-ingest día completo → 30min

**Semana 2 (P1)**:
7. Configurar R2 → 30min
8. Implementar photo scraping via OFF (script cron) → 3h
9. Configurar Sentry + Upstash → 45min
10. Profile + fix LCP de la home → 2-3h
11. Publicar el sitio con dominio nuevo → activar

**Semana 3+ (P2)**:
12. Dictionary de marcas + OFF cross-ref → 4h
13. Turnstile en /reportar → 30min
14. Rate limit `/api/*` → 1h
15. Blog posts iniciales → 4-6h de contenido
16. Google Search Console + Bing → 20min

## Cambios desde el doc anterior

Este documento reemplaza al anterior "12/12 ✅" que era optimista.

**Diferencias clave (versión 2026-09-13)**:
- Sistema de scoring en 3 dimensiones (código/data/config) en vez de solo "spec entregado"
- Bugs enumerados con IDs para trazabilidad
- Data real de Neon incluida (contradice varios supuestos anteriores)
- Distancia real al launch estimada en horas de trabajo, no vagamente
- Referencia cruzada con [AUDIT.md](AUDIT.md) para el detalle

**Re-verificación 2026-12-14** (gap de ~3 meses sin actualizar este doc pese a la regla de documentación viva del CLAUDE.md — varios commits de noviembre no se reflejaron):
- **B-01 confirmado resuelto**: commit `0132b04` (2026-11-08) arregló `zone_id NULL`; re-verificado hoy con `pnpm tsx scripts/audit-zones.ts` → 954/954 stores con zone_id. F007 sube de 🔴 a 🟢.
- **Data creció**: de 47k a 50.8k productos, de 121k a 428k precios, de 7 a 22 `ingestion_runs`.
- **B-19 detectado y resuelto en la misma sesión**: ingesta de flyer Carrefour nunca funcionó contra el sitio real — el parser fue escrito solo contra el fixture de test. Se validó y descartó un fix parcial de `fetcher.ts` (no resolvía el problema de fondo). Tras evaluar 3 opciones en `specs/023-fix-carrefour-flyer-parser/` (retirar / reescribir / dejar documentado), se eligió **Opción A**: retirar la fuente (`REGISTRY` vacío, código marcado `@deprecated`, cron deshabilitado, tests `.skip`) — Carrefour ya está 100% cubierto vía PCL. `pnpm typecheck` + `pnpm test` (240 passed, 6 skipped) + `pnpm build` validados.
- **No re-verificado** esta sesión: LCP, Resend/dominio, Sentry, Upstash, R2, Plausible, afiliados — siguen como estaban en el snapshot de septiembre salvo evidencia en contrario.
- Fuente: `pnpm tsx scripts/audit-data.ts` + `pnpm tsx scripts/audit-zones.ts` contra Neon prod, `git log` para fechas de commits. Ver detalle completo en [AUDIT.md](AUDIT.md).
