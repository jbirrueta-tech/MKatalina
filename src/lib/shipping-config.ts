/**
 * ============================================================================
 *  MKatalina · Configuración de envíos leída de la base · Fase 13 · Etapa 10
 * ============================================================================
 *
 *  Arma el ShippingConfig (ver src/lib/shipping-rates.ts) con lo que la
 *  tienda capturó en /admin/envios: zonas, métodos ACTIVOS con sus precios y
 *  el aviso de impuestos.
 *
 *  Lo usan:
 *    - El cobro de PayPal (src/actions/paypal.ts) para recalcular el envío.
 *    - La acción pública getPublicShippingConfig (src/actions/shipping.ts),
 *      que lo manda al navegador para el checkout y los apartados.
 *    - Los correos y el panel, para el nombre de un método (methodLabel).
 *
 *  cache() de React: una sola lectura por petición aunque varias partes de
 *  la misma petición lo pidan. No se guarda entre peticiones a propósito:
 *  un cambio de precio en el panel debe verse en el siguiente cobro.
 *
 *  SOLO SERVIDOR (`server-only`): usa Prisma.
 * ============================================================================
 */

import "server-only";
import { cache } from "react";
import { prisma } from "@/lib/prisma";
import {
  CUSTOMS_NOTICE_SETTING_KEY,
  DEFAULT_CUSTOMS_NOTICE,
  type ShippingConfig,
} from "@/lib/shipping-rates";

/** La configuración vigente (solo métodos activos). */
export const getShippingConfig = cache(async (): Promise<ShippingConfig> => {
  const [zones, methods, notice] = await Promise.all([
    prisma.shippingZone.findMany({ orderBy: [{ position: "asc" }, { createdAt: "asc" }] }),
    prisma.shippingMethod.findMany({
      where: { isActive: true },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      include: { rates: { select: { zoneId: true, price: true } } },
    }),
    prisma.siteSetting.findUnique({ where: { key: CUSTOMS_NOTICE_SETTING_KEY } }),
  ]);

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
      slug: m.slug,
      nameEs: m.nameEs,
      nameEn: m.nameEn,
      minDays: m.minDays,
      maxDays: m.maxDays,
      postalCodePrefixes: m.postalCodePrefixes,
      rates: Object.fromEntries(m.rates.map((r) => [r.zoneId, r.price])),
    })),
    // Si la tienda no ha escrito su aviso (o lo dejó vacío), el de respaldo.
    customsNotice: {
      es: notice?.value.trim() || DEFAULT_CUSTOMS_NOTICE.es,
      en: notice?.valueEn.trim() || DEFAULT_CUSTOMS_NOTICE.en,
    },
  };
});

/**
 * Nombre de un método por su slug, en el idioma indicado. Busca también en
 * los INACTIVOS: un pedido viejo debe seguir mostrando el nombre del método
 * que pagó aunque la tienda ya no lo ofrezca. Si el método se borró, devuelve
 * el slug tal cual.
 */
export const methodLabel = cache(
  async (slug: string | null | undefined, locale: string): Promise<string> => {
    if (!slug) return "";
    const method = await prisma.shippingMethod.findUnique({
      where: { slug },
      select: { nameEs: true, nameEn: true },
    });
    if (!method) return slug;
    return locale === "en" ? method.nameEn : method.nameEs;
  },
);
