/**
 * ============================================================================
 * PRODUCT FORM — MKATALINA · Fase 13 · Etapas 4B y 9A
 * ============================================================================
 *
 * Formulario para CREAR y EDITAR productos (solo español, panel interno).
 * Lo usan dos páginas:
 *   - /admin/productos/nuevo → mode="create" (formulario vacío).
 *   - /admin/productos/[id]  → mode="edit" con los datos del producto
 *                              (leídos con getAdminProduct).
 *
 * Secciones: información básica, clasificación, descripción, precio y stock,
 * fotos (ProductImagesField.tsx), medidas y cuidados. Nombre, descripción,
 * notas de medidas y cuidados se escriben en español E inglés (la tienda es
 * bilingüe).
 *
 * CLASIFICACIÓN (Etapa 9A): ya no son listas fijas. Las opciones llegan en la
 * prop `options` (las leen las páginas con getProductTaxonomyOptions, de las
 * tablas que se administran en /admin/catalogo):
 *   - Tipo ........ un selector (obligatorio).
 *   - Colección ... un selector con "Sin colección" al inicio (opcional).
 *   - Colores ..... botones que se marcan/desmarcan, con su muestra de color
 *                   (uno o varios).
 *   - Materiales .. igual que colores, sin muestra (uno o varios).
 *   Si una lista está vacía, se avisa con un enlace al catálogo para crearla.
 *
 * VALIDACIÓN, dos veces con las MISMAS reglas (src/lib/product-schema.ts):
 *   1. Aquí, al pulsar "Guardar": marca los errores al instante, sin ir al
 *      servidor.
 *   2. En el servidor (createProduct / updateProduct en
 *      src/actions/admin-products.ts), que nunca confía en el navegador.
 *   Los errores aparecen debajo de cada campo.
 *
 * SLUG (la parte final de la dirección: /productos/aretes-luna):
 *   - Al crear, se va llenando solo a partir del nombre en español. Si lo
 *     editas a mano, deja de seguir al nombre.
 *   - Al editar, ya no se puede cambiar: pedidos, carritos y wishlists lo usan
 *     para identificar el producto.
 *
 * FOTOS SIN GUARDAR: las fotos se suben al bucket en cuanto se eligen. El
 * formulario anota cada archivo subido en esta visita (sessionUploads) y:
 *   - si quitas una de esas fotos antes de guardar → borra su archivo;
 *   - si pulsas "Cancelar" → borra todos los archivos subidos en esta visita;
 *   - si guardas → se quedan (ya los usa el producto).
 *   Las fotos YA guardadas que quites se borran del bucket hasta que guardas
 *   (lo hace updateProduct), así "Cancelar" no pierde nada.
 *   Si se cierra la pestaña sin guardar, el navegador pregunta antes de salir.
 * ============================================================================
 */

"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Link, useRouter } from "@/i18n/navigation";
import {
  createProduct,
  discardUploadedImages,
  updateProduct,
  type AdminProductDetail,
} from "@/actions/admin-products";
import {
  MAX_PRODUCT_IMAGES,
  PRODUCT_BADGES,
  slugify,
  validateProductInput,
  type FieldErrors,
} from "@/lib/product-schema";
import {
  swatchBackground,
  type ProductTaxonomyOptions,
  type TaxonomyOption,
} from "@/lib/taxonomy-schema";
import { cn } from "@/lib/utils";
import { ProductImagesField, type FormImage } from "./ProductImagesField";

/* ─────────────────────────── Etiquetas en español ─────────────────────────── */

const BADGE_LABELS: Record<(typeof PRODUCT_BADGES)[number], string> = {
  nuevo: "Nuevo",
  oferta: "Oferta",
  limitado: "Edición limitada",
};

/* ─────────────────────────── Valores del formulario ─────────────────────────── */

/**
 * Lo que se escribe en los campos. Los números se guardan como TEXTO mientras
 * se editan (un campo puede estar vacío a medias); la validación los convierte.
 * Los cuidados se escriben uno por línea en un área de texto.
 */
interface FormValues {
  slug: string;
  nameEs: string;
  nameEn: string;
  sku: string; // "" = sin SKU
  descriptionEs: string;
  descriptionEn: string;
  typeId: string; // "" = sin elegir
  collectionId: string; // "" = sin colección
  colorIds: string[];
  materialIds: string[];
  price: string;
  originalPrice: string;
  badge: string; // "" = sin etiqueta
  stock: string;
  isActive: boolean;
  lengthCm: string;
  widthCm: string;
  heightCm: string;
  weightG: string;
  dimensionNotesEs: string;
  dimensionNotesEn: string;
  careEs: string;
  careEn: string;
}

/** Número o null → texto para el campo. */
const numText = (n: number | null) => (n === null ? "" : String(n));

/** Valores iniciales: vacíos al crear, los del producto al editar. */
function initialValues(product?: AdminProductDetail): FormValues {
  if (!product) {
    return {
      slug: "",
      nameEs: "",
      nameEn: "",
      sku: "",
      descriptionEs: "",
      descriptionEn: "",
      typeId: "",
      collectionId: "",
      colorIds: [],
      materialIds: [],
      price: "",
      originalPrice: "",
      badge: "",
      stock: "1",
      isActive: true,
      lengthCm: "",
      widthCm: "",
      heightCm: "",
      weightG: "",
      dimensionNotesEs: "",
      dimensionNotesEn: "",
      careEs: "",
      careEn: "",
    };
  }
  return {
    slug: product.slug,
    nameEs: product.nameEs,
    nameEn: product.nameEn,
    sku: product.sku ?? "",
    descriptionEs: product.descriptionEs,
    descriptionEn: product.descriptionEn,
    typeId: product.typeId,
    collectionId: product.collectionId ?? "",
    colorIds: product.colorIds,
    materialIds: product.materialIds,
    price: String(product.price),
    originalPrice: numText(product.originalPrice),
    badge: product.badge ?? "",
    stock: String(product.stock),
    isActive: product.isActive,
    lengthCm: numText(product.lengthCm),
    widthCm: numText(product.widthCm),
    heightCm: numText(product.heightCm),
    weightG: numText(product.weightG),
    dimensionNotesEs: product.dimensionNotesEs ?? "",
    dimensionNotesEn: product.dimensionNotesEn ?? "",
    careEs: product.careInstructionsEs.join("\n"),
    careEn: product.careInstructionsEn.join("\n"),
  };
}

/**
 * Ordena los ids elegidos como en el catálogo (así "el primero" es siempre el
 * mismo, sin importar en qué orden se marcaron).
 */
function inCatalogOrder(ids: string[], options: TaxonomyOption[]): string[] {
  const index = new Map(options.map((o, i) => [o.id, i]));
  return [...ids].sort((a, b) => (index.get(a) ?? 999) - (index.get(b) ?? 999));
}

/** Convierte lo escrito en el formato que esperan las reglas y el servidor. */
function toPayload(values: FormValues, images: FormImage[], options: ProductTaxonomyOptions) {
  const { careEs, careEn, badge, collectionId, colorIds, materialIds, ...rest } = values;
  return {
    ...rest,
    collectionId: collectionId === "" ? null : collectionId,
    colorIds: inCatalogOrder(colorIds, options.colors),
    materialIds: inCatalogOrder(materialIds, options.materials),
    badge: badge === "" ? null : badge,
    careInstructionsEs: careEs.split("\n"),
    careInstructionsEn: careEn.split("\n"),
    images: images.map(({ url, alt, storagePath }) => ({ url, alt, storagePath })),
  };
}

/* ─────────────────────────────── Componente ─────────────────────────────── */

export function ProductForm({
  mode,
  product,
  options,
}: {
  mode: "create" | "edit";
  product?: AdminProductDetail;
  /** Tipos, colecciones, colores y materiales del catálogo (Etapa 9A). */
  options: ProductTaxonomyOptions;
}) {
  const router = useRouter();
  const isEdit = mode === "edit" && !!product;

  const [values, setValues] = useState<FormValues>(() => initialValues(product));
  const [images, setImages] = useState<FormImage[]>(() =>
    (product?.images ?? []).map((img, i) => ({ ...img, key: `${i}-${img.url}` })),
  );
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  // ¿Hay cambios sin guardar? (para avisar antes de salir)
  const [dirty, setDirty] = useState(false);
  // Al crear: ¿el admin ya escribió el slug a mano?
  const [slugTouched, setSlugTouched] = useState(false);

  // Archivos subidos en ESTA visita y aún no guardados (ver encabezado).
  const sessionUploads = useRef<Set<string>>(new Set());

  /* ── Aviso del navegador si se intenta cerrar/recargar con cambios ── */
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = ""; // necesario en algunos navegadores para mostrar el aviso
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  /** Cambia un campo (y quita su error, si tenía). */
  const set = <K extends keyof FormValues>(key: K, value: FormValues[K]) => {
    setDirty(true);
    setValues((prev) => {
      const next = { ...prev, [key]: value };
      // Al crear, el slug sigue al nombre en español hasta que se edite a mano.
      if (key === "nameEs" && !isEdit && !slugTouched) {
        next.slug = slugify(String(value));
      }
      return next;
    });
    if (errors[key]) {
      setErrors(({ [key]: _removed, ...rest }) => rest);
    }
  };

  /** Cambios en la lista de fotos (vienen de ProductImagesField). */
  const changeImages = (update: (prev: FormImage[]) => FormImage[]) => {
    setDirty(true);
    setImages(update);
  };

  /** Se quitó una foto: si se subió en esta visita, su archivo se borra ya. */
  const handleImageRemoved = (img: FormImage) => {
    if (img.storagePath && sessionUploads.current.has(img.storagePath)) {
      sessionUploads.current.delete(img.storagePath);
      void discardUploadedImages([img.storagePath]);
    }
  };

  /* ── Guardar ── */
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const payload = toPayload(values, images, options);

    // 1) Validación inmediata en el navegador.
    const check = validateProductInput(payload);
    if (!check.ok) {
      showErrors(check.fieldErrors);
      return;
    }

    // 2) Servidor (vuelve a validar y guarda).
    setSaving(true);
    const result = isEdit
      ? await updateProduct(product.id, payload)
      : await createProduct(payload);
    setSaving(false);

    if (!result.ok) {
      if (result.fieldErrors) showErrors(result.fieldErrors);
      if (result.formError) {
        setFormError(result.formError);
        toast.error(result.formError);
      }
      return;
    }

    // 3) Guardado: los archivos subidos ya pertenecen al producto.
    sessionUploads.current.clear();
    setDirty(false);
    toast.success(isEdit ? "Cambios guardados" : "Producto creado");
    router.push("/admin/productos");
    router.refresh();
  };

  /** Muestra errores y lleva la vista al primero. */
  const showErrors = (fieldErrors: FieldErrors) => {
    setErrors(fieldErrors);
    toast.error("Revisa los campos marcados en rojo");
    // Espera a que se pinten los mensajes y desplaza la vista al primero.
    setTimeout(() => {
      document
        .querySelector("[data-field-error]")
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 50);
  };

  /* ── Cancelar ── */
  const handleCancel = () => {
    if (dirty && !window.confirm("¿Descartar los cambios sin guardar?")) return;
    const pending = [...sessionUploads.current];
    sessionUploads.current.clear();
    if (pending.length > 0) void discardUploadedImages(pending);
    setDirty(false);
    router.push("/admin/productos");
  };

  // Errores de la sección de fotos ("images" o "images.0", "images.1"…).
  const imagesError = Object.entries(errors).find(([k]) => k.startsWith("images"))?.[1];

  /* ─────────────────────────────── Interfaz ─────────────────────────────── */

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-10 pb-24">
      {/* Título */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link
            href="/admin/productos"
            onClick={(e) => {
              e.preventDefault();
              handleCancel();
            }}
            className="text-xs text-muted-foreground hover:text-foreground"
          >
            ← Volver a productos
          </Link>
          <h1 className="font-serif text-2xl mt-2">
            {isEdit ? `Editar: ${product.nameEs}` : "Nuevo producto"}
          </h1>
        </div>
        {isEdit && values.isActive && (
          <Link
            href={`/productos/${product.slug}`}
            target="_blank"
            className="text-sm text-accent hover:underline"
          >
            Ver en la tienda ↗
          </Link>
        )}
      </div>

      {formError && (
        <p className="rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {formError}
        </p>
      )}

      {/* ── Información básica ── */}
      <Section title="Información básica">
        <div className="grid gap-4 sm:grid-cols-2">
          {/*
            Orden en el DOM (y por lo tanto de Tab): nombre en español →
            nombre en inglés → SKU. El SKU casi siempre se asigna con la
            skill de SKUs, no a mano, así que no debe interponerse en la
            tabulación entre los dos nombres. La posición visual (SKU abajo,
            a la izquierda) se logra con grid-column/row, que no afecta el
            orden de tabulación como sí lo haría la propiedad CSS "order".
          */}
          <div className="sm:col-start-1 sm:row-start-1">
            <Field label="Nombre en español" error={errors.nameEs}>
              <input
                type="text"
                value={values.nameEs}
                onChange={(e) => set("nameEs", e.target.value)}
                maxLength={120}
                placeholder="Aretes Luna"
                className={inputClass(errors.nameEs)}
              />
            </Field>
          </div>
          <div className="sm:col-start-2 sm:row-start-1">
            <Field label="Nombre en inglés" error={errors.nameEn}>
              <input
                type="text"
                value={values.nameEn}
                onChange={(e) => set("nameEn", e.target.value)}
                maxLength={120}
                placeholder="Luna Earrings"
                className={inputClass(errors.nameEn)}
              />
            </Field>
          </div>
          <div className="sm:col-start-1 sm:row-start-2">
            <Field
              label="SKU"
              error={errors.sku}
              hint="Opcional. 8 caracteres alfanuméricos (letras y números). Se guarda en mayúsculas."
            >
              <input
                type="text"
                value={values.sku}
                // Solo letras y números, en mayúsculas, máximo 8.
                onChange={(e) =>
                  set("sku", e.target.value.replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 8))
                }
                maxLength={8}
                placeholder="AR250103"
                autoComplete="off"
                spellCheck={false}
                className={cn(inputClass(errors.sku), "font-mono uppercase tracking-widest")}
              />
            </Field>
          </div>
        </div>

        <Field
          label="Slug (dirección del producto)"
          error={errors.slug}
          hint={
            isEdit
              ? "No se puede cambiar: pedidos y carritos lo usan para identificar el producto."
              : `Se llena solo con el nombre. Quedará: /productos/${values.slug || "…"}`
          }
        >
          <input
            type="text"
            value={values.slug}
            readOnly={isEdit}
            onChange={(e) => {
              setSlugTouched(true);
              set("slug", e.target.value.toLowerCase());
            }}
            maxLength={80}
            className={cn(inputClass(errors.slug), "font-mono", isEdit && "bg-muted cursor-not-allowed")}
          />
        </Field>

      </Section>

      {/* ── Clasificación (Etapa 9A) ── */}
      <Section title="Clasificación">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Tipo de producto"
            error={errors.typeId}
            hint={options.types.length === 0 ? undefined : "La página de la tienda donde aparece."}
          >
            <select
              value={values.typeId}
              onChange={(e) => set("typeId", e.target.value)}
              className={inputClass(errors.typeId)}
            >
              <option value="">Elige…</option>
              {options.types.map((t) => (
                <option key={t.id} value={t.id}>
                  {/* Un tipo desactivado se puede elegir, pero el producto no
                      se vería en la tienda: se avisa aquí mismo. */}
                  {t.isActive === false ? `${t.nameEs} (oculto en la tienda)` : t.nameEs}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Colección" error={errors.collectionId} hint="Opcional.">
            <select
              value={values.collectionId}
              onChange={(e) => set("collectionId", e.target.value)}
              className={inputClass(errors.collectionId)}
            >
              <option value="">Sin colección</option>
              {options.collections.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.isActive === false ? `${c.nameEs} (oculta en la tienda)` : c.nameEs}
                </option>
              ))}
            </select>
          </Field>
        </div>
        {options.types.length === 0 && <EmptyCatalogNotice kind="tipos" label="tipos de producto" />}

        <ChoiceGroup
          label="Colores"
          hint="Marca uno o varios."
          error={errors.colorIds}
          options={options.colors}
          selected={values.colorIds}
          onChange={(ids) => set("colorIds", ids)}
          withSwatch
          emptyNotice={<EmptyCatalogNotice kind="colores" label="colores" />}
        />
        <ChoiceGroup
          label="Materiales"
          hint="Marca uno o varios."
          error={errors.materialIds}
          options={options.materials}
          selected={values.materialIds}
          onChange={(ids) => set("materialIds", ids)}
          emptyNotice={<EmptyCatalogNotice kind="materiales" label="materiales" />}
        />
      </Section>

      {/* ── Descripción ── */}
      <Section title="Descripción">
        <div className="grid gap-4 lg:grid-cols-2">
          <Field label="Descripción en español" error={errors.descriptionEs}>
            <textarea
              value={values.descriptionEs}
              onChange={(e) => set("descriptionEs", e.target.value)}
              rows={6}
              maxLength={5000}
              className={cn(inputClass(errors.descriptionEs), "h-auto py-2")}
            />
          </Field>
          <Field label="Descripción en inglés" error={errors.descriptionEn}>
            <textarea
              value={values.descriptionEn}
              onChange={(e) => set("descriptionEn", e.target.value)}
              rows={6}
              maxLength={5000}
              className={cn(inputClass(errors.descriptionEn), "h-auto py-2")}
            />
          </Field>
        </div>
      </Section>

      {/* ── Precio y stock ── */}
      <Section title="Precio y stock">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Precio (MXN)" error={errors.price} hint="Pesos enteros, sin centavos.">
            <input
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              value={values.price}
              onChange={(e) => set("price", e.target.value)}
              className={inputClass(errors.price)}
            />
          </Field>
          <Field
            label="Precio antes de oferta"
            error={errors.originalPrice}
            hint="Opcional. Se muestra tachado; debe ser mayor que el precio."
          >
            <input
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              value={values.originalPrice}
              onChange={(e) => set("originalPrice", e.target.value)}
              className={inputClass(errors.originalPrice)}
            />
          </Field>
          <Field label="Etiqueta" error={errors.badge} hint={'"Agotado" se pone sola con stock 0.'}>
            <select
              value={values.badge}
              onChange={(e) => set("badge", e.target.value)}
              className={inputClass(errors.badge)}
            >
              <option value="">Sin etiqueta</option>
              {PRODUCT_BADGES.map((b) => (
                <option key={b} value={b}>
                  {BADGE_LABELS[b]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Stock (piezas)" error={errors.stock}>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              max={9999}
              step={1}
              value={values.stock}
              onChange={(e) => set("stock", e.target.value)}
              className={inputClass(errors.stock)}
            />
          </Field>
        </div>

        <label className="flex items-start gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={values.isActive}
            onChange={(e) => set("isActive", e.target.checked)}
            className="mt-1 h-4 w-4 accent-accent"
          />
          <span>
            <span className="text-sm font-medium">Visible en la tienda</span>
            <span className="block text-xs text-muted-foreground">
              Desmárcalo para guardarlo como borrador oculto.
            </span>
          </span>
        </label>
      </Section>

      {/* ── Fotos ── */}
      <Section title={`Fotos (${images.length}/${MAX_PRODUCT_IMAGES})`}>
        <div data-field-error={imagesError ? true : undefined}>
          <ProductImagesField
            images={images}
            onChange={changeImages}
            onUploaded={(path) => sessionUploads.current.add(path)}
            onRemoved={handleImageRemoved}
            onUploadingChange={setUploading}
            error={imagesError}
          />
        </div>
      </Section>

      {/* ── Medidas ── */}
      <Section title="Medidas (opcional)">
        <div className="grid gap-4 grid-cols-2 lg:grid-cols-4">
          <Field label="Largo (cm)" error={errors.lengthCm}>
            <input type="number" inputMode="decimal" min={0} step="0.1" value={values.lengthCm} onChange={(e) => set("lengthCm", e.target.value)} className={inputClass(errors.lengthCm)} />
          </Field>
          <Field label="Ancho (cm)" error={errors.widthCm}>
            <input type="number" inputMode="decimal" min={0} step="0.1" value={values.widthCm} onChange={(e) => set("widthCm", e.target.value)} className={inputClass(errors.widthCm)} />
          </Field>
          <Field label="Alto (cm)" error={errors.heightCm}>
            <input type="number" inputMode="decimal" min={0} step="0.1" value={values.heightCm} onChange={(e) => set("heightCm", e.target.value)} className={inputClass(errors.heightCm)} />
          </Field>
          <Field label="Peso (g)" error={errors.weightG}>
            <input type="number" inputMode="decimal" min={0} step="0.1" value={values.weightG} onChange={(e) => set("weightG", e.target.value)} className={inputClass(errors.weightG)} />
          </Field>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <Field label="Notas de medidas en español" error={errors.dimensionNotesEs} hint='Ej. "Cadena ajustable de 40 a 45 cm".'>
            <input type="text" maxLength={300} value={values.dimensionNotesEs} onChange={(e) => set("dimensionNotesEs", e.target.value)} className={inputClass(errors.dimensionNotesEs)} />
          </Field>
          <Field label="Notas de medidas en inglés" error={errors.dimensionNotesEn}>
            <input type="text" maxLength={300} value={values.dimensionNotesEn} onChange={(e) => set("dimensionNotesEn", e.target.value)} className={inputClass(errors.dimensionNotesEn)} />
          </Field>
        </div>
      </Section>

      {/* ── Cuidados ── */}
      <Section title="Cuidados (opcional)">
        <p className="text-sm text-muted-foreground -mt-2">
          Un cuidado por línea (máximo 10). Ej. &quot;Evita el contacto con perfume&quot;.
        </p>
        <div className="grid gap-4 lg:grid-cols-2">
          <Field label="Cuidados en español" error={errors.careInstructionsEs}>
            <textarea rows={5} value={values.careEs} onChange={(e) => set("careEs", e.target.value)} className={cn(inputClass(errors.careInstructionsEs), "h-auto py-2")} />
          </Field>
          <Field label="Cuidados en inglés" error={errors.careInstructionsEn}>
            <textarea rows={5} value={values.careEn} onChange={(e) => set("careEn", e.target.value)} className={cn(inputClass(errors.careInstructionsEn), "h-auto py-2")} />
          </Field>
        </div>
      </Section>

      {/* ── Barra fija con los botones ── */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-end gap-3 px-4 py-3">
          {uploading && (
            <span className="mr-auto text-xs text-muted-foreground">
              Esperando a que terminen de subirse las fotos…
            </span>
          )}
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
            {saving ? "Guardando…" : isEdit ? "Guardar cambios" : "Crear producto"}
          </button>
        </div>
      </div>
    </form>
  );
}

/* ─────────────────────────────── Piezas visuales ─────────────────────────────── */

/**
 * Grupo de botones que se marcan y desmarcan (colores, materiales). Cada
 * botón usa aria-pressed para que los lectores de pantalla digan si está
 * marcado. Con `withSwatch`, cada opción muestra un círculo con su color.
 */
function ChoiceGroup({
  label,
  hint,
  error,
  options,
  selected,
  onChange,
  withSwatch = false,
  emptyNotice,
}: {
  label: string;
  hint?: string;
  error?: string;
  options: TaxonomyOption[];
  selected: string[];
  onChange: (ids: string[]) => void;
  withSwatch?: boolean;
  emptyNotice: React.ReactNode;
}) {
  const toggle = (id: string) =>
    onChange(selected.includes(id) ? selected.filter((s) => s !== id) : [...selected, id]);

  return (
    <div className="space-y-2" data-field-error={error ? true : undefined}>
      <p className="text-sm font-medium" id={`group-${label}`}>
        {label}
      </p>
      {options.length === 0 ? (
        emptyNotice
      ) : (
        <div role="group" aria-labelledby={`group-${label}`} className="flex flex-wrap gap-2">
          {options.map((option) => {
            const isOn = selected.includes(option.id);
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={isOn}
                onClick={() => toggle(option.id)}
                className={cn(
                  "inline-flex h-9 items-center gap-2 rounded-full border px-3 text-sm transition-colors",
                  isOn
                    ? "border-accent bg-accent-subtle text-foreground"
                    : "border-input hover:border-border-strong",
                  error && !isOn && "border-destructive/60",
                )}
              >
                {withSwatch && (
                  <span
                    aria-hidden="true"
                    className="h-4 w-4 rounded-full ring-1 ring-foreground/15"
                    style={{ background: swatchBackground(option.hex) }}
                  />
                )}
                {option.nameEs}
                {isOn && <span aria-hidden="true" className="text-accent">✓</span>}
              </button>
            );
          })}
        </div>
      )}
      {error ? (
        <p className="text-xs text-destructive">{error}</p>
      ) : hint && options.length > 0 ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

/** Aviso cuando un catálogo está vacío, con enlace para llenarlo. */
function EmptyCatalogNotice({ kind, label }: { kind: string; label: string }) {
  return (
    <p className="rounded-md border border-dashed border-border px-3 py-2 text-sm text-muted-foreground">
      Aún no hay {label}.{" "}
      <Link href={`/admin/catalogo/${kind}`} target="_blank" className="text-accent hover:underline">
        Créalos en Catálogo ↗
      </Link>{" "}
      y recarga esta página.
    </p>
  );
}

/** Clases de un campo; borde rojo si tiene error. */
function inputClass(error?: string) {
  return cn(
    "h-10 w-full px-3 rounded-md border bg-background text-sm focus:outline-none",
    error ? "border-destructive focus:border-destructive" : "border-input focus:border-ring",
  );
}

/** Bloque con título. */
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4">
      <h2 className="text-xs uppercase tracking-[0.15em] text-muted-foreground border-b border-border pb-2">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** Etiqueta + campo + ayuda + error. */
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