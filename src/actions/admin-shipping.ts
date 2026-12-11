/**
 * ============================================================================
 *  MKatalina · Acciones del panel: ENVÍOS · Fase 13 · Etapa 10
 * ============================================================================
 *
 *  Todo lo que la tienda captura sobre envíos, en dos grupos:
 *
 *  1) CONFIGURACIÓN (/admin/envios/metodos, /zonas, /paqueterias)
 *     Zonas con sus países (activables, Etapa 10B), métodos con su precio por zona, paqueterías con
 *     su enlace de rastreo y el aviso de impuestos de importación. Es lo que
 *     usan el checkout y el cobro de PayPal (src/lib/shipping-config.ts).
 *
 *  2) SEGUIMIENTO DE CADA ENVÍO (/admin/envios y /admin/envios/[id])
 *     Un envío por pedido (MKTL-…) o apartado (APTD-…): paquetería, guía,
 *     fecha estimada, costo real de la guía, PDF de la guía, notas internas
 *     y el HISTORIAL de estados. Cada estado nuevo puede avisar al cliente
 *     por correo.
 *
 *  REGLAS IMPORTANTES
 *    - Solo admins: cada acción vuelve a revisar isCurrentUserAdmin() en el
 *      servidor (la página ya lo revisó, pero una acción es un punto de
 *      entrada público).
 *    - Desde "Enviado" en adelante hace falta la paquetería, y la guía si esa
 *      paquetería la usa. Así el cliente nunca recibe "va en camino" sin
 *      datos para rastrear.
 *    - El estado del envío y del pedido se recalculan del historial
 *      (recomputeShipment, src/lib/shipments-db.ts).
 *    - Nada se borra si está en uso: un método que ya usaron pedidos, o una
 *      paquetería con envíos, se DESACTIVA en lugar de borrarse.
 *
 *  Las respuestas de error son textos en español listos para mostrar (el
 *  panel de envíos es solo en español, como el de productos).
 * ============================================================================
 */

"use server";

import { after } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { isCurrentUserAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { isCountryCode } from "@/lib/countries";
import { recomputeShipment } from "@/lib/shipments-db";
import { methodLabel } from "@/lib/shipping-config";
import { sendShipmentUpdateEmail } from "@/lib/email/transactional";
import {
  CUSTOMS_NOTICE_SETTING_KEY,
  DEFAULT_CUSTOMS_NOTICE,
  normalizePostalCode,
} from "@/lib/shipping-rates";
import {
  LABELS_BUCKET,
  LABEL_MAX_BYTES,
  SHIPPED_STATUSES,
  TRACKING_NUMBER_REGEX,
  TRACKING_PLACEHOLDER,
  buildTrackingLink,
  isShipmentStatus,
  normalizeTrackingNumber,
  type ShipmentStatusValue,
} from "@/lib/shipment-status";

const NOT_ADMIN = "Tu cuenta no tiene permiso de administrador.";
const SERVER_ERROR = "No se pudo guardar. Intenta de nuevo.";

type Result<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

/** Identificador fijo: minúsculas, números y guiones. */
const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function text(value: unknown, max = 120): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

/** Entero ≥ 0, o null si viene vacío. undefined = no es un número válido. */
function optionalInt(value: unknown, max = 1_000_000): number | null | undefined {
  if (value === null || value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isInteger(n) || n < 0 || n > max) return undefined;
  return n;
}

/* ═════════════════════════ 1) CONFIGURACIÓN ═════════════════════════ */

export interface AdminZone {
  id: string;
  nameEs: string;
  nameEn: string;
  countries: string[];
  isFallback: boolean;
  /** false = no se envía a estos países (Etapa 10B). */
  isActive: boolean;
}

export interface AdminMethod {
  id: string;
  slug: string;
  nameEs: string;
  nameEn: string;
  minDays: number | null;
  maxDays: number | null;
  postalCodePrefixes: string[];
  defaultCarrierId: string | null;
  isActive: boolean;
  /** zoneId → precio. */
  rates: Record<string, number>;
  /** Pedidos y apartados que ya lo usaron (si > 0, no se puede borrar). */
  usageCount: number;
}

export interface AdminCarrier {
  id: string;
  slug: string;
  nameEs: string;
  nameEn: string;
  trackingUrlTemplate: string | null;
  needsTracking: boolean;
  isActive: boolean;
  /** Envíos que la usan (si > 0, no se puede borrar). */
  shipmentCount: number;
}

export interface ShippingAdminData {
  zones: AdminZone[];
  methods: AdminMethod[];
  carriers: AdminCarrier[];
  customsNotice: { es: string; en: string };
}

/** Toda la configuración, incluidos los métodos y paqueterías inactivos. */
export async function getShippingAdminData(): Promise<ShippingAdminData | null> {
  if (!(await isCurrentUserAdmin())) return null;

  const [zones, methods, carriers, notice, orderUse, reservationUse] = await Promise.all([
    prisma.shippingZone.findMany({ orderBy: [{ position: "asc" }, { createdAt: "asc" }] }),
    prisma.shippingMethod.findMany({
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      include: { rates: true },
    }),
    prisma.carrier.findMany({
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      include: { _count: { select: { shipments: true } } },
    }),
    prisma.siteSetting.findUnique({ where: { key: CUSTOMS_NOTICE_SETTING_KEY } }),
    prisma.order.groupBy({ by: ["shippingMethodId"], _count: { _all: true } }),
    prisma.reservation.groupBy({
      by: ["shippingMethodId"],
      where: { shippingMethodId: { not: null } },
      _count: { _all: true },
    }),
  ]);

  const usage = new Map<string, number>();
  for (const row of orderUse) {
    usage.set(row.shippingMethodId, (usage.get(row.shippingMethodId) ?? 0) + row._count._all);
  }
  for (const row of reservationUse) {
    if (!row.shippingMethodId) continue;
    usage.set(row.shippingMethodId, (usage.get(row.shippingMethodId) ?? 0) + row._count._all);
  }

  return {
    zones: zones.map((z) => ({
      id: z.id,
      nameEs: z.nameEs,
      nameEn: z.nameEn,
      countries: z.countries,
      isFallback: z.isFallback,
      isActive: z.isActive,
    })),
    methods: methods.map((m) => ({
      id: m.id,
      slug: m.slug,
      nameEs: m.nameEs,
      nameEn: m.nameEn,
      minDays: m.minDays,
      maxDays: m.maxDays,
      postalCodePrefixes: m.postalCodePrefixes,
      defaultCarrierId: m.defaultCarrierId,
      isActive: m.isActive,
      rates: Object.fromEntries(m.rates.map((r) => [r.zoneId, r.price])),
      usageCount: usage.get(m.slug) ?? 0,
    })),
    carriers: carriers.map((c) => ({
      id: c.id,
      slug: c.slug,
      nameEs: c.nameEs,
      nameEn: c.nameEn,
      trackingUrlTemplate: c.trackingUrlTemplate,
      needsTracking: c.needsTracking,
      isActive: c.isActive,
      shipmentCount: c._count.shipments,
    })),
    // El panel muestra lo guardado; si no hay nada, el texto de respaldo.
    customsNotice: {
      es: notice?.value || DEFAULT_CUSTOMS_NOTICE.es,
      en: notice?.valueEn || DEFAULT_CUSTOMS_NOTICE.en,
    },
  };
}

/** Siguiente posición al final de una lista. */
async function nextPosition(table: "zone" | "method" | "carrier"): Promise<number> {
  const agg =
    table === "zone"
      ? await prisma.shippingZone.aggregate({ _max: { position: true } })
      : table === "method"
        ? await prisma.shippingMethod.aggregate({ _max: { position: true } })
        : await prisma.carrier.aggregate({ _max: { position: true } });
  return (agg._max.position ?? -1) + 1;
}

/**
 * Sube o baja un registro una posición. Reescribe las posiciones de toda la
 * lista (0, 1, 2…) para que nunca queden empates ni huecos.
 */
export async function moveShippingItem(
  table: "zone" | "method" | "carrier",
  id: string,
  direction: "up" | "down",
): Promise<Result> {
  if (!(await isCurrentUserAdmin())) return { ok: false, error: NOT_ADMIN };
  try {
    const order = { orderBy: [{ position: "asc" as const }, { createdAt: "asc" as const }], select: { id: true } };
    const rows =
      table === "zone"
        ? await prisma.shippingZone.findMany(order)
        : table === "method"
          ? await prisma.shippingMethod.findMany(order)
          : await prisma.carrier.findMany(order);
    const ids = rows.map((r) => r.id);
    const index = ids.indexOf(id);
    const target = direction === "up" ? index - 1 : index + 1;
    if (index < 0 || target < 0 || target >= ids.length) return { ok: true };
    [ids[index], ids[target]] = [ids[target], ids[index]];

    await prisma.$transaction(
      ids.map((rowId, position) =>
        table === "zone"
          ? prisma.shippingZone.update({ where: { id: rowId }, data: { position } })
          : table === "method"
            ? prisma.shippingMethod.update({ where: { id: rowId }, data: { position } })
            : prisma.carrier.update({ where: { id: rowId }, data: { position } }),
      ),
    );
    return { ok: true };
  } catch (error) {
    console.error("moveShippingItem:", error);
    return { ok: false, error: SERVER_ERROR };
  }
}

/* ─────────────── Zonas ─────────────── */

/**
 * Crea o edita una zona. Los países llegan como lista o como texto separado
 * por comas ("US, CA, PR"). Un país no puede estar en dos zonas, y solo una
 * zona puede ser "resto del mundo".
 */
export async function saveShippingZone(input: {
  id?: string;
  nameEs: string;
  nameEn: string;
  countries: string[] | string;
  isFallback: boolean;
  /** Etapa 10B: false = no se envía a esta zona (el cliente puede apartar). */
  isActive: boolean;
}): Promise<Result<{ id: string }>> {
  if (!(await isCurrentUserAdmin())) return { ok: false, error: NOT_ADMIN };

  const nameEs = text(input.nameEs, 60);
  const nameEn = text(input.nameEn, 60);
  if (!nameEs || !nameEn) return { ok: false, error: "Escribe el nombre en español y en inglés." };

  const rawCountries = Array.isArray(input.countries)
    ? input.countries
    : String(input.countries ?? "").split(/[\s,;]+/);
  const countries = [...new Set(rawCountries.map((c) => c.trim().toUpperCase()).filter(Boolean))];
  const invalid = countries.filter((c) => !isCountryCode(c));
  if (invalid.length > 0) {
    return { ok: false, error: `Códigos de país no reconocidos: ${invalid.join(", ")}. Usa el código de 2 letras (ej. US, ES).` };
  }
  const isFallback = input.isFallback === true;
  if (!isFallback && countries.length === 0) {
    return { ok: false, error: "Agrega al menos un país, o marca la zona como \"resto del mundo\"." };
  }

  try {
    // Un país solo puede estar en una zona.
    const others = await prisma.shippingZone.findMany({
      where: input.id ? { id: { not: input.id } } : {},
      select: { nameEs: true, countries: true },
    });
    const repeated = others.flatMap((z) =>
      z.countries.filter((c) => countries.includes(c)).map((c) => `${c} (ya está en ${z.nameEs})`),
    );
    if (repeated.length > 0) {
      return { ok: false, error: `Un país solo puede estar en una zona: ${repeated.join(", ")}.` };
    }

    const id = await prisma.$transaction(async (tx) => {
      // Solo una zona "resto del mundo": al marcar esta, se desmarcan las demás.
      if (isFallback) {
        await tx.shippingZone.updateMany({
          where: input.id ? { id: { not: input.id } } : {},
          data: { isFallback: false },
        });
      }
      const data = { nameEs, nameEn, countries, isFallback, isActive: input.isActive !== false };
      if (input.id) {
        await tx.shippingZone.update({ where: { id: input.id }, data });
        return input.id;
      }
      const created = await tx.shippingZone.create({
        data: { ...data, position: await nextPosition("zone") },
      });
      return created.id;
    });
    return { ok: true, data: { id } };
  } catch (error) {
    console.error("saveShippingZone:", error);
    return { ok: false, error: SERVER_ERROR };
  }
}

/** Borra una zona y sus precios (los métodos dejan de ofrecerse ahí). */
export async function deleteShippingZone(id: string): Promise<Result> {
  if (!(await isCurrentUserAdmin())) return { ok: false, error: NOT_ADMIN };
  try {
    await prisma.shippingZone.delete({ where: { id } });
    return { ok: true };
  } catch (error) {
    console.error("deleteShippingZone:", error);
    return { ok: false, error: SERVER_ERROR };
  }
}

/** Guarda el aviso de impuestos de importación (envíos al extranjero). */
export async function saveCustomsNotice(input: { es: string; en: string }): Promise<Result> {
  if (!(await isCurrentUserAdmin())) return { ok: false, error: NOT_ADMIN };
  const es = text(input.es, 500);
  const en = text(input.en, 500);
  if (!es || !en) return { ok: false, error: "Escribe el aviso en español y en inglés." };
  try {
    await prisma.siteSetting.upsert({
      where: { key: CUSTOMS_NOTICE_SETTING_KEY },
      create: { key: CUSTOMS_NOTICE_SETTING_KEY, value: es, valueEn: en },
      update: { value: es, valueEn: en },
    });
    return { ok: true };
  } catch (error) {
    console.error("saveCustomsNotice:", error);
    return { ok: false, error: SERVER_ERROR };
  }
}

/* ─────────────── Métodos y tarifas ─────────────── */

/**
 * Crea o edita un método con su precio en cada zona.
 * rates: zoneId → precio en pesos (null o vacío = no se ofrece en esa zona).
 * El slug solo se fija al crear: es lo que guardan los pedidos.
 */
export async function saveShippingMethod(input: {
  id?: string;
  slug?: string;
  nameEs: string;
  nameEn: string;
  minDays: number | string | null;
  maxDays: number | string | null;
  postalCodePrefixes: string[] | string;
  defaultCarrierId: string | null;
  isActive: boolean;
  rates: Record<string, number | string | null>;
}): Promise<Result<{ id: string }>> {
  if (!(await isCurrentUserAdmin())) return { ok: false, error: NOT_ADMIN };

  const nameEs = text(input.nameEs, 80);
  const nameEn = text(input.nameEn, 80);
  if (!nameEs || !nameEn) return { ok: false, error: "Escribe el nombre en español y en inglés." };

  const minDays = optionalInt(input.minDays, 90);
  const maxDays = optionalInt(input.maxDays, 90);
  if (minDays === undefined || maxDays === undefined) {
    return { ok: false, error: "Los días de entrega deben ser números enteros de 0 a 90." };
  }
  if (minDays !== null && maxDays !== null && minDays > maxDays) {
    return { ok: false, error: "Los días mínimos no pueden ser más que los máximos." };
  }

  const rawPrefixes = Array.isArray(input.postalCodePrefixes)
    ? input.postalCodePrefixes
    : String(input.postalCodePrefixes ?? "").split(/[\s,;]+/);
  const postalCodePrefixes = [...new Set(rawPrefixes.map(normalizePostalCode).filter(Boolean))];
  if (postalCodePrefixes.some((p) => !/^[A-Z0-9]{1,10}$/.test(p))) {
    return { ok: false, error: "Los códigos postales solo llevan letras y números (ej. 820, 821)." };
  }

  // Precios por zona.
  const rates: { zoneId: string; price: number }[] = [];
  const zoneIds = new Set((await prisma.shippingZone.findMany({ select: { id: true } })).map((z) => z.id));
  for (const [zoneId, raw] of Object.entries(input.rates ?? {})) {
    if (!zoneIds.has(zoneId)) continue;
    const price = optionalInt(raw);
    if (price === undefined) return { ok: false, error: "Los precios deben ser pesos enteros (sin centavos ni signos)." };
    if (price !== null) rates.push({ zoneId, price });
  }
  if (input.isActive && rates.length === 0) {
    return { ok: false, error: "Un método activo necesita precio en al menos una zona." };
  }

  const defaultCarrierId = input.defaultCarrierId || null;

  try {
    const id = await prisma.$transaction(async (tx) => {
      const data = {
        nameEs,
        nameEn,
        minDays,
        maxDays,
        postalCodePrefixes,
        defaultCarrierId,
        isActive: input.isActive === true,
      };
      let methodId = input.id;
      if (methodId) {
        await tx.shippingMethod.update({ where: { id: methodId }, data });
      } else {
        const slug = text(input.slug, 40).toLowerCase();
        if (!SLUG_REGEX.test(slug)) throw new UserError("El identificador lleva solo minúsculas, números y guiones (ej. express-cdmx).");
        if (await tx.shippingMethod.findUnique({ where: { slug } })) {
          throw new UserError("Ya existe un método con ese identificador.");
        }
        const created = await tx.shippingMethod.create({
          data: { ...data, slug, position: await nextPosition("method") },
        });
        methodId = created.id;
      }

      // Reemplaza los precios: borra todos y vuelve a crear los capturados.
      await tx.shippingRate.deleteMany({ where: { methodId } });
      if (rates.length > 0) {
        await tx.shippingRate.createMany({
          data: rates.map((r) => ({ methodId: methodId!, zoneId: r.zoneId, price: r.price })),
        });
      }
      return methodId;
    });
    return { ok: true, data: { id } };
  } catch (error) {
    if (error instanceof UserError) return { ok: false, error: error.message };
    console.error("saveShippingMethod:", error);
    return { ok: false, error: SERVER_ERROR };
  }
}

/** Borra un método SOLO si ningún pedido ni apartado lo usó. */
export async function deleteShippingMethod(id: string): Promise<Result> {
  if (!(await isCurrentUserAdmin())) return { ok: false, error: NOT_ADMIN };
  try {
    const method = await prisma.shippingMethod.findUnique({ where: { id }, select: { slug: true } });
    if (!method) return { ok: true };
    const used =
      (await prisma.order.count({ where: { shippingMethodId: method.slug } })) +
      (await prisma.reservation.count({ where: { shippingMethodId: method.slug } }));
    if (used > 0) {
      return { ok: false, error: "Este método ya se usó en pedidos o apartados. Desactívalo en lugar de borrarlo." };
    }
    await prisma.shippingMethod.delete({ where: { id } });
    return { ok: true };
  } catch (error) {
    console.error("deleteShippingMethod:", error);
    return { ok: false, error: SERVER_ERROR };
  }
}

/* ─────────────── Paqueterías ─────────────── */

export async function saveCarrier(input: {
  id?: string;
  slug?: string;
  nameEs: string;
  nameEn: string;
  trackingUrlTemplate: string | null;
  needsTracking: boolean;
  isActive: boolean;
}): Promise<Result<{ id: string }>> {
  if (!(await isCurrentUserAdmin())) return { ok: false, error: NOT_ADMIN };

  const nameEs = text(input.nameEs, 60);
  const nameEn = text(input.nameEn, 60);
  if (!nameEs || !nameEn) return { ok: false, error: "Escribe el nombre en español y en inglés." };

  const template = text(input.trackingUrlTemplate, 500) || null;
  if (template) {
    // Se valida con una guía de ejemplo para revisar que quede una URL real.
    const sample = template.split(TRACKING_PLACEHOLDER).join("123456789");
    try {
      const url = new URL(sample);
      if (url.protocol !== "https:") throw new Error("no https");
    } catch {
      return { ok: false, error: "El enlace de rastreo debe ser una dirección completa que empiece con https://" };
    }
  }

  try {
    const data = {
      nameEs,
      nameEn,
      trackingUrlTemplate: template,
      needsTracking: input.needsTracking === true,
      isActive: input.isActive === true,
    };
    if (input.id) {
      await prisma.carrier.update({ where: { id: input.id }, data });
      return { ok: true, data: { id: input.id } };
    }
    const slug = text(input.slug, 40).toLowerCase();
    if (!SLUG_REGEX.test(slug)) {
      return { ok: false, error: "El identificador lleva solo minúsculas, números y guiones (ej. fedex)." };
    }
    if (await prisma.carrier.findUnique({ where: { slug } })) {
      return { ok: false, error: "Ya existe una paquetería con ese identificador." };
    }
    const created = await prisma.carrier.create({
      data: { ...data, slug, position: await nextPosition("carrier") },
    });
    return { ok: true, data: { id: created.id } };
  } catch (error) {
    console.error("saveCarrier:", error);
    return { ok: false, error: SERVER_ERROR };
  }
}

/** Borra una paquetería SOLO si no tiene envíos (si tiene, se desactiva). */
export async function deleteCarrier(id: string): Promise<Result> {
  if (!(await isCurrentUserAdmin())) return { ok: false, error: NOT_ADMIN };
  try {
    const count = await prisma.shipment.count({ where: { carrierId: id } });
    if (count > 0) {
      return { ok: false, error: "Esta paquetería ya tiene envíos registrados. Desactívala en lugar de borrarla." };
    }
    await prisma.carrier.delete({ where: { id } });
    return { ok: true };
  } catch (error) {
    console.error("deleteCarrier:", error);
    return { ok: false, error: SERVER_ERROR };
  }
}

/* ═════════════════════════ 2) SEGUIMIENTO DE ENVÍOS ═════════════════════════ */

/** Error con un mensaje para mostrar tal cual. */
class UserError extends Error {}

/** Estados de pedido que ya se pueden enviar (pagados). */
const SHIPPABLE_ORDER_STATUSES = ["PAGADO", "PROCESANDO", "ENVIADO", "ENTREGADO"] as const;

/** ¿Es número de pedido o de apartado? */
function ownerKind(id: string): "order" | "reservation" | null {
  if (/^MKTL-[A-Z0-9-]+$/.test(id)) return "order";
  if (/^APTD-[A-Z0-9-]+$/.test(id)) return "reservation";
  return null;
}

/** Fila de la lista de envíos (/admin/envios). */
export interface ShipmentListRow {
  /** Número del pedido o apartado. */
  id: string;
  kind: "order" | "reservation";
  createdAt: string;
  customerName: string;
  email: string;
  /** Ciudad y estado/provincia. */
  destination: string;
  /** Código ISO del país de destino. */
  country: string;
  methodLabel: string;
  shippingCharged: number;
  /** Estado del pedido (PAGADO…) o del apartado (COMPLETADO). */
  ownerStatus: string;
  /** null = aún no se registra nada del envío. */
  shipmentStatus: ShipmentStatusValue | null;
  carrierName: string | null;
  trackingNumber: string | null;
  lastUpdate: string | null;
  estimatedDeliveryAt: string | null;
}

/**
 * Todo lo que hay que enviar o ya se envió: pedidos pagados y apartados
 * liquidados con envío a domicilio. Los más recientes primero.
 */
export async function getShipmentList(): Promise<ShipmentListRow[]> {
  if (!(await isCurrentUserAdmin())) return [];

  const shipmentInclude = {
    include: {
      carrier: { select: { nameEs: true } },
      events: { orderBy: { occurredAt: "desc" as const }, take: 1, select: { occurredAt: true } },
    },
  };

  const [orders, reservations, methods] = await Promise.all([
    prisma.order.findMany({
      where: { status: { in: [...SHIPPABLE_ORDER_STATUSES] } },
      orderBy: { createdAt: "desc" },
      include: { shipment: shipmentInclude },
    }),
    prisma.reservation.findMany({
      where: { status: "COMPLETADO", deliveryMethod: "shipping" },
      orderBy: { completedAt: "desc" },
      include: { profile: { select: { email: true } }, shipment: shipmentInclude },
    }),
    prisma.shippingMethod.findMany({ select: { slug: true, nameEs: true } }),
  ]);
  const methodName = new Map(methods.map((m) => [m.slug, m.nameEs]));

  const rows: ShipmentListRow[] = [];

  for (const o of orders) {
    rows.push({
      id: o.id,
      kind: "order",
      createdAt: o.createdAt.toISOString(),
      customerName: `${o.firstName} ${o.lastName}`.trim(),
      email: o.email,
      destination: [o.city, o.state].filter(Boolean).join(", "),
      country: o.country,
      methodLabel: methodName.get(o.shippingMethodId) ?? o.shippingLabel,
      shippingCharged: o.shippingCost,
      ownerStatus: o.status,
      // Sin ningún estado capturado cuenta como "por registrar".
      shipmentStatus: o.shipment?.events.length ? (o.shipment.status as ShipmentStatusValue) : null,
      carrierName: o.shipment?.carrier?.nameEs ?? null,
      trackingNumber: o.shipment?.trackingNumber ?? null,
      lastUpdate: o.shipment?.events[0]?.occurredAt.toISOString() ?? null,
      estimatedDeliveryAt: o.shipment?.estimatedDeliveryAt?.toISOString().slice(0, 10) ?? null,
    });
  }

  for (const r of reservations) {
    const a = (r.shippingAddress ?? {}) as Record<string, unknown>;
    const s = (key: string) => (typeof a[key] === "string" ? (a[key] as string) : "");
    rows.push({
      id: r.id,
      kind: "reservation",
      createdAt: (r.completedAt ?? r.createdAt).toISOString(),
      customerName: `${s("firstName")} ${s("lastName")}`.trim(),
      email: r.profile.email,
      destination: [s("city"), s("state")].filter(Boolean).join(", "),
      country: s("country") || "MX",
      methodLabel: methodName.get(r.shippingMethodId ?? "") ?? r.shippingMethodId ?? "",
      shippingCharged: r.shippingCost,
      ownerStatus: r.status,
      shipmentStatus: r.shipment?.events.length ? (r.shipment.status as ShipmentStatusValue) : null,
      carrierName: r.shipment?.carrier?.nameEs ?? null,
      trackingNumber: r.shipment?.trackingNumber ?? null,
      lastUpdate: r.shipment?.events[0]?.occurredAt.toISOString() ?? null,
      estimatedDeliveryAt: r.shipment?.estimatedDeliveryAt?.toISOString().slice(0, 10) ?? null,
    });
  }

  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Todo lo que muestra la ficha de un envío (/admin/envios/[id]). */
export interface ShipmentDetail {
  id: string;
  kind: "order" | "reservation";
  createdAt: string;
  ownerStatus: string;
  /** false si el pedido no está pagado o el apartado no es con envío. */
  shippable: boolean;
  customer: { name: string; email: string; phone: string };
  /** Dirección completa en renglones (para copiarla a la guía). */
  addressLines: string[];
  postalCode: string;
  country: string;
  deliveryNotes: string | null;
  items: { name: string; quantity: number }[];
  method: { slug: string; label: string; maxDays: number | null; defaultCarrierId: string | null };
  shippingCharged: number;
  shipment: {
    status: ShipmentStatusValue;
    carrierId: string | null;
    trackingNumber: string | null;
    trackingUrl: string | null;
    shippedAt: string | null;
    estimatedDeliveryAt: string | null;
    deliveredAt: string | null;
    labelCost: number | null;
    labelFileName: string | null;
    internalNotes: string | null;
    events: {
      id: string;
      status: ShipmentStatusValue;
      occurredAt: string;
      note: string | null;
      notifiedAt: string | null;
    }[];
  } | null;
  /** Paqueterías activas (más la del envío, aunque esté inactiva). */
  carriers: { id: string; nameEs: string; needsTracking: boolean; isActive: boolean }[];
}

export async function getShipmentDetail(rawId: string): Promise<ShipmentDetail | null> {
  if (!(await isCurrentUserAdmin())) return null;
  const id = String(rawId ?? "").toUpperCase();
  const kind = ownerKind(id);
  if (!kind) return null;

  const shipmentInclude = {
    include: {
      carrier: true,
      events: { orderBy: [{ occurredAt: "desc" as const }, { createdAt: "desc" as const }] },
    },
  };

  let base: Omit<ShipmentDetail, "shipment" | "carriers" | "method"> & { methodSlug: string };
  let shipmentRow: Prisma.ShipmentGetPayload<{ include: { carrier: true; events: true } }> | null = null;

  if (kind === "order") {
    const o = await prisma.order.findUnique({ where: { id }, include: { items: true, shipment: shipmentInclude } });
    if (!o) return null;
    shipmentRow = o.shipment;
    base = {
      id: o.id,
      kind,
      createdAt: o.createdAt.toISOString(),
      ownerStatus: o.status,
      shippable: (SHIPPABLE_ORDER_STATUSES as readonly string[]).includes(o.status),
      customer: { name: `${o.firstName} ${o.lastName}`.trim(), email: o.email, phone: o.phone },
      addressLines: [
        `${o.firstName} ${o.lastName}`.trim(),
        [o.address, o.addressLine2].filter(Boolean).join(", "),
        o.neighborhood,
        [o.postalCode, o.city].filter(Boolean).join(" "),
        [o.state, o.country].filter(Boolean).join(", "),
        o.phone,
      ].filter(Boolean),
      postalCode: o.postalCode,
      country: o.country,
      deliveryNotes: o.notes,
      items: o.items.map((i) => ({ name: i.nameSnapshot, quantity: i.quantity })),
      methodSlug: o.shippingMethodId,
      shippingCharged: o.shippingCost,
    };
  } else {
    const r = await prisma.reservation.findUnique({
      where: { id },
      include: { profile: { select: { email: true, firstName: true, lastName: true } }, shipment: shipmentInclude },
    });
    if (!r) return null;
    shipmentRow = r.shipment;
    const a = (r.shippingAddress ?? {}) as Record<string, unknown>;
    const s = (key: string) => (typeof a[key] === "string" ? (a[key] as string) : "");
    const snapshot = (r.productSnapshot ?? {}) as { name?: unknown };
    const name = `${s("firstName")} ${s("lastName")}`.trim() ||
      `${r.profile.firstName ?? ""} ${r.profile.lastName ?? ""}`.trim();
    base = {
      id: r.id,
      kind,
      createdAt: (r.completedAt ?? r.createdAt).toISOString(),
      ownerStatus: r.status,
      shippable: r.status === "COMPLETADO" && r.deliveryMethod === "shipping",
      customer: { name, email: r.profile.email, phone: s("phone") },
      addressLines: [
        name,
        [s("address"), s("addressLine2")].filter(Boolean).join(", "),
        s("neighborhood"),
        [s("postalCode"), s("city")].filter(Boolean).join(" "),
        [s("state"), s("country") || "MX"].filter(Boolean).join(", "),
        s("phone"),
      ].filter(Boolean),
      postalCode: s("postalCode"),
      country: s("country") || "MX",
      deliveryNotes: s("notes") || null,
      items: [{ name: typeof snapshot.name === "string" ? snapshot.name : "", quantity: 1 }],
      methodSlug: r.shippingMethodId ?? "",
      shippingCharged: r.shippingCost,
    };
  }

  const [method, carriers] = await Promise.all([
    prisma.shippingMethod.findUnique({
      where: { slug: base.methodSlug || "-" },
      select: { maxDays: true, defaultCarrierId: true },
    }),
    prisma.carrier.findMany({
      where: { OR: [{ isActive: true }, ...(shipmentRow?.carrierId ? [{ id: shipmentRow.carrierId }] : [])] },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      select: { id: true, nameEs: true, needsTracking: true, isActive: true },
    }),
  ]);

  const { methodSlug, ...rest } = base;
  const link = shipmentRow
    ? buildTrackingLink(shipmentRow.carrier?.trackingUrlTemplate, shipmentRow.trackingNumber)
    : null;

  return {
    ...rest,
    method: {
      slug: methodSlug,
      label: await methodLabel(methodSlug, "es"),
      maxDays: method?.maxDays ?? null,
      defaultCarrierId: method?.defaultCarrierId ?? null,
    },
    shipment: shipmentRow
      ? {
          status: shipmentRow.status as ShipmentStatusValue,
          carrierId: shipmentRow.carrierId,
          trackingNumber: shipmentRow.trackingNumber,
          trackingUrl: link?.url ?? null,
          shippedAt: shipmentRow.shippedAt?.toISOString() ?? null,
          estimatedDeliveryAt: shipmentRow.estimatedDeliveryAt?.toISOString().slice(0, 10) ?? null,
          deliveredAt: shipmentRow.deliveredAt?.toISOString() ?? null,
          labelCost: shipmentRow.labelCost,
          labelFileName: shipmentRow.labelFileName,
          internalNotes: shipmentRow.internalNotes,
          events: shipmentRow.events.map((e) => ({
            id: e.id,
            status: e.status as ShipmentStatusValue,
            occurredAt: e.occurredAt.toISOString(),
            note: e.note,
            notifiedAt: e.notifiedAt?.toISOString() ?? null,
          })),
        }
      : null,
    carriers,
  };
}

/**
 * Devuelve el id del envío del pedido/apartado, creándolo vacío si aún no
 * existe. Falla si todavía no se puede enviar (pedido sin pagar, cancelado,
 * o apartado para recoger en tienda).
 */
async function ensureShipment(ownerId: string): Promise<string> {
  const id = ownerId.toUpperCase();
  const kind = ownerKind(id);
  if (!kind) throw new UserError("Número de pedido no válido.");

  if (kind === "order") {
    const order = await prisma.order.findUnique({ where: { id }, select: { status: true, shipment: { select: { id: true } } } });
    if (!order) throw new UserError("No se encontró el pedido.");
    if (order.shipment) return order.shipment.id;
    if (!(SHIPPABLE_ORDER_STATUSES as readonly string[]).includes(order.status)) {
      throw new UserError("Solo se pueden enviar pedidos pagados.");
    }
    const created = await prisma.shipment.create({ data: { orderId: id }, select: { id: true } });
    return created.id;
  }

  const reservation = await prisma.reservation.findUnique({
    where: { id },
    select: { status: true, deliveryMethod: true, shipment: { select: { id: true } } },
  });
  if (!reservation) throw new UserError("No se encontró el apartado.");
  if (reservation.shipment) return reservation.shipment.id;
  if (reservation.status !== "COMPLETADO" || reservation.deliveryMethod !== "shipping") {
    throw new UserError("Solo se envían apartados liquidados con envío a domicilio.");
  }
  const created = await prisma.shipment.create({ data: { reservationId: id }, select: { id: true } });
  return created.id;
}

/** "AAAA-MM-DD" → Date a medianoche UTC (columna DATE), o null. */
function parseDateOnly(value: unknown): Date | null | undefined {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

/**
 * Guarda los datos del envío (no cambia el estado ni avisa al cliente):
 * paquetería, guía, fecha estimada, costo real de la guía y notas internas.
 */
export async function saveShipmentDetails(
  ownerId: string,
  input: {
    carrierId: string | null;
    trackingNumber: string | null;
    estimatedDeliveryAt: string | null;
    labelCost: number | string | null;
    internalNotes: string | null;
  },
): Promise<Result> {
  if (!(await isCurrentUserAdmin())) return { ok: false, error: NOT_ADMIN };

  const estimatedDeliveryAt = parseDateOnly(input.estimatedDeliveryAt);
  if (estimatedDeliveryAt === undefined) return { ok: false, error: "La fecha estimada no es válida." };
  const labelCost = optionalInt(input.labelCost);
  if (labelCost === undefined) return { ok: false, error: "El costo de la guía debe ser en pesos enteros." };
  const internalNotes = text(input.internalNotes, 2000) || null;

  try {
    const shipmentId = await ensureShipment(ownerId);
    const shipment = await prisma.shipment.findUniqueOrThrow({ where: { id: shipmentId }, select: { status: true } });

    const carrier = input.carrierId
      ? await prisma.carrier.findUnique({ where: { id: input.carrierId } })
      : null;
    if (input.carrierId && !carrier) return { ok: false, error: "La paquetería ya no existe." };

    const tracking = input.trackingNumber ? normalizeTrackingNumber(input.trackingNumber) : "";
    if (tracking && !TRACKING_NUMBER_REGEX.test(tracking)) {
      return { ok: false, error: "La guía debe tener de 5 a 40 letras, números o guiones." };
    }
    // Una vez enviado, no se puede quitar la paquetería ni la guía necesaria.
    if (SHIPPED_STATUSES.includes(shipment.status as ShipmentStatusValue)) {
      if (!carrier) return { ok: false, error: "El envío ya salió: elige la paquetería." };
      if (carrier.needsTracking && !tracking) return { ok: false, error: `${carrier.nameEs} necesita número de guía.` };
    }

    await prisma.shipment.update({
      where: { id: shipmentId },
      data: {
        carrierId: carrier?.id ?? null,
        // La entrega local no lleva guía.
        trackingNumber: carrier && !carrier.needsTracking ? null : tracking || null,
        estimatedDeliveryAt,
        labelCost,
        internalNotes,
      },
    });
    return { ok: true };
  } catch (error) {
    if (error instanceof UserError) return { ok: false, error: error.message };
    console.error("saveShipmentDetails:", error);
    return { ok: false, error: SERVER_ERROR };
  }
}

/**
 * Agrega un estado al historial (Preparando, Enviado, En tránsito…). Con
 * notify = true, manda al cliente el correo de ese estado.
 * occurredAt: fecha y hora en ISO (el navegador la convierte de su hora
 * local, así no se corre por el huso horario del servidor).
 */
export async function addShipmentEvent(
  ownerId: string,
  input: { status: string; occurredAt: string; note: string | null; notify: boolean },
): Promise<Result> {
  if (!(await isCurrentUserAdmin())) return { ok: false, error: NOT_ADMIN };
  if (!isShipmentStatus(input.status)) return { ok: false, error: "Estado no válido." };

  const occurredAt = new Date(input.occurredAt);
  if (Number.isNaN(occurredAt.getTime())) return { ok: false, error: "La fecha no es válida." };
  if (occurredAt.getTime() > Date.now() + 60 * 60 * 1000) {
    return { ok: false, error: "La fecha no puede estar en el futuro." };
  }
  const note = text(input.note, 500) || null;

  try {
    const shipmentId = await ensureShipment(ownerId);
    const shipment = await prisma.shipment.findUniqueOrThrow({
      where: { id: shipmentId },
      include: { carrier: true },
    });

    // Desde "Enviado" hace falta saber con quién va y cómo rastrearlo.
    if (SHIPPED_STATUSES.includes(input.status)) {
      if (!shipment.carrier) {
        return { ok: false, error: "Antes de marcarlo como enviado, guarda la paquetería en «Datos del envío»." };
      }
      if (shipment.carrier.needsTracking && !shipment.trackingNumber) {
        return { ok: false, error: `Antes de marcarlo como enviado, guarda el número de guía de ${shipment.carrier.nameEs}.` };
      }
    }

    const eventId = await prisma.$transaction(async (tx) => {
      const event = await tx.shipmentEvent.create({
        data: { shipmentId, status: input.status as ShipmentStatusValue, occurredAt, note },
        select: { id: true },
      });
      await recomputeShipment(tx, shipmentId);
      return event.id;
    });

    // El correo sale después de responder; si falla, el estado se conserva.
    if (input.notify) after(() => sendShipmentUpdateEmail(eventId));
    return { ok: true };
  } catch (error) {
    if (error instanceof UserError) return { ok: false, error: error.message };
    console.error("addShipmentEvent:", error);
    return { ok: false, error: SERVER_ERROR };
  }
}

/** Borra un estado capturado por error y recalcula el envío. */
export async function deleteShipmentEvent(eventId: string): Promise<Result> {
  if (!(await isCurrentUserAdmin())) return { ok: false, error: NOT_ADMIN };
  try {
    await prisma.$transaction(async (tx) => {
      const event = await tx.shipmentEvent.delete({ where: { id: eventId }, select: { shipmentId: true } });
      await recomputeShipment(tx, event.shipmentId);
    });
    return { ok: true };
  } catch (error) {
    console.error("deleteShipmentEvent:", error);
    return { ok: false, error: SERVER_ERROR };
  }
}

/* ─────────────── Guía en PDF (bucket privado) ─────────────── */

/**
 * Bucket PRIVADO: la guía lleva nombre, dirección y teléfono del cliente,
 * así que nunca es pública. Para verla se genera un enlace firmado que
 * caduca en unos minutos.
 */

const LABEL_PATH_REGEX = /^labels\/[0-9a-f-]{36}\.pdf$/;

/** Crea el bucket la primera vez que se usa (así no hay paso manual). */
async function ensureLabelsBucket(): Promise<void> {
  const supabase = createAdminClient();
  const { data } = await supabase.storage.getBucket(LABELS_BUCKET);
  if (data) return;
  const { error } = await supabase.storage.createBucket(LABELS_BUCKET, {
    public: false,
    fileSizeLimit: LABEL_MAX_BYTES,
    allowedMimeTypes: ["application/pdf"],
  });
  // Si otra petición lo creó al mismo tiempo, no es un error.
  if (error && !/already exists/i.test(error.message)) throw error;
}

/**
 * Permiso para subir la guía en PDF directo a Supabase (URL firmada de un
 * solo uso), igual que las fotos de productos: así el archivo no pasa por
 * el servidor de la tienda.
 */
export async function createShipmentLabelUpload(input: {
  contentType: string;
  size: number;
}): Promise<{ ok: true; path: string; token: string } | { ok: false; error: string }> {
  if (!(await isCurrentUserAdmin())) return { ok: false, error: NOT_ADMIN };
  if (input.contentType !== "application/pdf") return { ok: false, error: "La guía debe ser un PDF." };
  if (!Number.isFinite(input.size) || input.size <= 0 || input.size > LABEL_MAX_BYTES) {
    return { ok: false, error: "El PDF debe pesar menos de 5 MB." };
  }
  try {
    await ensureLabelsBucket();
    const supabase = createAdminClient();
    const path = `labels/${crypto.randomUUID()}.pdf`;
    const { data, error } = await supabase.storage.from(LABELS_BUCKET).createSignedUploadUrl(path);
    if (error || !data) throw error ?? new Error("sin datos");
    return { ok: true, path: data.path, token: data.token };
  } catch (error) {
    console.error("createShipmentLabelUpload:", error);
    return { ok: false, error: "No se pudo preparar la subida del PDF." };
  }
}

/** Liga el PDF ya subido al envío (y borra el anterior, si había). */
export async function attachShipmentLabel(
  ownerId: string,
  input: { path: string; fileName: string },
): Promise<Result> {
  if (!(await isCurrentUserAdmin())) return { ok: false, error: NOT_ADMIN };
  if (!LABEL_PATH_REGEX.test(input.path)) return { ok: false, error: "Archivo no válido." };
  try {
    const shipmentId = await ensureShipment(ownerId);
    const previous = await prisma.shipment.findUniqueOrThrow({
      where: { id: shipmentId },
      select: { labelStoragePath: true },
    });
    await prisma.shipment.update({
      where: { id: shipmentId },
      data: { labelStoragePath: input.path, labelFileName: text(input.fileName, 120) || "guia.pdf" },
    });
    if (previous.labelStoragePath && previous.labelStoragePath !== input.path) {
      await createAdminClient().storage.from(LABELS_BUCKET).remove([previous.labelStoragePath]);
    }
    return { ok: true };
  } catch (error) {
    if (error instanceof UserError) return { ok: false, error: error.message };
    console.error("attachShipmentLabel:", error);
    return { ok: false, error: SERVER_ERROR };
  }
}

/** Enlace temporal (5 minutos) para abrir o descargar la guía. */
export async function getShipmentLabelUrl(ownerId: string): Promise<Result<{ url: string }>> {
  if (!(await isCurrentUserAdmin())) return { ok: false, error: NOT_ADMIN };
  const id = ownerId.toUpperCase();
  const kind = ownerKind(id);
  if (!kind) return { ok: false, error: "Número no válido." };
  const shipment = await prisma.shipment.findUnique({
    where: kind === "order" ? { orderId: id } : { reservationId: id },
    select: { labelStoragePath: true },
  });
  if (!shipment?.labelStoragePath) return { ok: false, error: "Este envío no tiene guía en PDF." };
  const { data, error } = await createAdminClient()
    .storage.from(LABELS_BUCKET)
    .createSignedUrl(shipment.labelStoragePath, 300);
  if (error || !data) {
    console.error("getShipmentLabelUrl:", error);
    return { ok: false, error: "No se pudo abrir el PDF." };
  }
  return { ok: true, data: { url: data.signedUrl } };
}

/** Quita la guía en PDF del envío y borra el archivo. */
export async function removeShipmentLabel(ownerId: string): Promise<Result> {
  if (!(await isCurrentUserAdmin())) return { ok: false, error: NOT_ADMIN };
  const id = ownerId.toUpperCase();
  const kind = ownerKind(id);
  if (!kind) return { ok: false, error: "Número no válido." };
  try {
    const where = kind === "order" ? { orderId: id } : { reservationId: id };
    const shipment = await prisma.shipment.findUnique({ where, select: { id: true, labelStoragePath: true } });
    if (!shipment?.labelStoragePath) return { ok: true };
    await prisma.shipment.update({
      where: { id: shipment.id },
      data: { labelStoragePath: null, labelFileName: null },
    });
    await createAdminClient().storage.from(LABELS_BUCKET).remove([shipment.labelStoragePath]);
    return { ok: true };
  } catch (error) {
    console.error("removeShipmentLabel:", error);
    return { ok: false, error: SERVER_ERROR };
  }
}
