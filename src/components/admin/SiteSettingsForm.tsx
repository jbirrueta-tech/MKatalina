/**
 * ============================================================================
 * SITE SETTINGS FORM — MKATALINA · Identidad de la tienda
 * ============================================================================
 *
 * El formulario de /admin/identidad: contacto, dirección, redes e imágenes
 * de marca.
 *
 * CÓMO SE ARMA
 * Los campos NO están escritos aquí: llegan como prop desde la página, que
 * los lee de SITE_SETTING_DEFS (src/lib/site-settings.ts). Agregar un dato
 * editable nuevo es declararlo allá; aquí no hay que tocar nada.
 *
 * EL RESPALDO SE VE
 * Cada campo muestra como marca de agua el valor que el sitio usa hoy. Si lo
 * dejas vacío, la tienda muestra justamente eso, así que el formulario no
 * esconde lo que va a pasar al borrar un dato.
 *
 * IMÁGENES
 * Reutiliza TaxonomyImageField, el mismo campo con el que se suben las fotos
 * de los tipos y las colecciones. Guarda la dirección pública en `value` y
 * la ruta interna en `storagePath`, igual que las taxonomías.
 *
 * Solo español: es el panel interno.
 * ============================================================================
 */

"use client";

import { useState } from "react";
import { toast } from "sonner";
import {
  saveSiteSettings,
  type SiteSettingValue,
} from "@/actions/admin-site-settings";
import {
  TaxonomyImageField,
  type TaxonomyImage,
} from "@/components/admin/TaxonomyImageField";
import { cn } from "@/lib/utils";

/** Un campo, tal como lo declara site-settings.ts (sin funciones). */
export interface SettingFieldDef {
  key: string;
  label: string;
  help?: string;
  kind: "text" | "textarea" | "email" | "tel" | "url" | "image";
  bilingual?: boolean;
  group: string;
  fallback: string;
  fallbackEn?: string;
}

export function SiteSettingsForm({
  defs,
  groupLabels,
  initial,
  intro,
}: {
  defs: SettingFieldDef[];
  groupLabels: Record<string, string>;
  initial: SiteSettingValue[];
  /** Explicación de arriba; cambia según la página del panel. */
  intro: string;
}) {
  const [values, setValues] = useState<Record<string, SiteSettingValue>>(() =>
    Object.fromEntries(initial.map((item) => [item.key, item])),
  );
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  /**
   * Archivos subidos en esta sesión del formulario. Si se sube una imagen y
   * luego se cambia por otra sin guardar, el primero queda huérfano en el
   * bucket; al guardar se limpian los que ya no se usan.
   */
  const [huerfanos, setHuerfanos] = useState<string[]>([]);

  const valorDe = (key: string): SiteSettingValue =>
    values[key] ?? { key, value: "", valueEn: "", storagePath: null };

  const actualizar = (key: string, cambios: Partial<SiteSettingValue>) => {
    setValues((prev) => ({
      ...prev,
      [key]: { ...valorDe(key), ...cambios, key },
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    const res = await saveSiteSettings(defs.map((def) => valorDe(def.key)));
    setSaving(false);

    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setHuerfanos([]);
    toast.success("Datos guardados. Se ven en la tienda al recargar.");
  };

  // Los grupos en el orden en que están declarados los campos.
  const grupos = [...new Set(defs.map((def) => def.group))];

  return (
    <div className="space-y-10 max-w-3xl">
      <p className="text-sm text-muted-foreground">{intro}</p>

      {grupos.map((grupo) => (
        <section key={grupo} className="space-y-5">
          <h2 className="font-display text-xl font-medium border-b border-border pb-2">
            {groupLabels[grupo] ?? grupo}
          </h2>

          <div className="space-y-5">
            {defs
              .filter((def) => def.group === grupo)
              .map((def) => {
                const actual = valorDe(def.key);

                /* ── Imágenes ── */
                if (def.kind === "image") {
                  const image: TaxonomyImage | null = actual.value
                    ? { url: actual.value, storagePath: actual.storagePath }
                    : null;

                  return (
                    <div key={def.key} className="space-y-2">
                      <span className="block text-sm font-medium">{def.label}</span>
                      {def.help && (
                        <p className="text-xs text-muted-foreground">{def.help}</p>
                      )}
                      <TaxonomyImageField
                        image={image}
                        onChange={(img) =>
                          actualizar(def.key, {
                            value: img?.url ?? "",
                            storagePath: img?.storagePath ?? null,
                          })
                        }
                        onUploaded={(path) => setHuerfanos((prev) => [...prev, path])}
                        onUploadingChange={setUploading}
                      />
                    </div>
                  );
                }

                /* ── Textos ── */
                return (
                  <div key={def.key} className="space-y-2">
                    <label
                      htmlFor={def.key}
                      className="block text-sm font-medium"
                    >
                      {def.label}
                      {def.bilingual && (
                        <span className="text-muted-foreground font-normal">
                          {" "}
                          · español
                        </span>
                      )}
                    </label>
                    {def.help && (
                      <p className="text-xs text-muted-foreground">{def.help}</p>
                    )}
                    {def.kind === "textarea" ? (
                      <textarea
                        id={def.key}
                        rows={5}
                        value={actual.value}
                        onChange={(e) => actualizar(def.key, { value: e.target.value })}
                        placeholder={def.fallback}
                        className={cn(
                          "w-full px-3 py-2 rounded-md border border-input bg-background text-sm",
                          "focus:outline-none focus:border-ring",
                        )}
                      />
                    ) : (
                      <input
                        id={def.key}
                        type={def.kind === "text" ? "text" : def.kind}
                        value={actual.value}
                        onChange={(e) => actualizar(def.key, { value: e.target.value })}
                        placeholder={def.fallback}
                        className={cn(
                          "w-full h-10 px-3 rounded-md border border-input bg-background text-sm",
                          "focus:outline-none focus:border-ring",
                        )}
                      />
                    )}

                    {/* Los datos bilingües llevan su versión en inglés. */}
                    {def.bilingual && (
                      <>
                        <label
                          htmlFor={`${def.key}-en`}
                          className="block text-sm font-medium pt-1"
                        >
                          {def.label}{" "}
                          <span className="text-muted-foreground font-normal">
                            · inglés
                          </span>
                        </label>
                        {def.kind === "textarea" ? (
                          <textarea
                            id={`${def.key}-en`}
                            rows={5}
                            value={actual.valueEn}
                            onChange={(e) =>
                              actualizar(def.key, { valueEn: e.target.value })
                            }
                            placeholder={def.fallbackEn ?? def.fallback}
                            className={cn(
                              "w-full px-3 py-2 rounded-md border border-input bg-background text-sm",
                              "focus:outline-none focus:border-ring",
                            )}
                          />
                        ) : (
                          <input
                            id={`${def.key}-en`}
                            type="text"
                            value={actual.valueEn}
                            onChange={(e) =>
                              actualizar(def.key, { valueEn: e.target.value })
                            }
                            placeholder={def.fallbackEn ?? def.fallback}
                            className={cn(
                              "w-full h-10 px-3 rounded-md border border-input bg-background text-sm",
                              "focus:outline-none focus:border-ring",
                            )}
                          />
                        )}
                      </>
                    )}
                  </div>
                );
              })}
          </div>
        </section>
      ))}

      <div className="flex items-center gap-3 border-t border-border pt-5">
        <button
          type="button"
          onClick={handleSave}
          disabled={saving || uploading}
          className={cn(
            "h-10 px-5 rounded-md bg-accent text-white text-sm font-medium",
            "hover:opacity-90 disabled:opacity-50",
          )}
        >
          {saving ? "Guardando…" : "Guardar cambios"}
        </button>
        {uploading && (
          <span className="text-xs text-muted-foreground">
            Espera a que termine de subir la imagen…
          </span>
        )}
        {huerfanos.length > 0 && !saving && (
          <span className="text-xs text-muted-foreground">
            Hay imágenes subidas sin guardar.
          </span>
        )}
      </div>
    </div>
  );
}
