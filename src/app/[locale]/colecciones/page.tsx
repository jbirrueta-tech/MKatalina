/**
 * ============================================================================
 * PAGE: /[locale]/colecciones — MKATALINA · Todas las colecciones
 * ============================================================================
 *
 * El índice de colecciones: una tarjeta por colección activa, con su foto,
 * su nombre y su descripción, en el orden del panel.
 *
 * Existe para que las páginas de colección tengan de dónde colgarse: sin
 * índice serían direcciones a las que solo se llega desde la ficha de un
 * producto. También es la que se enlaza desde el pie.
 *
 * Si no hay ninguna colección activa, responde 404 en lugar de mostrar una
 * página vacía.
 * ============================================================================
 */

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { Container } from "@/components/layout/Container";
import { JsonLd } from "@/components/seo/JsonLd";
import { getStoreCollections } from "@/lib/storefront-taxonomies";
import {
  absoluteUrl,
  localizedAlternates,
  SITE_NAME,
  SITE_URL,
} from "@/lib/seo";
import { routing } from "@/i18n/routing";
import { breadcrumbSchema } from "@/lib/jsonld";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "collections" });

  return {
    title: t("title"),
    description: t("subtitle"),
    alternates: localizedAlternates(
      locale,
      "/colecciones",
      routing.locales,
      routing.defaultLocale,
    ),
    openGraph: {
      title: `${t("title")} · ${SITE_NAME}`,
      description: t("subtitle"),
      url: absoluteUrl(`/${locale}/colecciones`),
    },
  };
}

export default async function CollectionsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const [collections, t] = await Promise.all([
    getStoreCollections(locale),
    getTranslations({ locale, namespace: "collections" }),
  ]);

  // Sin colecciones activas la página no tiene razón de existir.
  if (collections.length === 0) notFound();

  const breadcrumbJsonLd = breadcrumbSchema([
    { name: locale === "en" ? "Home" : "Inicio", url: SITE_URL },
    { name: t("title"), url: absoluteUrl(`/${locale}/colecciones`) },
  ]);

  return (
    <>
      <JsonLd data={breadcrumbJsonLd} />

      <section className="py-16 lg:py-24">
        <Container>
          <header className="text-center mb-12 max-w-2xl mx-auto">
            <p className="text-xs uppercase tracking-[0.3em] text-accent mb-3">
              {t("eyebrow")}
            </p>
            <h1 className="font-display text-4xl md:text-5xl font-medium mb-4">
              {t("title")}
            </h1>
            <p className="text-muted-foreground">{t("subtitle")}</p>
          </header>

          {/* Dos columnas en escritorio: las colecciones llevan texto. */}
          <div className="grid gap-6 sm:grid-cols-2">
            {collections.map((collection) => (
              <Link
                key={collection.slug}
                href={collection.href}
                className="group block"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-secondary-subtle">
                  {collection.imageUrl ? (
                    /*
                      La foto se sube desde el panel y vive en el bucket de
                      Supabase; se usa <img> para no depender de la lista de
                      dominios permitidos para optimización.
                    */
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={collection.imageUrl}
                      alt={collection.name}
                      className={cn(
                        "absolute inset-0 h-full w-full object-cover",
                        "transition-transform duration-700 group-hover:scale-105",
                      )}
                    />
                  ) : (
                    <div className="absolute inset-0 flex items-center justify-center">
                      <span className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
                        {collection.name}
                      </span>
                    </div>
                  )}
                </div>

                <div className="pt-4">
                  <h2
                    className={cn(
                      "font-display text-2xl font-medium",
                      "transition-colors group-hover:text-accent",
                    )}
                  >
                    {collection.name}
                  </h2>
                  {/* La descripción es opcional en el panel. */}
                  {collection.description && (
                    <p className="text-sm text-muted-foreground mt-2 line-clamp-3">
                      {collection.description}
                    </p>
                  )}
                </div>
              </Link>
            ))}
          </div>
        </Container>
      </section>
    </>
  );
}
