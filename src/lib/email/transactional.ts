/**
 * ============================================================================
 *  MKatalina · Correos al cliente: buscar datos y enviar · Fase 13 · Etapas 6A, 6B y 7
 * ============================================================================
 *
 *  Une las tres piezas del sistema de correos:
 *    1. Lee de la base el pedido o apartado (Prisma).
 *    2. Arma el correo con la plantilla (src/lib/email/templates.ts).
 *    3. Lo manda con Resend (src/lib/email/send.ts).
 *
 *  Quién las llama (siempre dentro de after() de Next.js, para no hacer
 *  esperar a nadie):
 *    - Confirmaciones de compra → acciones de cobro de src/actions/paypal.ts.
 *    - Avisos de envío (Etapa 10) → addShipmentEvent, en
 *      src/actions/admin-shipping.ts: un correo por cada cambio de estado.
 *
 *  ETAPA 7: las direcciones llevan el país, y el nombre del método de envío
 *  sale de src/lib/shipping-rates.ts (incluye el internacional).
 *
 *  IDIOMA: los pedidos guardan su idioma (order.locale). Desde la Etapa 6B
 *  los apartados también (reservation.locale); los apartados anteriores a
 *  esa etapa quedaron en "es".
 *
 *  Ninguna función lanza errores: si algo falla (el pedido no aparece, Resend
 *  no responde…), se anota en la consola y listo. Un correo nunca debe
 *  deshacer ni bloquear una compra.
 *
 *  ¿Por qué se lee de la BASE y no se reciben los datos ya armados? Porque la
 *  base tiene la versión final y confiable (precios cobrados, dirección
 *  congelada). Así el correo dice exactamente lo que quedó registrado.
 * ============================================================================
 */

import "server-only";
import { prisma } from "@/lib/prisma";
import { sendEmail, getSiteUrl } from "./send";
import { toEmailLocale } from "./layout";
import { methodLabel } from "@/lib/shipping-config";
import {
  orderConfirmationEmail,
  reservationDepositEmail,
  reservationCompletedEmail,
  shipmentUpdateEmail,
  reservationHoldEmail,
  type EmailAddress,
} from "./templates";
import { buildTrackingLink, formatEstimatedDate } from "@/lib/shipment-status";


/** Datos del producto guardados en el snapshot JSON del apartado. */
function readSnapshot(snapshot: unknown): { name: string; price: number } {
  const s = (snapshot ?? {}) as { name?: unknown; price?: unknown };
  return {
    name: typeof s.name === "string" ? s.name : "",
    price: typeof s.price === "number" ? s.price : 0,
  };
}

/** Dirección guardada como JSON en el apartado (Etapa 5) → formato del correo. */
function readReservationAddress(value: unknown): EmailAddress | null {
  if (!value || typeof value !== "object") return null;
  const a = value as Record<string, unknown>;
  const str = (key: string) => (typeof a[key] === "string" ? (a[key] as string) : "");
  return {
    firstName: str("firstName"),
    lastName: str("lastName"),
    phone: str("phone"),
    address: str("address"),
    addressLine2: str("addressLine2") || null,
    neighborhood: str("neighborhood"),
    city: str("city"),
    state: str("state"),
    postalCode: str("postalCode"),
    notes: str("notes") || null,
    country: str("country") || null,
  };
}

/* ─────────────────────────────── Pedido pagado ─────────────────────────────── */

/** Confirmación de un pedido del carrito ya cobrado. */
export async function sendOrderConfirmationEmail(orderId: string): Promise<void> {
  try {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { items: true },
    });
    if (!order) {
      console.error(`[email] No se encontró el pedido ${orderId} para su confirmación.`);
      return;
    }

    const locale = toEmailLocale(order.locale);
    const email = orderConfirmationEmail(
      {
        id: order.id,
        createdAt: order.createdAt,
        firstName: order.firstName,
        items: order.items.map((item) => ({
          name: item.nameSnapshot,
          quantity: item.quantity,
          lineTotal: item.lineTotal,
        })),
        subtotal: order.subtotal,
        shippingLabel: order.shippingLabel,
        shippingCost: order.shippingCost,
        total: order.total,
        address: {
          firstName: order.firstName,
          lastName: order.lastName,
          phone: order.phone,
          address: order.address,
          addressLine2: order.addressLine2,
          neighborhood: order.neighborhood,
          city: order.city,
          state: order.state,
          postalCode: order.postalCode,
          notes: order.notes,
          country: order.country,
        },
        hasAccount: order.profileId !== null,
      },
      locale,
      getSiteUrl(),
    );

    await sendEmail({ to: order.email, ...email });
  } catch (error) {
    console.error(`[email] Falló la confirmación del pedido ${orderId}:`, error);
  }
}

/* ─────────────────────────── Anticipo de apartado ─────────────────────────── */

/**
 * Confirmación del anticipo (apartado recién creado). `localeInput` es el
 * idioma que mandó el navegador; si el apartado ya lo tiene guardado, se usa
 * el guardado.
 */
export async function sendReservationDepositEmail(
  reservationId: string,
  localeInput?: string,
): Promise<void> {
  try {
    const reservation = await prisma.reservation.findUnique({
      where: { id: reservationId },
      include: { profile: { select: { email: true, firstName: true } } },
    });
    if (!reservation?.profile) {
      console.error(`[email] No se encontró el apartado ${reservationId} para su confirmación.`);
      return;
    }

    const locale = toEmailLocale(reservation.locale ?? localeInput);
    const product = readSnapshot(reservation.productSnapshot);
    const email = reservationDepositEmail(
      {
        id: reservation.id,
        firstName: reservation.profile.firstName,
        productName: product.name,
        productPrice: product.price,
        depositAmount: reservation.depositAmount,
        remainingAmount: reservation.remainingAmount,
        expiresAt: reservation.expiresAt,
      },
      locale,
      getSiteUrl(),
    );

    await sendEmail({ to: reservation.profile.email, ...email });
  } catch (error) {
    console.error(`[email] Falló la confirmación del apartado ${reservationId}:`, error);
  }
}

/* ─────────────── Apartados sin anticipo (Etapa 10B) ─────────────── */

/**
 * Confirmación de los apartados sin anticipo creados cuando no hay envío al
 * país del cliente (holdCartAsReservations, src/actions/reservations.ts).
 * Un solo correo para todas las piezas.
 */
export async function sendReservationHoldEmail(
  reservationIds: string[],
  localeInput?: string,
): Promise<void> {
  try {
    const rows = await prisma.reservation.findMany({
      where: { id: { in: reservationIds } },
      include: { profile: { select: { email: true, firstName: true } } },
      orderBy: { id: "asc" },
    });
    const first = rows[0];
    if (!first?.profile) {
      console.error(`[email] No se encontraron los apartados ${reservationIds.join(", ")}.`);
      return;
    }

    const locale = toEmailLocale(first.locale ?? localeInput);
    const email = reservationHoldEmail(
      {
        firstName: first.profile.firstName,
        pieces: rows.map((r) => ({
          id: r.id,
          productName: readSnapshot(r.productSnapshot).name,
          price: r.remainingAmount,
        })),
        expiresAt: first.expiresAt,
      },
      locale,
      getSiteUrl(),
    );

    await sendEmail({ to: first.profile.email, ...email });
  } catch (error) {
    console.error("[email] Falló la confirmación de apartados sin anticipo:", error);
  }
}

/* ─────────────────────────── Apartado liquidado ─────────────────────────── */

/** Confirmación del pago del resto (apartado completado). */
export async function sendReservationCompletedEmail(
  reservationId: string,
  localeInput?: string,
): Promise<void> {
  try {
    const reservation = await prisma.reservation.findUnique({
      where: { id: reservationId },
      include: { profile: { select: { email: true, firstName: true } } },
    });
    if (!reservation?.profile) {
      console.error(`[email] No se encontró el apartado ${reservationId} para su confirmación.`);
      return;
    }

    const locale = toEmailLocale(reservation.locale ?? localeInput);
    const product = readSnapshot(reservation.productSnapshot);
    const isShipping = reservation.deliveryMethod === "shipping";
    const address = isShipping ? readReservationAddress(reservation.shippingAddress) : null;

    const email = reservationCompletedEmail(
      {
        id: reservation.id,
        // Si dio dirección, se usa ese nombre; si no, el de su perfil.
        firstName: address?.firstName || reservation.profile.firstName,
        productName: product.name,
        productPrice: product.price,
        depositAmount: reservation.depositAmount,
        remainingAmount: reservation.remainingAmount,
        deliveryMethod: isShipping ? "shipping" : "pickup",
        shippingLabel: isShipping
          ? (await methodLabel(reservation.shippingMethodId, locale)) || null
          : null,
        shippingCost: reservation.shippingCost,
        address,
      },
      locale,
      getSiteUrl(),
    );

    await sendEmail({ to: reservation.profile.email, ...email });
  } catch (error) {
    console.error(`[email] Falló la confirmación de liquidación ${reservationId}:`, error);
  }
}

/* ─────────────────────── Avisos de envío (Etapa 10) ─────────────────────── */

/** Dirección de un pedido en el formato del correo. */
function orderAddress(order: {
  firstName: string;
  lastName: string;
  phone: string;
  address: string;
  addressLine2: string | null;
  neighborhood: string;
  city: string;
  state: string;
  postalCode: string;
  notes: string | null;
  country: string;
}): EmailAddress {
  return {
    firstName: order.firstName,
    lastName: order.lastName,
    phone: order.phone,
    address: order.address,
    addressLine2: order.addressLine2,
    neighborhood: order.neighborhood,
    city: order.city,
    state: order.state,
    postalCode: order.postalCode,
    notes: order.notes,
    country: order.country,
  };
}

/**
 * Aviso de un cambio de estado del envío (Etapa 10). Lo programa
 * addShipmentEvent (src/actions/admin-shipping.ts) cuando la tienda marca
 * "Avisar al cliente". Si el correo sale bien, anota la hora en el evento
 * (notifiedAt) para que el panel muestre que el cliente ya fue avisado.
 */
export async function sendShipmentUpdateEmail(eventId: string): Promise<void> {
  try {
    const event = await prisma.shipmentEvent.findUnique({
      where: { id: eventId },
      include: {
        shipment: {
          include: {
            carrier: true,
            order: { include: { items: true } },
            reservation: { include: { profile: { select: { email: true, firstName: true } } } },
          },
        },
      },
    });
    if (!event) {
      console.error(`[email] No se encontró el evento de envío ${eventId}.`);
      return;
    }

    const { shipment } = event;
    const order = shipment.order;
    const reservation = shipment.reservation;
    const siteUrl = getSiteUrl();
    const link = buildTrackingLink(shipment.carrier?.trackingUrlTemplate, shipment.trackingNumber);

    let to: string;
    let locale: ReturnType<typeof toEmailLocale>;
    let common: {
      kind: "order" | "reservation";
      id: string;
      firstName: string | null;
      items: { name: string; quantity: number }[];
      address: EmailAddress | null;
    };

    if (order) {
      to = order.email;
      locale = toEmailLocale(order.locale);
      common = {
        kind: "order",
        id: order.id,
        firstName: order.firstName,
        items: order.items.map((i) => ({ name: i.nameSnapshot, quantity: i.quantity })),
        address: orderAddress(order),
      };
    } else if (reservation?.profile) {
      to = reservation.profile.email;
      locale = toEmailLocale(reservation.locale);
      const address = readReservationAddress(reservation.shippingAddress);
      common = {
        kind: "reservation",
        id: reservation.id,
        firstName: address?.firstName || reservation.profile.firstName,
        items: [{ name: readSnapshot(reservation.productSnapshot).name, quantity: 1 }],
        address,
      };
    } else {
      console.error(`[email] El envío ${shipment.id} no tiene pedido ni apartado.`);
      return;
    }

    const email = shipmentUpdateEmail(
      {
        ...common,
        status: event.status,
        note: event.note,
        carrierName: shipment.carrier
          ? locale === "en"
            ? shipment.carrier.nameEn
            : shipment.carrier.nameEs
          : null,
        trackingNumber: shipment.trackingNumber,
        carrierTrackingUrl: link?.url ?? null,
        pasteNumber: link?.pasteNumber ?? false,
        estimatedDelivery: shipment.estimatedDeliveryAt
          ? formatEstimatedDate(shipment.estimatedDeliveryAt.toISOString(), locale)
          : null,
        // Página pública con el número ya escrito (el correo NO va en la
        // dirección: el cliente lo escribe, así nadie lo ve en un enlace).
        trackingPageUrl: `${siteUrl}/${locale}/rastreo?pedido=${encodeURIComponent(common.id)}`,
      },
      locale,
      siteUrl,
    );

    // sendEmail devuelve false si no salió (sin llave de Resend, error…):
    // en ese caso NO se marca como avisado.
    const sent = await sendEmail({ to, ...email });
    if (sent) {
      await prisma.shipmentEvent.update({ where: { id: eventId }, data: { notifiedAt: new Date() } });
    }
  } catch (error) {
    console.error(`[email] Falló el aviso del evento de envío ${eventId}:`, error);
  }
}
