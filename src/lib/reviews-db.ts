/**
 * ============================================================================
 *  MKatalina · Capa de datos de RESEÑAS (base de datos)
 * ============================================================================
 *
 *  QUÉ CAMBIA RESPECTO A ANTES
 *  ---------------------------
 *  Hasta ahora la ficha de producto mostraba 16 reseñas de MUESTRA escritas
 *  en el código (src/data/reviews.ts, ya eliminado): nombres y textos
 *  inventados que se publicaban como si fueran opiniones de clientas reales.
 *  Desde aquí las reseñas salen de la tabla `reviews`, y solo las que un
 *  admin aprobó.
 *
 *  QUIÉN PUEDE ESCRIBIR UNA RESEÑA
 *  -------------------------------
 *  Solo quien compró esa pieza Y YA LA RECIBIÓ:
 *
 *    - PEDIDO en estado ENTREGADO que incluya ese producto. Cuenta tanto si
 *      el pedido está ligado a su cuenta como si lo hizo COMO INVITADO con
 *      el mismo correo con el que después se registró (Order.email).
 *    - APARTADO liquidado (COMPLETADO) de ese producto: si lo recogió en
 *      tienda (pickup) ya lo tiene; si pidió envío, debe estar marcado como
 *      enviado (shipments.shippedAt). Se conserva la regla de la Etapa 6B
 *      ("ya salió") aunque desde la Etapa 10 el envío también registra
 *      "Entregado".
 *
 *  No basta con haber pagado: la regla es haberlo recibido. Así la reseña
 *  habla de la pieza en la mano.
 *
 *  Como solo pueden reseñar compradores, TODA reseña guardada es una compra
 *  verificada; por eso `verified` siempre va en true hacia la interfaz.
 *
 *  SOLO SERVIDOR (`server-only`): usa Prisma.
 *  cache() de React: una consulta por petición aunque la pidan varias partes
 *  de la misma página (las estrellas de arriba y la lista de abajo).
 * ============================================================================
 */

import "server-only";
import { cache } from "react";
import { prisma } from "@/lib/prisma";
import { getOptionalUser } from "@/lib/auth";
import type { Review, ReviewStats } from "@/types/review";

/* ─────────────────────────────── Lectura ─────────────────────────────── */

/** Fila de reviews + datos del perfil que necesitamos para mostrarla. */
interface ReviewRow {
  id: string;
  productSlug: string;
  profileId: string;
  rating: number;
  title: string | null;
  body: string;
  createdAt: Date;
  profile: { firstName: string | null } | null;
}

/**
 * Fila → Review (lo que ya esperaban ReviewsList y ReviewSummary).
 *
 * `userName`: solo el nombre de pila, nunca el apellido completo ni el
 * correo. Si el perfil no tiene nombre, se muestra "Cliente".
 * `helpful`: hoy no se guarda ("esto me sirvió" no está implementado); va en
 * 0 para no inventar un número.
 */
function toReview(row: ReviewRow): Review {
  return {
    id: row.id,
    productSlug: row.productSlug,
    userId: row.profileId,
    userName: row.profile?.firstName?.trim() || "Cliente",
    rating: Math.min(5, Math.max(1, row.rating)) as Review["rating"],
    title: row.title ?? "",
    comment: row.body,
    createdAt: row.createdAt.toISOString(),
    verified: true, // solo compradores pueden reseñar (ver la cabecera)
    helpful: 0,
  };
}

/** Promedio y reparto por estrellas de una lista ya leída. */
export function calculateStats(reviews: Review[]): ReviewStats {
  const distribution: ReviewStats["distribution"] = {
    "1": 0,
    "2": 0,
    "3": 0,
    "4": 0,
    "5": 0,
  };
  for (const review of reviews) {
    distribution[String(review.rating) as keyof typeof distribution] += 1;
  }
  const total = reviews.length;
  const sum = reviews.reduce((acc, r) => acc + r.rating, 0);
  return {
    // Un decimal, como se muestra en la ficha (ej. 4.7).
    averageRating: total > 0 ? Math.round((sum / total) * 10) / 10 : 0,
    totalReviews: total,
    distribution,
  };
}

/** Las reseñas APROBADAS de un producto, de la más nueva a la más vieja. */
export const getApprovedReviews = cache(async (productSlug: string): Promise<Review[]> => {
  const rows = await prisma.review.findMany({
    where: { productSlug, isApproved: true },
    orderBy: { createdAt: "desc" },
    include: { profile: { select: { firstName: true } } },
  });
  return rows.map(toReview);
});

/** Promedio y conteo de un producto, calculados solo con lo publicado. */
export const getReviewStats = cache(async (productSlug: string): Promise<ReviewStats> => {
  return calculateStats(await getApprovedReviews(productSlug));
});

/* ─────────────────── ¿Esta persona puede reseñar este producto? ─────────────────── */

/**
 * Estado del permiso, tal como lo necesita la interfaz:
 *
 *   guest      → no hay sesión. Se le invita a entrar o registrarse.
 *   noPurchase → tiene sesión, pero no compró esta pieza (o aún no la
 *                recibió). Se le explica por qué no puede escribir.
 *   canReview  → puede escribir.
 *   pending    → ya escribió una y está esperando aprobación.
 *   published  → ya escribió una y está publicada.
 */
export type ReviewPermission =
  | { state: "guest" }
  | { state: "noPurchase" }
  | { state: "canReview" }
  | { state: "pending" }
  | { state: "published" };

/**
 * ¿Hay un PEDIDO ENTREGADO con este producto, de esta persona?
 *
 * Se aceptan dos caminos, porque el checkout permite comprar sin cuenta:
 *   - profileId: el pedido se hizo con la sesión de esta cuenta;
 *   - email: se hizo como invitado con el mismo correo de la cuenta.
 * El correo del perfil lo pone Supabase Auth al registrarse (está
 * verificado), así que no es un dato que el cliente pueda inventar aquí.
 */
async function hasDeliveredOrder(
  profileId: string,
  email: string,
  productSlug: string,
): Promise<boolean> {
  const order = await prisma.order.findFirst({
    where: {
      status: "ENTREGADO",
      OR: [{ profileId }, { email: { equals: email, mode: "insensitive" } }],
      items: { some: { productSlug } },
    },
    select: { id: true },
  });
  return order !== null;
}

/**
 * ¿Hay un APARTADO liquidado y ya en manos del cliente?
 *
 * El slug vive dentro del JSON del apartado (productSnapshot.slug), que
 * Prisma no puede filtrar con comodidad, así que va en SQL parametrizado
 * (igual que en src/lib/products-db.ts).
 */
async function hasCompletedReservation(
  profileId: string,
  productSlug: string,
): Promise<boolean> {
  const rows = await prisma.$queryRaw<{ existe: boolean }[]>`
    SELECT TRUE AS existe
    FROM "reservations"
    WHERE "profileId" = ${profileId}::uuid
      AND "status" = 'COMPLETADO'
      AND "productSnapshot"->>'slug' = ${productSlug}
      AND (
        "deliveryMethod" = 'pickup'
        -- Etapa 10: la fecha de envío vive en la tabla shipments.
        OR EXISTS (
          SELECT 1 FROM "shipments" s
          WHERE s."reservationId" = "reservations"."id" AND s."shippedAt" IS NOT NULL
        )
      )
    LIMIT 1
  `;
  return rows.length > 0;
}

/**
 * Qué puede hacer la persona que está viendo esta ficha.
 *
 * No se cachea a propósito: depende de la sesión, y una respuesta reusada
 * entre visitantes sería un error de permisos.
 */
export async function getReviewPermission(productSlug: string): Promise<ReviewPermission> {
  const user = await getOptionalUser();
  if (!user) return { state: "guest" };

  // ¿Ya reseñó este producto? (hay una sola reseña por persona y producto)
  const existing = await prisma.review.findUnique({
    where: { profileId_productSlug: { profileId: user.id, productSlug } },
    select: { isApproved: true },
  });
  if (existing) return { state: existing.isApproved ? "published" : "pending" };

  const email = user.email ?? "";
  const [conPedido, conApartado] = await Promise.all([
    email ? hasDeliveredOrder(user.id, email, productSlug) : Promise.resolve(false),
    hasCompletedReservation(user.id, productSlug),
  ]);

  return conPedido || conApartado ? { state: "canReview" } : { state: "noPurchase" };
}

/* ─────────────────────── Testimonios de la portada ─────────────────────── */

/** Un testimonio para la portada, armado con una reseña real. */
export interface HomeTestimonial {
  quote: string;
  author: string;
  product: string;
  rating: number;
}

/**
 * Las mejores reseñas reales para la portada: aprobadas, de 5 estrellas y
 * con texto suficiente para que se lea como un testimonio.
 *
 * Si no hay ninguna, devuelve lista vacía y la portada NO dibuja la sección
 * (mejor nada que testimonios inventados).
 *
 * `locale` decide en qué idioma se nombra el producto. El texto de la reseña
 * se muestra tal como lo escribió la clienta: no se traduce.
 */
export const getHomeTestimonials = cache(
  async (locale: string, limit: number = 3): Promise<HomeTestimonial[]> => {
    const rows = await prisma.review.findMany({
      where: {
        isApproved: true,
        rating: 5,
        // Lo bastante largo para no mostrar un "Muy bonito" como testimonio.
        body: { not: "" },
      },
      orderBy: { createdAt: "desc" },
      take: limit * 3, // margen para descartar las muy cortas
      include: { profile: { select: { firstName: true, lastName: true } } },
    });

    const utiles = rows.filter((row) => row.body.trim().length >= 60).slice(0, limit);
    if (utiles.length === 0) return [];

    // Nombre del producto en el idioma de la visita, en una sola consulta.
    const productos = await prisma.product.findMany({
      where: { slug: { in: utiles.map((r) => r.productSlug) } },
      select: { slug: true, nameEs: true, nameEn: true },
    });
    const nombrePorSlug = new Map(
      productos.map((p) => [p.slug, locale === "en" ? p.nameEn : p.nameEs]),
    );

    return utiles.map((row) => {
      // "María L." — nombre de pila más la inicial del apellido, nunca el
      // apellido completo ni el correo.
      const nombre = row.profile?.firstName?.trim() || "Cliente";
      const inicial = row.profile?.lastName?.trim()?.[0];
      return {
        quote: row.body.trim(),
        author: inicial ? `${nombre} ${inicial}.` : nombre,
        product: nombrePorSlug.get(row.productSlug) ?? "",
        rating: row.rating,
      };
    });
  },
);
