/**
 * ============================================================================
 * PAGE: /[locale]/[tipo] — MKATALINA · La página de CUALQUIER tipo
 * ============================================================================
 *
 * UNA SOLA PÁGINA PARA TODOS LOS TIPOS
 * ------------------------------------
 * Antes había una carpeta por tipo (/aretes, /collares, /pulseras,
 * /chokers), cada una con su título y su descripción en messages/es.json y
 * en.json. Agregar un tipo nuevo desde el panel no bastaba: había que
 * escribir código.
 *
 * Ahora esta ruta sirve a cualquier tipo:
 *   1. [tipo] es el slug del tipo. Se busca en la base y, si no existe o
 *      está desactivado, la página responde 404.
 *   2. El nombre, la descripción y la foto salen del propio tipo, o sea de
 *      lo que se escribe en /admin/catalogo/tipos.
 *   3. Los productos se leen por la relación con el tipo, no por el nombre,
 *      así que renombrar el tipo no rompe nada.
 *
 * Crear "Anillos" en el panel ya alcanza para que exista /anillos, con su
 * lugar en el menú y en la portada.
 *
 * QUÉ PASA CON OTRAS DIRECCIONES
 * ------------------------------
 * Esta ruta solo atiende direcciones de UN tramo (/anillos). Las páginas
 * fijas del sitio (/carrito, /contacto, /productos/...) tienen prioridad
 * porque son rutas más específicas, y el panel además no permite darle a un
 * tipo un slug que choque con ellas (RESERVED_TYPE_SLUGS en
 * src/lib/taxonomy-schema.ts). Lo que no sea ni una cosa ni la otra cae en
 * la página 404 de siempre.
 *
 * `dynamic = "force-dynamic"`: se genera en cada visita, así que lo que se
 * cambie en el panel (textos, foto, orden, activar o desactivar) se ve al
 * recargar.
 * ============================================================================
 */

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CategoryPage } from "@/components/shop/CategoryPage";
import { JsonLd } from "@/components/seo/JsonLd";
import { getProductsByTypeSlug } from "@/lib/products-db";
import {
  getStoreType,
  getStoreColors,
  getStoreMaterials,
  getStoreCollections,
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
  params: Promise<{ locale: string; tipo: string }>;
}): Promise<Metadata> {
  const { locale, tipo } = await params;
  const type = await getStoreType(locale, tipo);

  // Sin tipo no hay nada que anunciar; la página responderá 404.
  if (!type) return {};

  // La descripción del tipo es la que se escribe en el panel. Si está vacía
  // se usa la frase corta y, si tampoco hay, la descripción general del
  // sitio: nunca se deja una página sin descripción para buscadores.
  const metaDescription = type.description || type.tagline || SITE_DESCRIPTION;

  return {
    title: type.name,
    description: metaDescription,
    // El canonical lleva el idioma (/es/aretes): sin él apunta a una
    // dirección que redirige, y el canonical debe ser la final.
    alternates: localizedAlternates(
      locale,
      type.href,
      routing.locales,
      routing.defaultLocale,
    ),
    openGraph: {
      // SITE_NAME viene de lib/seo.ts: el nombre de marca vive en un solo lugar.
      title: `${type.name} · ${SITE_NAME}`,
      description: metaDescription,
      url: absoluteUrl(`/${locale}${type.href}`),
      // La foto del tipo, si tiene, para cuando se comparta el enlace.
      ...(type.imageUrl ? { images: [{ url: absoluteUrl(type.imageUrl) }] } : {}),
    },
  };
}

export default async function TypePage({
  params,
}: {
  params: Promise<{ locale: string; tipo: string }>;
}) {
  const { locale, tipo } = await params;

  const type = await getStoreType(locale, tipo);
  if (!type) notFound();

  /*
   * Productos de la sección y las listas de filtros. Las listas salen de las
   * tablas colors y materials (lo que se edita en /admin/catalogo), para que
   * la barra de filtros ofrezca exactamente lo que las piezas tienen.
   */
  const [products, materialOptions, colorOptions, collections] = await Promise.all([
    getProductsByTypeSlug(type.slug),
    getStoreMaterials(locale),
    getStoreColors(locale),
    getStoreCollections(locale),
  ]);

  // Las colecciones, como opciones de filtro (slug + nombre).
  const collectionOptions = collections.map((c) => ({
    slug: c.slug,
    name: c.name,
    hex: null,
  }));

  // Migas de pan para SEO: Inicio → el tipo.
  const breadcrumbJsonLd = breadcrumbSchema([
    { name: locale === "en" ? "Home" : "Inicio", url: SITE_URL },
    { name: type.name, url: absoluteUrl(type.href) },
  ]);

  // Lista de productos en formato de datos estructurados (para buscadores).
  const itemListJsonLd = itemListSchema(products, type.name);

  return (
    <>
      <JsonLd data={breadcrumbJsonLd} />
      <JsonLd data={itemListJsonLd} />

      <CategoryPage
        title={type.name}
        description={type.description}
        products={products}
        materialOptions={materialOptions}
        colorOptions={colorOptions}
        collectionOptions={collectionOptions}
      />
    </>
  );
}
