/**
 * ============================================================================
 * PAGE: /[locale]/admin/contenido/[bloque] — MKATALINA · Editar un documento
 * ============================================================================
 *
 * Las secciones de Políticas, Privacidad o Términos.
 *
 *   1. [bloque] es la lista: policies, privacy o terms. Si no existe, 404.
 *   2. Se leen sus secciones de la base (pueden ser cero: entonces el sitio
 *      sigue publicando la versión del código).
 *   3. SectionsManager permite agregar, editar, reordenar y quitar.
 *
 * force-dynamic: siempre lee lo último de la base.
 * Solo español, como el resto del panel.
 * ============================================================================
 */

import { notFound } from "next/navigation";
import { getAdminSections } from "@/actions/admin-site-sections";
import { SectionsManager } from "@/components/admin/SectionsManager";
import { getSectionBlockDef } from "@/lib/site-sections";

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
      fallbackCount={def.fallback.length}
      initialSections={initialSections}
    />
  );
}
