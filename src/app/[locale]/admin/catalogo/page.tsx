/**
 * ============================================================================
 * PAGE: /[locale]/admin/catalogo — MKATALINA · Fase 13 · Etapa 9A
 * ============================================================================
 *
 * "Catálogo" no tiene contenido propio: son cuatro listas (tipos,
 * colecciones, colores y materiales), cada una en su dirección
 * (/admin/catalogo/tipos, …). Esta página solo redirige a la primera.
 *
 * redirect de @/i18n/navigation conserva el idioma de la dirección
 * (/es/admin/catalogo → /es/admin/catalogo/tipos).
 * ============================================================================
 */

import { redirect } from "@/i18n/navigation";

export default async function CatalogIndexPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  redirect({ href: "/admin/catalogo/tipos", locale });
}