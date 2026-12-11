/**
 * ============================================================================
 *  MKatalina · Identificadores de negocio · Fase 13 · Etapa 10B
 * ============================================================================
 *
 *  MKTL-… para pedidos y APTD-… para apartados. Vivía dentro de
 *  src/actions/paypal.ts; se movió aquí porque ahora también crea apartados
 *  la acción que guarda el carrito cuando no hay envío al país del cliente
 *  (src/actions/reservations.ts). Un archivo "use server" no puede exportar
 *  funciones normales, por eso va en src/lib.
 * ============================================================================
 */

/** Identificador de negocio con prefijo (MKTL- pedidos, APTD- apartados). */
export function makeBusinessId(prefix: "MKTL" | "APTD"): string {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}${Math.random()
    .toString(36)
    .substring(2, 6)
    .toUpperCase()}`;
}
