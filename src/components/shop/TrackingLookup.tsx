/**
 * ============================================================================
 * TRACKING LOOKUP — MKATALINA · Fase 13 · Etapa 10
 * ============================================================================
 *
 * Formulario de la página pública /rastreo: número de pedido o apartado +
 * correo → trackShipment (src/actions/shipping.ts) → resultado con
 * ShipmentTracking (el mismo componente de "Mis pedidos").
 *
 * Si el número existe pero aún no se registra el envío, se le dice al
 * cliente en qué va su pedido (pagado, en preparación…) en lugar de un
 * error. Si algo no coincide, un solo mensaje genérico: no se revela si el
 * número existe.
 * ============================================================================
 */

"use client";

import { useState, type FormEvent } from "react";
import { useLocale } from "next-intl";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { trackShipment } from "@/actions/shipping";
import { ShipmentTracking } from "@/components/account/ShipmentTracking";
import type { PublicTrackingResult } from "@/lib/shipment-status";

const COPY = {
  es: {
    idLabel: "Número de pedido o apartado",
    idPlaceholder: "MKTL-…",
    emailLabel: "Correo de la compra",
    submit: "Consultar",
    searching: "Consultando…",
    notFound: "No encontramos un pedido con esos datos. Revisa el número y el correo con el que compraste.",
    invalid: "Escribe el número completo (empieza con MKTL- o APTD-) y un correo válido.",
    order: "Pedido",
    reservation: "Apartado",
    destination: "Destino",
    method: "Envío",
    contents: "Contenido",
    noShipmentYet: "Tu pedido está confirmado. Aún no sale de nuestro taller; te avisaremos por correo en cuanto lo enviemos.",
    cancelled: "Este pedido fue cancelado. Si tienes dudas, escríbenos.",
    pickup: "Este apartado es para recoger en tienda: no lleva envío por paquetería.",
  },
  en: {
    idLabel: "Order or reservation number",
    idPlaceholder: "MKTL-…",
    emailLabel: "Email used for the purchase",
    submit: "Look up",
    searching: "Looking up…",
    notFound: "We couldn't find an order with those details. Check the number and the email you used to buy.",
    invalid: "Enter the full number (it starts with MKTL- or APTD-) and a valid email.",
    order: "Order",
    reservation: "Reservation",
    destination: "Destination",
    method: "Shipping",
    contents: "Contents",
    noShipmentYet: "Your order is confirmed. It hasn't left our workshop yet; we'll email you as soon as it ships.",
    cancelled: "This order was cancelled. If you have questions, contact us.",
    pickup: "This reservation is for store pickup, so it isn't shipped.",
  },
} as const;

export function TrackingLookup({ initialId }: { initialId: string }) {
  const locale = useLocale();
  const lang = locale === "en" ? "en" : "es";
  const t = COPY[lang];

  const [id, setId] = useState(initialId);
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PublicTrackingResult | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setResult(null);
    const res = await trackShipment({ id, email, locale: lang });
    setLoading(false);
    if (res.ok) setResult(res.result);
    else setError(res.error === "invalid" ? t.invalid : t.notFound);
  };

  const inputClass =
    "w-full h-11 px-3 bg-background border border-input rounded-md text-sm focus:outline-none focus:border-ring";

  return (
    <div className="space-y-8">
      <form onSubmit={handleSubmit} className="border border-border rounded-md bg-card p-6 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="tracking-id" className="block text-xs font-medium mb-1.5">
              {t.idLabel}
            </label>
            <input
              id="tracking-id"
              value={id}
              onChange={(e) => setId(e.target.value.toUpperCase())}
              placeholder={t.idPlaceholder}
              autoComplete="off"
              required
              className={`${inputClass} font-mono uppercase`}
            />
          </div>
          <div>
            <label htmlFor="tracking-email" className="block text-xs font-medium mb-1.5">
              {t.emailLabel}
            </label>
            <input
              id="tracking-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
              className={inputClass}
            />
          </div>
        </div>
        <Button type="submit" disabled={loading} className="w-full sm:w-auto gap-2">
          <Search className="h-4 w-4" aria-hidden="true" />
          {loading ? t.searching : t.submit}
        </Button>
        {error && (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        )}
      </form>

      {result && (
        <div className="space-y-6" aria-live="polite">
          <div className="border border-border rounded-md bg-card p-6 space-y-3 text-sm">
            <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
              {result.kind === "order" ? t.order : t.reservation}
            </p>
            <p className="font-mono text-lg font-medium">{result.id}</p>
            <dl className="grid gap-3 sm:grid-cols-2">
              {result.destination && (
                <div>
                  <dt className="text-xs text-muted-foreground">{t.destination}</dt>
                  <dd>{result.destination}</dd>
                </div>
              )}
              {result.shippingLabel && (
                <div>
                  <dt className="text-xs text-muted-foreground">{t.method}</dt>
                  <dd>{result.shippingLabel}</dd>
                </div>
              )}
              <div className="sm:col-span-2">
                <dt className="text-xs text-muted-foreground">{t.contents}</dt>
                <dd>{result.items.map((i) => `${i.name} × ${i.quantity}`).join(" · ")}</dd>
              </div>
            </dl>
          </div>

          {result.shipment ? (
            <ShipmentTracking shipment={result.shipment} lang={lang} />
          ) : (
            <p className="border border-dashed border-border rounded-md p-6 text-sm text-muted-foreground">
              {result.orderStatus === "CANCELADO"
                ? t.cancelled
                : result.pickup
                  ? t.pickup
                  : t.noShipmentYet}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
