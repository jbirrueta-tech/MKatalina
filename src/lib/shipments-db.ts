/**
 * ============================================================================
 *  MKatalina · Envíos en la base: reglas compartidas · Fase 13 · Etapa 10
 * ============================================================================
 *
 *  toPublicShipment  → convierte una fila de Shipment (con paquetería e
 *                      historial) en lo que puede ver el CLIENTE.
 *  recomputeShipment → recalcula el estado y las fechas de un envío a partir
 *                      de su historial, y mantiene en línea el estado del
 *                      pedido.
 *
 *  POR QUÉ RECALCULAR EN LUGAR DE GUARDAR A MANO
 *  El estado actual de un envío es el de su evento MÁS RECIENTE; "enviado
 *  el" es la fecha del primer evento de salida; "entregado el", la del evento
 *  Entregado. Si la tienda corrige o borra un evento capturado por error,
 *  todo se vuelve a calcular y nunca queda un estado que contradiga al
 *  historial.
 *
 *  ESTADO DEL PEDIDO (Order.status) — se sincroniza solo:
 *    PREPARANDO                         → PROCESANDO
 *    ENVIADO / EN_TRANSITO / EN_REPARTO
 *    / INCIDENCIA                       → ENVIADO
 *    ENTREGADO                          → ENTREGADO
 *  (Los apartados no cambian: siguen COMPLETADO; su envío lleva su estado.)
 *
 *  SOLO SERVIDOR (`server-only`).
 * ============================================================================
 */

import "server-only";
import type { Carrier, Prisma, Shipment, ShipmentEvent } from "@prisma/client";
import {
  SHIPPED_STATUSES,
  buildTrackingLink,
  type PublicShipment,
  type ShipmentStatusValue,
} from "@/lib/shipment-status";

type ShipmentWithRelations = Shipment & {
  carrier: Carrier | null;
  events: ShipmentEvent[];
};

/** Lo que puede ver el cliente de un envío. */
export function toPublicShipment(shipment: ShipmentWithRelations): PublicShipment {
  const link = buildTrackingLink(shipment.carrier?.trackingUrlTemplate, shipment.trackingNumber);
  const events = [...shipment.events].sort(
    (a, b) => b.occurredAt.getTime() - a.occurredAt.getTime(),
  );
  return {
    status: shipment.status as ShipmentStatusValue,
    carrierName: shipment.carrier
      ? { es: shipment.carrier.nameEs, en: shipment.carrier.nameEn }
      : null,
    trackingNumber: shipment.trackingNumber,
    trackingUrl: link?.url ?? null,
    pasteNumber: link?.pasteNumber ?? false,
    shippedAt: shipment.shippedAt?.toISOString() ?? null,
    estimatedDeliveryAt: shipment.estimatedDeliveryAt
      ? shipment.estimatedDeliveryAt.toISOString().slice(0, 10)
      : null,
    deliveredAt: shipment.deliveredAt?.toISOString() ?? null,
    events: events.map((e) => ({
      status: e.status as ShipmentStatusValue,
      occurredAt: e.occurredAt.toISOString(),
      note: e.note,
    })),
  };
}

/** Estado del pedido que corresponde a un estado del envío. */
function orderStatusFor(status: ShipmentStatusValue): "PROCESANDO" | "ENVIADO" | "ENTREGADO" {
  if (status === "PREPARANDO") return "PROCESANDO";
  if (status === "ENTREGADO") return "ENTREGADO";
  return "ENVIADO";
}

/**
 * Recalcula estado y fechas del envío según su historial y, si es de un
 * pedido, sincroniza Order.status. Debe correr dentro de la misma
 * transacción que cambió el historial.
 */
export async function recomputeShipment(
  tx: Prisma.TransactionClient,
  shipmentId: string,
): Promise<void> {
  const shipment = await tx.shipment.findUniqueOrThrow({
    where: { id: shipmentId },
    include: { events: { orderBy: [{ occurredAt: "asc" }, { createdAt: "asc" }] } },
  });

  const events = shipment.events;
  const latest = events.at(-1);
  const status = (latest?.status ?? "PREPARANDO") as ShipmentStatusValue;
  const firstShipped = events.find((e) =>
    SHIPPED_STATUSES.includes(e.status as ShipmentStatusValue),
  );
  const delivered = [...events].reverse().find((e) => e.status === "ENTREGADO");

  await tx.shipment.update({
    where: { id: shipmentId },
    data: {
      status,
      shippedAt: firstShipped?.occurredAt ?? null,
      // Solo cuenta como entregado si el último estado es Entregado (si
      // después hubo una incidencia, ya no lo está).
      deliveredAt: status === "ENTREGADO" ? (delivered?.occurredAt ?? null) : null,
    },
  });

  if (shipment.orderId) {
    // Un pedido cancelado o sin pagar no se mueve por su envío.
    await tx.order.updateMany({
      where: { id: shipment.orderId, status: { in: ["PAGADO", "PROCESANDO", "ENVIADO", "ENTREGADO"] } },
      data: { status: orderStatusFor(status) },
    });
  }
}
