/**
 * ============================================================================
 * PAGE: /[locale]/admin/envios/paqueterias — MKATALINA · Fase 13 · Etapa 10
 * ============================================================================
 *
 * PAQUETERÍAS: Estafeta, DHL, entrega local… (antes fijas en el código, en
 * src/lib/shipping-carriers.ts). Para agregar FedEx, por ejemplo, basta
 * crearla aquí.
 *
 *   - Enlace de rastreo: si lleva {guia}, se reemplaza por el número de guía
 *     (el cliente llega directo a su paquete, como DHL). Si no lo lleva, el
 *     enlace abre la página de rastreo de la paquetería y al cliente se le
 *     pide pegar su número (como Estafeta, que no publica un enlace directo).
 *   - "Lleva número de guía": desmárcalo para entregas en persona.
 *   - Una paquetería con envíos no se puede borrar: se desactiva (deja de
 *     aparecer al registrar envíos nuevos).
 * Panel solo en español.
 * ============================================================================
 */

"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { ArrowDown, ArrowUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  deleteCarrier,
  getShippingAdminData,
  moveShippingItem,
  saveCarrier,
  type AdminCarrier,
  type ShippingAdminData,
} from "@/actions/admin-shipping";
import { TRACKING_PLACEHOLDER, buildTrackingLink } from "@/lib/shipment-status";
import { cn } from "@/lib/utils";

const inputClass =
  "w-full h-9 px-3 rounded-md border border-input bg-background text-sm focus:outline-none focus:border-ring";
const labelClass = "block text-xs font-medium mb-1";

const EMPTY_CARRIER: AdminCarrier = {
  id: "",
  slug: "",
  nameEs: "",
  nameEn: "",
  trackingUrlTemplate: null,
  needsTracking: true,
  isActive: true,
  shipmentCount: 0,
};

function CarrierForm({
  carrier,
  onSaved,
  onCancel,
  index,
  total,
}: {
  carrier: AdminCarrier;
  onSaved: () => Promise<void>;
  onCancel?: () => void;
  index: number;
  total: number;
}) {
  const isNew = carrier.id === "";
  const [slug, setSlug] = useState(carrier.slug);
  const [nameEs, setNameEs] = useState(carrier.nameEs);
  const [nameEn, setNameEn] = useState(carrier.nameEn);
  const [template, setTemplate] = useState(carrier.trackingUrlTemplate ?? "");
  const [needsTracking, setNeedsTracking] = useState(carrier.needsTracking);
  const [isActive, setIsActive] = useState(carrier.isActive);
  const [saving, setSaving] = useState(false);

  // Vista previa con una guía de ejemplo.
  const sample = buildTrackingLink(template, "123456789");

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const res = await saveCarrier({
      id: isNew ? undefined : carrier.id,
      slug,
      nameEs,
      nameEn,
      trackingUrlTemplate: template || null,
      needsTracking,
      isActive,
    });
    setSaving(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success(isNew ? "Paquetería creada" : "Paquetería guardada");
    await onSaved();
  };

  const handleDelete = async () => {
    if (!window.confirm(`¿Borrar «${carrier.nameEs}»? No se puede deshacer.`)) return;
    const res = await deleteCarrier(carrier.id);
    if (!res.ok) return void toast.error(res.error);
    toast.success("Paquetería borrada");
    await onSaved();
  };

  const move = async (direction: "up" | "down") => {
    const res = await moveShippingItem("carrier", carrier.id, direction);
    if (!res.ok) return void toast.error(res.error);
    await onSaved();
  };

  return (
    <form
      onSubmit={handleSubmit}
      className={cn(
        "border rounded-md bg-card p-5 space-y-4",
        isActive ? "border-border" : "border-dashed border-border opacity-80",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-medium">{isNew ? "Nueva paquetería" : carrier.nameEs}</p>
          {!isNew && (
            <p className="text-xs text-muted-foreground">
              Identificador: <span className="font-mono">{carrier.slug}</span>
              {carrier.shipmentCount > 0 && ` · ${carrier.shipmentCount} envío(s)`}
            </p>
          )}
        </div>
        {!isNew && (
          <div className="flex items-center gap-1">
            <Button type="button" size="icon" variant="ghost" disabled={index === 0} onClick={() => void move("up")} aria-label="Subir">
              <ArrowUp className="h-4 w-4" />
            </Button>
            <Button type="button" size="icon" variant="ghost" disabled={index === total - 1} onClick={() => void move("down")} aria-label="Bajar">
              <ArrowDown className="h-4 w-4" />
            </Button>
          </div>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {isNew && (
          <div>
            <label className={labelClass}>Identificador (ej. fedex)</label>
            <input value={slug} onChange={(e) => setSlug(e.target.value.toLowerCase())} className={cn(inputClass, "font-mono")} required />
          </div>
        )}
        <div>
          <label className={labelClass}>Nombre (español)</label>
          <input value={nameEs} onChange={(e) => setNameEs(e.target.value)} className={inputClass} required />
        </div>
        <div>
          <label className={labelClass}>Nombre (inglés)</label>
          <input value={nameEn} onChange={(e) => setNameEn(e.target.value)} className={inputClass} required />
        </div>
      </div>

      <div>
        <label className={labelClass}>
          Enlace de rastreo (escribe {TRACKING_PLACEHOLDER} donde va el número de guía, si la paquetería lo permite)
        </label>
        <input
          value={template}
          onChange={(e) => setTemplate(e.target.value)}
          placeholder={`https://…?tracking=${TRACKING_PLACEHOLDER}`}
          className={cn(inputClass, "font-mono text-xs")}
        />
        {sample && (
          <p className="text-xs text-muted-foreground mt-1 break-all">
            Ejemplo con la guía 123456789:{" "}
            <a href={sample.url} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">
              {sample.url}
            </a>
            {sample.pasteNumber && " (el cliente pega su número en esa página)"}
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-2 text-sm cursor-pointer">
          <input type="checkbox" checked={needsTracking} onChange={(e) => setNeedsTracking(e.target.checked)} className="h-4 w-4 accent-accent" />
          Lleva número de guía
        </label>
        <label className="flex items-center gap-2 text-sm cursor-pointer mr-auto">
          <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="h-4 w-4 accent-accent" />
          Activa
        </label>
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancelar
          </Button>
        )}
        {!isNew && (
          <Button
            type="button"
            variant="ghost"
            onClick={() => void handleDelete()}
            disabled={carrier.shipmentCount > 0}
            title={carrier.shipmentCount > 0 ? "Tiene envíos: desactívala en lugar de borrarla" : undefined}
          >
            Borrar
          </Button>
        )}
        <Button type="submit" disabled={saving}>
          {saving ? "Guardando…" : "Guardar"}
        </Button>
      </div>
    </form>
  );
}

export default function CarriersPage() {
  const [data, setData] = useState<ShippingAdminData | null | undefined>(undefined);
  const [creating, setCreating] = useState(false);
  const [version, setVersion] = useState(0);

  /** Guarda lo leído y fuerza que los formularios tomen los datos nuevos. */
  const apply = useCallback((result: ShippingAdminData | null) => {
    setData(result);
    setVersion((v) => v + 1);
  }, []);

  const load = useCallback(
    () => getShippingAdminData().catch(() => null).then(apply),
    [apply],
  );

  useEffect(() => {
    getShippingAdminData()
      .catch(() => null)
      .then(apply);
  }, [apply]);

  if (data === undefined) return <div className="h-64" aria-hidden="true" />;
  if (data === null) return <p className="text-sm text-muted-foreground">No se pudo cargar la configuración.</p>;

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        {!creating && <Button onClick={() => setCreating(true)}>Nueva paquetería</Button>}
      </div>

      {creating && (
        <CarrierForm
          key={`new-${version}`}
          carrier={EMPTY_CARRIER}
          index={0}
          total={0}
          onCancel={() => setCreating(false)}
          onSaved={async () => {
            setCreating(false);
            await load();
          }}
        />
      )}

      {data.carriers.map((carrier, index) => (
        <CarrierForm key={`${carrier.id}-${version}`} carrier={carrier} index={index} total={data.carriers.length} onSaved={load} />
      ))}
    </div>
  );
}
