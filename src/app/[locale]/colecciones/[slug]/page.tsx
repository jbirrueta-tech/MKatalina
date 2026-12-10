/**
 * ============================================================================
 * PAGE: /[locale]/colecciones/[slug] — MKATALINA · Una colección
 * ============================================================================
 *
 * La página de una colección (Gala de Invierno, Jardín de Azahar…).
 *
 * Las colecciones agrupan piezas de DISTINTOS tipos, a diferencia del tipo,
 * que es qué es la pieza (aretes, collares). Hasta ahora existían solo en el
 * panel: se podían crear, editar y asignar a productos, pero no aparecían en
 * ninguna parte de la tienda.
 *
 *   1. [slug] es el slug de la colección. Se busca en la base y, si no
 *      existe o está desactivada, la página responde 404.
 *   2. El nombre, la descripción y la foto salen de la propia colección, o
 *      sea de lo que se escribe en /admin/catalogo/colecciones.
 *   3. Se reutiliza CategoryPage, el mismo listado con filtros, orden y
 *      paginación que usan las secciones por tipo.
 *
 * `dynamic = "force-dynamic"`: se genera en cada visita, así que lo que se
 * cambie en el panel se ve al recargar.
 * ============================================================================
 */

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CategoryPage } from "@/components/shop/CategoryPage";
import { JsonLd } from "@/components/seo/JsonLd";
import { getProductsByCollectionSlug } from "@/lib/products-db";
import {
  getStoreCollection,
  getStoreColors,
  getStoreMaterials,
} from "@/lib/storefront-taxonomies";
import {
  absoluteUrl,
  localizedAlternates,
  SITE_NAME,
  SITE_URL,
  SITE_DESCRIPTION,
} from "@/lib/seo";
import { routing } from "@/i18n/routing";
import { breadcrumbSchema, itemListSchema } from "@/lib/jsonld";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  const collection = await getStoreCollection(locale, slug);

  // Sin colección no hay nada que anunciar; la página responderá 404.
  if (!collection) return {};

  const metaDescription = collection.description || SITE_DESCRIPTION;

  return {
    title: collection.name,
    description: metaDescription,
    alternates: localizedAlternates(
      locale,
      collection.href,
      routing.locales,
      routing.defaultLocale,
    ),
    openGraph: {
      title: `${collection.name} · ${SITE_NAME}`,
      description: metaDescription,
      url: absoluteUrl(`/${locale}${collection.href}`),
      ...(collection.imageUrl
        ? { images: [{ url: absoluteUrl(collection.imageUrl) }] }
        : {}),
    },
  };
}

export default async function CollectionPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;

  const collection = await getStoreCollection(locale, slug);
  if (!collection) notFound();

  const [products, materialOptions, colorOptions] = await Promise.all([
    getProductsByCollectionSlug(collection.slug),
    getStoreMaterials(locale),
    getStoreColors(locale),
  ]);

  const en = locale === "en";

  // Migas de pan: Inicio → Colecciones → esta colección.
  const breadcrumbJsonLd = breadcrumbSchema([
    { name: en ? "Home" : "Inicio", url: SITE_URL },
    {
      name: en ? "Collections" : "Colecciones",
      url: absoluteUrl(`/${locale}/colecciones`),
    },
    { name: collection.name, url: absoluteUrl(`/${locale}${collection.href}`) },
  ]);

  const itemListJsonLd = itemListSchema(products, collection.name);

  return (
    <>
      <JsonLd data={breadcrumbJsonLd} />
      <JsonLd data={itemListJsonLd} />

      <CategoryPage
        title={collection.name}
        description={collection.description}
        products={products}
        materialOptions={materialOptions}
        colorOptions={colorOptions}
      />
    </>
  );
}
