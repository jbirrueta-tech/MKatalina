/**
 * ============================================================================
 *  MKatalina · Acciones de servidor: ADMIN · Fase 13 · Etapas 3C, 5 y 6B
 * ============================================================================
 *
 *  Acciones solo para administradores. Cada una verifica isCurrentUserAdmin()
 *  en el servidor (defensa en profundidad). Cubre PEDIDOS y APARTADOS:
 *  listar y cambiar estado.
 *
 *  CAMBIO DE LA ETAPA 3C — los cambios de estado mueven el STOCK:
 *    Pedidos:
 *      - a CANCELADO (desde cualquier otro) → las piezas vuelven al stock.
 *      - de CANCELADO a otro estado → se vuelven a restar, solo si alcanzan;
 *        si alguna no alcanza, el estado se guarda igual y se avisa con
 *        `stockShortage: true` para revisarlo a mano.
 *      - entre estados no cancelados (PAGADO → ENVIADO…) → sin cambios.
 *    Apartados: las reglas de src/lib/inventory.ts
 *      (applyReservationStockChange): COMPLETADO resta 1 pieza; deshacer un
 *      completado la devuelve.
 *  Todo dentro de una transacción: el estado y el stock cambian juntos.
 *
 *  CAMBIO DE LA ETAPA 10 — LOS ENVÍOS SE MUDARON A /admin/envios:
 *    - Se quitaron shipOrder y shipReservation, y updateOrderStatus ya no
 *      acepta ENVIADO ni ENTREGADO: esos estados los pone el HISTORIAL del
 *      envío (src/actions/admin-shipping.ts), que además guarda guía, fechas,
 *      costo real y avisa al cliente en cada cambio.
 *    - getAllOrders / getAllReservations devuelven el resumen del envío
 *      (estado, paquetería y guía) desde la tabla shipments.
 *
 *  CAMBIO DE LA ETAPA 5 — getAllReservations trae también la ENTREGA de los
 *  apartados completados: método (recoger / envío), costo y dirección de
 *  envío, y si el resto se pagó EN LÍNEA (completionPaypalOrderId) o el
 *  admin lo marcó completado a mano (pago en tienda).
 * ============================================================================
 */

"use server";

import { prisma } from "@/lib/prisma";
import { isCurrentUserAdmin } from "@/lib/auth";
import type { DeliveryAddress } from "@/lib/reservation-delivery";
import {
  restoreStock,
  decrementStockIfAvailable,
  applyReservationStockChange,
} from "@/lib/inventory";

/* ─────────────────────────── PEDIDOS ─────────────────────────── */

const ORDER_STATUSES = [
  "PENDIENTE",
  "PAGADO",
  "PROCESANDO",
  "ENVIADO",
  "ENTREGADO",
  "CANCELADO",
] as const;
type OrderStatusValue = (typeof ORDER_STATUSES)[number];

interface AdminOrder {
  id: string;
  createdAt: string;
  customerName: string;
  email: string;
  itemCount: number;
  total: number;
  status: string;
  /** Resumen del envío (Etapa 10); null = aún no se registra. */
  shipmentStatus: string | null;
  carrierName: string | null;
  trackingNumber: string | null;
}

export async function getAllOrders(): Promise<AdminOrder[]> {
  if (!(await isCurrentUserAdmin())) return [];

  const rows = await prisma.order.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      items: true,
      shipment: { select: { status: true, trackingNumber: true, carrier: { select: { nameEs: true } } } },
    },
  });

  return rows.map((order) => ({
    id: order.id,
    createdAt: order.createdAt.toISOString(),
    customerName: `${order.firstName} ${order.lastName}`.trim(),
    email: order.email,
    itemCount: order.items.reduce((sum, i) => sum + i.quantity, 0),
    total: order.total,
    status: order.status,
    shipmentStatus: order.shipment?.status ?? null,
    carrierName: order.shipment?.carrier?.nameEs ?? null,
    trackingNumber: order.shipment?.trackingNumber ?? null,
  }));
}

/** Respuesta de los cambios de estado de pedidos. */
type OrderChangeResult = {
  success: boolean;
  stockShortage?: boolean;
  /** Estado que tenía antes (para decidir si se manda correo). */
  previousStatus?: string;
};

/**
 * Cambia el estado de un pedido y ajusta el stock si entra o sale de
 * CANCELADO (ver la cabecera). Uso interno: no se exporta, así que solo la
 * llama updateOrderStatus, que ya verificó que eres admin.
 */
async function changeOrderStatus(
  orderId: string,
  newStatus: OrderStatusValue,
): Promise<OrderChangeResult> {
  try {
    let previousStatus = "";
    const stockShortage = await prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: orderId },
        include: { items: { select: { productSlug: true, quantity: true } } },
      });
      if (!order) throw new Error("Pedido no encontrado");
      previousStatus = order.status;

      const lines = order.items.map((i) => ({
        slug: i.productSlug,
        quantity: i.quantity,
      }));
      let shortage = false;

      if (order.status !== "CANCELADO" && newStatus === "CANCELADO") {
        // Se cancela: las piezas regresan al inventario.
        await restoreStock(tx, lines);
      } else if (order.status === "CANCELADO" && newStatus !== "CANCELADO") {
        // Se reactiva: volver a restar solo lo que alcance.
        for (const line of lines) {
          const ok = await decrementStockIfAvailable(tx, line.slug, line.quantity);
          if (!ok) shortage = true;
        }
      }

      await tx.order.update({
        where: { id: orderId },
        data: { status: newStatus },
      });
      return shortage;
    });

    return { success: true, stockShortage, previousStatus };
  } catch (error) {
    console.error("changeOrderStatus:", error);
    return { success: false };
  }
}

/**
 * Cambia el estado de un pedido desde el selector del panel.
 * ENVIADO y ENTREGADO NO se aceptan aquí (Etapa 10): los pone el historial
 * del envío en /admin/envios/[id], que exige paquetería y guía.
 */
export async function updateOrderStatus(
  orderId: string,
  status: string,
): Promise<{ success: boolean; stockShortage?: boolean }> {
  if (!(await isCurrentUserAdmin())) return { success: false };
  if (!ORDER_STATUSES.includes(status as OrderStatusValue)) {
    return { success: false };
  }
  const newStatus = status as OrderStatusValue;
  if (newStatus === "ENVIADO" || newStatus === "ENTREGADO") return { success: false };

  const result = await changeOrderStatus(orderId, newStatus);
  return { success: result.success, stockShortage: result.stockShortage };
}

/* ─────────────────────────── APARTADOS ─────────────────────────── */

// Solo los estados que SE GUARDAN. "EXPIRADO" no se pone a mano: se calcula.
const RESERVATION_STATUSES = ["ACTIVO", "COMPLETADO", "CANCELADO"] as const;
type ReservationStatusValue = (typeof RESERVATION_STATUSES)[number];

interface AdminReservation {
  id: string;
  createdAt: string;
  customerName: string;
  email: string;
  productName: string;
  depositAmount: number;
  remainingAmount: number;
  /** Estado guardado (editable): ACTIVO | COMPLETADO | CANCELADO */
  status: string;
  /** Estado efectivo (incluye EXPIRADO si venció estando activo) */
  effectiveStatus: string;
  expiresAt: string;
  /** "pickup" | "shipping" | null (se llena al completar). */
  deliveryMethod: string | null;
  /** Slug del método de envío (shipping_methods) o null. */
  shippingMethodId: string | null;
  /** Costo del envío cobrado (0 si recoge o si aún no se completa). */
  shippingCost: number;
  /** Dirección congelada al completar con envío; null si no aplica. */
  shippingAddress: DeliveryAddress | null;
  completedAt: string | null;
  /** true si el resto se cobró con PayPal; false si se marcó a mano. */
  paidOnline: boolean;
  /** Resumen del envío de la pieza (Etapa 10); null = aún no se registra. */
  shipmentStatus: string | null;
  carrierName: string | null;
  trackingNumber: string | null;
  /** Nombre del método de envío pagado (de la tabla shipping_methods). */
  shippingMethodLabel: string | null;
}

export async function getAllReservations(): Promise<AdminReservation[]> {
  if (!(await isCurrentUserAdmin())) return [];

  const rows = await prisma.reservation.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      profile: { select: { firstName: true, lastName: true, email: true } },
      shipment: { select: { status: true, trackingNumber: true, carrier: { select: { nameEs: true } } } },
    },
  });
  const methods = await prisma.shippingMethod.findMany({ select: { slug: true, nameEs: true } });
  const methodName = new Map(methods.map((m) => [m.slug, m.nameEs]));

  const now = Date.now();

  return rows.map((r) => {
    // El nombre del producto vive dentro del snapshot JSON.
    const snapshot = r.productSnapshot as unknown as { name?: string };
    const productName = typeof snapshot?.name === "string" ? snapshot.name : "";

    // "expirado" se calcula: activo + ya pasó la fecha de vencimiento.
    const isExpired = r.status === "ACTIVO" && r.expiresAt.getTime() < now;

    return {
      id: r.id,
      createdAt: r.createdAt.toISOString(),
      customerName: `${r.profile?.firstName ?? ""} ${r.profile?.lastName ?? ""}`.trim(),
      email: r.profile?.email ?? "",
      productName,
      depositAmount: r.depositAmount,
      remainingAmount: r.remainingAmount,
      status: r.status,
      effectiveStatus: isExpired ? "EXPIRADO" : r.status,
      expiresAt: r.expiresAt.toISOString(),
      deliveryMethod: r.deliveryMethod,
      shippingMethodId: r.shippingMethodId,
      shippingCost: r.shippingCost,
      shippingAddress: (r.shippingAddress as unknown as DeliveryAddress | null) ?? null,
      completedAt: r.completedAt ? r.completedAt.toISOString() : null,
      paidOnline: r.completionPaypalOrderId !== null,
      shipmentStatus: r.shipment?.status ?? null,
      carrierName: r.shipment?.carrier?.nameEs ?? null,
      trackingNumber: r.shipment?.trackingNumber ?? null,
      shippingMethodLabel: r.shippingMethodId
        ? (methodName.get(r.shippingMethodId) ?? r.shippingMethodId)
        : null,
    };
  });
}

/**
 * Cambia el estado de un apartado y aplica su efecto en el stock
 * (COMPLETADO resta 1 pieza; deshacer un completado la devuelve).
 */
export async function updateReservationStatus(
  reservationId: string,
  status: string,
): Promise<{ success: boolean; stockShortage?: boolean }> {
  if (!(await isCurrentUserAdmin())) return { success: false };
  if (!RESERVATION_STATUSES.includes(status as ReservationStatusValue)) {
    return { success: false };
  }
  const newStatus = status as ReservationStatusValue;

  try {
    const stockShortage = await prisma.$transaction(async (tx) => {
      const row = await tx.reservation.findUnique({
        where: { id: reservationId },
      });
      if (!row) throw new Error("Apartado no encontrado");

      const snapshot = row.productSnapshot as unknown as { slug?: string };
      const { stockShortage: shortage } = await applyReservationStockChange(tx, {
        slug: typeof snapshot?.slug === "string" ? snapshot.slug : "",
        from: row.status,
        to: newStatus,
        expiresAt: row.expiresAt,
      });

      await tx.reservation.update({
        where: { id: reservationId },
        data: {
          status: newStatus,
          // Al marcar COMPLETADO, registramos la fecha de completado.
          ...(newStatus === "COMPLETADO" ? { completedAt: new Date() } : {}),
        },
      });
      return shortage;
    });

    return { success: true, stockShortage };
  } catch (error) {
    console.error("updateReservationStatus:", error);
    return { success: false };
  }
}
