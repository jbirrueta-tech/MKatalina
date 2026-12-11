/**
 * ============================================================================
 *  MKatalina · Cálculo de tarifas de envío · Fase 13 · Etapa 10
 * ============================================================================
 *
 *  CAMBIO DE LA ETAPA 10 — LAS TARIFAS YA NO VIVEN EN EL CÓDIGO
 *  Antes este archivo tenía los precios, las zonas y la lista de países
 *  escritos a mano: cambiar un precio exigía programar y volver a publicar.
 *  Ahora todo eso está en la base (tablas shipping_zones, shipping_methods y
 *  shipping_rates) y se edita en /admin/envios.
 *
 *  Aquí solo quedan las REGLAS para usar esa configuración, como funciones
 *  puras que reciben un ShippingConfig:
 *    - en el SERVIDOR, el config sale de src/lib/shipping-config.ts (Prisma);
 *    - en el NAVEGADOR, del hook useShippingConfig (que lo pide al servidor).
 *  Al ser las mismas funciones en los dos lados, el precio que ve el cliente
 *  es el mismo que cobra el servidor. Y el servidor SIEMPRE recalcula al
 *  cobrar: nunca usa un precio que venga del navegador.
 *
 *  REGLAS
 *    1. Zona del país: la zona que lo incluye; si ninguna, la de "resto del
 *       mundo" (isFallback). Si tampoco hay, no hay envío a ese país.
 *       Si la zona está DESACTIVADA (Etapa 10B), tampoco hay envío: el
 *       checkout muestra "no tenemos envío a su país" y ofrece guardar el
 *       pedido como apartados (isShippingBlocked).
 *    2. Un método se ofrece si tiene precio en esa zona y, cuando el método
 *       limita códigos postales (la entrega local), el CP coincide con
 *       alguno de sus prefijos.
 *    3. El orden es el del panel (position).
 *
 *  Sin secretos ni Prisma: se puede importar desde el navegador.
 * ============================================================================
 */

import { DEFAULT_COUNTRY } from "@/lib/countries";

/** Slug de un método de envío ("estandar", "express", "local"…). */
export type ShippingMethodId = string;

/** Una zona, tal como la usa el cálculo. */
export interface ShippingConfigZone {
  id: string;
  nameEs: string;
  nameEn: string;
  countries: string[];
  isFallback: boolean;
  /** false = la tienda no envía a estos países por ahora. */
  isActive: boolean;
}

/** Un método ACTIVO, con su precio por zona. */
export interface ShippingConfigMethod {
  slug: string;
  nameEs: string;
  nameEn: string;
  minDays: number | null;
  maxDays: number | null;
  /** Prefijos de CP donde aplica; vacío = cualquiera. */
  postalCodePrefixes: string[];
  /** zoneId → precio en pesos. Sin entrada = no se ofrece en esa zona. */
  rates: Record<string, number>;
}

/**
 * Toda la configuración que necesita el cálculo. Es un objeto simple
 * (serializable) para poder mandarlo del servidor al navegador.
 */
export interface ShippingConfig {
  zones: ShippingConfigZone[];
  /** Solo los métodos activos, ya ordenados. */
  methods: ShippingConfigMethod[];
  /** Aviso de impuestos de importación (envíos al extranjero). */
  customsNotice: { es: string; en: string };
}

/** Destino de un envío: lo único que importa para el precio. */
export interface ShippingDestination {
  country: string;
  postalCode?: string | null;
}

/** Un método listo para mostrar en el checkout. */
export interface ShippingOption {
  id: ShippingMethodId;
  label: string;
  description: string;
  price: number;
}

/* ─────────────────────────── Funciones ─────────────────────────── */

/** ¿El envío sale del país de la tienda? (decide el aviso de aduana). */
export function isInternational(country: string): boolean {
  return country !== DEFAULT_COUNTRY;
}

/**
 * Código postal "limpio" para comparar: sin espacios ni guiones y en
 * mayúsculas ("82 000" y "82000" son el mismo).
 */
export function normalizePostalCode(raw: string | null | undefined): string {
  return (raw ?? "").replace(/[\s-]/g, "").toUpperCase();
}

/** Zona de un país, o null si no hay ninguna que lo cubra. */
export function shippingZone(
  config: ShippingConfig,
  country: string,
): ShippingConfigZone | null {
  const code = country.toUpperCase();
  return (
    config.zones.find((z) => z.countries.includes(code)) ??
    config.zones.find((z) => z.isFallback) ??
    null
  );
}

/**
 * ¿El método aplica a este código postal? Si el método no limita códigos
 * postales, aplica siempre. Si los limita y el CP está vacío, NO aplica
 * (no se puede saber si la dirección está dentro de la zona).
 */
export function matchesPostalCode(
  method: Pick<ShippingConfigMethod, "postalCodePrefixes">,
  postalCode: string | null | undefined,
): boolean {
  if (method.postalCodePrefixes.length === 0) return true;
  const cp = normalizePostalCode(postalCode);
  if (!cp) return false;
  return method.postalCodePrefixes.some((prefix) =>
    cp.startsWith(normalizePostalCode(prefix)),
  );
}

/**
 * Costo del envío en pesos, o null si ese método no se ofrece para ese
 * destino (no existe, está inactivo, no tiene precio en la zona o el CP no
 * coincide). El servidor rechaza el cobro cuando esto da null.
 */
export function getShippingCost(
  config: ShippingConfig,
  destination: ShippingDestination,
  methodSlug: string,
): number | null {
  const zone = shippingZone(config, destination.country);
  if (!zone || !zone.isActive) return null;
  const method = config.methods.find((m) => m.slug === methodSlug);
  if (!method) return null;
  const price = method.rates[zone.id];
  if (price === undefined) return null;
  if (!matchesPostalCode(method, destination.postalCode)) return null;
  return price;
}

/**
 * Texto de tiempo de entrega: "3-5 días hábiles", "1 día hábil",
 * "El mismo día o al siguiente día hábil" (0-1). Vacío si no se capturaron
 * días.
 */
export function transitText(
  minDays: number | null,
  maxDays: number | null,
  locale: string,
): string {
  const en = locale === "en";
  const min = minDays ?? maxDays;
  const max = maxDays ?? minDays;
  if (min === null || max === null) return "";

  if (max === 0) return en ? "Same day" : "El mismo día";
  if (min === 0 && max === 1) {
    return en ? "Same or next business day" : "El mismo día o al siguiente día hábil";
  }
  if (min === 0) {
    return en
      ? `Same day or up to ${max} business days`
      : `El mismo día o hasta ${max} días hábiles`;
  }
  const range = min === max ? `${max}` : `${min}-${max}`;
  return en
    ? `${range} business day${max === 1 ? "" : "s"}`
    : `${range} día${max === 1 ? "" : "s"} hábil${max === 1 ? "" : "es"}`;
}

/**
 * Métodos que se pueden elegir para un destino, con nombre, descripción y
 * precio en el idioma indicado. Fuera del país de la tienda, la descripción
 * suma el nombre de la zona (ej. "2-5 días hábiles · Europa").
 */
export function getShippingOptions(
  config: ShippingConfig,
  destination: ShippingDestination,
  locale: string,
): ShippingOption[] {
  const en = locale === "en";
  const zone = shippingZone(config, destination.country);
  if (!zone || !zone.isActive) return [];

  const zoneName = isInternational(destination.country)
    ? ` · ${en ? zone.nameEn : zone.nameEs}`
    : "";

  return config.methods.flatMap((method) => {
    const price = getShippingCost(config, destination, method.slug);
    if (price === null) return [];
    return [
      {
        id: method.slug,
        label: en ? method.nameEn : method.nameEs,
        description: `${transitText(method.minDays, method.maxDays, locale)}${zoneName}`,
        price,
      },
    ];
  });
}

/**
 * ¿La tienda NO envía a este país? Pasa cuando su zona está desactivada en
 * el panel, o cuando ninguna zona lo cubre (y no hay "resto del mundo").
 * Es distinto de "hay zona activa pero ningún método aplica" (por ejemplo,
 * un código postal fuera de la entrega local): ese caso tiene su propio
 * aviso y no ofrece apartar.
 */
export function isShippingBlocked(config: ShippingConfig, country: string): boolean {
  if (!country) return false;
  const zone = shippingZone(config, country);
  return !zone || !zone.isActive;
}

/** Aviso de impuestos en el idioma indicado (solo aplica al extranjero). */
export function customsNoticeText(config: ShippingConfig, locale: string): string {
  return locale === "en" ? config.customsNotice.en : config.customsNotice.es;
}

/**
 * Aviso de impuestos de RESPALDO: lo que el sitio muestra mientras la tienda
 * no escriba el suyo en /admin/envios/zonas (se guarda en site_settings con
 * la clave "shipping.customsNotice").
 */
export const DEFAULT_CUSTOMS_NOTICE = {
  es: "Envío internacional: tu país puede cobrar impuestos o aranceles de importación al recibir el paquete. Esos cargos los cubre quien recibe.",
  en: "International shipping: your country may charge import taxes or duties when the package arrives. Those charges are paid by the recipient.",
} as const;

/** Clave de site_settings donde vive el aviso de impuestos. */
export const CUSTOMS_NOTICE_SETTING_KEY = "shipping.customsNotice";
