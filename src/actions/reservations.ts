/**
 * ============================================================================
 *  MKatalina · Acciones de servidor: APARTADOS · Fase 13 · Etapa 5
 * ============================================================================
 *
 *  Acciones para los apartados del CLIENTE: leer y cancelar. Se llaman desde
 *  el hook useReservations y se ejecutan en el servidor.
 *  Los apartados se CREAN y se COMPLETAN en src/actions/paypal.ts, junto con
 *  su cobro real (anticipo: capturePaypalReservationOrder; resto + envío:
 *  capturePaypalCompletionOrder).
 *
 *  CAMBIO DE LA ETAPA 5:
 *    - Se ELIMINÓ completeReservationAction: marcaba el apartado como pagado
 *      sin cobrar el 80% restante y, como toda Server Action, cualquier
 *      cliente con sesión podía llamarla para "liquidar" sus apartados gratis.
 *
 *  CAMBIOS DE LAS ETAPAS 3C y 3D:
 *    - Se ELIMINÓ createReservationAction: creaba apartados sin cobrar el
 *      anticipo (época del pago simulado) y, como toda Server Action, era un
 *      punto de entrada público que cualquiera podía usar para bloquear
 *      piezas gratis.
 *    - cancelar aplica las reglas de stock de src/lib/inventory.ts (deshacer
 *      un completado devuelve la pieza) dentro de una transacción.
 *
 *  ETAPA 10B — holdCartAsReservations: cuando la tienda no envía al país
 *  del cliente (zona desactivada), el checkout le ofrece guardar su carrito
 *  como apartados SIN ANTICIPO. Es la única forma de crear un apartado sin
 *  cobro, y por eso lleva candados (ver la función).
 *
 *  SEGURIDAD: el usuario se resuelve SIEMPRE en el servidor y cancelar solo
 *  afecta apartados de ese usuario (filtro por profileId).
 *
 *  "EXPIRADO" NO SE GUARDA: en la base solo viven ACTIVO / COMPLETADO /
 *  CANCELADO; "expirado" se calcula al leer comparando expiresAt.
 * ============================================================================
 */

"use server";

import { prisma } from "@/lib/prisma";
import { getOptionalUser } from "@/lib/auth";
import type { Prisma, Reservation as PrismaReservation } from "@prisma/client";
import { toPublicShipment } from "@/lib/shipments-db";
import type {
  Reservation,
  DeliveryMethod,
  ProductSnapshot,
} from "@/types/reservation";
import {
  InventoryError,
  applyReservationStockChange,
  getAvailableUnits,
  lockProduct,
  normalizeItems,
} from "@/lib/inventory";
import { after } from "next/server";
import { makeBusinessId } from "@/lib/business-id";
import { getShippingConfig } from "@/lib/shipping-config";
import { isShippingBlocked } from "@/lib/shipping-rates";
import { isCountryCode } from "@/lib/countries";
import { sendReservationHoldEmail } from "@/lib/email/transactional";
import {
  MAX_NO_DEPOSIT_PIECES,
  RESERVATION_DURATION_DAYS,
} from "@/types/reservation";

/**
 * Mapea el estado de la base (español, mayúsculas) al de la app.
 * "EXPIRADO" no se persiste; si apareciera, se trata como "active"
 * (getEffectiveStatus recalcula la expiración al leer).
 */
function dbStatusToApp(status: string): "active" | "completed" | "cancelled" {
  switch (status) {
    case "COMPLETADO":
      return "completed";
    case "CANCELADO":
      return "cancelled";
    default:
      return "active";
  }
}

type ReservationRow = PrismaReservation & {
  shipment?: Prisma.ShipmentGetPayload<{ include: { carrier: true; events: true } }> | null;
};

/** Convierte una fila de la base al tipo Reservation que espera la app. */
function toAppReservation(row: ReservationRow): Reservation {
  return {
    id: row.id,
    userId: row.profileId,
    product: row.productSnapshot as unknown as ProductSnapshot,
    depositAmount: row.depositAmount,
    remainingAmount: row.remainingAmount,
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    status: dbStatusToApp(row.status),
    deliveryMethod: (row.deliveryMethod as DeliveryMethod) ?? null,
    completedAt: row.completedAt ? row.completedAt.toISOString() : null,
    // Etapa 10: seguimiento público del envío (si ya se registró).
    shipment: row.shipment ? toPublicShipment(row.shipment) : null,
  };
}

/** Slug del producto guardado dentro del snapshot JSON del apartado. */
function snapshotSlug(row: PrismaReservation): string {
  const snapshot = row.productSnapshot as unknown as { slug?: string };
  return typeof snapshot?.slug === "string" ? snapshot.slug : "";
}

/** Devuelve los apartados del usuario actual (más reciente primero). */
export async function getMyReservations(): Promise<Reservation[]> {
  const user = await getOptionalUser();
  if (!user) return [];

  const rows = await prisma.reservation.findMany({
    where: { profileId: user.id },
    orderBy: { createdAt: "desc" },
    include: { shipment: { include: { carrier: true, events: true } } },
  });

  return rows.map(toAppReservation);
}

/**
 * Cancela un apartado del usuario (el anticipo no se devuelve; regla de
 * negocio reflejada en la UI). Cancelar un ACTIVO libera la pieza sin tocar
 * el stock; si estaba COMPLETADO, la pieza vuelve al stock.
 */
export async function cancelReservationAction(
  reservationId: string,
): Promise<void> {
  const user = await getOptionalUser();
  if (!user) return;

  await prisma.$transaction(async (tx) => {
    const row = await tx.reservation.findFirst({
      where: { id: reservationId, profileId: user.id },
    });
    if (!row || row.status === "CANCELADO") return;

    await applyReservationStockChange(tx, {
      slug: snapshotSlug(row),
      from: row.status,
      to: "CANCELADO",
      expiresAt: row.expiresAt,
    });

    await tx.reservation.update({
      where: { id: row.id },
      data: { status: "CANCELADO" },
    });
  });
}
/* ═══════════════ Etapa 10B: carrito → apartados sin anticipo ═══════════════ */

export type HoldCartError =
  | "notAuthenticated" // hay que iniciar sesión (los apartados son de una cuenta)
  | "notBlocked" // sí hay envío a ese país: debe pagar normal
  | "unavailable" // alguna pieza ya no tiene existencias
  | "limit" // pasaría del máximo de piezas sin anticipo por cliente
  | "invalid" // datos incompletos
  | "serverError";

/**
 * Guarda el carrito como apartados SIN ANTICIPO porque la tienda no envía
 * al país del cliente (su zona está desactivada en /admin/envios/zonas).
 *
 *  - Un apartado por PIEZA (2 aretes iguales = 2 apartados), igual que los
 *    apartados normales, para que cada uno se liquide o cancele por separado.
 *  - Anticipo $0; por pagar = precio vigente de la base; vence en 5 días.
 *  - Todo o nada: si una pieza ya no tiene existencias, no se crea ninguno.
 *  - Se vacía el carrito guardado del cliente en la misma transacción.
 *  - Se le manda un correo con sus apartados.
 *
 * CANDADOS (esta acción crea apartados sin cobro y es un punto de entrada
 * público, como toda Server Action):
 *  1. Exige sesión.
 *  2. Revisa EN EL SERVIDOR que de verdad no haya envío a ese país; si sí
 *     hay, responde "notBlocked" y no crea nada.
 *  3. Cada cliente puede tener a la vez como máximo MAX_NO_DEPOSIT_PIECES
 *     piezas apartadas sin anticipo (contando las que ya tenga activas).
 *  4. El precio sale de la base; del navegador solo se usan los textos ya
 *     traducidos del snapshot (igual que en el apartado normal).
 */
export async function holdCartAsReservations(input: {
  items: { slug: string; quantity: number }[];
  snapshots: Record<string, ProductSnapshot>;
  country: string;
  locale: string;
}): Promise<
  | { ok: true; reservationIds: string[] }
  | { ok: false; error: HoldCartError; slugs?: string[] }
> {
  const user = await getOptionalUser();
  if (!user) return { ok: false, error: "notAuthenticated" };

  const country = String(input.country ?? "").toUpperCase();
  const items = normalizeItems(Array.isArray(input.items) ? input.items : []);
  if (!isCountryCode(country) || items.length === 0) return { ok: false, error: "invalid" };
  const locale = input.locale === "en" ? "en" : "es";

  try {
    // Candado 2: solo si de verdad no se envía a ese país.
    if (!isShippingBlocked(await getShippingConfig(), country)) {
      return { ok: false, error: "notBlocked" };
    }

    // Candado 3: tope de piezas sin anticipo por cliente.
    const requested = items.reduce((sum, i) => sum + i.quantity, 0);
    const current = await prisma.reservation.count({
      where: {
        profileId: user.id,
        status: "ACTIVO",
        depositAmount: 0,
        expiresAt: { gt: new Date() },
      },
    });
    if (current + requested > MAX_NO_DEPOSIT_PIECES) return { ok: false, error: "limit" };

    const now = new Date();
    const expiresAt = new Date(now);
    expiresAt.setDate(expiresAt.getDate() + RESERVATION_DURATION_DAYS);

    const reservationIds = await prisma.$transaction(async (tx) => {
      const ids: string[] = [];
      const unavailable: string[] = [];

      for (const item of items) {
        // Bloquea el producto para que nadie más lo aparte o compre a la vez.
        const product = await lockProduct(tx, item.slug);
        if (!product) {
          unavailable.push(item.slug);
          continue;
        }
        const available = await getAvailableUnits(tx, item.slug, product.stock);
        if (available < item.quantity) {
          unavailable.push(item.slug);
          continue;
        }

        const client = input.snapshots?.[item.slug];
        const snapshot = JSON.parse(
          JSON.stringify({
            slug: product.slug,
            name: typeof client?.name === "string" ? client.name.slice(0, 200) : product.slug,
            category: typeof client?.category === "string" ? client.category.slice(0, 100) : "",
            material: typeof client?.material === "string" ? client.material.slice(0, 100) : "",
            color: typeof client?.color === "string" ? client.color.slice(0, 100) : "",
            image: typeof client?.image === "string" ? client.image.slice(0, 500) : "",
            // Precios SIEMPRE de la base.
            price: product.price,
            originalPrice: product.originalPrice ?? undefined,
          }),
        ) as Prisma.InputJsonValue;

        for (let i = 0; i < item.quantity; i += 1) {
          const id = makeBusinessId("APTD");
          await tx.reservation.create({
            data: {
              id,
              profileId: user.id,
              productSnapshot: snapshot,
              depositAmount: 0, // sin anticipo (lo que lo distingue)
              remainingAmount: product.price,
              status: "ACTIVO", // bloquea la pieza desde ya
              expiresAt,
              createdAt: now,
              paypalOrderId: null,
              locale,
            },
          });
          ids.push(id);
        }
      }

      // Todo o nada: si falta alguna pieza, se deshace la transacción.
      if (unavailable.length > 0) throw new HoldUnavailableError(unavailable);

      // El carrito guardado del cliente queda vacío (sus piezas ya están
      // apartadas). El navegador vacía también su copia local.
      await tx.cartItem.deleteMany({ where: { profileId: user.id } });
      return ids;
    });

    after(() => sendReservationHoldEmail(reservationIds, locale));
    return { ok: true, reservationIds };
  } catch (error) {
    if (error instanceof HoldUnavailableError) {
      return { ok: false, error: "unavailable", slugs: error.slugs };
    }
    if (error instanceof InventoryError) return { ok: false, error: "unavailable", slugs: [error.slug] };
    console.error("holdCartAsReservations:", error);
    return { ok: false, error: "serverError" };
  }
}

/** Piezas sin existencias al intentar apartar (deshace la transacción). */
class HoldUnavailableError extends Error {
  constructor(public readonly slugs: string[]) {
    super(`Sin existencias: ${slugs.join(", ")}`);
  }
}
