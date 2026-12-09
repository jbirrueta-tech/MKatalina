/**
 * ============================================================================
 * CATEGORIES GRID — MKATALINA · las secciones de la portada, desde la base
 * ============================================================================
 *
 * La cuadrícula "Explora la colección" de la portada: una tarjeta por tipo
 * de producto.
 *
 * DE DÓNDE SALE CADA COSA (cambio importante)
 * -------------------------------------------
 * Antes estaba todo escrito en el código: las cuatro tarjetas, su dirección,
 * su nombre y su frase en messages.json, y una ruta de foto
 * (/placeholder-cat-aretes.jpg) que ni existía en el proyecto, así que se
 * pintaba un recuadro gris con texto.
 *
 * Ahora cada tarjeta es un tipo ACTIVO de la base, en el orden del panel, y
 * su nombre, su frase corta y su FOTO son los que se escriben y se suben en
 * /admin/catalogo/tipos. Un tipo sin foto sigue mostrando el recuadro gris
 * con su nombre, para que la cuadrícula no se desarme.
 *
 * Los tipos llegan como prop desde la portada: este componente es de cliente
 * (necesita los textos de sección traducidos) y no puede leer la base.
 * ============================================================================
 */

"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Container } from "@/components/layout/Container";
import { cn } from "@/lib/utils";
import type { StoreType } from "@/lib/storefront-taxonomies";

export function CategoriesGrid({ types = [] }: { types?: StoreType[] }) {
  /**
   * Solo los textos de la SECCIÓN se traducen (eyebrow, título y el texto
   * del recuadro sin foto). El nombre y la frase de cada tipo vienen de la
   * base, ya en el idioma de la visita.
   */
  const t = useTranslations("homepage.categoriesGrid");

  // Sin tipos activos no se dibuja la sección (mejor nada que un hueco).
  if (types.length === 0) return null;

  return (
    <section className="py-24">
      <Container>
        {/* Header de la sección */}
        <header className="text-center mb-12">
          <p className="text-xs uppercase tracking-[0.3em] text-accent mb-3">
            {t("eyebrow")}
          </p>
          <h2 className="font-display text-4xl md:text-5xl font-medium">{t("title")}</h2>
        </header>

        {/*
          Rejilla de 2 columnas en móvil y 4 en escritorio. Con 1, 2, 3 o más
          de 4 tipos sigue funcionando: las tarjetas simplemente se acomodan.
        */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-6">
          {types.map((type) => (
            <Link key={type.slug} href={type.href} className="group block">
              <div
                className={cn(
                  "relative aspect-[3/4] w-full overflow-hidden",
                  "bg-secondary-subtle",
                )}
              >
                {type.imageUrl ? (
                  /*
                    Foto del tipo, subida desde el panel. Se usa <img> y no
                    <Image> de Next.js a propósito: la foto vive en el bucket
                    de Supabase y así no depende de la lista de dominios
                    permitidos para optimización.
                  */
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={type.imageUrl}
                    alt={type.name}
                    className={cn(
                      "absolute inset-0 h-full w-full object-cover",
                      "transition-transform duration-700",
                      "group-hover:scale-105",
                    )}
                  />
                ) : (
                  /* Sin foto todavía: recuadro con el nombre del tipo. */
                  <div
                    className={cn(
                      "absolute inset-0 flex items-center justify-center",
                      "transition-transform duration-700",
                      "group-hover:scale-105",
                    )}
                  >
                    <span className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
                      {t("imagePlaceholder", { category: type.name })}
                    </span>
                  </div>
                )}

                {/* Gradiente para que el nombre se lea sobre la foto */}
                <div
                  className={cn(
                    "absolute bottom-0 left-0 right-0 h-1/3",
                    "bg-gradient-to-t from-black/60 to-transparent",
                    "pointer-events-none",
                  )}
                />

                {/* Nombre + frase corta superpuestos */}
                <div className="absolute bottom-0 left-0 right-0 p-4 lg:p-6">
                  <h3
                    className={cn(
                      "font-display text-2xl lg:text-3xl font-medium",
                      "text-white",
                      "transition-colors duration-300",
                      "group-hover:text-accent-subtle",
                    )}
                  >
                    {type.name}
                  </h3>
                  {/* La frase es opcional en el panel. */}
                  {type.tagline && (
                    <p className="text-xs text-white/80 mt-1">{type.tagline}</p>
                  )}
                </div>
              </div>
            </Link>
          ))}
        </div>
      </Container>
    </section>
  );
}
