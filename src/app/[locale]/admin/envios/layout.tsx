/**
 * LAYOUT: /[locale]/admin/envios — MKATALINA · Fase 13 · Etapa 10
 *
 * Título y sub-pestañas de la sección de envíos. El acceso de admin ya lo
 * revisa el layout de /admin (requireAdmin) y cada acción en el servidor.
 * Panel solo en español, como el de productos.
 */

import { ShippingNav } from "@/components/admin/ShippingNav";

export default function ShippingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl">Envíos</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Guías, seguimiento y tarifas. El cliente ve los cambios al instante en su cuenta, en la
          página de rastreo y por correo cuando lo pides.
        </p>
      </div>
      <ShippingNav />
      {children}
    </div>
  );
}
