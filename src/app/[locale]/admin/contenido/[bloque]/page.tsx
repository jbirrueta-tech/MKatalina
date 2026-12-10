/**
 * ============================================================================
 * PAGE: /[locale]/admin/contenido/[bloque] — MKATALINA · Editar una lista
 * ============================================================================
 *
 * Cualquiera de las listas de contenido: los documentos legales, las
 * preguntas frecuentes y las listas de Quiénes somos.
 *
 *   1. [bloque] es la lista (policies, privacy, terms, faq, values, team).
 *      Si no existe, 404.
 *   2. Se leen sus filas de la base (pueden ser cero: entonces el sitio sigue
 *      publicando la versión del código).
 *   3. SectionsManager permite agregar, editar, reordenar y quitar. Qué
 *      campos muestra lo dice la definición del bloque, no la página.
 *
 * force-dynamic: siempre lee lo último de la base.
 * Solo español, como el resto del panel.
 * ============================================================================
 */

import { notFound } from "next/navigation";
import { getAdminSections } from "@/actions/admin-site-sections";
import { SectionsManager } from "@/components/admin/SectionsManager";
import { getSectionBlockDef, VALUE_ICONS } from "@/lib/site-sections";

export const dynamic = "force-dynamic";

export default async function ContentBlockPage({
  params,
}: {
  params: Promise<{ bloque: string }>;
}) {
  const { bloque } = await params;

  const def = getSectionBlockDef(bloque);
  if (!def) notFound();

  const initialSections = await getAdminSections(def.block);

  return (
    <SectionsManager
      block={def.block}
      label={def.label}
      where={def.where}
      kind={def.kind}
      rowLabel={def.rowLabel}
      rowLabelPlural={def.rowLabelPlural}
      titleLabel={def.titleLabel}
      titleBilingual={def.titleBilingual}
      bodyLabel={def.bodyLabel}
      subtitleLabel={def.subtitleLabel}
      iconOptions={def.hasIcon ? VALUE_ICONS : undefined}
      fallbackCount={def.fallbackCount}
      initialSections={initialSections}
    />
  );
}
