/**
 * ============================================================================
 * HOME PAGE — MKATALINA
 * ============================================================================
 *
 * La página principal de la tienda. Compone las 6 secciones que construimos
 * en la Fase 4:
 *
 *   1. Hero — primer impacto (imagen + título + CTAs)
 *   2. CategoriesGrid — grid de 4 categorías
 *   3. FeaturedProducts — productos destacados con ProductCard
 *   4. BrandStory — sección editorial de marca
 *   5. Testimonials — reseñas de clientes
 *   6. ReservationCTA — banner final antes del footer
 *
 * Cada sección es 100% Server Component. La página completa carga sin
 * JavaScript del cliente excepto por:
 *   - El botón de wishlist en cada ProductCard (Client Component aislado)
 *   - El header sticky (Client Component aislado)
 *   - El form de newsletter del footer (Client Component aislado)
 *
 * Resultado: home cargando ultra-rápido, SEO óptimo, JavaScript mínimo
 * solo donde se necesita.
 *
 * ╔═══════════════════════════════════════════════════════════════════╗
 * ║  RECORDATORIO: cuando integremos next-intl en una fase futura,    ║
 * ║  esta página se moverá a `src/app/[locale]/page.tsx` y este       ║
 * ║  archivo en la raíz desaparece o se vuelve un redirect.           ║
 * ╚═══════════════════════════════════════════════════════════════════╝
 *
 * Metadata SEO: el layout raíz ya define metadata default ("MKATALINA —
 * Joyería y bisutería artesanal"), así que esta página la hereda sin
 * necesidad de declararla aquí. Si quisiéramos un title específico para
 * la home (raro porque la home suele heredar el del sitio), exportaríamos
 * `metadata` desde aquí.
 * ============================================================================
 */

import { Hero } from "@/components/home/Hero";
import { CategoriesGrid } from "@/components/home/CategoriesGrid";
import { FeaturedProducts } from "@/components/home/FeaturedProducts";
import { BrandStory } from "@/components/home/BrandStory";
import { Testimonials } from "@/components/home/Testimonials";
import { ReservationCTA } from "@/components/home/ReservationCTA";
import { getStoreTypes } from "@/lib/storefront-taxonomies";
import { getHomeTestimonials } from "@/lib/reviews-db";
import { getFeaturedProducts } from "@/lib/products-db";
import { getSiteSettings } from "@/lib/site-settings";
import { getLocale } from "next-intl/server";
import type { Metadata } from "next";
import { localizedAlternates } from "@/lib/seo";
import { routing } from "@/i18n/routing";

/**
 * La portada declara su propio canonical y sus versiones por idioma.
 *
 * Antes esto vivía en el layout, y como la metadata del layout se hereda,
 * TODA página sin canonical propio terminaba anunciando la portada como su
 * versión buena. Ahora cada página declara el suyo (ver localizedAlternates
 * en src/lib/seo.ts); el título y la descripción siguen saliendo del layout.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  return {
    alternates: localizedAlternates(
      locale,
      "/",
      routing.locales,
      routing.defaultLocale,
    ),
  };
}

export default async function Home() {
  /**
   * La página es solo composición. Toda la lógica vive en sus secciones.
   * Esto es la "regla de oro" de page.tsx en App Router:
   *
   *   Las páginas ORQUESTAN secciones, no IMPLEMENTAN lógica.
   *
   * Si una página tiene 200+ líneas, casi siempre es señal de que algo
   * necesita extraerse a componente. La nuestra tiene ~20 líneas, lo cual
   * es perfecto.
   *
   * Nota sobre Fragment (<>...</>): usamos fragment en lugar de un <div>
   * envolvente porque NO necesitamos un wrapper DOM extra. Las secciones
   * ya son <section> semánticas, no requieren un padre adicional.
   */
  const locale = await getLocale();

  // Los tipos activados en /admin/catalogo/tipos, con su nombre, su frase y
  // su foto: la cuadrícula de la portada pinta esos (es de cliente y no
  // puede leer la base).
  // Los testimonios son reseñas REALES ya aprobadas; si no hay, la sección
  // de testimonios no se dibuja.
  // "Lo más nuevo": los destacados del panel, o los más recientes si no hay
  // ninguno destacado.
  // La imagen hero, si se subió una en /admin/textos; si no, el Hero
  // dibuja su marcador de posición de siempre.
  const [storeTypes, testimonials, featured, settings] = await Promise.all([
    getStoreTypes(locale),
    getHomeTestimonials(locale),
    getFeaturedProducts(4),
    getSiteSettings(),
  ]);
  const heroImageUrl = settings.raw("home.hero.image") || null;

  return (
    <>
      <Hero heroImageUrl={heroImageUrl} />
      <CategoriesGrid types={storeTypes} />
      <FeaturedProducts products={featured} />
      <BrandStory />
      <Testimonials testimonials={testimonials} />
      <ReservationCTA />
    </>
  );
}