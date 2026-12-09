-- Productos destacados en la portada ("Lo más nuevo").
--
-- featuredPosition:
--   NULL  = el producto no está destacado;
--   0,1,2 = sí, y en ese orden de izquierda a derecha en la portada.
--
-- Una sola columna para las dos cosas (destacado y orden), para que no pueda
-- quedar un producto marcado como destacado pero sin lugar, ni al revés.
--
-- Solo agrega: nace en NULL, así que ningún producto queda destacado por
-- accidente. Mientras nadie destaque nada, la portada muestra los productos
-- visibles más recientes.

ALTER TABLE "products" ADD COLUMN "featuredPosition" INTEGER;

CREATE INDEX "products_featuredPosition_idx" ON "products"("featuredPosition");
