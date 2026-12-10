/**
 * ============================================================================
 *  MKatalina · Los TIPOS que muestra la tienda, leídos de la base
 * ============================================================================
 *
 *  QUÉ CAMBIÓ
 *  ----------
 *  Antes la tienda tenía los cuatro tipos escritos en el código: una carpeta
 *  por tipo (/aretes, /collares…), el enum ProductCategory, y el nombre, la
 *  frase y la descripción de cada uno en messages/es.json y en.json. Lo que
 *  se escribía en el panel al editar un tipo (frase corta, descripción, foto)
 *  no se publicaba en ninguna parte, y un tipo nuevo no obtenía página ni
 *  entraba al menú sin tocar código.
 *
 *  Ahora los tipos salen de la tabla product_types:
 *    - el menú, el menú móvil, el pie, la portada y el sitemap se arman con
 *      los tipos ACTIVOS, en el orden del panel;
 *    - cada tipo tiene su página en /[tipo] (una sola ruta para todos), con
 *      su nombre, su descripción y su foto;
 *    - crear "Anillos" en el panel basta para que exista en la tienda.
 *
 *  BILINGÜE
 *  --------
 *  Estas funciones reciben el `locale` y devuelven los textos YA RESUELTOS
 *  (nombre, frase y descripción en el idioma de la visita), porque los
 *  componentes de cliente que los usan no pueden consultar la base.
 *
 *  SOLO SERVIDOR (`server-only`): usa Prisma.
 *  cache() de React: una consulta por petición aunque la pidan el menú, el
 *  pie y la portada en la misma página.
 * ============================================================================
 */

import "server-only";
import { cache } from "react";
import { prisma } from "@/lib/prisma";

/** Un tipo de producto tal como lo necesita la tienda, ya en un idioma. */
export interface StoreType {
  id: string;
  /** Parte final de su dirección: /aretes, /collares… */
  slug: string;
  /** Nombre visible, en el idioma de la visita. */
  name: string;
  /** Frase corta para la portada. Cadena vacía si no se escribió. */
  tagline: string;
  /** Texto de su página (y descripción para buscadores). Puede ir vacío. */
  description: string;
  /** Foto para la portada y su página, o null si no tiene. */
  imageUrl: string | null;
  /** Dirección pública, lista para los enlaces. */
  href: string;
}

/** Fila de product_types con lo que necesita la tienda. */
interface TypeRow {
  id: string;
  slug: string;
  nameEs: string;
  nameEn: string;
  taglineEs: string | null;
  taglineEn: string | null;
  descriptionEs: string;
  descriptionEn: string;
  imageUrl: string | null;
}

/** Fila → StoreType, resolviendo los textos al idioma de la visita. */
function toStoreType(row: TypeRow, locale: string): StoreType {
  const en = locale === "en";
  return {
    id: row.id,
    slug: row.slug,
    // El nombre en inglés es obligatorio en el panel, pero si quedara vacío
    // se cae al español antes que mostrar un hueco.
    name: (en ? row.nameEn : row.nameEs) || row.nameEs,
    tagline: ((en ? row.taglineEn : row.taglineEs) ?? "").trim(),
    description: ((en ? row.descriptionEn : row.descriptionEs) ?? "").trim(),
    imageUrl: row.imageUrl,
    href: `/${row.slug}`,
  };
}

const SELECT = {
  id: true,
  slug: true,
  nameEs: true,
  nameEn: true,
  taglineEs: true,
  taglineEn: true,
  descriptionEs: true,
  descriptionEn: true,
  imageUrl: true,
} as const;

/**
 * Los tipos que la tienda debe mostrar, en el ORDEN del panel (las flechas
 * de /admin/catalogo/tipos mueven el menú, la portada y el pie).
 *
 * Solo los ACTIVOS: un tipo desactivado desaparece de la tienda junto con
 * sus productos.
 *
 * Si la base no responde, devuelve lista vacía en lugar de reventar la
 * página: el menú se queda sin las secciones, pero el sitio sigue en pie.
 */
export const getStoreTypes = cache(async (locale: string): Promise<StoreType[]> => {
  try {
    const rows = await prisma.productType.findMany({
      where: { isActive: true },
      orderBy: [{ position: "asc" }, { nameEs: "asc" }],
      select: SELECT,
    });
    return rows.map((row) => toStoreType(row, locale));
  } catch (error) {
    console.error("getStoreTypes:", error);
    return [];
  }
});

/**
 * Un tipo por su slug, o null si no existe o está desactivado. La página
 * /[tipo] responde 404 con null: una dirección guardada en favoritos o
 * indexada en Google no debe seguir abriendo una sección retirada.
 */
export const getStoreType = cache(
  async (locale: string, slug: string): Promise<StoreType | null> => {
    const row = await prisma.productType.findFirst({
      where: { slug, isActive: true },
      select: SELECT,
    });
    return row ? toStoreType(row, locale) : null;
  },
);

/** Los slugs de los tipos activos (para el sitemap). */
export const getStoreTypeSlugs = cache(async (): Promise<string[]> => {
  const rows = await prisma.productType.findMany({
    where: { isActive: true },
    orderBy: [{ position: "asc" }],
    select: { slug: true },
  });
  return rows.map((r) => r.slug);
});

/**
 * Arregla un enlace fijo del sitio que apunta a la página de un tipo (el
 * botón "Ver productos" de Quiénes somos, por ejemplo).
 *
 * Si ese tipo ya no existe o está desactivado, el enlace mandaría a un 404;
 * entonces se cambia por la primera sección activa y, si no queda ninguna,
 * por la portada.
 */
export async function resolveStoreCategoryHref(href: string): Promise<string> {
  const slug = href.replace(/^\//, "");
  if (!slug || slug.includes("/")) return href;

  const tipos = await getStoreTypeSlugs();
  if (tipos.includes(slug)) return href;
  return tipos.length > 0 ? `/${tipos[0]}` : "/";
}

/* ──────────────────── Colores y materiales (filtros) ──────────────────── */

/**
 * Una opción de filtro: lo que la tienda necesita de un color o un material.
 *
 * `slug` es el valor que viaja en la dirección (?color=dorado) y el que
 * tienen los productos; `name` es la etiqueta visible en el idioma de la
 * visita; `hex` solo lo traen los colores (null = multicolor o sin muestra).
 */
export interface StoreOption {
  slug: string;
  name: string;
  hex: string | null;
}

/**
 * Los colores del catálogo, en el orden del panel.
 *
 * Antes la barra de filtros tenía la lista escrita en el código
 * ("plata-925", "oro-rosa", "dorado"…). Cuando el catálogo real se cargó
 * desde el panel, con sus propios colores y materiales, las dos listas
 * dejaron de coincidir: la tienda ofrecía filtros que ningún producto tenía
 * y escondía los que sí. Ahora salen de las tablas colors y materials.
 */
export const getStoreColors = cache(async (locale: string): Promise<StoreOption[]> => {
  try {
    const rows = await prisma.color.findMany({
      orderBy: [{ position: "asc" }, { nameEs: "asc" }],
      select: { slug: true, nameEs: true, nameEn: true, hex: true },
    });
    return rows.map((row) => ({
      slug: row.slug,
      name: (locale === "en" ? row.nameEn : row.nameEs) || row.nameEs,
      hex: row.hex,
    }));
  } catch (error) {
    // Sin lista no se dibuja el grupo de filtros; el catálogo sigue en pie.
    console.error("getStoreColors:", error);
    return [];
  }
});

/** Los materiales del catálogo, en el orden del panel. */
export const getStoreMaterials = cache(async (locale: string): Promise<StoreOption[]> => {
  try {
    const rows = await prisma.material.findMany({
      orderBy: [{ position: "asc" }, { nameEs: "asc" }],
      select: { slug: true, nameEs: true, nameEn: true },
    });
    return rows.map((row) => ({
      slug: row.slug,
      name: (locale === "en" ? row.nameEn : row.nameEs) || row.nameEs,
      hex: null,
    }));
  } catch (error) {
    console.error("getStoreMaterials:", error);
    return [];
  }
});

/* ──────────────────────────── Colecciones ──────────────────────────── */

/**
 * Una colección como la necesita la tienda, ya en un idioma.
 *
 * Las colecciones agrupan piezas de distintos tipos (Gala de Invierno,
 * Jardín de Azahar…). Hasta ahora existían solo en el panel: no tenían
 * página, ni filtro, ni aparecían en la ficha del producto.
 */
export interface StoreCollection {
  id: string;
  slug: string;
  name: string;
  description: string;
  imageUrl: string | null;
  /** Su dirección pública: /colecciones/<slug>. */
  href: string;
}

interface CollectionRow {
  id: string;
  slug: string;
  nameEs: string;
  nameEn: string;
  descriptionEs: string;
  descriptionEn: string;
  imageUrl: string | null;
}

function toStoreCollection(row: CollectionRow, locale: string): StoreCollection {
  const en = locale === "en";
  return {
    id: row.id,
    slug: row.slug,
    name: (en ? row.nameEn : row.nameEs) || row.nameEs,
    description: ((en ? row.descriptionEn : row.descriptionEs) ?? "").trim(),
    imageUrl: row.imageUrl,
    href: `/colecciones/${row.slug}`,
  };
}

const COLLECTION_SELECT = {
  id: true,
  slug: true,
  nameEs: true,
  nameEn: true,
  descriptionEs: true,
  descriptionEn: true,
  imageUrl: true,
} as const;

/**
 * Las colecciones ACTIVAS, en el orden del panel.
 *
 * Una colección desactivada desaparece de la tienda junto con sus piezas
 * (ver src/lib/product-visibility.ts).
 */
export const getStoreCollections = cache(
  async (locale: string): Promise<StoreCollection[]> => {
    try {
      const rows = await prisma.collection.findMany({
        where: { isActive: true },
        orderBy: [{ position: "asc" }, { nameEs: "asc" }],
        select: COLLECTION_SELECT,
      });
      return rows.map((row) => toStoreCollection(row, locale));
    } catch (error) {
      console.error("getStoreCollections:", error);
      return [];
    }
  },
);

/** Una colección por su slug, o null si no existe o está desactivada. */
export const getStoreCollection = cache(
  async (locale: string, slug: string): Promise<StoreCollection | null> => {
    const row = await prisma.collection.findFirst({
      where: { slug, isActive: true },
      select: COLLECTION_SELECT,
    });
    return row ? toStoreCollection(row, locale) : null;
  },
);

/** Los slugs de las colecciones activas (para el sitemap). */
export const getStoreCollectionSlugs = cache(async (): Promise<string[]> => {
  const rows = await prisma.collection.findMany({
    where: { isActive: true },
    orderBy: [{ position: "asc" }],
    select: { slug: true },
  });
  return rows.map((r) => r.slug);
});
