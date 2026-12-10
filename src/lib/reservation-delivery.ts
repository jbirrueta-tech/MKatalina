/**
 * ============================================================================
 *  MKatalina · Entrega al completar un apartado · Fase 13 · Etapas 5, 7 y 10
 * ============================================================================
 *
 *  Reglas de CÓMO recibe el cliente su pieza cuando paga el 80% restante:
 *
 *    - "pickup"   → recoge en tienda. Sin costo, sin dirección.
 *    - "shipping" → envío a domicilio, en México o en cualquier país. Necesita
 *                   un método de envío válido PARA ESE DESTINO y una dirección
 *                   completa. El envío se SUMA al cobro con las mismas tarifas
 *                   del checkout.
 *
 *  Lo usan los dos lados:
 *    - El modal (CompleteReservationModal) arma el objeto con estos tipos y
 *      calcula el total que muestra con completionShippingCost().
 *    - El servidor (acciones de src/actions/paypal.ts) lo vuelve a revisar
 *      con parseCompletionDelivery() y calcula el monto a cobrar por su
 *      cuenta: nunca usa un total que venga del navegador.
 *
 *  CAMBIO DE LA ETAPA 10: las tarifas ya no están en el código; ambas
 *  funciones reciben el ShippingConfig (de la base). El destino incluye el
 *  código postal, porque un método puede limitarse a ciertos CP (la entrega
 *  local en Mazatlán).
 *
 *  Sin secretos: se puede importar desde el navegador.
 * ============================================================================
 */

import { validateAddress, type ShippingAddress } from "@/lib/address";
import {
  getShippingCost,
  type ShippingConfig,
  type ShippingMethodId,
} from "@/lib/shipping-rates";

/** Dirección de envío de un apartado (la misma forma que la del checkout). */
export type DeliveryAddress = ShippingAddress;

/** Cómo se entrega la pieza al completar el apartado. */
export type CompletionDelivery =
  | { method: "pickup" }
  | {
      method: "shipping";
      shippingMethodId: ShippingMethodId;
      address: DeliveryAddress;
    };

/**
 * Costo del envío en pesos (0 si recoge en tienda, o si el método no aplica
 * al destino; en ese caso parseCompletionDelivery ya lo habría rechazado).
 */
export function completionShippingCost(
  config: ShippingConfig,
  delivery: CompletionDelivery,
): number {
  if (delivery.method !== "shipping") return 0;
  return getShippingCost(config, delivery.address, delivery.shippingMethodId) ?? 0;
}

/**
 * Revisa lo que mandó el navegador. Devuelve la entrega limpia (teléfono ya
 * con lada), o null si no es válida (el servidor responde "invalid" y NO
 * cobra).
 */
export function parseCompletionDelivery(
  config: ShippingConfig,
  raw: unknown,
): CompletionDelivery | null {
  if (typeof raw !== "object" || raw === null) return null;
  const input = raw as Record<string, unknown>;

  if (input.method === "pickup") return { method: "pickup" };

  if (input.method === "shipping") {
    if (typeof input.shippingMethodId !== "string") return null;

    const checked = validateAddress(input.address);
    if (!checked.ok) return null;

    // El método debe ofrecerse para ESE destino (país, zona y CP).
    if (getShippingCost(config, checked.data, input.shippingMethodId) === null) {
      return null;
    }

    return {
      method: "shipping",
      shippingMethodId: input.shippingMethodId,
      address: checked.data,
    };
  }

  return null;
}
