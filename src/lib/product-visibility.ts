/**
 * ============================================================================
 *  MKatalina · Cuándo un producto se ve y se puede comprar · Fase 13 · Etapa 9A
 * ============================================================================
 *
 *  UNA SOLA REGLA, EN UN SOLO LUGAR
 *  --------------------------------
 *  Un producto está DISPONIBLE para el público solo si:
 *    1. el producto está activo (no es borrador ni se retiró desde el panel);
 *    2. su TIPO está activo, o no tiene tipo asignado;
 *    3. su COLECCIÓN está activa, o no tiene colección.
 *
 *  Los puntos 2 y 3 son el interruptor de /admin/catalogo: desactivar un tipo
 *  o una colección esconde de la tienda todos sus productos sin borrar nada,
 *  y al reactivarlo vuelven igual que estaban.
 *
 *  POR QUÉ ESTÁ AQUÍ Y NO EN CADA ARCHIVO
 *  --------------------------------------
 *  La regla se usa en dos sitios con lenguajes distintos:
 *    - consultas normales de Prisma  → VISIBLE_PRODUCT_WHERE
 *    - SQL directo (bloqueo de fila al cobrar) → visibleProductSql()
 *  Si cada archivo la escribiera por su cuenta, tarde o temprano una quedaría
 *  sin actualizar y habría un camino (la ficha, el carrito, el apartado, el
 *  cobro) por el que todavía se podría comprar un producto escondido.
 *
 *  Los casos "sin tipo" y "sin colección" se permiten a propósito: en la base
 *  typeId y collectionId son opcionales (ver schema.prisma), y un producto sin
 *  clasificar no debe desaparecer por eso.
 * ============================================================================
 */

import { Prisma } from "@prisma/client";

/**
 * Condición para las consultas de Prisma. Se usa sola:
 *     where: VISIBLE_PRODUCT_WHERE
 * o combinada con más filtros:
 *     where: { slug, ...VISIBLE_PRODUCT_WHERE }
 *
 * Nota: usa la clave AND para no chocar con un OR propio de quien la combine.
 */
export const VISIBLE_PRODUCT_WHERE = {
  isActive: true,
  AND: [
    { OR: [{ typeId: null }, { type: { isActive: true } }] },
    { OR: [{ collectionId: null }, { collection: { isActive: true } }] },
  ],
} satisfies Prisma.ProductWhereInput;

/**
 * La MISMA regla en SQL, para las consultas que se escriben a mano (el
 * bloqueo de fila con FOR UPDATE al cobrar, en src/lib/inventory.ts).
 *
 * `tabla` = cómo se llama la tabla products en esa consulta (su nombre o su
 * alias), para poder calificar las columnas sin ambigüedad.
 */
export function visibleProductSql(tabla: string = '"products"'): Prisma.Sql {
  // Prisma.raw solo recibe el nombre de la tabla, que lo pone el propio
  // código (nunca datos del navegador): no hay riesgo de inyección.
  const t = Prisma.raw(tabla);
  return Prisma.sql`
    ${t}."isActive" = true
    AND (
      ${t}."typeId" IS NULL
      OR EXISTS (
        SELECT 1 FROM "product_types" pt
        WHERE pt."id" = ${t}."typeId" AND pt."isActive" = true
      )
    )
    AND (
      ${t}."collectionId" IS NULL
      OR EXISTS (
        SELECT 1 FROM "collections" col
        WHERE col."id" = ${t}."collectionId" AND col."isActive" = true
      )
    )
  `;
}
