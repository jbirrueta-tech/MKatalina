/**
 * ============================================================================
 *  MKatalina · Qué TIPOS muestra la tienda · Fase 13 · Etapa 9A (interruptor)
 * ============================================================================
 *
 *  QUÉ RESUELVE
 *  ------------
 *  El panel (/admin/catalogo/tipos) puede DESACTIVAR un tipo de producto.
 *  Un tipo desactivado debe desaparecer de toda la tienda: del menú, del menú
 *  móvil, de la portada, del pie, del sitemap, y su página debe responder 404.
 *
 *  EL PUENTE (temporal)
 *  --------------------
 *  Hoy la tienda todavía NO lee los tipos de la base: las cuatro secciones
 *  están escritas en código (las carpetas /aretes, /collares, /pulseras y
 *  /gargantillas, el enum ProductCategory y las traducciones de cada una).
 *  Por eso aquí hace falta decir QUÉ TIPO de la base corresponde a cada
 *  sección del sitio: es STORE_CATEGORY_TYPE_SLUG.
 *
 *  OJO: la relación no siempre coincide con la dirección. La sección
 *  /gargantillas corresponde al tipo cuyo slug es "chokers" (así quedó
 *  nombrado en la base), no "gargantillas". Si algún día se cambia el slug
 *  de un tipo en el panel, hay que actualizar este mapa.
 *
 *  Cuando llegue la etapa de TIPOS DINÁMICOS (la tienda leyendo los tipos de
 *  la base y una sola página /[tipo]), este archivo desaparece: bastará con
 *  consultar product_types donde isActive = true.
 *
 *  SI UN TIPO NO ESTÁ EN LA BASE
 *  -----------------------------
 *  La sección se sigue mostrando (no se esconde). Es a propósito: esconder
 *  es una decisión que se toma con el interruptor, y un slug renombrado o un
 *  tipo borrado no deben tumbar solos una sección del sitio sin que nadie lo
 *  haya pedido. Lo que se oculta es únicamente lo que se desactivó.
 *
 *  SOLO SERVIDOR: usa Prisma. Los componentes de cliente (Header, menú móvil,
 *  portada) reciben la lista ya resuelta como prop.
 * ============================================================================
 */

import "server-only";
import { cache } from "react";
import { prisma } from "@/lib/prisma";
import type { ProductCategory } from "@/types/product";

/**
 * Sección del sitio → slug de su tipo en la base.
 * La clave es el enum que usan las traducciones, las migas de pan y
 * products.category; el valor es el slug de la fila en product_types.
 */
export const STORE_CATEGORY_TYPE_SLUG: Record<ProductCategory, string> = {
  Aretes: "aretes",
  Collares: "collares",
  Pulseras: "pulseras",
  // La sección se llama "Gargantillas" en la tienda; el tipo, "Chokers".
  Gargantillas: "chokers",
};

/** Dirección pública de cada sección (siempre en español, como las carpetas). */
export const STORE_CATEGORY_HREF: Record<ProductCategory, string> = {
  Aretes: "/aretes",
  Collares: "/collares",
  Pulseras: "/pulseras",
  Gargantillas: "/gargantillas",
};

/**
 * Clave de traducción de cada sección en el menú y el pie (namespace "nav"
 * de messages/es.json y en.json). Se queda aquí para que menú, pie y portada
 * usen la misma tabla y no haya dos listas que se desincronicen.
 */
export const STORE_CATEGORY_NAV_KEY: Record<
  ProductCategory,
  "earrings" | "necklaces" | "bracelets" | "chokers"
> = {
  Aretes: "earrings",
  Collares: "necklaces",
  Pulseras: "bracelets",
  Gargantillas: "chokers",
};

/** Orden en que se muestran si la base no dice otra cosa. */
const ALL_STORE_CATEGORIES = Object.keys(STORE_CATEGORY_TYPE_SLUG) as ProductCategory[];

/**
 * Las secciones que la tienda debe mostrar ahora mismo, en el ORDEN del panel
 * (la columna "position" de /admin/catalogo/tipos: subir y bajar ahí cambia
 * el menú y la portada).
 *
 * cache(): una sola consulta por petición aunque la pidan el menú, el pie y
 * la portada. No guarda nada entre visitas: lo que cambies en el panel se ve
 * en la siguiente carga.
 */
export const getActiveStoreCategories = cache(async (): Promise<ProductCategory[]> => {
  let rows: { slug: string; isActive: boolean; position: number }[];
  try {
    rows = await prisma.productType.findMany({
      select: { slug: true, isActive: true, position: true },
      orderBy: [{ position: "asc" }, { nameEs: "asc" }],
    });
  } catch (error) {
    // Si la base no responde, la tienda se sigue viendo completa en lugar de
    // quedarse sin menú: un fallo de lectura no es una orden de esconder.
    console.error("getActiveStoreCategories:", error);
    return ALL_STORE_CATEGORIES;
  }

  const estadoPorSlug = new Map(rows.map((r) => [r.slug, r.isActive]));
  const ordenPorSlug = new Map(rows.map((r, index) => [r.slug, index]));

  return ALL_STORE_CATEGORIES.filter((category) => {
    const slug = STORE_CATEGORY_TYPE_SLUG[category];
    // Sin fila en la base → se muestra (ver la cabecera).
    return estadoPorSlug.get(slug) ?? true;
  }).sort((a, b) => {
    const posA = ordenPorSlug.get(STORE_CATEGORY_TYPE_SLUG[a]);
    const posB = ordenPorSlug.get(STORE_CATEGORY_TYPE_SLUG[b]);
    // Las que no están en la base van al final, en su orden de siempre.
    return (posA ?? Number.MAX_SAFE_INTEGER) - (posB ?? Number.MAX_SAFE_INTEGER);
  });
});

/**
 * ¿Se puede entrar a la página de esta sección? La usan /aretes, /collares,
 * /pulseras y /gargantillas para responder 404 cuando su tipo está
 * desactivado (una dirección guardada en favoritos o indexada en Google no
 * debe seguir abriendo una sección retirada).
 */
export async function isStoreCategoryActive(category: ProductCategory): Promise<boolean> {
  return (await getActiveStoreCategories()).includes(category);
}

/**
 * Arregla un enlace fijo del sitio que apunta a la página de un tipo (por
 * ejemplo el botón "Ver productos" de Quiénes somos, que va a /aretes).
 *
 * Si ese tipo está desactivado, el enlace mandaría a un 404; entonces se
 * cambia por la primera sección activa y, si no queda ninguna, por la
 * portada. Los enlaces que no son de un tipo se devuelven tal cual.
 */
export async function resolveStoreCategoryHref(href: string): Promise<string> {
  const entradas = Object.entries(STORE_CATEGORY_HREF) as [ProductCategory, string][];
  const destino = entradas.find(([, ruta]) => ruta === href);
  if (!destino) return href;

  const activas = await getActiveStoreCategories();
  if (activas.includes(destino[0])) return href;
  return activas.length > 0 ? STORE_CATEGORY_HREF[activas[0]] : "/";
}
