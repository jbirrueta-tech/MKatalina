/**
 * ============================================================================
 *  MKatalina · Reglas de los CATÁLOGOS del panel · Fase 13 · Etapa 9A
 * ============================================================================
 *
 *  "Catálogos" son las cuatro listas que el admin administra en
 *  /admin/catalogo y que después se eligen en cada producto:
 *
 *    tipos        → ProductType  (aretes, collares, anillos…)   obligatorio, 1
 *    colecciones  → Collection   (Primavera, Verano…)           opcional,    0 o 1
 *    colores      → Color        (dorado, plateado…)            obligatorio, 1 o más
 *    materiales   → Material     (plata 925, oro rosa…)         obligatorio, 1 o más
 *
 *  Este archivo es la ÚNICA fuente de verdad de:
 *    - qué campos tiene cada catálogo (TAXONOMY_CONFIG), para que el mismo
 *      formulario del panel sirva para los cuatro;
 *    - las reglas de validación (zod), que usan el formulario (al instante)
 *      y el servidor (siempre, sin confiar en el navegador);
 *    - los slugs PROHIBIDOS para los tipos (ver RESERVED_TYPE_SLUGS).
 *
 *  Sin secretos: se puede importar desde el navegador.
 * ============================================================================
 */

import { z } from "zod";
import { SLUG_REGEX } from "@/lib/product-schema";
import {
  PRODUCT_IMAGE_PATH_REGEX,
  getProductImagePublicUrl,
} from "@/lib/product-images";

/* ─────────────────────────── Los cuatro catálogos ─────────────────────────── */

/** Nombre de cada catálogo tal como aparece en la dirección del panel. */
export const TAXONOMY_KINDS = ["tipos", "colecciones", "colores", "materiales"] as const;
export type TaxonomyKind = (typeof TAXONOMY_KINDS)[number];

export function isTaxonomyKind(value: string): value is TaxonomyKind {
  return (TAXONOMY_KINDS as readonly string[]).includes(value);
}

/**
 * Qué campos y textos usa cada catálogo en el panel.
 *   singular / plural : textos de botones y títulos.
 *   feminine          : para concordar ("Nueva colección" / "Nuevo tipo").
 *   hasTagline        : frase corta para la portada (solo tipos).
 *   hasDescription    : texto largo para su página.
 *   hasImage          : foto para portada, menú y página.
 *   hasHex            : muestra de color (solo colores).
 *   canDeactivate     : se puede activar/desactivar desde la lista. Solo los
 *                       catálogos que la tienda MUESTRA (tipos y colecciones):
 *                       desactivarlos esconde el elemento y sus productos.
 *                       Colores y materiales son solo filtros internos: no
 *                       tienen interruptor (para quitarlos se desmarcan en el
 *                       producto o se borran).
 *   urlPrefix         : cómo queda la dirección pública con el slug.
 *   intro             : explicación que se muestra arriba de la lista.
 */
export const TAXONOMY_CONFIG: Record<
  TaxonomyKind,
  {
    singular: string;
    plural: string;
    feminine: boolean;
    hasTagline: boolean;
    hasDescription: boolean;
    hasImage: boolean;
    hasHex: boolean;
    canDeactivate: boolean;
    urlPrefix: string;
    intro: string;
  }
> = {
  tipos: {
    singular: "tipo",
    plural: "Tipos de producto",
    feminine: false,
    hasTagline: true,
    hasDescription: true,
    hasImage: true,
    hasHex: false,
    canDeactivate: true,
    urlPrefix: "/",
    intro:
      "Aretes, collares, pulseras… Cada tipo tiene su propia página en la tienda, aparece en el menú y en la portada (en este orden). Cada producto pertenece a un tipo. Desactivar un tipo lo esconde de la tienda junto con sus productos, sin borrar nada: se puede volver a activar cuando quieras.",
  },
  colecciones: {
    singular: "colección",
    plural: "Colecciones",
    feminine: true,
    hasTagline: false,
    hasDescription: true,
    hasImage: true,
    hasHex: false,
    canDeactivate: true,
    urlPrefix: "/colecciones/",
    intro:
      "Primavera, Verano, Navidad… Agrupan productos de distintos tipos. Cada colección tiene su página y sirve de filtro en el catálogo. Un producto puede no tener colección. Desactivar una colección esconde de la tienda los productos que la tengan asignada, aunque su tipo siga activo; es reversible.",
  },
  colores: {
    singular: "color",
    plural: "Colores",
    feminine: false,
    hasTagline: false,
    hasDescription: false,
    hasImage: false,
    hasHex: true,
    canDeactivate: false,
    urlPrefix: "?color=",
    intro:
      "Colores que se pueden marcar en cada producto (uno o varios). Aparecen en la ficha del producto y en el filtro de color, en este orden.",
  },
  materiales: {
    singular: "material",
    plural: "Materiales",
    feminine: false,
    hasTagline: false,
    hasDescription: false,
    hasImage: false,
    hasHex: false,
    canDeactivate: false,
    urlPrefix: "?material=",
    intro:
      "Materiales que se pueden marcar en cada producto (uno o varios). Aparecen en la ficha del producto y en el filtro de material, en este orden.",
  },
};

/* ─────────────────────────── Slugs prohibidos ─────────────────────────── */

/**
 * Los tipos viven en la RAÍZ de la tienda (mkatalina.com/es/aretes), igual
 * que otras páginas del sitio. Un tipo con slug "carrito" taparía la página
 * del carrito, así que estos nombres no se pueden usar. Si algún día se crea
 * una página nueva en src/app/[locale]/, agregar aquí su carpeta.
 */
export const RESERVED_TYPE_SLUGS = [
  "admin",
  "api",
  "auth",
  "actualizar-contrasena",
  "carrito",
  "checkout",
  "colecciones",
  "confirmar",
  "contacto",
  "faq",
  "login",
  "mis-apartados",
  "mis-pedidos",
  "perfil",
  "politicas",
  "privacidad",
  "productos",
  "quienes-somos",
  "rastreo",
  "recuperar-contrasena",
  "registro",
  "terminos",
  "wishlist",
] as const;

/* ─────────────────────────── Validación ─────────────────────────── */

/** Formato de una muestra de color: "#" + 6 dígitos hexadecimales. */
export const HEX_REGEX = /^#[0-9A-Fa-f]{6}$/;

const requiredText = (min: number, max: number, label: string) =>
  z
    .string()
    .trim()
    .min(min, `${label}: mínimo ${min} caracteres`)
    .max(max, `${label}: máximo ${max} caracteres`);

/** Texto opcional: vacío → "" (descripciones) o null (frases cortas). */
const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label}: máximo ${max} caracteres`)
    .optional()
    .transform((v) => v ?? "");

/**
 * Foto del catálogo (tipos y colecciones). Igual que las fotos de productos:
 *   - subida al bucket → trae storagePath; la URL se RECALCULA aquí;
 *   - imagen local del sitio → url que empieza con "/".
 *   - null → sin foto.
 */
const imageSchema = z
  .object({
    url: z.string().trim(),
    storagePath: z.string().trim().nullable(),
  })
  .transform((img, ctx) => {
    if (img.storagePath) {
      if (!PRODUCT_IMAGE_PATH_REGEX.test(img.storagePath)) {
        ctx.addIssue({ code: "custom", message: "Foto con ruta inválida" });
        return z.NEVER;
      }
      return { url: getProductImagePublicUrl(img.storagePath), storagePath: img.storagePath };
    }
    if (!img.url.startsWith("/") || img.url.startsWith("//")) {
      ctx.addIssue({ code: "custom", message: "Foto con dirección inválida" });
      return z.NEVER;
    }
    return { url: img.url, storagePath: null };
  })
  .nullable();

/**
 * Reglas de un elemento del catálogo. Todos los campos existen en el
 * esquema; los que un catálogo no usa simplemente se ignoran al guardar
 * (ver toColumns en src/actions/admin-taxonomies.ts).
 */
export function taxonomyInputSchema(kind: TaxonomyKind) {
  const config = TAXONOMY_CONFIG[kind];
  return z
    .object({
      slug: z
        .string()
        .trim()
        .min(2, "Slug: mínimo 2 caracteres")
        .max(60, "Slug: máximo 60 caracteres")
        .regex(SLUG_REGEX, "Slug: solo minúsculas, números y guiones (ej. anillos)"),
      nameEs: requiredText(2, 60, "Nombre en español"),
      nameEn: requiredText(2, 60, "Nombre en inglés"),
      taglineEs: optionalText(80, "Frase corta en español"),
      taglineEn: optionalText(80, "Frase corta en inglés"),
      descriptionEs: optionalText(1000, "Descripción en español"),
      descriptionEn: optionalText(1000, "Descripción en inglés"),
      image: imageSchema.optional().transform((v) => v ?? null),
      hex: z
        .string()
        .trim()
        .optional()
        .transform((v) => (v ? v.toUpperCase() : null))
        .refine((v) => v === null || HEX_REGEX.test(v), {
          message: "Color: formato #RRGGBB (ej. #C9A54C)",
        }),
    })
    .superRefine((data, ctx) => {
      if (kind === "tipos" && (RESERVED_TYPE_SLUGS as readonly string[]).includes(data.slug)) {
        ctx.addIssue({
          code: "custom",
          path: ["slug"],
          message: `Slug: "${data.slug}" ya es una página del sitio. Elige otro.`,
        });
      }
      // Los tipos y colecciones tienen página: la descripción no puede
      // quedar a medias (un idioma sí y el otro no).
      if (config.hasDescription && !!data.descriptionEs !== !!data.descriptionEn) {
        ctx.addIssue({
          code: "custom",
          path: [data.descriptionEs ? "descriptionEn" : "descriptionEs"],
          message: "Escribe la descripción en los dos idiomas (o deja los dos vacíos)",
        });
      }
      if (config.hasTagline && !!data.taglineEs !== !!data.taglineEn) {
        ctx.addIssue({
          code: "custom",
          path: [data.taglineEs ? "taglineEn" : "taglineEs"],
          message: "Escribe la frase en los dos idiomas (o deja las dos vacías)",
        });
      }
    });
}

export type TaxonomyInput = z.input<ReturnType<typeof taxonomyInputSchema>>;
export type TaxonomyData = z.output<ReturnType<typeof taxonomyInputSchema>>;
export type TaxonomyFieldErrors = Record<string, string>;

/** Valida un elemento del catálogo y devuelve datos limpios o errores por campo. */
export function validateTaxonomyInput(
  kind: TaxonomyKind,
  input: unknown,
): { ok: true; data: TaxonomyData } | { ok: false; fieldErrors: TaxonomyFieldErrors } {
  const result = taxonomyInputSchema(kind).safeParse(input, {
    error: (issue) =>
      issue.code === "invalid_type" ? "Campo obligatorio o con formato inválido" : undefined,
  });
  if (result.success) return { ok: true, data: result.data };

  const fieldErrors: TaxonomyFieldErrors = {};
  for (const issue of result.error.issues) {
    const key = issue.path.length > 0 ? String(issue.path[0]) : "_form";
    if (!fieldErrors[key]) fieldErrors[key] = issue.message;
  }
  return { ok: false, fieldErrors };
}

/* ─────────────────────────── Lo que ve el panel ─────────────────────────── */

/** Un elemento del catálogo, como lo muestra y edita el panel. */
export interface TaxonomyItem {
  id: string;
  slug: string;
  nameEs: string;
  nameEn: string;
  taglineEs: string;
  taglineEn: string;
  descriptionEs: string;
  descriptionEn: string;
  image: { url: string; storagePath: string | null } | null;
  hex: string | null;
  position: number;
  /**
   * false = oculto en la tienda (solo tipos y colecciones; ver
   * canDeactivate). Los catálogos sin interruptor siempre llegan como true.
   */
  isActive: boolean;
  /** Cuántos productos (visibles u ocultos) lo usan. */
  productCount: number;
}

/** Opción para los selectores del formulario de producto. */
export interface TaxonomyOption {
  id: string;
  nameEs: string;
  /** Solo colores: muestra (#RRGGBB) o null = multicolor. */
  hex?: string | null;
  /**
   * Solo tipos y colecciones: false = está desactivado. El formulario de
   * producto lo marca como "oculto en la tienda" para que nadie asigne un
   * producto a un tipo apagado sin darse cuenta (ese producto no se vería).
   */
  isActive?: boolean;
}

/** Las cuatro listas que necesita el formulario de producto. */
export interface ProductTaxonomyOptions {
  types: TaxonomyOption[];
  collections: TaxonomyOption[];
  colors: TaxonomyOption[];
  materials: TaxonomyOption[];
}

/**
 * Fondo CSS para la muestra de un color: el color sólido, o un círculo de
 * varios colores si no tiene uno fijo (ej. "Multicolor").
 */
export function swatchBackground(hex: string | null | undefined): string {
  return hex && HEX_REGEX.test(hex)
    ? hex
    : "conic-gradient(#E4572E, #F3A712, #A8C686, #669BBC, #8E6C8A, #E4572E)";
}