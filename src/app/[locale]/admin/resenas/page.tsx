/**
 * ============================================================================
 * PAGE: /[locale]/admin/resenas — MKATALINA · Aprobar reseñas
 * ============================================================================
 *
 * La cola de reseñas que escriben las clientas. Una reseña nace PENDIENTE y
 * no se ve en la tienda hasta que se apruebe aquí.
 *
 *   1. Lee todas las reseñas con getAdminReviews (pendientes primero).
 *   2. Se las pasa a AdminReviewsTable (componente de navegador), que
 *      permite publicar, retirar y borrar sin recargar la página.
 *
 * Quién puede escribirlas ya está resuelto antes de llegar aquí: solo
 * clientas que compraron la pieza y ya la recibieron
 * (src/lib/reviews-db.ts). Así que todo lo que aparece en esta cola viene de
 * una compra real; lo que se decide aquí es si el TEXTO se publica.
 *
 * force-dynamic: siempre lee la versión más reciente de la base.
 * Solo español, como el resto del panel.
 * ============================================================================
 */

import { getAdminReviews } from "@/actions/admin-reviews";
import { AdminReviewsTable } from "@/components/admin/AdminReviewsTable";

export const dynamic = "force-dynamic";

export default async function AdminReviewsPage() {
  const reviews = await getAdminReviews();
  return <AdminReviewsTable initialReviews={reviews} />;
}
