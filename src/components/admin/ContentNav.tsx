/**
 * Pestañas de /admin/contenido: una lista de contenido por pestaña.
 *
 * Mismo patrón que CatalogNav. La lista llega como prop porque su declaración
 * (src/lib/site-sections.ts) es de servidor: lee la base y el texto del
 * código. Así las pestañas salen de las mismas definiciones que el editor, y
 * no hay una segunda lista que se pueda quedar atrás.
 */

"use client";

import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

/** Una pestaña: la lista y su nombre corto. */
export interface ContentTab {
  block: string;
  label: string;
}

export function ContentNav({ bloques }: { bloques: ContentTab[] }) {
  const pathname = usePathname();

  return (
    <nav className="flex flex-wrap gap-2" aria-label="Contenido del sitio">
      {bloques.map(({ block, label }) => {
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
