/**
 * ============================================================================
 * PAGE: /[locale]/admin/envios — MKATALINA · Fase 13 · Etapa 10
 * ============================================================================
 *
 * Lista de todo lo que hay que enviar o ya se envió: pedidos pagados y
 * apartados liquidados con envío a domicilio (getShipmentList).
 *
 * Filtros pensados para el día a día de la tienda:
 *   Por enviar ... aún sin registrar o en "Preparando" (lo urgente).
 *   En camino .... Enviado, En tránsito o En reparto.
 *   Incidencias .. lo que necesita atención.
 *   Entregados / Todos.
 *
 * Cada fila abre la ficha del envío (/admin/envios/MKTL-…), donde se
 * captura todo. Panel solo en español.
 * ============================================================================
 */

"use client";

import { useEffect, useMemo, useState } from "react";
import { Link } from "@/i18n/navigation";
import { getShipmentList, type ShipmentListRow } from "@/actions/admin-shipping";
import { shipmentStatusLabel, formatEstimatedDate } from "@/lib/shipment-status";
import { countryName } from "@/lib/countries";
import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";

const FILTERS = [
  { id: "pending", label: "Por enviar" },
  { id: "transit", label: "En camino" },
  { id: "issue", label: "Incidencias" },
  { id: "delivered", label: "Entregados" },
  { id: "all", label: "Todos" },
] as const;
type FilterId = (typeof FILTERS)[number]["id"];

function matches(row: ShipmentListRow, filter: FilterId): boolean {
  const s = row.shipmentStatus;
  switch (filter) {
    case "pending":
      return s === null || s === "PREPARANDO";
    case "transit":
      return s === "ENVIADO" || s === "EN_TRANSITO" || s === "EN_REPARTO";
    case "issue":
      return s === "INCIDENCIA";
    case "delivered":
      return s === "ENTREGADO";
    default:
      return true;
  }
}

/** Color de la etiqueta de estado. */
function badgeClass(status: ShipmentListRow["shipmentStatus"]): string {
  if (status === null) return "bg-muted text-muted-foreground";
  if (status === "ENTREGADO") return "bg-[#5A8A4F]/10 text-[#5A8A4F]";
  if (status === "INCIDENCIA") return "bg-destructive/10 text-destructive";
  return "bg-accent/10 text-accent";
}

export default function ShipmentsPage() {
  const [rows, setRows] = useState<ShipmentListRow[] | null>(null);
  const [filter, setFilter] = useState<FilterId>("pending");
  const [query, setQuery] = useState("");

  useEffect(() => {
    getShipmentList()
      .then(setRows)
      .catch(() => setRows([]));
  }, []);

  const counts = useMemo(() => {
    const result = {} as Record<FilterId, number>;
    for (const f of FILTERS) result[f.id] = rows?.filter((r) => matches(r, f.id)).length ?? 0;
    return result;
  }, [rows]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (rows ?? []).filter(
      (r) =>
        matches(r, filter) &&
        (!q ||
          [r.id, r.customerName, r.email, r.trackingNumber ?? ""].some((v) =>
            v.toLowerCase().includes(q),
          )),
    );
  }, [rows, filter, query]);

  if (rows === null) return <div className="h-64" aria-hidden="true" />;

  const dateFmt = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short" });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            className={cn(
              "h-8 px-3 rounded-md border text-sm transition-colors",
              filter === f.id
                ? "border-accent text-accent bg-accent/5 font-medium"
                : "border-border text-muted-foreground hover:text-foreground",
            )}
          >
            {f.label} <span className="tabular-nums">({counts[f.id]})</span>
          </button>
        ))}
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar pedido, cliente o guía…"
          className="ml-auto h-8 w-full sm:w-64 px-3 rounded-md border border-input bg-background text-sm focus:outline-none focus:border-ring"
        />
      </div>

      {visible.length === 0 ? (
        <p className="text-sm text-muted-foreground py-8">
          {rows.length === 0 ? "Aún no hay pedidos pagados para enviar." : "No hay envíos en esta vista."}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-border text-left text-xs uppercase tracking-[0.1em] text-muted-foreground">
                <th className="py-3 pr-4 font-medium">Pedido</th>
                <th className="py-3 pr-4 font-medium">Cliente</th>
                <th className="py-3 pr-4 font-medium">Destino</th>
                <th className="py-3 pr-4 font-medium">Método cobrado</th>
                <th className="py-3 pr-4 font-medium">Estado</th>
                <th className="py-3 pr-4 font-medium">Guía</th>
                <th className="py-3 font-medium" />
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => {
                return (
                  <tr key={r.id} className="border-b border-border/60 hover:bg-muted/40 align-top">
                    <td className="py-3 pr-4 whitespace-nowrap">
                      <div className="font-mono text-xs">{r.id}</div>
                      <div className="text-xs text-muted-foreground">
                        {r.kind === "reservation" ? "Apartado · " : ""}
                        {dateFmt.format(new Date(r.createdAt))}
                      </div>
                    </td>
                    <td className="py-3 pr-4">
                      <div className="font-medium">{r.customerName}</div>
                      <div className="text-xs text-muted-foreground">{r.email}</div>
                    </td>
                    <td className="py-3 pr-4">
                      {r.destination}
                      <div className="text-xs text-muted-foreground">{countryName(r.country, "es")}</div>
                    </td>
                    <td className="py-3 pr-4">
                      {r.methodLabel}
                      <div className="text-xs text-muted-foreground tabular-nums">
                        {formatPrice(r.shippingCharged)}
                      </div>
                    </td>
                    <td className="py-3 pr-4 whitespace-nowrap">
                      <span
                        className={cn(
                          "inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium",
                          badgeClass(r.shipmentStatus),
                        )}
                      >
                        {r.shipmentStatus ? shipmentStatusLabel(r.shipmentStatus, "es") : "Sin registrar"}
                      </span>
                      {r.estimatedDeliveryAt && r.shipmentStatus !== "ENTREGADO" && (
                        <div className="text-xs text-muted-foreground mt-1">
                          Estimada: {formatEstimatedDate(r.estimatedDeliveryAt, "es")}
                        </div>
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      {r.carrierName ?? <span className="text-muted-foreground">—</span>}
                      {r.trackingNumber && (
                        <div className="font-mono text-xs text-muted-foreground">{r.trackingNumber}</div>
                      )}
                    </td>
                    <td className="py-3 text-right">
                      <Link
                        href={`/admin/envios/${r.id}`}
                        className="inline-flex h-8 items-center px-3 rounded-md border border-border text-xs hover:bg-muted whitespace-nowrap"
                      >
                        Abrir ficha
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
