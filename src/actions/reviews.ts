/**
 * ============================================================================
 *  MKatalina · Acción de servidor: ESCRIBIR UNA RESEÑA
 * ============================================================================
 *
 *  Una sola acción, submitReview, con todas las comprobaciones del lado del
 *  servidor. Una Server Action es un punto de entrada PÚBLICO: cualquiera
 *  puede llamarla con los datos que quiera, así que aquí no se confía en nada
 *  de lo que diga el navegador.
 *
 *  Antes de guardar se revisa, en este orden:
 *    1. que haya sesión;
 *    2. que el producto exista y esté visible en la tienda;
 *    3. que esta persona COMPRÓ esa pieza y YA LA RECIBIÓ
 *       (getReviewPermission en src/lib/reviews-db.ts);
 *    4. que no haya reseñado ya ese producto (una por persona y producto);
 *    5. que la calificación y el texto cumplan las reglas.
 *
 *  La reseña se guarda SIN aprobar: aparece en la ficha cuando un admin la
 *  apruebe en /admin/resenas. Eso se le dice a la clienta al enviarla, para
 *  que no crea que se perdió.
 * ============================================================================
 */

"use server";

import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getOptionalUser } from "@/lib/auth";
import { VISIBLE_PRODUCT_WHERE } from "@/lib/product-visibility";
import { getReviewPermission } from "@/lib/reviews-db";

/**
 * Reglas del contenido. Los mismos límites que muestra el formulario, pero
 * aquí son los que de verdad mandan.
 */
const reviewSchema = z.object({
  rating: z
    .number()
    .int("La calificación debe ser un número entero")
    .min(1, "Elige de 1 a 5 estrellas")
    .max(5, "Elige de 1 a 5 estrellas"),
  title: z.string().trim().max(80, "El título no puede pasar de 80 caracteres"),
  comment: z
    .string()
    .trim()
    .min(20, "Cuéntanos un poco más: mínimo 20 caracteres")
    .max(1000, "El comentario no puede pasar de 1000 caracteres"),
});

export type SubmitReviewResult =
  | { ok: true }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

export async function submitReview(
  productSlug: string,
  input: unknown,
): Promise<SubmitReviewResult> {
  const user = await getOptionalUser();
  if (!user) {
    return { ok: false, error: "Inicia sesión para escribir una reseña." };
  }

  // El producto debe existir y estar a la vista: no se reseña algo retirado
  // ni un slug inventado.
  const producto = await prisma.product.findFirst({
    where: { slug: productSlug, ...VISIBLE_PRODUCT_WHERE },
    select: { slug: true },
  });
  if (!producto) {
    return { ok: false, error: "Este producto ya no está disponible." };
  }

  // El permiso se vuelve a calcular en el servidor, aunque la interfaz ya lo
  // haya consultado para decidir si mostrar el formulario.
  const permiso = await getReviewPermission(productSlug);
  switch (permiso.state) {
    case "guest":
      return { ok: false, error: "Inicia sesión para escribir una reseña." };
    case "noPurchase":
      return {
        ok: false,
        error:
          "Solo quienes compraron esta pieza y ya la recibieron pueden reseñarla.",
      };
    case "pending":
      return {
        ok: false,
        error: "Ya enviaste una reseña de esta pieza y está en revisión.",
      };
    case "published":
      return { ok: false, error: "Ya tienes una reseña publicada de esta pieza." };
    case "canReview":
      break;
  }

  const parsed = reviewSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.length > 0 ? String(issue.path[0]) : "_form";
      if (!fieldErrors[key]) fieldErrors[key] = issue.message;
    }
    return { ok: false, error: "Revisa los datos de la reseña.", fieldErrors };
  }
  const data = parsed.data;

  try {
    await prisma.review.create({
      data: {
        profileId: user.id,
        productSlug,
        rating: data.rating,
        title: data.title || null,
        body: data.comment,
        // Nace pendiente: la publica un admin desde el panel.
        isApproved: false,
      },
    });
  } catch (error) {
    // El índice único (profileId, productSlug) puede saltar si la persona
    // envió dos veces casi al mismo tiempo; se trata como "ya la enviaste".
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") {
      return {
        ok: false,
        error: "Ya enviaste una reseña de esta pieza y está en revisión.",
      };
    }
    console.error("submitReview:", error);
    return { ok: false, error: "No se pudo enviar la reseña. Inténtalo de nuevo." };
  }

  return { ok: true };
}
