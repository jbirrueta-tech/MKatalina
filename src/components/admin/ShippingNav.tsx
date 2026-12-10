/**
 * ============================================================================
 * SHIPPING NAV — MKATALINA · Fase 13 · Etapa 10
 * ============================================================================
 *
 * Sub-pestañas de /admin/envios (mismo estilo que CatalogNav):
 *   Envíos .............. la lista de lo que hay que enviar y su seguimiento.
 *   Métodos y tarifas ... lo que elige y paga el cliente en el checkout.
 *   Zonas ............... grupos de países con el mismo precio + aviso de
 *                         impuestos de importación.
 *   Paqueterías ......... Estafeta, DHL… y su enlace de rastreo.
 * La ficha de un envío (/admin/envios/MKTL-…) marca "Envíos".
 * ============================================================================
 */

"use client";

import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/admin/envios", label: "Envíos" },
  { href: "/admin/envios/metodos", label: "Métodos y tarifas" },
  { href: "/admin/envios/zonas", label: "Zonas" },
  { href: "/admin/envios/paqueterias", label: "Paqueterías" },
] as const;

const CONFIG_PATHS: string[] = TABS.slice(1).map((tab) => tab.href);

export function ShippingNav() {
  const pathname = usePathname();

  return (
    <nav className="flex flex-wrap gap-2" aria-label="Secciones de envíos">
      {TABS.map((tab) => {
        const isActive =
          tab.href === "/admin/envios"
            ? !CONFIG_PATHS.some((p) => pathname.startsWith(p))
            : pathname.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "h-9 inline-flex items-center rounded-full border px-4 text-sm transition-colors",
              isActive
                ? "border-accent bg-accent-subtle text-foreground font-medium"
                : "border-border text-muted-foreground hover:text-foreground hover:border-border-strong",
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
