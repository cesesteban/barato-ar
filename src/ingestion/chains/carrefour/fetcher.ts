import { politeFetch } from "../../core/http";

const CARREFOUR_HOME = "https://www.carrefour.com.ar";

/**
 * @deprecated B-19 (specs/023-fix-carrefour-flyer-parser): esta fuente se retiró del
 * registro de ingesta (ver `../index.ts`). El fetcher encuentra el link al folleto
 * correctamente, pero el parser asociado (`./parser.ts`) nunca matcheó el markup real
 * del sitio (VTEX) — solo el de un fixture de test. Carrefour está cubierto al 100%
 * vía PCL/SEPA. Se deja el código como referencia histórica, sin uso activo.
 */
export async function fetchCarrefourFlyer(): Promise<{ raw: string; sourceUrl: string; capturedAt: Date }> {
  const overrideUrl = process.env.CARREFOUR_FLYER_URL;
  if (overrideUrl) {
    const res = await politeFetch(overrideUrl, { label: "carrefour.flyer" });
    if (!res.ok) throw new Error(`Carrefour flyer HTTP ${res.status}`);
    const raw = await res.text();
    return { raw, sourceUrl: overrideUrl, capturedAt: new Date() };
  }

  const promosUrl = `${CARREFOUR_HOME}/promociones`;
  const promoRes = await politeFetch(promosUrl, { label: "carrefour.promociones" });
  if (!promoRes.ok) throw new Error(`Carrefour promociones HTTP ${promoRes.status}`);
  const promoHtml = await promoRes.text();

  // El folleto semanal suele estar como link con "folleto" o "revista" en href.
  const match = promoHtml.match(/href="([^"]*(?:folleto|revista)[^"]*)"/i);
  const relative = match?.[1];
  if (!relative) {
    throw new Error("Carrefour: no se encontró link a folleto semanal en /promociones");
  }
  const flyerUrl = relative.startsWith("http") ? relative : `${CARREFOUR_HOME}${relative}`;

  const flyerRes = await politeFetch(flyerUrl, { label: "carrefour.flyer" });
  if (!flyerRes.ok) throw new Error(`Carrefour flyer HTTP ${flyerRes.status}`);
  const raw = await flyerRes.text();
  return { raw, sourceUrl: flyerUrl, capturedAt: new Date() };
}
