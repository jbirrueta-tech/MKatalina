/**
 * ============================================================================
 * SHIPMENT TRACKING — MKATALINA · Fase 13 · Etapa 10
 * ============================================================================
 *
 * Seguimiento de un envío, tal como lo ve el CLIENTE. Un solo componente
 * para los tres lugares donde se consulta:
 *   - Detalle del pedido en "Mis pedidos".
 *   - Tarjeta de un apartado liquidado en "Mis apartados".
 *   - La página pública /rastreo (para quien compró como invitado).
 *
 * Muestra: estado actual, paquetería, número de guía (con botón Copiar),
 * enlace a la paquetería, fecha estimada (o de entrega) y el HISTORIAL de
 * estados con fecha y la nota que dejó la tienda.
 *
 * Recibe datos PÚBLICOS (PublicShipment, src/lib/shipment-status.ts): nunca
 * llegan aquí el costo real de la guía ni las notas internas.
 * Textos en un objeto {es, en} aquí mismo (autónomo).
 * ============================================================================
 */

"use client";

import { useState } from "react";
import { CheckCircle2, AlertTriangle, Package, Truck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  formatEstimatedDate,
  shipmentStatusLabel,
  type PublicShipment,
} from "@/lib/shipment-status";

const COPY = {
  es: {
    title: "Seguimiento del envío",
    carrier: "Paquetería",
    trackingNumber: "Número de guía",
    estimated: "Entrega estimada",
    deliveredOn: "Entregado el",
    shippedOn: "Enviado el",
    track: "Rastrear en la paquetería",
    copy: "Copiar",
    copied: "Copiado",
    paste: "En la página de la paquetería, pega tu número de guía.",
    history: "Historial",
  },
  en: {
    title: "Shipment tracking",
    carrier: "Carrier",
    trackingNumber: "Tracking number",
    estimated: "Estimated delivery",
    deliveredOn: "Delivered on",
    shippedOn: "Shipped on",
    track: "Track with the carrier",
    copy: "Copy",
    copied: "Copied",
    paste: "On the carrier's page, paste your tracking number.",
    history: "History",
  },
} as const;

/** Icono y color del estado actual. */
function statusStyle(status: PublicShipment["status"]) {
  if (status === "ENTREGADO") return { Icon: CheckCircle2, className: "text-green-700" };
  if (status === "INCIDENCIA") return { Icon: AlertTriangle, className: "text-destructive" };
  if (status === "PREPARANDO") return { Icon: Package, className: "text-accent" };
  return { Icon: Truck, className: "text-accent" };
}

export function ShipmentTracking({
  shipment,
  lang,
  /** Sin borde ni título (para meterlo dentro de otra tarjeta). */
  compact = false,
}: {
  shipment: PublicShipment;
  lang: "es" | "en";
  compact?: boolean;
}) {
  const t = COPY[lang];
  const [copied, setCopied] = useState(false);
  const intlLocale = lang === "en" ? "en-US" : "es-MX";

  const formatDay = (iso: string) =>
    new Intl.DateTimeFormat(intlLocale, { day: "numeric", month: "long", year: "numeric" }).format(
      new Date(iso),
    );
  const formatMoment = (iso: string) =>
    new Intl.DateTimeFormat(intlLocale, {
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(iso));

  /** Copia la guía (útil para pegarla en Estafeta). */
  const copyTracking = async () => {
    if (!shipment.trackingNumber) return;
    try {
      await navigator.clipboard.writeText(shipment.trackingNumber);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Sin permiso de portapapeles: el número sigue visible para copiarlo.
    }
  };

  const { Icon, className } = statusStyle(shipment.status);
  const delivered = shipment.status === "ENTREGADO";

  return (
    <section
      className={cn(
        "space-y-4",
        !compact && "border border-border rounded-md bg-card p-6",
      )}
    >
      {!compact && (
        <h2 className="text-xs uppercase tracking-[0.15em] font-medium">{t.title}</h2>
      )}

      {/* Estado actual */}
      <p className={cn("flex items-center gap-2 text-base font-medium", className)}>
        <Icon className="h-5 w-5 flex-shrink-0" aria-hidden="true" />
        {shipmentStatusLabel(shipment.status, lang)}
      </p>

      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        {shipment.carrierName && (
          <div>
            <dt className="text-muted-foreground text-xs">{t.carrier}</dt>
            <dd>{shipment.carrierName[lang]}</dd>
          </div>
        )}
        {shipment.trackingNumber && (
          <div>
            <dt className="text-muted-foreground text-xs">{t.trackingNumber}</dt>
            <dd className="flex items-center gap-2">
              <span className="font-mono">{shipment.trackingNumber}</span>
              <button
                type="button"
                onClick={() => void copyTracking()}
                className="text-xs text-accent hover:underline"
              >
                {copied ? t.copied : t.copy}
              </button>
            </dd>
          </div>
        )}
        {shipment.shippedAt && (
          <div>
            <dt className="text-muted-foreground text-xs">{t.shippedOn}</dt>
            <dd>{formatDay(shipment.shippedAt)}</dd>
          </div>
        )}
        {delivered && shipment.deliveredAt ? (
          <div>
            <dt className="text-muted-foreground text-xs">{t.deliveredOn}</dt>
            <dd>{formatDay(shipment.deliveredAt)}</dd>
          </div>
        ) : (
          shipment.estimatedDeliveryAt && (
            <div>
              <dt className="text-muted-foreground text-xs">{t.estimated}</dt>
              <dd className="first-letter:uppercase">
                {formatEstimatedDate(shipment.estimatedDeliveryAt, lang)}
              </dd>
            </div>
          )
        )}
      </dl>

      {shipment.trackingUrl && !delivered && (
        <div className="space-y-1">
          <Button asChild size="sm">
            <a href={shipment.trackingUrl} target="_blank" rel="noopener noreferrer">
              {t.track} ↗
            </a>
          </Button>
          {shipment.pasteNumber && <p className="text-xs text-muted-foreground">{t.paste}</p>}
        </div>
      )}

      {/* Historial (del más reciente al más antiguo) */}
      {shipment.events.length > 0 && (
        <div>
          <h3 className="text-xs uppercase tracking-[0.15em] text-muted-foreground mb-3">
            {t.history}
          </h3>
          <ol className="relative border-l border-border ml-1.5 space-y-4">
            {shipment.events.map((event, index) => (
              <li key={`${event.occurredAt}-${index}`} className="pl-5 relative">
                <span
                  className={cn(
                    "absolute -left-[5px] top-1.5 h-2.5 w-2.5 rounded-full",
                    index === 0 ? "bg-accent" : "bg-border",
                  )}
                  aria-hidden="true"
                />
                <p className={cn("text-sm", index === 0 && "font-medium")}>
                  {shipmentStatusLabel(event.status, lang)}
                </p>
                <p className="text-xs text-muted-foreground">{formatMoment(event.occurredAt)}</p>
                {event.note && (
                  <p className="text-sm text-muted-foreground mt-1 whitespace-pre-line">
                    {event.note}
                  </p>
                )}
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}
