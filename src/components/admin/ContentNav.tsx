/**
 * Pestañas de /admin/contenido: un documento por pestaña.
 *
 * Mismo patrón que CatalogNav. La lista de documentos llega como prop porque
 * su declaración (src/lib/site-sections.ts) es de servidor: lee la base.
 */

"use client";

import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

/** Los documentos editables, en el orden en que se muestran. */
const BLOQUES: { block: string; label: string }[] = [
  { block: "policies", label: "Políticas" },
  { block: "privacy", label: "Privacidad" },
  { block: "terms", label: "Términos" },
];

export function ContentNav() {
  const pathname = usePathname();

  return (
    <nav className="flex flex-wrap gap-2" aria-label="Documentos del sitio">
      {BLOQUES.map(({ block, label }) => {
        const href = `/admin/contenido/${block}`;
        const isActive = pathname === href;
        return (
          <Link
            key={block}
            href={href}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "h-9 inline-flex items-center rounded-full border px-4 text-sm transition-colors",
              isActive
                ? "border-accent bg-accent-subtle text-foreground font-medium"
                : "border-border text-muted-foreground hover:text-foreground hover:border-border-strong",
            )}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
