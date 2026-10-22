/**
 * ============================================================================
 * CATALOG NAV — MKATALINA · Fase 13 · Etapa 9A
 * ============================================================================
 *
 * Sub-pestañas de /admin/catalogo: Tipos · Colecciones · Colores · Materiales.
 * Resalta la activa comparando la dirección actual (usePathname de
 * @/i18n/navigation, que la devuelve SIN el idioma: "/admin/catalogo/tipos").
 *
 * Los nombres salen de TAXONOMY_CONFIG (src/lib/taxonomy-schema.ts), así una
 * lista nueva solo se agrega en un lugar. Solo español: es el panel interno.
 * ============================================================================
 */

"use client";

import { Link, usePathname } from "@/i18n/navigation";
import { TAXONOMY_CONFIG, TAXONOMY_KINDS } from "@/lib/taxonomy-schema";
import { cn } from "@/lib/utils";

export function CatalogNav() {
  const pathname = usePathname();

  return (
    <nav className="flex flex-wrap gap-2" aria-label="Listas del catálogo">
      {TAXONOMY_KINDS.map((kind) => {
        const href = `/admin/catalogo/${kind}`;
        const isActive = pathname === href;
        return (
          <Link
            key={kind}
            href={href}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "h-9 inline-flex items-center rounded-full border px-4 text-sm transition-colors",
              isActive
                ? "border-accent bg-accent-subtle text-foreground font-medium"
                : "border-border text-muted-foreground hover:text-foreground hover:border-border-strong",
            )}
          >
            {TAXONOMY_CONFIG[kind].plural}
          </Link>
        );
      })}
    </nav>
  );
}