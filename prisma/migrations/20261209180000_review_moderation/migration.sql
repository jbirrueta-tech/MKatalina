-- Moderación de reseñas.
--
-- Una reseña nace sin aprobar y no se muestra en la tienda hasta que un
-- admin la apruebe en /admin/resenas. Rechazar no borra: vuelve a
-- isApproved = false y se puede publicar después.
--
-- DEFAULT false: cualquier reseña que ya existiera queda pendiente de
-- revisión en lugar de publicarse sola.
--
-- Solo agrega: el índice original de productSlug se conserva (sigue
-- declarado en schema.prisma) para no borrar nada en producción.

ALTER TABLE "reviews" ADD COLUMN "isApproved" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "reviews" ADD COLUMN "approvedAt" TIMESTAMP(3);

-- La tienda siempre pide "las aprobadas de este producto".
CREATE INDEX "reviews_productSlug_isApproved_idx" ON "reviews"("productSlug", "isApproved");

-- Para la cola del panel y los testimonios de la portada.
CREATE INDEX "reviews_isApproved_createdAt_idx" ON "reviews"("isApproved", "createdAt");
