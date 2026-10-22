/**
 * ============================================================================
 * TAXONOMY FORM — MKATALINA · Fase 13 · Etapa 9A
 * ============================================================================
 *
 * Formulario para CREAR o EDITAR un elemento del catálogo (un tipo, una
 * colección, un color o un material). Es el MISMO formulario para los
 * cuatro: TAXONOMY_CONFIG (src/lib/taxonomy-schema.ts) dice qué campos
 * mostrar en cada uno:
 *
 *                 nombre es/en  slug  frase corta  descripción  foto  color
 *   tipos              ✓         ✓        ✓            ✓         ✓
 *   colecciones        ✓         ✓                     ✓         ✓
 *   colores            ✓         ✓                                     ✓
 *   materiales         ✓         ✓
 *
 * SLUG: al crear, se llena solo con el nombre en español (hasta que se edite
 * a mano). En tipos y colecciones es la dirección de su página; cambiarlo
 * después rompe los enlaces que ya se hayan compartido (se avisa).
 *
 * VALIDACIÓN, dos veces con las mismas reglas (validateTaxonomyInput):
 * aquí al pulsar "Guardar" y en el servidor (saveTaxonomyItem).
 *
 * FOTOS SIN GUARDAR: igual que en productos, un archivo se sube al elegirlo.
 * Si se cancela, o si se sube otro encima antes de guardar, los archivos que
 * no se usaron se borran (discardUploadedImages, que nunca borra fotos en uso).
 *
 * Lo usa TaxonomyManager.tsx, que decide cuándo se abre y qué hacer al guardar.
 * ============================================================================
 */

"use client";

import { useRef, useState } from "react";
import { toast } from "sonner";
import { saveTaxonomyItem } from "@/actions/admin-taxonomies";
import { discardUploadedImages } from "@/actions/admin-products";
import { slugify } from "@/lib/product-schema";
import {
  HEX_REGEX,
  TAXONOMY_CONFIG,
  swatchBackground,
  validateTaxonomyInput,
  type TaxonomyFieldErrors,
  type TaxonomyItem,
  type TaxonomyKind,
} from "@/lib/taxonomy-schema";
import { cn } from "@/lib/utils";
import { TaxonomyImageField, type TaxonomyImage } from "./TaxonomyImageField";

/** Lo que se escribe en los campos. */
interface FormValues {
  slug: string;
  nameEs: string;
  nameEn: string;
  taglineEs: string;
  taglineEn: string;
  descriptionEs: string;
  descriptionEn: string;
  image: TaxonomyImage | null;
  /** "" = sin color fijo (multicolor). */
  hex: string;
}

function initialValues(kind: TaxonomyKind, item: TaxonomyItem | null): FormValues {
  return {
    slug: item?.slug ?? "",
    nameEs: item?.nameEs ?? "",
    nameEn: item?.nameEn ?? "",
    taglineEs: item?.taglineEs ?? "",
    taglineEn: item?.taglineEn ?? "",
    descriptionEs: item?.descriptionEs ?? "",
    descriptionEn: item?.descriptionEn ?? "",
    image: item?.image ?? null,
    // Un color nuevo empieza con un tono neutro (no vacío) para que el
    // selector tenga algo que mostrar.
    hex: item ? (item.hex ?? "") : kind === "colores" ? "#C9A54C" : "",
  };
}

export function TaxonomyForm({
  kind,
  item,
  onSaved,
  onCancel,
}: {
  kind: TaxonomyKind;
  /** null = crear uno nuevo. */
  item: TaxonomyItem | null;
  onSaved: (saved: TaxonomyItem) => void;
  onCancel: () => void;
}) {
  const config = TAXONOMY_CONFIG[kind];
  const isEdit = item !== null;
  const article = config.feminine ? "Nueva" : "Nuevo";

  const [values, setValues] = useState<FormValues>(() => initialValues(kind, item));
  const [errors, setErrors] = useState<TaxonomyFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [slugTouched, setSlugTouched] = useState(isEdit);

  // Archivos subidos en esta visita y aún no guardados (ver la cabecera).
  const sessionUploads = useRef<Set<string>>(new Set());

  /** Cambia un campo y quita su error. */
  const set = <K extends keyof FormValues>(key: K, value: FormValues[K]) => {
    setValues((prev) => {
      const next = { ...prev, [key]: value };
      if (key === "nameEs" && !slugTouched) next.slug = slugify(String(value)).slice(0, 60);
      return next;
    });
    if (errors[key]) setErrors(({ [key]: _removed, ...rest }) => rest);
  };

  /** Cambio de foto: si la anterior se subió en esta visita, se descarta ya. */
  const changeImage = (next: TaxonomyImage | null) => {
    const previous = values.image?.storagePath;
    if (previous && previous !== next?.storagePath && sessionUploads.current.has(previous)) {
      sessionUploads.current.delete(previous);
      void discardUploadedImages([previous]);
    }
    set("image", next);
  };

  const payload = () => ({
    slug: values.slug,
    nameEs: values.nameEs,
    nameEn: values.nameEn,
    taglineEs: values.taglineEs,
    taglineEn: values.taglineEn,
    descriptionEs: values.descriptionEs,
    descriptionEn: values.descriptionEn,
    image: values.image,
    hex: values.hex,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const check = validateTaxonomyInput(kind, payload());
    if (!check.ok) {
      setErrors(check.fieldErrors);
      toast.error("Revisa los campos marcados en rojo");
      return;
    }

    setSaving(true);
    const result = await saveTaxonomyItem(kind, item?.id ?? null, payload());
    setSaving(false);

    if (!result.ok) {
      if (result.fieldErrors) setErrors(result.fieldErrors);
      if (result.formError) setFormError(result.formError);
      toast.error(result.formError ?? "Revisa los campos marcados en rojo");
      return;
    }

    // Guardado: la foto elegida ya pertenece al elemento.
    sessionUploads.current.clear();
    const name = `${config.singular[0].toUpperCase()}${config.singular.slice(1)}`;
    toast.success(isEdit ? "Cambios guardados" : `${name} ${config.feminine ? "creada" : "creado"}`);
    onSaved(result.item);
  };

  const handleCancel = () => {
    const pending = [...sessionUploads.current];
    sessionUploads.current.clear();
    if (pending.length > 0) void discardUploadedImages(pending);
    onCancel();
  };

  const hexIsValid = HEX_REGEX.test(values.hex);

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="space-y-5 rounded-lg border border-accent/40 bg-background p-5 shadow-sm"
    >
      <h2 className="font-serif text-xl">
        {isEdit ? `Editar: ${item.nameEs}` : `${article} ${config.singular}`}
      </h2>

      {formError && (
        <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {formError}
        </p>
      )}

      {/* Nombres */}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nombre en español" error={errors.nameEs}>
          <input
            type="text"
            value={values.nameEs}
            onChange={(e) => set("nameEs", e.target.value)}
            maxLength={60}
            autoFocus
            className={inputClass(errors.nameEs)}
          />
        </Field>
        <Field label="Nombre en inglés" error={errors.nameEn}>
          <input
            type="text"
            value={values.nameEn}
            onChange={(e) => set("nameEn", e.target.value)}
            maxLength={60}
            className={inputClass(errors.nameEn)}
          />
        </Field>
      </div>

      {/* Slug */}
      <Field
        label="Slug"
        error={errors.slug}
        hint={
          `Queda: ${config.urlPrefix}${values.slug || "…"}` +
          (isEdit && config.hasDescription
            ? " · Si lo cambias, los enlaces que ya se hayan compartido dejarán de funcionar."
            : "")
        }
      >
        <input
          type="text"
          value={values.slug}
          onChange={(e) => {
            setSlugTouched(true);
            set("slug", e.target.value.toLowerCase());
          }}
          maxLength={60}
          className={cn(inputClass(errors.slug), "font-mono")}
        />
      </Field>

      {/* Muestra de color (solo colores) */}
      {config.hasHex && (
        <div className="space-y-2" data-field-error={errors.hex ? true : undefined}>
          <p className="text-sm font-medium">Muestra del color</p>
          <div className="flex flex-wrap items-center gap-3">
            <span
              aria-hidden="true"
              className="h-9 w-9 rounded-full ring-1 ring-foreground/15"
              style={{ background: swatchBackground(values.hex) }}
            />
            <input
              type="color"
              aria-label="Elegir color"
              value={hexIsValid ? values.hex : "#C9A54C"}
              onChange={(e) => set("hex", e.target.value.toUpperCase())}
              disabled={values.hex === ""}
              className="h-9 w-14 cursor-pointer rounded border border-input bg-background disabled:opacity-40"
            />
            <input
              type="text"
              aria-label="Código del color"
              value={values.hex}
              onChange={(e) => set("hex", e.target.value.trim())}
              disabled={values.hex === ""}
              placeholder="#C9A54C"
              maxLength={7}
              className={cn(inputClass(errors.hex), "w-28 font-mono disabled:opacity-40")}
            />
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={values.hex === ""}
                onChange={(e) => set("hex", e.target.checked ? "" : "#C9A54C")}
                className="h-4 w-4 accent-accent"
              />
              Sin color fijo (multicolor)
            </label>
          </div>
          {errors.hex ? (
            <p className="text-xs text-destructive">{errors.hex}</p>
          ) : (
            <p className="text-xs text-muted-foreground">
              Se muestra como un círculo junto al nombre en la tienda y en el filtro.
            </p>
          )}
        </div>
      )}

      {/* Frase corta (solo tipos) */}
      {config.hasTagline && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Frase corta en español" error={errors.taglineEs} hint="Opcional. Se ve en la portada, debajo del nombre.">
            <input
              type="text"
              value={values.taglineEs}
              onChange={(e) => set("taglineEs", e.target.value)}
              maxLength={80}
              placeholder="Desde minimalistas hasta statement"
              className={inputClass(errors.taglineEs)}
            />
          </Field>
          <Field label="Frase corta en inglés" error={errors.taglineEn}>
            <input
              type="text"
              value={values.taglineEn}
              onChange={(e) => set("taglineEn", e.target.value)}
              maxLength={80}
              placeholder="From minimalist to statement"
              className={inputClass(errors.taglineEn)}
            />
          </Field>
        </div>
      )}

      {/* Descripción (tipos y colecciones) */}
      {config.hasDescription && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Field
            label="Descripción en español"
            error={errors.descriptionEs}
            hint="Se ve arriba de su página en la tienda y la usa Google."
          >
            <textarea
              rows={4}
              value={values.descriptionEs}
              onChange={(e) => set("descriptionEs", e.target.value)}
              maxLength={1000}
              className={cn(inputClass(errors.descriptionEs), "h-auto py-2")}
            />
          </Field>
          <Field label="Descripción en inglés" error={errors.descriptionEn}>
            <textarea
              rows={4}
              value={values.descriptionEn}
              onChange={(e) => set("descriptionEn", e.target.value)}
              maxLength={1000}
              className={cn(inputClass(errors.descriptionEn), "h-auto py-2")}
            />
          </Field>
        </div>
      )}

      {/* Foto (tipos y colecciones) */}
      {config.hasImage && (
        <TaxonomyImageField
          image={values.image}
          onChange={changeImage}
          onUploaded={(path) => sessionUploads.current.add(path)}
          onUploadingChange={setUploading}
          error={errors.image}
        />
      )}

      {/* Botones */}
      <div className="flex items-center justify-end gap-3 border-t border-border pt-4">
        <button
          type="button"
          onClick={handleCancel}
          disabled={saving}
          className="h-10 px-4 rounded-md border border-border text-sm hover:bg-muted disabled:opacity-50"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={saving || uploading}
          className="h-10 px-6 rounded-md bg-accent text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
        >
          {saving ? "Guardando…" : isEdit ? "Guardar cambios" : `Crear ${config.singular}`}
        </button>
      </div>
    </form>
  );
}

/* ─────────────────────────────── Piezas visuales ─────────────────────────────── */

function inputClass(error?: string) {
  return cn(
    "h-10 w-full px-3 rounded-md border bg-background text-sm focus:outline-none",
    error ? "border-destructive focus:border-destructive" : "border-input focus:border-ring",
  );
}

function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5" data-field-error={error ? true : undefined}>
      <label className="block text-sm font-medium">
        {label}
        <span className="mt-1.5 block font-normal">{children}</span>
      </label>
      {error ? (
        <p className="text-xs text-destructive">{error}</p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}