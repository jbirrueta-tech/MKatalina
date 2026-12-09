-- Activar / desactivar tipos de producto y colecciones.
--
-- isActive = false deja el elemento OCULTO en la tienda sin borrar nada:
-- el tipo o la colección y sus productos siguen en la base y vuelven
-- completos al reactivarlo desde /admin/catalogo.
--
-- DEFAULT true: los tipos y colecciones que ya existían quedan activos,
-- así la tienda se ve igual el día que se aplica esta migración.

ALTER TABLE "product_types" ADD COLUMN "isActive" BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE "collections" ADD COLUMN "isActive" BOOLEAN NOT NULL DEFAULT true;
