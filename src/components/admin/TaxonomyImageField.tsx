/**
 * ============================================================================
 * TAXONOMY IMAGE FIELD — MKATALINA · Fase 13 · Etapa 9A
 * ============================================================================
 *
 * Campo de UNA foto para los tipos y las colecciones del catálogo (la que se
 * ve en la portada, el menú y su página). Es la versión sencilla de
 * ProductImagesField.tsx:
 *   - "Elegir foto" sube el archivo al bucket con uploadProductImage() (el
 *     mismo flujo seguro de las fotos de productos: permiso del servidor +
 *     URL firmada).
 *   - "Cambiar" sube otra; "Quitar" la deja vacía.
 *
 * Igual que en productos, el archivo se sube en cuanto se elige, ANTES de
 * guardar. Por eso avisa a quien lo usa (TaxonomyForm) de cada archivo nuevo
 * (onUploaded): si se cancela el formulario, ese archivo se borra.
 *
 * Medida recomendada: horizontal o cuadrada, al menos 1200 px de ancho. La
 * vista previa es 4:5 vertical, como el recuadro de la portada.
 * ============================================================================
 */

"use client";

import { useState } from "react";
import { toast } from "sonner";
import { uploadProductImage } from "@/lib/upload-product-image";
import {
  PRODUCT_IMAGE_ACCEPT,
  PRODUCT_IMAGE_MAX_BYTES,
  isAllowedImageType,
} from "@/lib/product-images";

export interface TaxonomyImage {
  url: string;
  storagePath: string | null;
}

const UPLOAD_ERROR_TEXT: Record<string, string> = {
  notAdmin: "Tu cuenta no es administradora.",
  invalidType: "Formato no permitido. Usa JPG, PNG o WebP.",
  tooLarge: "La foto pesa más de 5 MB.",
  storageError: "Supabase no dio permiso de subida. Inténtalo de nuevo.",
  uploadFailed: "La subida falló. Revisa tu conexión e inténtalo de nuevo.",
};

export function TaxonomyImageField({
  image,
  onChange,
  onUploaded,
  onUploadingChange,
  error,
}: {
  image: TaxonomyImage | null;
  onChange: (image: TaxonomyImage | null) => void;
  /** Ruta de cada archivo recién subido (para limpiarlo si se cancela). */
  onUploaded: (path: string) => void;
  /** Avisa si hay una subida en curso (para desactivar "Guardar"). */
  onUploadingChange: (uploading: boolean) => void;
  error?: string;
}) {
  const [uploading, setUploading] = useState(false);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // permite volver a elegir el mismo archivo
    if (!file) return;

    // Revisión rápida aquí (el servidor y Supabase vuelven a revisar).
    if (!isAllowedImageType(file.type)) {
      toast.error("Formato no permitido. Usa JPG, PNG o WebP.");
      return;
    }
    if (file.size > PRODUCT_IMAGE_MAX_BYTES) {
      toast.error("La foto pesa más de 5 MB.");
      return;
    }

    setUploading(true);
    onUploadingChange(true);
    const result = await uploadProductImage(file);
    setUploading(false);
    onUploadingChange(false);

    if (!result.ok) {
      toast.error(UPLOAD_ERROR_TEXT[result.error] ?? "No se pudo subir la foto.");
      return;
    }
    onUploaded(result.path);
    onChange({ url: result.url, storagePath: result.path });
  };

  return (
    <div className="space-y-2" data-field-error={error ? true : undefined}>
      <p className="text-sm font-medium">Foto</p>
      <div className="flex items-start gap-4">
        {/* Vista previa 4:5, como el recuadro de la portada */}
        <div className="relative aspect-[4/5] w-28 shrink-0 overflow-hidden rounded-md border border-border bg-muted">
          {image ? (
            // <img> simple: vista previa en el panel, no hace falta optimizarla.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={image.url} alt="" className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full items-center justify-center p-2 text-center text-xs text-muted-foreground">
              {uploading ? "Subiendo…" : "Sin foto"}
            </div>
          )}
        </div>

        <div className="space-y-2">
          <label className="inline-flex h-9 cursor-pointer items-center rounded-md border border-border px-3 text-sm hover:bg-muted">
            {uploading ? "Subiendo…" : image ? "Cambiar foto" : "Elegir foto"}
            <input
              type="file"
              accept={PRODUCT_IMAGE_ACCEPT}
              onChange={handleFile}
              disabled={uploading}
              className="sr-only"
            />
          </label>
          {image && !uploading && (
            <button
              type="button"
              onClick={() => onChange(null)}
              className="block text-xs text-destructive hover:underline"
            >
              Quitar foto
            </button>
          )}
          <p className="text-xs text-muted-foreground max-w-xs">
            JPG, PNG o WebP, hasta 5 MB. Recomendado: vertical 4:5, 1600 × 2000 px. Se usa en la
            portada, el menú y su página.
          </p>
        </div>
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}