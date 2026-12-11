/**
 * ============================================================================
 * PAGE: /[locale]/admin/envios/zonas — MKATALINA · Fase 13 · Etapa 10
 * ============================================================================
 *
 * ZONAS DE ENVÍO: grupos de países que pagan el mismo precio. Las iniciales
 * son las de la guía DHL Express México 2026 (México + 6 zonas
 * internacionales); antes estaban fijas en el código.
 *
 *   - Los países se escriben con su código de 2 letras (US, ES, CO…),
 *     separados por comas. Debajo se ve el nombre de cada uno para revisar.
 *   - Un país solo puede estar en UNA zona.
 *   - "Resto del mundo": recibe a todos los países que no estén en otra
 *     zona. Solo puede haber una.
 *   - Borrar una zona borra sus precios: los métodos dejan de ofrecerse ahí.
 *
 *   - ACTIVA / DESACTIVADA (Etapa 10B): una zona desactivada conserva sus
 *     precios, pero el checkout no ofrece envío a esos países. Al cliente
 *     se le avisa y puede guardar su pedido como apartados sin anticipo.
 *
 * Al final, el AVISO DE IMPUESTOS que ven los clientes del extranjero en el
 * checkout. Panel solo en español.
 * ============================================================================
 */

"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { ArrowDown, ArrowUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  deleteShippingZone,
  getShippingAdminData,
  moveShippingItem,
  saveCustomsNotice,
  saveShippingZone,
  type AdminZone,
  type ShippingAdminData,
} from "@/actions/admin-shipping";
import { countryName, isCountryCode } from "@/lib/countries";
import { cn } from "@/lib/utils";

const inputClass =
  "w-full h-9 px-3 rounded-md border border-input bg-background text-sm focus:outline-none focus:border-ring";
const labelClass = "block text-xs font-medium mb-1";

const EMPTY_ZONE: AdminZone = { id: "", nameEs: "", nameEn: "", countries: [], isFallback: false, isActive: true };

function parseCodes(text: string): string[] {
  return [...new Set(text.split(/[\s,;]+/).map((c) => c.trim().toUpperCase()).filter(Boolean))];
}

function ZoneForm({
  zone,
  onSaved,
  onCancel,
  index,
  total,
}: {
  zone: AdminZone;
  onSaved: () => Promise<void>;
  onCancel?: () => void;
  index: number;
  total: number;
}) {
  const isNew = zone.id === "";
  const [nameEs, setNameEs] = useState(zone.nameEs);
  const [nameEn, setNameEn] = useState(zone.nameEn);
  const [countries, setCountries] = useState(zone.countries.join(", "));
  const [isFallback, setIsFallback] = useState(zone.isFallback);
  const [isActive, setIsActive] = useState(zone.isActive);
  const [saving, setSaving] = useState(false);

  const codes = parseCodes(countries);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const res = await saveShippingZone({ id: isNew ? undefined : zone.id, nameEs, nameEn, countries, isFallback, isActive });
    setSaving(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success(isNew ? "Zona creada" : "Zona guardada");
    await onSaved();
  };

  const handleDelete = async () => {
    if (!window.confirm(`¿Borrar la zona «${zone.nameEs}»? Se borran también sus precios y los métodos dejarán de ofrecerse en esos países.`)) return;
    const res = await deleteShippingZone(zone.id);
    if (!res.ok) return void toast.error(res.error);
    toast.success("Zona borrada");
    await onSaved();
  };

  const move = async (direction: "up" | "down") => {
    const res = await moveShippingItem("zone", zone.id, direction);
    if (!res.ok) return void toast.error(res.error);
    await onSaved();
  };

  return (
    <form
      onSubmit={handleSubmit}
      className={cn(
        "border rounded-md bg-card p-5 space-y-4",
        zone.isActive ? "border-border" : "border-dashed border-border opacity-80",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="font-medium">
          {isNew ? "Nueva zona" : zone.nameEs}
          {zone.isFallback && <span className="ml-2 text-xs text-accent">Resto del mundo</span>}
          {!isNew && !zone.isActive && (
            <span className="ml-2 text-xs text-destructive">Desactivada · sin envío</span>
          )}
        </p>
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

      <div className="grid gap-3 sm:grid-cols-2">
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
        <label className={labelClass}>Países (códigos de 2 letras, separados por comas)</label>
        <textarea
          rows={2}
          value={countries}
          onChange={(e) => setCountries(e.target.value)}
          placeholder={isFallback ? "Puede quedar vacío: recibe a todos los demás países" : "Ej. US, CA, PR"}
          className="w-full px-3 py-2 rounded-md border border-input bg-background text-sm font-mono uppercase focus:outline-none focus:border-ring"
        />
        {codes.length > 0 && (
          <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
            {codes.map((code, i) => (
              <span key={code} className={cn(!isCountryCode(code) && "text-destructive font-medium")}>
                {isCountryCode(code) ? countryName(code, "es") : `${code} (no existe)`}
                {i < codes.length - 1 ? " · " : ""}
              </span>
            ))}
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-2 text-sm cursor-pointer">
          <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="h-4 w-4 accent-accent" />
          Activa (se envía a estos países)
        </label>
        <label className="flex items-center gap-2 text-sm cursor-pointer mr-auto">
          <input type="checkbox" checked={isFallback} onChange={(e) => setIsFallback(e.target.checked)} className="h-4 w-4 accent-accent" />
          Resto del mundo (países que no estén en otra zona)
        </label>
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancelar
          </Button>
        )}
        {!isNew && (
          <Button type="button" variant="ghost" onClick={() => void handleDelete()}>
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

function CustomsNoticeForm({ initial }: { initial: { es: string; en: string } }) {
  const [es, setEs] = useState(initial.es);
  const [en, setEn] = useState(initial.en);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const res = await saveCustomsNotice({ es, en });
    setSaving(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success("Aviso guardado");
  };

  const areaClass =
    "w-full px-3 py-2 rounded-md border border-input bg-background text-sm focus:outline-none focus:border-ring";

  return (
    <form onSubmit={handleSubmit} className="border border-border rounded-md bg-card p-5 space-y-3">
      <div>
        <p className="font-medium">Aviso de impuestos de importación</p>
        <p className="text-xs text-muted-foreground">Lo ve en el checkout quien envía fuera de México.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className={labelClass}>Español</label>
          <textarea rows={3} maxLength={500} value={es} onChange={(e) => setEs(e.target.value)} className={areaClass} />
        </div>
        <div>
          <label className={labelClass}>Inglés</label>
          <textarea rows={3} maxLength={500} value={en} onChange={(e) => setEn(e.target.value)} className={areaClass} />
        </div>
      </div>
      <Button type="submit" disabled={saving}>
        {saving ? "Guardando…" : "Guardar aviso"}
      </Button>
    </form>
  );
}

export default function ShippingZonesPage() {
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

  const hasFallback = data.zones.some((z) => z.isFallback);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground max-w-2xl">
          Cada país cae en una sola zona y paga el precio de esa zona (lo pones en Métodos y tarifas).
          Si desactivas una zona, sus precios se conservan, pero el cliente de esos países ve que no hay
          envío a su país y puede guardar su pedido como apartados sin anticipo (5 días).
          {!hasFallback && " Ahora no hay zona «resto del mundo»: los países que no estén en ninguna zona no pueden comprar."}
        </p>
        {!creating && <Button onClick={() => setCreating(true)}>Nueva zona</Button>}
      </div>

      {creating && (
        <ZoneForm
          key={`new-${version}`}
          zone={EMPTY_ZONE}
          index={0}
          total={0}
          onCancel={() => setCreating(false)}
          onSaved={async () => {
            setCreating(false);
            await load();
          }}
        />
      )}

      {data.zones.map((zone, index) => (
        <ZoneForm key={`${zone.id}-${version}`} zone={zone} index={index} total={data.zones.length} onSaved={load} />
      ))}

      <CustomsNoticeForm key={`notice-${version}`} initial={data.customsNotice} />
    </div>
  );
}
