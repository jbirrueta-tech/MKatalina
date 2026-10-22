/**
 * ============================================================================
 * PAGE: /[locale]/admin/productos/nuevo — MKATALINA · Fase 13 · Etapas 4B y 9A
 * ============================================================================
 *
 * Página para CREAR un producto. Muestra el formulario vacío (ProductForm en
 * modo "create"); todo el trabajo lo hace el formulario.
 *
 * Etapa 9A: antes de mostrarlo lee las opciones de tipo, colección, colores
 * y materiales (getProductTaxonomyOptions). force-dynamic: siempre las más
 * recientes (un tipo recién creado en Catálogo aparece al recargar).
 *
 * Seguridad: el layout de /admin exige ser administrador, y createProduct
 * (src/actions/admin-products.ts) lo vuelve a comprobar al guardar.
 *
 * Nota de rutas: la carpeta "nuevo" tiene prioridad sobre la carpeta "[id]"
 * de al lado, así que /admin/productos/nuevo nunca se confunde con un id.
 * ============================================================================
 */

import { getProductTaxonomyOptions } from "@/actions/admin-taxonomies";
import { ProductForm } from "@/components/admin/ProductForm";

export const dynamic = "force-dynamic";

export default async function NewProductPage() {
  const options = await getProductTaxonomyOptions();
  return <ProductForm mode="create" options={options} />;
}