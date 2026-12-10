/**
 * ============================================================================
 * PAGE: /[locale]/admin/envios/[id] — MKATALINA · Fase 13 · Etapa 10
 * ============================================================================
 *
 * FICHA DE UN ENVÍO (pedido MKTL-… o apartado APTD-…). Aquí la tienda
 * captura todo lo del envío físico, en el orden en que suele pasar:
 *
 *   1. Destinatario: la dirección congelada al pagar, con botón "Copiar
 *      dirección" para pegarla al generar la guía en la paquetería.
 *   2. Datos del envío: paquetería, número de guía, fecha estimada de
 *      entrega (con botón "Sugerir" = hoy + días del método), costo real de
 *      la guía (y el margen contra lo que pagó el cliente) y notas internas.
 *      Guardar NO avisa al cliente ni cambia el estado.
 *   3. Guía en PDF: se sube a un bucket privado; "Ver PDF" abre un enlace
 *      temporal.
 *   4. Historial: cada estado nuevo (Preparando, Enviado, En tránsito, En
 *      reparto, Entregado, Incidencia) con fecha, nota para el cliente y la
 *      casilla "Avisar al cliente por correo". El estado del pedido se
 *      actualiza solo. Un estado capturado por error se puede borrar.
 *
 * El cliente ve lo público (estado, guía, fechas, historial y notas para él)
 * en Mis pedidos / Mis apartados y en /rastreo. Nunca ve el costo real ni
 * las notas internas. Panel solo en español.
 * ============================================================================
 */

"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useParams } from "next/navigation";
import { toast } from "sonner";
import { ChevronLeft, Copy, ExternalLink, FileText, Trash2, Upload } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import {
  addShipmentEvent,
  attachShipmentLabel,
  createShipmentLabelUpload,
  deleteShipmentEvent,
  getShipmentDetail,
  getShipmentLabelUrl,
  removeShipmentLabel,
  saveShipmentDetails,
  type ShipmentDetail,
} from "@/actions/admin-shipping";
import {
  LABELS_BUCKET,
  LABEL_MAX_BYTES,
  SHIPMENT_STATUSES,
  addBusinessDays,
  shipmentStatusLabel,
  type ShipmentStatusValue,
} from "@/lib/shipment-status";
import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";

const ORDER_STATUS_LABEL: Record<string, string> = {
  PENDIENTE: "Pago pendiente",
  PAGADO: "Pagado",
  PROCESANDO: "Procesando",
  ENVIADO: "Enviado",
  ENTREGADO: "Entregado",
  CANCELADO: "Cancelado",
  ACTIVO: "Activo",
  COMPLETADO: "Liquidado",
};

/** Estado que se propone al agregar una actualización (el siguiente lógico). */
function nextStatus(current: ShipmentStatusValue | null): ShipmentStatusValue {
  switch (current) {
    case null:
      return "PREPARANDO";
    case "PREPARANDO":
      return "ENVIADO";
    case "ENVIADO":
      return "EN_TRANSITO";
    case "EN_TRANSITO":
      return "EN_REPARTO";
    default:
      return "ENTREGADO";
  }
}

/** Fecha y hora local actual en el formato de <input type="datetime-local">. */
function nowLocalInput(): string {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

const inputClass =
  "w-full h-10 px-3 rounded-md border border-input bg-background text-sm focus:outline-none focus:border-ring disabled:opacity-60";
const labelClass = "block text-xs font-medium mb-1.5";
const cardClass = "border border-border rounded-md bg-card p-5 space-y-4";
const cardTitle = "text-xs uppercase tracking-[0.15em] font-medium";

export default function ShipmentDetailPage() {
  const params = useParams();
  const id = decodeURIComponent(String(params.id)).toUpperCase();

  // undefined = cargando; null = no existe
  const [detail, setDetail] = useState<ShipmentDetail | null | undefined>(undefined);

  // Datos del envío
  const [carrierId, setCarrierId] = useState("");
  const [tracking, setTracking] = useState("");
  const [estimated, setEstimated] = useState("");
  const [labelCost, setLabelCost] = useState("");
  const [notes, setNotes] = useState("");
  const [savingDetails, setSavingDetails] = useState(false);

  // Nueva actualización
  const [eventStatus, setEventStatus] = useState<ShipmentStatusValue>("PREPARANDO");
  const [eventAt, setEventAt] = useState(nowLocalInput);
  const [eventNote, setEventNote] = useState("");
  const [notify, setNotify] = useState(true);
  const [savingEvent, setSavingEvent] = useState(false);

  const [uploading, setUploading] = useState(false);

  /** Guarda la ficha leída y rellena los formularios con ella. */
  const apply = useCallback((data: ShipmentDetail | null) => {
    setDetail(data);
    if (!data) return;
    const s = data.shipment;
    // Sin paquetería guardada, se propone la sugerida por el método.
    setCarrierId(s?.carrierId ?? data.method.defaultCarrierId ?? "");
    setTracking(s?.trackingNumber ?? "");
    setEstimated(s?.estimatedDeliveryAt ?? "");
    setLabelCost(s?.labelCost != null ? String(s.labelCost) : "");
    setNotes(s?.internalNotes ?? "");
    setEventStatus(nextStatus(s?.events.length ? s.status : null));
    setEventAt(nowLocalInput());
    setEventNote("");
    setNotify(true);
  }, []);

  /** Recarga la ficha (después de guardar algo). */
  const load = useCallback(
    () => getShipmentDetail(id).catch(() => null).then(apply),
    [id, apply],
  );

  useEffect(() => {
    getShipmentDetail(id)
      .catch(() => null)
      .then(apply);
  }, [id, apply]);

  if (detail === undefined) return <div className="h-64" aria-hidden="true" />;

  const backLink = (
    <Link href="/admin/envios" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
      <ChevronLeft className="h-4 w-4" /> Volver a envíos
    </Link>
  );

  if (detail === null) {
    return (
      <div className="space-y-4">
        {backLink}
        <p className="text-sm text-muted-foreground">No se encontró el pedido o apartado {id}.</p>
      </div>
    );
  }

  const shipment = detail.shipment;
  const selectedCarrier = detail.carriers.find((c) => c.id === carrierId) ?? null;
  const needsTracking = selectedCarrier?.needsTracking ?? true;
  const costNumber = labelCost === "" ? null : Number(labelCost);
  const margin = costNumber !== null && Number.isFinite(costNumber) ? detail.shippingCharged - costNumber : null;

  /* ─────────── Acciones ─────────── */

  const copyAddress = async () => {
    try {
      await navigator.clipboard.writeText(detail.addressLines.join("\n"));
      toast.success("Dirección copiada");
    } catch {
      toast.error("No se pudo copiar; selecciónala a mano.");
    }
  };

  const suggestEstimate = () => {
    if (detail.method.maxDays === null) {
      toast.info("Este método no tiene días de entrega capturados (Métodos y tarifas).");
      return;
    }
    const base = shipment?.shippedAt ? new Date(shipment.shippedAt) : new Date();
    setEstimated(addBusinessDays(base, detail.method.maxDays));
  };

  const handleSaveDetails = async (e: FormEvent) => {
    e.preventDefault();
    setSavingDetails(true);
    const res = await saveShipmentDetails(detail.id, {
      carrierId: carrierId || null,
      trackingNumber: needsTracking ? tracking : null,
      estimatedDeliveryAt: estimated || null,
      labelCost: labelCost === "" ? null : labelCost,
      internalNotes: notes,
    });
    setSavingDetails(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("Datos del envío guardados");
    await load();
  };

  const handleAddEvent = async (e: FormEvent) => {
    e.preventDefault();
    // Si hay cambios sin guardar en paquetería/guía, se guardan primero: al
    // marcar "Enviado" el servidor exige que ya estén registrados.
    const pendingCarrier =
      (shipment?.carrierId ?? "") !== carrierId ||
      (needsTracking && (shipment?.trackingNumber ?? "") !== tracking.replace(/\s+/g, "").toUpperCase());
    setSavingEvent(true);
    if (pendingCarrier) {
      const saved = await saveShipmentDetails(detail.id, {
        carrierId: carrierId || null,
        trackingNumber: needsTracking ? tracking : null,
        estimatedDeliveryAt: estimated || null,
        labelCost: labelCost === "" ? null : labelCost,
        internalNotes: notes,
      });
      if (!saved.ok) {
        setSavingEvent(false);
        toast.error(saved.error);
        return;
      }
    }
    const res = await addShipmentEvent(detail.id, {
      status: eventStatus,
      // La hora capturada es la local de quien usa el panel.
      occurredAt: new Date(eventAt).toISOString(),
      note: eventNote,
      notify,
    });
    setSavingEvent(false);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(notify ? "Estado agregado. Le estamos avisando al cliente por correo." : "Estado agregado");
    await load();
  };

  const handleDeleteEvent = async (eventId: string) => {
    if (!window.confirm("¿Borrar este estado del historial? El cliente dejará de verlo (si ya se le avisó por correo, ese correo no se puede deshacer).")) return;
    const res = await deleteShipmentEvent(eventId);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("Estado borrado");
    await load();
  };

  const handleUpload = async (file: File | undefined) => {
    if (!file) return;
    if (file.type !== "application/pdf") return void toast.error("La guía debe ser un PDF.");
    if (file.size > LABEL_MAX_BYTES) return void toast.error("El PDF debe pesar menos de 5 MB.");
    setUploading(true);
    try {
      const permit = await createShipmentLabelUpload({ contentType: file.type, size: file.size });
      if (!permit.ok) throw new Error(permit.error);
      const { error } = await createClient()
        .storage.from(LABELS_BUCKET)
        .uploadToSignedUrl(permit.path, permit.token, file, { contentType: "application/pdf" });
      if (error) throw new Error("La subida a Supabase falló.");
      const res = await attachShipmentLabel(detail.id, { path: permit.path, fileName: file.name });
      if (!res.ok) throw new Error(res.error);
      toast.success("Guía en PDF guardada");
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo subir el PDF.");
    } finally {
      setUploading(false);
    }
  };

  const openLabel = async () => {
    const res = await getShipmentLabelUrl(detail.id);
    if (res.ok && res.data) window.open(res.data.url, "_blank", "noopener,noreferrer");
    else if (!res.ok) toast.error(res.error);
  };

  const handleRemoveLabel = async () => {
    if (!window.confirm("¿Quitar la guía en PDF? El archivo se borra.")) return;
    const res = await removeShipmentLabel(detail.id);
    if (!res.ok) return void toast.error(res.error);
    toast.success("PDF quitado");
    await load();
  };

  const dateTimeFmt = new Intl.DateTimeFormat("es-MX", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

  /* ─────────── Vista ─────────── */

  return (
    <div className="space-y-6">
      {backLink}

      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
            {detail.kind === "order" ? "Pedido" : "Apartado"} ·{" "}
            {ORDER_STATUS_LABEL[detail.ownerStatus] ?? detail.ownerStatus}
          </p>
          <h2 className="font-mono text-xl font-medium">{detail.id}</h2>
          <p className="text-sm text-muted-foreground">
            {new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "long", year: "numeric" }).format(
              new Date(detail.createdAt),
            )}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span
            className={cn(
              "inline-flex rounded-full px-3 py-1 text-sm font-medium",
              !shipment?.events.length
                ? "bg-muted text-muted-foreground"
                : shipment.status === "ENTREGADO"
                  ? "bg-[#5A8A4F]/10 text-[#5A8A4F]"
                  : shipment.status === "INCIDENCIA"
                    ? "bg-destructive/10 text-destructive"
                    : "bg-accent/10 text-accent",
            )}
          >
            {shipment?.events.length ? shipmentStatusLabel(shipment.status, "es") : "Sin estados aún"}
          </span>
          <a
            href={`/es/rastreo?pedido=${encodeURIComponent(detail.id)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-accent hover:underline"
          >
            Ver como cliente ↗
          </a>
        </div>
      </header>

      {!detail.shippable && (
        <p className="rounded-md border border-destructive/40 bg-destructive/5 p-4 text-sm">
          {detail.kind === "order"
            ? "Este pedido no está pagado (o se canceló), así que todavía no se puede registrar su envío."
            : "Este apartado no está liquidado con envío a domicilio, así que no lleva envío."}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] items-start">
        {/* ── Columna izquierda: destinatario y contenido ── */}
        <div className="space-y-6">
          <section className={cardClass}>
            <div className="flex items-center justify-between gap-2">
              <h3 className={cardTitle}>Destinatario</h3>
              <Button type="button" variant="outline" size="sm" onClick={() => void copyAddress()} className="gap-1.5">
                <Copy className="h-3.5 w-3.5" /> Copiar dirección
              </Button>
            </div>
            <address className="not-italic text-sm space-y-0.5">
              {detail.addressLines.map((line, i) => (
                <p key={i} className={i === 0 ? "font-medium" : "text-muted-foreground"}>
                  {line}
                </p>
              ))}
            </address>
            <p className="text-sm text-muted-foreground">{detail.customer.email}</p>
            {detail.deliveryNotes && (
              <p className="text-sm border-t border-border pt-3">
                <span className="text-xs text-muted-foreground block">Notas del cliente para el repartidor</span>
                {detail.deliveryNotes}
              </p>
            )}
          </section>

          <section className={cardClass}>
            <h3 className={cardTitle}>Contenido</h3>
            <ul className="text-sm space-y-1">
              {detail.items.map((item, i) => (
                <li key={i}>
                  {item.name} <span className="text-muted-foreground">× {item.quantity}</span>
                </li>
              ))}
            </ul>
            <div className="border-t border-border pt-3 text-sm flex justify-between">
              <span className="text-muted-foreground">Cobrado al cliente · {detail.method.label || "—"}</span>
              <span className="tabular-nums font-medium">{formatPrice(detail.shippingCharged)}</span>
            </div>
          </section>
        </div>

        {/* ── Columna derecha: captura ── */}
        <div className="space-y-6">
          <form onSubmit={handleSaveDetails} className={cardClass}>
            <h3 className={cardTitle}>Datos del envío</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="carrier" className={labelClass}>Paquetería</label>
                <select
                  id="carrier"
                  value={carrierId}
                  onChange={(e) => setCarrierId(e.target.value)}
                  disabled={!detail.shippable}
                  className={inputClass}
                >
                  <option value="">— Elegir —</option>
                  {detail.carriers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nameEs}
                      {!c.isActive ? " (inactiva)" : ""}
                    </option>
                  ))}
                </select>
              </div>
              {needsTracking && (
                <div>
                  <label htmlFor="tracking" className={labelClass}>Número de guía</label>
                  <input
                    id="tracking"
                    value={tracking}
                    onChange={(e) => setTracking(e.target.value)}
                    disabled={!detail.shippable}
                    autoComplete="off"
                    className={cn(inputClass, "font-mono uppercase")}
                  />
                </div>
              )}
              <div>
                <label htmlFor="estimated" className={labelClass}>Entrega estimada (la ve el cliente)</label>
                <div className="flex gap-2">
                  <input
                    id="estimated"
                    type="date"
                    value={estimated}
                    onChange={(e) => setEstimated(e.target.value)}
                    disabled={!detail.shippable}
                    className={inputClass}
                  />
                  <Button type="button" variant="outline" onClick={suggestEstimate} disabled={!detail.shippable}>
                    Sugerir
                  </Button>
                </div>
              </div>
              <div>
                <label htmlFor="labelCost" className={labelClass}>Costo real de la guía (solo tienda)</label>
                <input
                  id="labelCost"
                  inputMode="numeric"
                  value={labelCost}
                  onChange={(e) => setLabelCost(e.target.value.replace(/[^\d]/g, ""))}
                  disabled={!detail.shippable}
                  placeholder="Pesos, sin centavos"
                  className={inputClass}
                />
                {margin !== null && (
                  <p className={cn("text-xs mt-1", margin < 0 ? "text-destructive" : "text-muted-foreground")}>
                    {margin < 0 ? "Pierdes " : "Margen del envío: "}
                    {formatPrice(Math.abs(margin))}
                  </p>
                )}
              </div>
            </div>
            <div>
              <label htmlFor="notes" className={labelClass}>Notas internas (el cliente no las ve)</label>
              <textarea
                id="notes"
                rows={2}
                maxLength={2000}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                disabled={!detail.shippable}
                className="w-full px-3 py-2 rounded-md border border-input bg-background text-sm focus:outline-none focus:border-ring"
              />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" disabled={!detail.shippable || savingDetails}>
                {savingDetails ? "Guardando…" : "Guardar datos"}
              </Button>
              {shipment?.trackingUrl && (
                <a href={shipment.trackingUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm text-accent hover:underline">
                  Rastrear en la paquetería <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
              <span className="text-xs text-muted-foreground">Guardar no avisa al cliente.</span>
            </div>
          </form>

          <section className={cardClass}>
            <h3 className={cardTitle}>Guía en PDF</h3>
            {shipment?.labelFileName ? (
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <FileText className="h-4 w-4 text-muted-foreground" />
                <span className="truncate max-w-[16rem]">{shipment.labelFileName}</span>
                <Button type="button" size="sm" variant="outline" onClick={() => void openLabel()}>
                  Ver PDF
                </Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => void handleRemoveLabel()}>
                  Quitar
                </Button>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Aún no subes la guía.</p>
            )}
            <label
              className={cn(
                "inline-flex items-center gap-2 h-9 px-3 rounded-md border border-border text-sm cursor-pointer hover:bg-muted",
                (!detail.shippable || uploading) && "pointer-events-none opacity-60",
              )}
            >
              <Upload className="h-4 w-4" />
              {uploading ? "Subiendo…" : shipment?.labelFileName ? "Reemplazar PDF" : "Subir PDF"}
              <input
                type="file"
                accept="application/pdf"
                className="sr-only"
                onChange={(e) => {
                  void handleUpload(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
          </section>

          <section className={cardClass}>
            <h3 className={cardTitle}>Historial del envío</h3>

            {detail.shippable && (
              <form onSubmit={handleAddEvent} className="rounded-md border border-border bg-muted/30 p-4 space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="eventStatus" className={labelClass}>Nuevo estado</label>
                    <select
                      id="eventStatus"
                      value={eventStatus}
                      onChange={(e) => setEventStatus(e.target.value as ShipmentStatusValue)}
                      className={inputClass}
                    >
                      {SHIPMENT_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {shipmentStatusLabel(s, "es")}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="eventAt" className={labelClass}>Fecha y hora</label>
                    <input
                      id="eventAt"
                      type="datetime-local"
                      value={eventAt}
                      max={nowLocalInput()}
                      onChange={(e) => setEventAt(e.target.value)}
                      required
                      className={inputClass}
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="eventNote" className={labelClass}>
                    Nota para el cliente (opcional; la ve en su seguimiento y en el correo)
                  </label>
                  <textarea
                    id="eventNote"
                    rows={2}
                    maxLength={500}
                    value={eventNote}
                    onChange={(e) => setEventNote(e.target.value)}
                    placeholder={eventStatus === "INCIDENCIA" ? "Ej. La paquetería reporta retraso por clima en Monterrey." : ""}
                    className="w-full px-3 py-2 rounded-md border border-input bg-background text-sm focus:outline-none focus:border-ring"
                  />
                </div>
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={notify}
                    onChange={(e) => setNotify(e.target.checked)}
                    className="h-4 w-4 accent-accent"
                  />
                  Avisar al cliente por correo
                </label>
                <Button type="submit" disabled={savingEvent}>
                  {savingEvent ? "Guardando…" : "Agregar estado"}
                </Button>
              </form>
            )}

            {shipment?.events.length ? (
              <ol className="space-y-3">
                {shipment.events.map((event, index) => (
                  <li key={event.id} className="flex items-start justify-between gap-3 border-b border-border/60 pb-3 last:border-0">
                    <div className="text-sm">
                      <p className={cn(index === 0 && "font-medium")}>{shipmentStatusLabel(event.status, "es")}</p>
                      <p className="text-xs text-muted-foreground">
                        {dateTimeFmt.format(new Date(event.occurredAt))}
                        {event.notifiedAt ? " · Cliente avisado por correo" : " · Sin correo"}
                      </p>
                      {event.note && <p className="text-muted-foreground mt-1 whitespace-pre-line">{event.note}</p>}
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteEvent(event.id)}
                      className="text-muted-foreground hover:text-destructive p-1"
                      aria-label="Borrar estado"
                      title="Borrar estado (si se capturó por error)"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-sm text-muted-foreground">
                Aún no hay estados. El primero suele ser «Preparando tu pedido».
              </p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
