/**
 * ============================================================================
 *  MKatalina · Acciones de servidor: RESEÑAS (panel admin)
 * ============================================================================
 *
 *  Lo que el panel puede hacer con las reseñas que escriben las clientas:
 *
 *    getAdminReviews     → la lista, con la pieza reseñada y quién la
 *                          escribió. Primero las PENDIENTES (las que esperan
 *                          una decisión), luego las publicadas.
 *    setReviewApproved   → publica una reseña o la retira de la tienda.
 *                          Retirar NO borra: vuelve a pendiente y se puede
 *                          publicar después.
 *    deleteReviewItem    → la borra de verdad (spam, insultos, datos
 *                          personales). Es irreversible; la clienta podría
 *                          escribir otra.
 *
 *  Cada acción comprueba que quien llama sea administrador: una Server
 *  Action es un punto de entrada público y se protege por sí misma.
 *
 *  Las reseñas solo las pueden escribir clientas que compraron y ya
 *  recibieron la pieza (ver src/lib/reviews-db.ts), así que aquí no hay que
 *  verificar nada de eso: todo lo que llega es de una compra real.
 * ============================================================================
 */

"use server";

import { prisma } from "@/lib/prisma";
import { isCurrentUserAdmin } from "@/lib/auth";

const NOT_ADMIN = "Tu cuenta no tiene permiso de administrador.";

/** Una reseña como la ve el panel. */
export interface AdminReview {
  id: string;
  productSlug: string;
  /** Nombre del producto en español (el panel es solo en español). */
  productName: string;
  /** Quién la escribió: nombre y correo, para poder contactarla si hace falta. */
  authorName: string;
  authorEmail: string;
  rating: number;
  title: string;
  body: string;
  isApproved: boolean;
  createdAt: string;
}

/* ─────────────────────────────── Lectura ─────────────────────────────── */

/**
 * Todas las reseñas, pendientes primero y dentro de cada grupo las más
 * nuevas arriba: el panel se abre justo en lo que hay que revisar.
 */
export async function getAdminReviews(): Promise<AdminReview[]> {
  if (!(await isCurrentUserAdmin())) return [];

  const rows = await prisma.review.findMany({
    // isApproved asc → false (pendientes) antes que true (publicadas).
    orderBy: [{ isApproved: "asc" }, { createdAt: "desc" }],
    include: { profile: { select: { firstName: true, lastName: true, email: true } } },
  });
  if (rows.length === 0) return [];

  // Los nombres de los productos, en una sola consulta.
  const productos = await prisma.product.findMany({
    where: { slug: { in: [...new Set(rows.map((r) => r.productSlug))] } },
    select: { slug: true, nameEs: true },
  });
  const nombrePorSlug = new Map(productos.map((p) => [p.slug, p.nameEs]));

  return rows.map((row) => ({
    id: row.id,
    productSlug: row.productSlug,
    // Si el producto se borró, al menos queda su slug para ubicarla.
    productName: nombrePorSlug.get(row.productSlug) ?? row.productSlug,
    authorName:
      [row.profile?.firstName, row.profile?.lastName].filter(Boolean).join(" ").trim() ||
      "Cliente",
    authorEmail: row.profile?.email ?? "",
    rating: row.rating,
    title: row.title ?? "",
    body: row.body,
    isApproved: row.isApproved,
    createdAt: row.createdAt.toISOString(),
  }));
}

/* ─────────────────────── Publicar / retirar ─────────────────────── */

export type SetReviewApprovedResult =
  | { ok: true; review: AdminReview }
  | { ok: false; error: string };

/**
 * Publica una reseña en la ficha del producto (isApproved = true) o la
 * retira (false). Retirar deja la reseña guardada y pendiente, no la borra.
 */
export async function setReviewApproved(
  id: string,
  isApproved: boolean,
): Promise<SetReviewApprovedResult> {
  if (!(await isCurrentUserAdmin())) return { ok: false, error: NOT_ADMIN };

  try {
    await prisma.review.update({
      where: { id },
      data: {
        isApproved,
        // Se guarda CUÁNDO se publicó; al retirarla se limpia.
        approvedAt: isApproved ? new Date() : null,
      },
    });
  } catch (error) {
    console.error("setReviewApproved:", error);
    return { ok: false, error: "No se pudo cambiar el estado. Inténtalo de nuevo." };
  }

  const actualizadas = await getAdminReviews();
  const review = actualizadas.find((r) => r.id === id);
  if (!review) return { ok: false, error: "Esta reseña ya no existe." };
  return { ok: true, review };
}

/* ─────────────────────────────── Borrar ─────────────────────────────── */

export type DeleteReviewResult = { ok: true } | { ok: false; error: string };

/**
 * Borra una reseña para siempre. Se usa para spam, insultos o datos
 * personales; para "no quiero que se vea" basta con retirarla.
 */
export async function deleteReviewItem(id: string): Promise<DeleteReviewResult> {
  if (!(await isCurrentUserAdmin())) return { ok: false, error: NOT_ADMIN };

  try {
    await prisma.review.delete({ where: { id } });
  } catch (error) {
    console.error("deleteReviewItem:", error);
    return { ok: false, error: "No se pudo borrar. Inténtalo de nuevo." };
  }
  return { ok: true };
}
