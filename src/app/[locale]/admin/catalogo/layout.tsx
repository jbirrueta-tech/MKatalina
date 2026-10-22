/**
 * ============================================================================
 * LAYOUT: /[locale]/admin/catalogo — MKATALINA · Fase 13 · Etapa 9A
 * ============================================================================
 *
 * Envuelve las cuatro listas del catálogo con su título y las sub-pestañas
 * (Tipos · Colecciones · Colores · Materiales, en CatalogNav.tsx).
 *
 * Seguridad: el layout de /admin (el de arriba) ya exige ser administrador;
 * además cada acción de src/actions/admin-taxonomies.ts lo vuelve a revisar.
 * ============================================================================
 */

import { CatalogNav } from "@/components/admin/CatalogNav";

export default function CatalogLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl">Catálogo</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Las listas que se eligen en cada producto. Los cambios se ven en la tienda al instante.
        </p>
      </div>
      <CatalogNav />
      {children}
    </div>
  );
}