/**
 * ============================================================================
 * PAGE: /[locale]/admin/envios/metodos — MKATALINA · Fase 13 · Etapa 10
 * ============================================================================
 *
 * MÉTODOS Y TARIFAS: lo que el cliente elige y paga en el checkout (y al
 * liquidar un apartado con envío). Antes eran precios fijos en el código.
 *
 * Cada método tiene:
 *   - Nombre en español e inglés (lo ve el cliente).
 *   - Días hábiles mínimo y máximo ("3-5 días hábiles"); el máximo también
 *     sugiere la fecha estimada al enviar.
 *   - Precio POR ZONA. Zona vacía = el método no se ofrece ahí.
 *   - Códigos postales (opcional): prefijos donde aplica. Sirve para la
 *     entrega local en Mazatlán ("820, 821"). Vacío = cualquier CP.
 *   - Paquetería sugerida al registrar el envío.
 *   - Activo / inactivo: uno inactivo no aparece en el checkout, pero los
 *     pedidos que ya lo usaron siguen mostrando su nombre.
 *   - El IDENTIFICADOR (slug) se fija al crearlo y no cambia: es lo que
 *     guardan los pedidos.
 *
 * El checkout lee estos datos en cada visita y el cobro los vuelve a leer:
 * un cambio aquí aplica al siguiente pedido. Panel solo en español.
 * ============================================================================
 */

"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { ArrowDown, ArrowUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  deleteShippingMethod,
  getShippingAdminData,
  moveShippingItem,
  saveShippingMethod,
  type AdminMethod,
  type ShippingAdminData,
} from "@/actions/admin-shipping";
import { transitText } from "@/lib/shipping-rates";
import { cn } from "@/lib/utils";

const inputClass =
  "w-full h-9 px-3 rounded-md border border-input bg-background text-sm focus:outline-none focus:border-ring";
const labelClass = "block text-xs font-medium mb-1";

/** Método vacío para el formulario "Nuevo método". */
const EMPTY_METHOD: AdminMethod = {
  id: "",
  slug: "",
  nameEs: "",
  nameEn: "",
  minDays: null,
  maxDays: null,
  postalCodePrefixes: [],
  defaultCarrierId: null,
  isActive: true,
  rates: {},
  usageCount: 0,
};

function MethodForm({
  method,
  data,
  onSaved,
  onCancel,
  index,
  total,
}: {
  method: AdminMethod;
  data: ShippingAdminData;
  onSaved: () => Promise<void>;
  onCancel?: () => void;
  index: number;
  total: number;
}) {
  const isNew = method.id === "";
  const [slug, setSlug] = useState(method.slug);
  const [nameEs, setNameEs] = useState(method.nameEs);
  const [nameEn, setNameEn] = useState(method.nameEn);
  const [minDays, setMinDays] = useState(method.minDays?.toString() ?? "");
  const [maxDays, setMaxDays] = useState(method.maxDays?.toString() ?? "");
  const [prefixes, setPrefixes] = useState(method.postalCodePrefixes.join(", "));
  const [carrierId, setCarrierId] = useState(method.defaultCarrierId ?? "");
  const [isActive, setIsActive] = useState(method.isActive);
  const [rates, setRates] = useState<Record<string, string>>(
    Object.fromEntries(data.zones.map((z) => [z.id, method.rates[z.id]?.toString() ?? ""])),
  );
  const [saving, setSaving] = useState(false);

  const preview = transitText(
    minDays === "" ? null : Number(minDays),
    maxDays === "" ? null : Number(maxDays),
    "es",
  );

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const res = await saveShippingMethod({
      id: isNew ? undefined : method.id,
      slug,
      nameEs,
      nameEn,
      minDays: minDays === "" ? null : minDays,
      maxDays: maxDays === "" ? null : maxDays,
      postalCodePrefixes: prefixes,
      defaultCarrierId: carrierId || null,
      isActive,
      rates: Object.fromEntries(Object.entries(rates).map(([zoneId, v]) => [zoneId, v === "" ? null : v])),
    });
    setSaving(false);
    if (!res.ok) return void toast.error(res.error);
    toast.success(isNew ? "Método creado" : "Método guardado");
    await onSaved();
  };

  const handleDelete = async () => {
    if (!window.confirm(`¿Borrar el método «${method.nameEs}»? No se puede deshacer.`)) return;
    const res = await deleteShippingMethod(method.id);
    if (!res.ok) return void toast.error(res.error);
    toast.success("Método borrado");
    await onSaved();
  };

  const move = async (direction: "up" | "down") => {
    const res = await moveShippingItem("method", method.id, direction);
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
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-medium">{isNew ? "Nuevo método" : method.nameEs}</p>
          <p className="text-xs text-muted-foreground">
            {isNew ? "El identificador no se podrá cambiar después." : <>Identificador: <span className="font-mono">{method.slug}</span></>}
            {!isNew && method.usageCount > 0 && ` · Usado en ${method.usageCount} pedido(s)/apartado(s)`}
          </p>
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

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {isNew && (
          <div>
            <label className={labelClass}>Identificador (ej. express-cdmx)</label>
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
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className={labelClass}>Días hábiles mín.</label>
            <input inputMode="numeric" value={minDays} onChange={(e) => setMinDays(e.target.value.replace(/\D/g, ""))} className={inputClass} />
          </div>
          <div>
            <label className={labelClass}>Días hábiles máx.</label>
            <input inputMode="numeric" value={maxDays} onChange={(e) => setMaxDays(e.target.value.replace(/\D/g, ""))} className={inputClass} />
          </div>
          {preview && <p className="col-span-2 text-xs text-muted-foreground">El cliente verá: «{preview}»</p>}
        </div>
        <div>
          <label className={labelClass}>Solo códigos postales que empiecen con…</label>
          <input value={prefixes} onChange={(e) => setPrefixes(e.target.value)} placeholder="Vacío = cualquiera" className={inputClass} />
          <p className="text-xs text-muted-foreground mt-1">Separados por comas. Ej. 820, 821 (Mazatlán).</p>
        </div>
        <div>
          <label className={labelClass}>Paquetería sugerida</label>
          <select value={carrierId} onChange={(e) => setCarrierId(e.target.value)} className={inputClass}>
            <option value="">— Ninguna —</option>
            {data.carriers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nameEs}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <p className={labelClass}>Precio por zona (pesos; vacío = no se ofrece en esa zona)</p>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {data.zones.map((zone) => (
            <label key={zone.id} className="flex items-center gap-2 text-sm">
              <span className="flex-1 truncate" title={zone.nameEs}>
                {zone.nameEs}
              </span>
              <span className="text-muted-foreground">$</span>
              <input
                inputMode="numeric"
                value={rates[zone.id] ?? ""}
                onChange={(e) => setRates((cur) => ({ ...cur, [zone.id]: e.target.value.replace(/\D/g, "") }))}
                className={cn(inputClass, "w-24 text-right tabular-nums")}
                aria-label={`Precio en ${zone.nameEs}`}
              />
            </label>
          ))}
        </div>
        {data.zones.length === 0 && (
          <p className="text-sm text-muted-foreground">Primero crea al menos una zona en la pestaña Zonas.</p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm cursor-pointer mr-auto">
          <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="h-4 w-4 accent-accent" />
          Activo (se ofrece en el checkout)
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
            disabled={method.usageCount > 0}
            title={method.usageCount > 0 ? "Ya se usó en pedidos: desactívalo en lugar de borrarlo" : undefined}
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

export default function ShippingMethodsPage() {
  const [data, setData] = useState<ShippingAdminData | null | undefined>(undefined);
  const [creating, setCreating] = useState(false);
  // Cambia en cada recarga para que los formularios tomen los datos nuevos.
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground max-w-2xl">
          El checkout muestra, en este orden, los métodos activos que tienen precio en la zona del cliente y
          aceptan su código postal. Si una dirección no tiene ningún método, el cliente no puede pagar y se le
          pide contactarte.
        </p>
        {!creating && <Button onClick={() => setCreating(true)}>Nuevo método</Button>}
      </div>

      {creating && (
        <MethodForm
          key={`new-${version}`}
          method={EMPTY_METHOD}
          data={data}
          index={0}
          total={0}
          onCancel={() => setCreating(false)}
          onSaved={async () => {
            setCreating(false);
            await load();
          }}
        />
      )}

      {data.methods.map((method, index) => (
        <MethodForm
          key={`${method.id}-${version}`}
          method={method}
          data={data}
          index={index}
          total={data.methods.length}
          onSaved={load}
        />
      ))}
    </div>
  );
}
