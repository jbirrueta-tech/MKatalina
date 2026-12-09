/**
 * ============================================================================
 * FEATURED PRODUCTS — KATALINA (Fase 12 Turno 3B.3: bilingüe + fix de tipos)
 * ============================================================================
 *
 * DE DÓNDE SALEN LOS PRODUCTOS (cambio importante)
 * -------------------------------------------------
 * Antes eran cuatro productos escritos a mano en este archivo —nombres,
 * precios y fotos de muestra— que se mostraban en la portada aunque el
 * catálogo real estuviera vacío u oculto. Se eliminaron.
 *
 * Ahora llegan como prop desde la portada, que los lee de la base con
 * getFeaturedProducts: los que el panel marcó con el botón "Destacar" en
 * /admin/productos, en el orden que fijan sus flechas. Si no hay ninguno
 * marcado, los productos visibles más recientes.
 *
 * ─── FIX CRÍTICO DE TIPOS (histórico) ─────────────────────────────────
 *
 * La versión anterior tenía un BUG GRAVE: el array featuredProducts usaba
 * la estructura vieja de Product:
 *
 *   { name: "Aretes Camelia", category: "Aretes", ... }
 *
 * Pero desde el Turno 3B.1 (fix de raíz bilingüe), Product es:
 *
 *   { name: { es: "...", en: "..." }, category: ProductCategory, ... }
 *
 * El código viejo probablemente compilaba pero los nombres se renderizaban
 * como [object Object] (porque LocalizedString → string).
 *
 * AHORA reconstruimos el array con la estructura correcta. Cada producto
 * tiene name como LocalizedString, lo cual ProductCard ya resuelve
 * internamente con getLocalized() en su propio render.
 *
 * Sobre por qué este archivo no rompió antes:
 *   Es posible que ProductCard tenga defensive parsing o que el TypeScript
 *   estaba en modo soft. En cualquier caso, ahora queda bien tipado.
 *
 * ─── CAMBIOS PARA BILINGÜE ────────────────────────────────────────────
 *
 *   - Pasa de Server a Client Component (useTranslations)
 *   - import Link cambia a "@/i18n/navigation"
 *   - Eyebrow, título, descripción, CTA traducidos desde "homepage.featuredProducts.*"
 *   - Los 4 productos featured ahora tienen `name` como LocalizedString
 *     bilingüe (siguiendo el patrón del Turno 3B.1 — Aretes Camelia →
 *     Camelia Earrings en /en)
 *
 * Lo que NO cambia:
 *   - Estructura visual: header + grid 4 columnas + CTA al final
 *   - Fondo crema sutil (bg-muted/30)
 *   - Reutilización de ProductCard (que ya es bilingüe internamente)
 *
 * ─── ROADMAP HACIA EL CMS ──────────────────────────────────────────────
 *
 * Cuando integremos CMS/backend, este array desaparece a favor de un
 * fetch a `/api/products/featured?locale=X` que devuelve productos ya
 * resueltos al locale. Mientras, los productos hardcoded aquí imitan
 * la estructura real bilingüe del proyecto.
 * ─────────────────────────────────────────────────────────────────────
 * ============================================================================
 */

"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { ArrowRight } from "lucide-react";
import { Container } from "@/components/layout/Container";
import { ProductCard } from "@/components/shop/ProductCard";
import { cn } from "@/lib/utils";
import type { Product } from "@/types/product";
import { useShopHref } from "@/components/providers/CatalogProvider";

/**
 * products — los destacados, ya leídos de la base por la portada
 * (getFeaturedProducts en src/lib/products-db.ts): los que el panel marcó
 * con el botón Destacar, en su orden, o los más recientes si no hay
 * ninguno marcado. Este componente es de cliente y no puede consultar la
 * base, así que los recibe resueltos.
 */
export function FeaturedProducts({ products }: { products: Product[] }) {
  const t = useTranslations("homepage.featuredProducts");
  // A dónde llevan los botones de "ver la colección" (ver useShopHref).
  const shopHref = useShopHref();

  // Catálogo vacío u oculto: no se dibuja la sección (antes aquí salían
  // cuatro productos de muestra que no existían).
  if (products.length === 0) return null;

  return (
    <section className="py-24 bg-muted/30">
      <Container>
        {/* Header de sección */}
        <header className="text-center mb-12">
          <p className="text-xs uppercase tracking-[0.3em] text-accent mb-3">
            {t("eyebrow")}
          </p>
          <h2 className="font-display text-4xl md:text-5xl font-medium mb-4">
            {t("title")}
          </h2>
          <p className="text-base text-muted-foreground max-w-xl mx-auto">
            {t("description")}
          </p>
        </header>

        {/*
         * Grid de productos. Reutiliza ProductCard que ya es bilingüe.
         * Los 4 productos featured tienen name como LocalizedString —
         * ProductCard resuelve internamente con useLocale.
         */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-12 mb-12">
          {products.map((product, index) => (
            <ProductCard
              key={product.id}
              product={product}
              priority={index < 4}
            />
          ))}
        </div>

        {/* CTA "Ver toda la colección" centrado */}
        <div className="text-center">
          <Link
            href={shopHref}
            className={cn(
              "group inline-flex items-center gap-2",
              "text-xs uppercase tracking-[0.15em] font-medium",
              "text-foreground hover:text-accent transition-colors duration-200",
              "border-b border-foreground hover:border-accent pb-1"
            )}
          >
            {t("ctaViewAll")}
            <ArrowRight
              size={14}
              className="transition-transform duration-300 group-hover:translate-x-1"
            />
          </Link>
        </div>
      </Container>
    </section>
  );
}