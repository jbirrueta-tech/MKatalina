/**
 * Layout de /admin/contenido: encabezado y las pestañas de cada lista.
 *
 * Mismo patrón que /admin/catalogo: el layout pone el título y la navegación,
 * y cada página se encarga de su lista.
 */

import { ContentNav } from "@/components/admin/ContentNav";
import { SECTION_BLOCK_DEFS } from "@/lib/site-sections";

export default function ContentLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl">Contenido</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Los documentos legales, las preguntas frecuentes y las listas de
          Quiénes somos. Los cambios se ven en el sitio al recargar.
        </p>
      </div>
      <ContentNav
        bloques={SECTION_BLOCK_DEFS.map((def) => ({
          block: def.block,
          label: def.navLabel,
        }))}
      />
      {children}
    </div>
  );
}
