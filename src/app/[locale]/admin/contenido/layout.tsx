/**
 * Layout de /admin/contenido: encabezado y las pestañas de los documentos.
 *
 * Mismo patrón que /admin/catalogo: el layout pone el título y la navegación,
 * y cada página se encarga de su lista.
 */

import { ContentNav } from "@/components/admin/ContentNav";

export default function ContentLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl">Documentos</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Las políticas, el aviso de privacidad y los términos, por secciones.
          Los cambios se ven en el sitio al recargar.
        </p>
      </div>
      <ContentNav />
      {children}
    </div>
  );
}
