/**
 * ============================================================================
 * PAGE: /[locale]/terminos — KATALINA (Fase 12: bilingüe)
 * ============================================================================
 *
 * Página de términos y condiciones. Igual patrón que las otras dos
 * páginas legales — pasa los datos al LegalPageLayout que resuelve
 * el locale internamente.
 *
 * IMPORTANTE: los términos y condiciones tienen implicaciones legales
 * reales. El contenido es un punto de partida razonable basado en
 * prácticas comunes de e-commerce mexicano, pero un abogado debe
 * revisarlo antes de usar el sitio comercialmente.
 *
 * Especialmente importante revisar:
 *   - Limitación de responsabilidad (puede ser inválida si es muy amplia)
 *   - Jurisdicción aplicable (si vendes a otros estados/países)
 *   - Cláusulas sobre garantía (la LFPC tiene mínimos obligatorios)
 *   - Política de devoluciones (también regulada por la LFPC)
 *
 * El contenido en inglés está pendiente de traducción profesional.
 * Por ahora muestra el texto en español como fallback en /en/terminos.
 * ============================================================================
 */

import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { LegalPageLayout } from "@/components/static/LegalPageLayout";
import { termsContent } from "@/data/static-content";
import { getLocalized } from "@/lib/i18n-helpers";
import { routing, type Locale } from "@/i18n/routing";
import { getLegalSections } from "@/lib/site-sections";
import { localizedAlternates } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const locale = (await getLocale()) as Locale;

  return {
    title: getLocalized(termsContent.hero.title, locale),
    description: getLocalized(termsContent.hero.subtitle, locale),
    // Su propia dirección canónica y sus versiones por idioma (antes
    // heredaba las de la portada; ver localizedAlternates).
    alternates: localizedAlternates(
      locale,
      "/terminos",
      routing.locales,
      routing.defaultLocale,
    ),
  };
}

export default async function TermsPage() {
  /*
   * Las secciones salen de la base (/admin/contenido). Mientras esa lista
   * esté vacía se devuelve la del código, así que el documento se publica
   * igual que antes; en cuanto tiene una sección, manda la base completa.
   */
  const sections = await getLegalSections("terms");

  return (
    <LegalPageLayout
      hero={termsContent.hero}
      lastUpdated={termsContent.lastUpdated}
      sections={sections}
    />
  );
}