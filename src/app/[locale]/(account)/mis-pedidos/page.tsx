/**
 * ============================================================================
 * PAGE: /[locale]/(account)/mis-pedidos — MKATALINA · Fase 13 · Etapa 10
 * ============================================================================
 *
 * LISTA de los pedidos del cliente (getMyOrders), del más reciente al más
 * antiguo. Cada tarjeta lleva al detalle (/mis-pedidos/[orderId]), donde
 * está el seguimiento completo del envío.
 *
 * CORRECCIÓN DE LA ETAPA 10: este archivo contenía por error una copia de
 * la página de DETALLE, así que /mis-pedidos mostraba "Pedido no
 * encontrado" en lugar de la lista. Se reescribió como lista con los textos
 * que ya existían en messages (myOrders.*), y cada pedido muestra además el
 * estado de su envío (Preparando, En tránsito, Entregado…).
 *
 * Vive bajo (account): el layout ya exige sesión iniciada.
 * ============================================================================
 */

"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Package, Truck } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { getMyOrders } from "@/actions/orders";
import { OrderStatusBadge } from "@/components/account/OrderStatusBadge";
import { useShopHref } from "@/components/providers/CatalogProvider";
import { shipmentStatusLabel } from "@/lib/shipment-status";
import { formatPrice } from "@/lib/format";

type OrderSummary = Awaited<ReturnType<typeof getMyOrders>>[number];

export default function MyOrdersPage() {
  const t = useTranslations("myOrders");
  const locale = useLocale();
  const lang = locale === "en" ? "en" : "es";
  const shopHref = useShopHref();

  // null = cargando
  const [orders, setOrders] = useState<OrderSummary[] | null>(null);

  useEffect(() => {
    getMyOrders()
      .then(setOrders)
      .catch(() => setOrders([]));
  }, []);

  if (orders === null) {
    return <div className="h-64" aria-hidden="true" />;
  }

  const intlLocale = lang === "en" ? "en-US" : "es-MX";

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-3xl font-medium">{t("title")}</h1>
        <p className="text-sm text-muted-foreground mt-1">
          {orders.length > 0 ? t("subtitleWithOrders") : t("subtitleEmpty")}
        </p>
      </header>

      {orders.length === 0 ? (
        <div className="border border-border rounded-md bg-card p-10 text-center space-y-4">
          <Package className="h-8 w-8 mx-auto text-muted-foreground" aria-hidden="true" />
          <h2 className="font-display text-xl font-medium">{t("empty.title")}</h2>
          <p className="text-sm text-muted-foreground max-w-md mx-auto">
            {t("empty.description")}
          </p>
          <Button asChild>
            <Link href={shopHref}>{t("empty.ctaButton")}</Link>
          </Button>
        </div>
      ) : (
        <ul className="space-y-4">
          {orders.map((order) => {
            const date = new Intl.DateTimeFormat(intlLocale, {
              day: "numeric",
              month: "long",
              year: "numeric",
            }).format(new Date(order.createdAt));
            const units = order.items.reduce((sum, i) => sum + i.quantity, 0);
            const shown = order.items.slice(0, 2);
            const more = order.items.length - shown.length;

            return (
              <li key={order.id} className="border border-border rounded-md bg-card p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
                      {t("card.orderEyebrow")}
                    </p>
                    <p className="font-mono text-sm font-medium">{order.id}</p>
                    <p className="text-xs text-muted-foreground">{date}</p>
                  </div>
                  <OrderStatusBadge status={order.status} />
                </div>

                <p className="text-sm">
                  {shown.map((i) => `${i.name} × ${i.quantity}`).join(" · ")}
                  {more > 0 && (
                    <span className="text-muted-foreground">
                      {" "}
                      {more === 1 ? t("card.moreSingular", { count: more }) : t("card.morePlural", { count: more })}
                    </span>
                  )}
                </p>

                {/* Estado del envío (Etapa 10) */}
                {order.shipmentStatus && (
                  <p className="flex items-center gap-1.5 text-sm text-accent">
                    <Truck className="h-4 w-4" aria-hidden="true" />
                    {shipmentStatusLabel(order.shipmentStatus, lang)}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border">
                  <p className="text-sm">
                    <span className="text-muted-foreground">
                      {units} {units === 1 ? t("card.productsSingular") : t("card.productsPlural")} ·{" "}
                      {t("card.totalLabel")}{" "}
                    </span>
                    <span className="font-medium tabular-nums">{formatPrice(order.total)}</span>
                  </p>
                  <Button asChild size="sm" variant="outline">
                    <Link href={`/mis-pedidos/${order.id}`}>{t("card.viewDetailButton")}</Link>
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
