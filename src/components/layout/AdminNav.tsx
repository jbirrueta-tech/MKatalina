/**
 * ============================================================================
 * ADMIN NAV — MKATALINA · Fase 13 · Navegación del panel de administración
 * ============================================================================
 *
 * Pestañas del panel (Pedidos / Apartados / Productos / Catálogo) con resaltado de la
 * activa. Es un componente cliente porque usa usePathname para saber en qué
 * sección estamos. Lo muestra src/app/[locale]/admin/layout.tsx.
 *
 * usePathname (de @/i18n/navigation) devuelve la ruta SIN el prefijo de idioma,
 * así que comparamos contra "/admin", "/admin/apartados", etc.
 *
 * Cómo se decide la pestaña activa:
 *   - "Pedidos" (/admin) solo cuando la ruta es EXACTAMENTE /admin; si no,
 *     estaría activa en todas las secciones (todas empiezan con /admin).
 *   - Las demás también se activan en sus subpáginas, por ejemplo
 *     /admin/productos/nuevo sigue marcando "Productos" (Etapa 4B).
 *
 * Etapa 4A: se añadió la pestaña "Productos".
 * Etapa 10: se añadió "Envíos" (seguimiento de cada envío y configuración de
 * tarifas, zonas y paqueterías; /admin/envios/…). Sub-pestañas en ShippingNav.
 * Etapa 9A: se añadió "Catálogo" (tipos, colecciones, colores y materiales;
 * /admin/catalogo/…). Sus sub-pestañas viven en CatalogNav.tsx.
 * ============================================================================
 */

"use client";

import { useLocale } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

const COPY = {
  es: {
    orders: "Pedidos",
    reservations: "Apartados",
    shipping: "Envíos",
    products: "Productos",
    catalog: "Catálogo",
    reviews: "Reseñas",
    identity: "Identidad",
    texts: "Textos",
    documents: "Contenido",
  },
  en: {
    orders: "Orders",
    reservations: "Reservations",
    shipping: "Shipping",
    products: "Products",
    catalog: "Catalog",
    reviews: "Reviews",
    identity: "Identity",
    texts: "Texts",
    documents: "Documents",
  },
} as const;

export function AdminNav() {
  const locale = useLocale();
  const t = locale === "en" ? COPY.en : COPY.es;
  const pathname = usePathname();

  const tabs = [
    { href: "/admin", label: t.orders, exact: true },
    { href: "/admin/apartados", label: t.reservations, exact: false },
    { href: "/admin/envios", label: t.shipping, exact: false },
    { href: "/admin/productos", label: t.products, exact: false },
    { href: "/admin/catalogo", label: t.catalog, exact: false },
    { href: "/admin/resenas", label: t.reviews, exact: false },
    { href: "/admin/identidad", label: t.identity, exact: false },
    { href: "/admin/textos", label: t.texts, exact: false },
    { href: "/admin/contenido", label: t.documents, exact: false },
  ];

  return (
    <nav className="flex gap-4 border-b border-border overflow-x-auto">
      {tabs.map((tab) => {
        const isActive = tab.exact
          ? pathname === tab.href
          : pathname === tab.href || pathname.startsWith(`${tab.href}/`);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={cn(
              "px-1 pb-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap",
              isActive
                ? "border-accent text-accent"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}