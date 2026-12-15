import type { ChainParser } from "../../core/types";
import { fetchCarrefourFlyer } from "./fetcher";
import { parseCarrefourFlyer } from "./parser";

/**
 * @deprecated Retirado del registro (ver `../index.ts`) por B-19: el parser nunca
 * funcionó contra el sitio real de Carrefour (VTEX), solo contra un fixture de test.
 * Carrefour está cubierto al 100% vía PCL/SEPA. Ver specs/023-fix-carrefour-flyer-parser
 * para el detalle de la decisión (Opción A — retirar la fuente).
 */
export const carrefourParser: ChainParser = {
  chainId: "carrefour",
  fetch: fetchCarrefourFlyer,
  async *parse(raw, sourceUrl) {
    for (const item of parseCarrefourFlyer(raw, sourceUrl)) yield item;
  },
};
