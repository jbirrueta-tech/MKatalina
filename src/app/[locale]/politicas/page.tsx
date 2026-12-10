/**
 * ============================================================================
 * PAGE: /[locale]/politicas — KATALINA (Fase 12: bilingüe)
 * ============================================================================
 *
 * Página de políticas (envíos, devoluciones, garantías).
 *
 * Cambios respecto a la versión anterior:
 *   - Server Component async (para usar getLocale + generateMetadata async)
 *   - generateMetadata es ahora async y resuelve title/description con
 *     getLocalized según el locale activo
 *   - Pasa los datos al LegalPageLayout con LocalizedString intactos
 *     (el layout los resuelve internamente con useLocale)
 *
 * Sobre el contenido legal:
 *   En el Turno 3A reestructuramos static-content.ts para soportar
 *   bilingüe, pero el contenido en inglés aún es placeholder con texto
 *   en español. Esto se traduce profesionalmente en el Turno 3C después
 *   de revisión por abogado.
 *
 *   Mientras tanto, /en/politicas mostrará el contenido en español como
 *   fallback. Eso es intencional y mejor que romper la página.
 * ============================================================================
 */

import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { LegalPageLayout } from "@/components/static/LegalPageLayout";
import { policiesContent } from "@/data/static-content";
import { getLocalized } from "@/lib/i18n-helpers";
import { routing, type Locale } from "@/i18n/routing";
import { getLegalSections } from "@/lib/site-sections";
import { localizedAlternates } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const locale = (await getLocale()) as Locale;

  return {
    title: getLocalized(policiesContent.hero.title, locale),
    description: getLocalized(policiesContent.hero.subtitle, locale),
    // Su propia dirección canónica y sus versiones por idioma (antes
    // heredaba las de la portada; ver localizedAlternates).
    alternates: localizedAlternates(
      locale,
      "/politicas",
      routing.locales,
      routing.defaultLocale,
    ),
  };
}

export default async function PoliciesPage() {
  /*
   * Las secciones salen de la base (/admin/contenido). Mientras esa lista
   * esté vacía se devuelve la del código, así que el documento se publica
   * igual que antes; en cuanto tiene una sección, manda la base completa.
   */
  const sections = await getLegalSections("policies");

  return (
    <LegalPageLayout
      hero={policiesContent.hero}
      lastUpdated={policiesContent.lastUpdated}
      sections={sections}
    />
  );
}