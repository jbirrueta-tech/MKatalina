/**
 * ============================================================================
 *  MKatalina · Fotos del bucket en uso (SERVIDOR) · Fase 13 · Etapa 9A
 * ============================================================================
 *
 *  Desde la Etapa 9A, las fotos del bucket "product-images" las usan TRES
 *  tablas:
 *    - product_images       (fotos de productos)
 *    - product_types        (foto de cada tipo: aretes, collares…)
 *    - collections          (foto de cada colección)
 *
 *  Antes de borrar un archivo del bucket hay que revisar las tres; si no,
 *  limpiar una foto "sin usar" del formulario de productos podría borrar la
 *  foto de un tipo o colección (o al revés).
 *
 *    storagePathsInUse(paths)       → cuáles de esas rutas usa alguna tabla.
 *    removeUnusedStorageFiles(paths) → borra del bucket solo las que NO se
 *                                      usan (mejor esfuerzo: un error de
 *                                      Storage se registra y no rompe nada).
 *
 *  Lo usan src/actions/admin-products.ts y src/actions/admin-taxonomies.ts.
 *  SOLO SERVIDOR: usa Prisma y la llave secreta de Supabase.
 * ============================================================================
 */

import "server-only";
import { prisma } from "@/lib/prisma";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  PRODUCT_IMAGES_BUCKET,
  PRODUCT_IMAGE_PATH_REGEX,
} from "@/lib/product-images";

/** De las rutas recibidas, las que alguna tabla está usando. */
export async function storagePathsInUse(paths: string[]): Promise<Set<string>> {
  const candidates = [...new Set(paths)].filter((p) => PRODUCT_IMAGE_PATH_REGEX.test(p));
  if (candidates.length === 0) return new Set();

  const [productImages, types, collections] = await Promise.all([
    prisma.productImage.findMany({
      where: { storagePath: { in: candidates } },
      select: { storagePath: true },
    }),
    prisma.productType.findMany({
      where: { imageStoragePath: { in: candidates } },
      select: { imageStoragePath: true },
    }),
    prisma.collection.findMany({
      where: { imageStoragePath: { in: candidates } },
      select: { imageStoragePath: true },
    }),
  ]);

  const used = new Set<string>();
  for (const row of productImages) if (row.storagePath) used.add(row.storagePath);
  for (const row of types) if (row.imageStoragePath) used.add(row.imageStoragePath);
  for (const row of collections) if (row.imageStoragePath) used.add(row.imageStoragePath);
  return used;
}

/** Borra del bucket las rutas recibidas que ninguna tabla usa. */
export async function removeUnusedStorageFiles(paths: string[]): Promise<void> {
  const candidates = [...new Set(paths)].filter((p) => PRODUCT_IMAGE_PATH_REGEX.test(p));
  if (candidates.length === 0) return;

  const used = await storagePathsInUse(candidates);
  const toRemove = candidates.filter((p) => !used.has(p));
  if (toRemove.length === 0) return;

  try {
    const { error } = await createAdminClient()
      .storage.from(PRODUCT_IMAGES_BUCKET)
      .remove(toRemove);
    if (error) console.error("removeUnusedStorageFiles:", error);
  } catch (error) {
    console.error("removeUnusedStorageFiles:", error);
  }
}