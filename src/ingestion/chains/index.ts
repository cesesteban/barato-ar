import type { ChainParser } from "../core/types";

/**
 * Registro de parsers por slug de cadena.
 * F003 (ingesta de folleto) no tiene cadenas activas: el parser de Carrefour
 * nunca funcionó contra el sitio real (B-19, specs/023-fix-carrefour-flyer-parser)
 * y se retiró. Carrefour está cubierto al 100% vía F004 (PCL/SEPA).
 * F004 registra "pcl" para Precios Claros por separado (ver pcl/runner.ts).
 */
const REGISTRY: Record<string, ChainParser> = {};

export async function getChainParser(chainSlug: string): Promise<ChainParser | null> {
  return REGISTRY[chainSlug.toLowerCase()] ?? null;
}

export function listRegisteredChains(): string[] {
  return Object.keys(REGISTRY);
}
