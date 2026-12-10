/**
 * ============================================================================
 *  MKatalina · Estados del envío y vista pública · Fase 13 · Etapa 10
 * ============================================================================
 *
 *  Reemplaza a src/lib/shipping-carriers.ts, que tenía las paqueterías
 *  escritas en el código. Las paqueterías ahora viven en la tabla "carriers"
 *  (se editan en /admin/envios/paqueterias); aquí quedan solo las REGLAS que
 *  comparten el panel, la cuenta del cliente, la página /rastreo y los
 *  correos:
 *    - los estados del envío, su orden y sus nombres en ES/EN;
 *    - cómo se arma el enlace de rastreo a partir de la plantilla;
 *    - la forma de los datos PÚBLICOS de un envío (lo que puede ver el
 *      cliente; nada de costos ni notas internas).
 *
 *  Sin secretos ni Prisma: se puede importar desde el navegador.
 * ============================================================================
 */

/** Estados del envío (los mismos del enum ShipmentStatus de Prisma). */
export const SHIPMENT_STATUSES = [
  "PREPARANDO",
  "ENVIADO",
  "EN_TRANSITO",
  "EN_REPARTO",
  "ENTREGADO",
  "INCIDENCIA",
] as const;

export type ShipmentStatusValue = (typeof SHIPMENT_STATUSES)[number];

export function isShipmentStatus(value: unknown): value is ShipmentStatusValue {
  return typeof value === "string" && (SHIPMENT_STATUSES as readonly string[]).includes(value);
}

/** Nombres para el cliente (y para el panel, en español). */
export const SHIPMENT_STATUS_LABELS: Record<ShipmentStatusValue, { es: string; en: string }> = {
  PREPARANDO: { es: "Preparando tu pedido", en: "Preparing your order" },
  ENVIADO: { es: "Enviado", en: "Shipped" },
  EN_TRANSITO: { es: "En tránsito", en: "In transit" },
  EN_REPARTO: { es: "En reparto", en: "Out for delivery" },
  ENTREGADO: { es: "Entregado", en: "Delivered" },
  INCIDENCIA: { es: "Incidencia", en: "Delivery issue" },
};

export function shipmentStatusLabel(status: string, locale: string): string {
  if (!isShipmentStatus(status)) return status;
  return SHIPMENT_STATUS_LABELS[status][locale === "en" ? "en" : "es"];
}

/**
 * Estados que significan "ya salió con la paquetería". Desde ENVIADO hace
 * falta la paquetería (y la guía si esa paquetería la usa).
 */
export const SHIPPED_STATUSES: readonly ShipmentStatusValue[] = [
  "ENVIADO",
  "EN_TRANSITO",
  "EN_REPARTO",
  "ENTREGADO",
  "INCIDENCIA",
];

/** Lo que se escribe en la plantilla de rastreo en lugar del número. */
export const TRACKING_PLACEHOLDER = "{guia}";

/**
 * Enlace de rastreo de una guía:
 *   - plantilla con {guia} → se reemplaza por el número (DHL);
 *   - plantilla sin {guia} → abre la página de rastreo tal cual y el
 *     cliente pega su número (Estafeta). Lo indica `pasteNumber`.
 */
export function buildTrackingLink(
  template: string | null | undefined,
  trackingNumber: string | null | undefined,
): { url: string; pasteNumber: boolean } | null {
  if (!template || !trackingNumber) return null;
  if (template.includes(TRACKING_PLACEHOLDER)) {
    return {
      url: template.split(TRACKING_PLACEHOLDER).join(encodeURIComponent(trackingNumber)),
      pasteNumber: false,
    };
  }
  return { url: template, pasteNumber: true };
}

/** Formato de una guía: letras, números y guiones, de 5 a 40 caracteres. */
export const TRACKING_NUMBER_REGEX = /^[A-Za-z0-9-]{5,40}$/;

/** Limpia una guía pegada (las paqueterías la muestran a veces con espacios). */
export function normalizeTrackingNumber(raw: string): string {
  return raw.replace(/\s+/g, "").toUpperCase();
}

/* ───────────────────── Datos públicos de un envío ───────────────────── */

export interface PublicShipmentEvent {
  status: ShipmentStatusValue;
  /** ISO */
  occurredAt: string;
  /** Nota que la tienda escribió para el cliente. */
  note: string | null;
}

/** Un envío tal como lo ve el cliente. */
export interface PublicShipment {
  status: ShipmentStatusValue;
  carrierName: { es: string; en: string } | null;
  trackingNumber: string | null;
  trackingUrl: string | null;
  /** true si el cliente debe pegar la guía en la página de la paquetería. */
  pasteNumber: boolean;
  shippedAt: string | null;
  /** "AAAA-MM-DD" (solo fecha, sin hora). */
  estimatedDeliveryAt: string | null;
  deliveredAt: string | null;
  /** Del más reciente al más antiguo. */
  events: PublicShipmentEvent[];
}

/** Respuesta de la página pública /rastreo. */
export interface PublicTrackingResult {
  kind: "order" | "reservation";
  id: string;
  createdAt: string;
  /** Estado del pedido o apartado (PAGADO, COMPLETADO…). */
  orderStatus: string;
  items: { name: string; quantity: number }[];
  /** Solo ciudad, estado y país (nunca la calle). */
  destination: string;
  /** Método de envío pagado (en pedidos). */
  shippingLabel: string | null;
  /** true = apartado para recoger en tienda (no lleva envío). */
  pickup: boolean;
  /** null = aún no se registra el envío. */
  shipment: PublicShipment | null;
}

/**
 * Formatea la fecha estimada ("AAAA-MM-DD") sin que el huso horario la
 * corra un día: se arma en UTC y se muestra en UTC.
 */
export function formatEstimatedDate(isoDate: string, locale: string): string {
  const [y, m, d] = isoDate.slice(0, 10).split("-").map(Number);
  return new Intl.DateTimeFormat(locale === "en" ? "en-US" : "es-MX", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

/**
 * Bucket PRIVADO de Supabase Storage donde se guardan las guías en PDF
 * (llevan la dirección del cliente). Lo crea el servidor la primera vez que
 * se sube una (src/actions/admin-shipping.ts).
 */
export const LABELS_BUCKET = "shipping-labels";
export const LABEL_MAX_BYTES = 5 * 1024 * 1024;

/**
 * Suma días HÁBILES (lunes a viernes) a una fecha y devuelve "AAAA-MM-DD".
 * Sirve para proponer la fecha estimada de entrega al marcar como enviado
 * (fecha de envío + días máximos del método). La tienda puede cambiarla.
 */
export function addBusinessDays(from: Date, days: number): string {
  const date = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  let added = 0;
  while (added < days) {
    date.setDate(date.getDate() + 1);
    const weekday = date.getDay();
    if (weekday !== 0 && weekday !== 6) added += 1;
  }
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${mm}-${dd}`;
}
