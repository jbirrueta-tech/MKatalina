/**
 * ============================================================================
 * PAGE: /[locale]/admin/catalogo/[kind] — MKATALINA · Fase 13 · Etapa 9A
 * ============================================================================
 *
 * Una de las cuatro listas del catálogo. [kind] es la parte final de la
 * dirección: "tipos", "colecciones", "colores" o "materiales"
 * (TAXONOMY_KINDS en src/lib/taxonomy-schema.ts). Cualquier otra → 404.
 *
 *   1. Lee la lista de la base con getTaxonomyItems (incluye cuántos
 *      productos usa cada elemento, para la regla de borrado).
 *   2. Se la pasa a TaxonomyManager (componente de navegador), que muestra
 *      la tabla y el formulario para crear, editar, ordenar y borrar.
 *
 * force-dynamic: siempre lee la versión más reciente de la base.
 * En Next.js 16 `params` es una promesa, por eso se usa con await.
 * ============================================================================
 */

import { notFound } from "next/navigation";
import { getTaxonomyItems } from "@/actions/admin-taxonomies";
import { TaxonomyManager } from "@/components/admin/TaxonomyManager";
import { isTaxonomyKind } from "@/lib/taxonomy-schema";

export const dynamic = "force-dynamic";

export default async function CatalogKindPage({
  params,
}: {
  params: Promise<{ locale: string; kind: string }>;
}) {
  const { kind } = await params;
  if (!isTaxonomyKind(kind)) notFound();

  const items = await getTaxonomyItems(kind);
  // key: al cambiar de pestaña, el administrador empieza "limpio" (sin un
  // formulario abierto de la pestaña anterior).
  return <TaxonomyManager key={kind} kind={kind} initialItems={items} />;
}