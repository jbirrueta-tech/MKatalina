/**
 * ============================================================================
 * PAGE: /[locale]/faq — KATALINA (Fase 12 Turno 3A)
 * ============================================================================
 *
 * Página de Preguntas Frecuentes con contenido bilingüe.
 *
 * Estrategia:
 *   - Server Component
 *   - Pasa las categorías SIN resolver (con LocalizedString intacto) al
 *     FaqAccordion → el accordion las resuelve internamente con useLocale
 *   - Los textos del UI (placeholder, "No encontramos", CTA) los
 *     resolvemos aquí y los pasamos como prop `uiText`
 *
 * Por qué el FaqAccordion mantiene el formato bilingüe en lugar de
 * recibirlo ya resuelto:
 *   - El accordion necesita buscar en el texto del idioma activo
 *   - Si le pasáramos strings ya resueltos, perdería la capacidad de
 *     actualizar la búsqueda cuando cambia el locale dinámicamente
 *
 * De dónde sale el contenido:
 *   Las categorías y sus preguntas se editan en /admin/contenido/faq. Los
 *   textos del hero y del llamado a la acción, en /admin/textos.
 *
 * Sobre el structured data:
 *   El FAQPage JSON-LD usa las preguntas en el locale activo. Cada
 *   versión (es/en) tiene su propio FAQ schema, lo cual es lo correcto
 *   para SEO bilingüe.
 * ============================================================================
 */

import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { Container } from "@/components/layout/Container";
import { PageHero } from "@/components/static/PageHero";
import { FaqAccordion } from "@/components/static/FaqAccordion";
import { JsonLd } from "@/components/seo/JsonLd";
import { faqPageSchema } from "@/lib/jsonld";
import { getFaqCategories } from "@/lib/site-sections";
import { getSiteSettings } from "@/lib/site-settings";
import { routing, type Locale } from "@/i18n/routing";
import { localizedAlternates } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const locale = (await getLocale()) as Locale;

  // Título y descripción desde /admin/textos, con respaldo al texto actual.
  const settings = await getSiteSettings();

  return {
    title: settings.get("faq.hero.title", locale),
    description: settings.get("faq.hero.subtitle", locale),
    // Su propia dirección canónica y sus versiones por idioma (antes
    // heredaba las de la portada; ver localizedAlternates).
    alternates: localizedAlternates(
      locale,
      "/faq",
      routing.locales,
      routing.defaultLocale,
    ),
  };
}

export default async function FaqPage() {
  const locale = (await getLocale()) as Locale;

  /**
   * Resolver textos del Hero y UI.
   * El array de categorías se mantiene con LocalizedString para que
   * el accordion lo procese internamente según el locale activo.
   */
  /*
    Los textos de esta página salen de /admin/textos; lo que esté vacío cae
    al texto que este archivo mostraba antes.
  */
  const settings = await getSiteSettings();

  const hero = {
    eyebrow: settings.get("faq.hero.eyebrow", locale),
    title: settings.get("faq.hero.title", locale),
    subtitle: settings.get("faq.hero.subtitle", locale),
  };

  /**
   * uiText: todos los strings de UI que necesita el FaqAccordion.
   * Los resolvemos aquí porque el accordion no debería tener lógica
   * de "qué decir al usuario", solo de "cómo mostrar".
   */
  const uiText = {
    searchPlaceholder: settings.get("faq.searchPlaceholder", locale),
    noResultsTitle: settings.get("faq.noResults.title", locale),
    noResultsDescription: settings.get("faq.noResults.description", locale),
    searchingFor: settings.get("faq.searchingFor", locale),
    ctaTitle: settings.get("faq.cta.title", locale),
    ctaDescription: settings.get("faq.cta.description", locale),
    ctaButton: settings.get("faq.cta.button", locale),
    contactHref: "/contacto",
  };

  /**
   * Generar JSON-LD para FAQPage en el idioma actual.
   *
   * faqPageSchema convierte las categorías (con LocalizedString) en
   * un objeto JSON con las preguntas/respuestas del idioma activo.
   */
  /*
    Las categorías salen de la base; si todavía no hay ninguna, la función
    devuelve las del código (respaldo por lista completa). La misma lista
    alimenta el acordeón y el JSON-LD, para que lo que ve Google sea
    exactamente lo que ve la persona.
  */
  const categories = await getFaqCategories();
  const faqJsonLd = faqPageSchema(categories, locale);

  return (
    <>
      {/* Structured data para rich snippets de Google */}
      <JsonLd data={faqJsonLd} />

      <PageHero
        eyebrow={hero.eyebrow}
        title={hero.title}
        subtitle={hero.subtitle}
      />

      <section className="py-12 lg:py-16">
        <Container>
          <FaqAccordion categories={categories} uiText={uiText} />
        </Container>
      </section>
    </>
  );
}