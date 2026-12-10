/**
 * ============================================================================
 *  MKatalina · Acciones PÚBLICAS de envíos · Fase 13 · Etapa 10
 * ============================================================================
 *
 *  getPublicShippingConfig → tarifas y zonas para el checkout y para
 *                            completar apartados (las usa useShippingConfig).
 *  trackShipment           → la página pública /rastreo: con el número de
 *                            pedido (o apartado) y el correo, devuelve el
 *                            seguimiento. Sirve sobre todo a quien compró
 *                            como invitado y no tiene "Mis pedidos".
 *
 *  SEGURIDAD de trackShipment
 *    - Pide número Y correo: el número solo no basta (es fácil de adivinar).
 *    - Si algo no coincide responde siempre lo mismo ("notFound"), para no
 *      revelar qué números existen.
 *    - Devuelve solo lo que el cliente ya sabe o necesita: estado, guía,
 *      fechas, historial, productos y la ciudad/país de destino. Nunca la
 *      calle, el teléfono, el costo real de la guía ni las notas internas.
 * ============================================================================
 */

"use server";

import { prisma } from "@/lib/prisma";
import { getShippingConfig } from "@/lib/shipping-config";
import { toPublicShipment } from "@/lib/shipments-db";
import { countryName } from "@/lib/countries";
import type { ShippingConfig } from "@/lib/shipping-rates";
import type { PublicTrackingResult } from "@/lib/shipment-status";

/** Configuración de tarifas para el navegador (no tiene nada privado). */
export async function getPublicShippingConfig(): Promise<ShippingConfig> {
  return getShippingConfig();
}

const ORDER_ID_REGEX = /^(MKTL|APTD)-[A-Z0-9-]{1,40}$/;

/** Seguimiento de un pedido o apartado con su número y el correo de compra. */
export async function trackShipment(input: {
  id: string;
  email: string;
  locale: string;
}): Promise<{ ok: true; result: PublicTrackingResult } | { ok: false; error: "notFound" | "invalid" }> {
  const id = String(input.id ?? "").trim().toUpperCase();
  const email = String(input.email ?? "").trim().toLowerCase();
  const lang = input.locale === "en" ? "en" : "es";
  if (!ORDER_ID_REGEX.test(id) || !email.includes("@") || email.length > 200) {
    return { ok: false, error: "invalid" };
  }

  try {
    if (id.startsWith("MKTL-")) {
      const order = await prisma.order.findUnique({
        where: { id },
        include: {
          items: { select: { nameSnapshot: true, quantity: true } },
          shipment: { include: { carrier: true, events: true } },
        },
      });
      // Pedidos PENDIENTES (pago sin confirmar) no se muestran.
      if (!order || order.email.toLowerCase() !== email || order.status === "PENDIENTE") {
        return { ok: false, error: "notFound" };
      }
      return {
        ok: true,
        result: {
          kind: "order",
          id: order.id,
          createdAt: order.createdAt.toISOString(),
          orderStatus: order.status,
          items: order.items.map((i) => ({ name: i.nameSnapshot, quantity: i.quantity })),
          destination: [order.city, order.state, countryName(order.country, lang)]
            .filter(Boolean)
            .join(", "),
          shippingLabel: order.shippingLabel,
          pickup: false,
          shipment: order.shipment ? toPublicShipment(order.shipment) : null,
        },
      };
    }

    const reservation = await prisma.reservation.findUnique({
      where: { id },
      include: {
        profile: { select: { email: true } },
        shipment: { include: { carrier: true, events: true } },
      },
    });
    if (!reservation || reservation.profile.email.toLowerCase() !== email) {
      return { ok: false, error: "notFound" };
    }
    const snapshot = (reservation.productSnapshot ?? {}) as { name?: unknown };
    const address = (reservation.shippingAddress ?? null) as Record<string, unknown> | null;
    const str = (key: string) => (address && typeof address[key] === "string" ? (address[key] as string) : "");
    return {
      ok: true,
      result: {
        kind: "reservation",
        id: reservation.id,
        createdAt: reservation.createdAt.toISOString(),
        orderStatus: reservation.status,
        items: [{ name: typeof snapshot.name === "string" ? snapshot.name : "", quantity: 1 }],
        destination: address
          ? [str("city"), str("state"), countryName(str("country") || "MX", lang)]
              .filter(Boolean)
              .join(", ")
          : "",
        shippingLabel: null,
        pickup: reservation.deliveryMethod === "pickup",
        shipment: reservation.shipment ? toPublicShipment(reservation.shipment) : null,
      },
    };
  } catch (error) {
    console.error("trackShipment:", error);
    return { ok: false, error: "notFound" };
  }
}
