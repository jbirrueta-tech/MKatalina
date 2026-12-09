/**
 * ============================================================================
 *  MKatalina · Acciones de servidor: CATÁLOGOS (panel admin) · Fase 13 · Etapa 9A
 * ============================================================================
 *
 *  Lo que el panel puede hacer con los cuatro catálogos (tipos, colecciones,
 *  colores y materiales; ver src/lib/taxonomy-schema.ts):
 *
 *    getTaxonomyItems          → la lista de un catálogo, con cuántos
 *                                productos usa cada elemento.
 *    getProductTaxonomyOptions → las cuatro listas para el formulario de
 *                                producto (selector de tipo y colección,
 *                                casillas de colores y materiales).
 *    saveTaxonomyItem          → crea (id = null) o edita un elemento.
 *    deleteTaxonomyItem        → borra, con la regla de protección:
 *                                  - tipo, color o material EN USO → NO se
 *                                    borra; se avisa cuántos productos lo usan;
 *                                  - colección → se borra y sus productos
 *                                    quedan "sin colección".
 *    moveTaxonomyItem          → sube o baja un lugar (orden del menú,
 *                                la portada y los filtros).
 *    setTaxonomyActive         → ACTIVA o DESACTIVA un tipo o una colección.
 *                                Desactivar NO borra: esconde el elemento de
 *                                la tienda junto con sus productos y es
 *                                reversible (ver canDeactivate en
 *                                src/lib/taxonomy-schema.ts). Colores y
 *                                materiales no tienen interruptor.
 *
 *  CADA acción verifica primero que quien llama sea administrador: una
 *  Server Action es un punto de entrada público y se protege por sí misma.
 *
 *  FOTOS (tipos y colecciones): se suben al mismo bucket que las fotos de
 *  productos. Al cambiar o quitar la foto, o al borrar el elemento, el
 *  archivo viejo se borra del bucket DESPUÉS de guardar en la base, y solo
 *  si ninguna otra tabla lo usa (src/lib/catalog-images.ts).
 * ============================================================================
 */

"use server";

import { prisma } from "@/lib/prisma";
import { isCurrentUserAdmin } from "@/lib/auth";
import { removeUnusedStorageFiles } from "@/lib/catalog-images";
import {
  TAXONOMY_CONFIG,
  isTaxonomyKind,
  validateTaxonomyInput,
  type ProductTaxonomyOptions,
  type TaxonomyData,
  type TaxonomyFieldErrors,
  type TaxonomyItem,
  type TaxonomyKind,
} from "@/lib/taxonomy-schema";

const NOT_ADMIN = "Tu cuenta no tiene permiso de administrador.";

/* ─────────────────────────── Acceso genérico a las 4 tablas ───────────────────────────
 * Las cuatro tablas comparten columnas (slug, nameEs, nameEn, position…) y la
 * relación "products". Para no escribir cuatro veces cada acción, se describe
 * aquí solo lo que usamos de cada tabla y se elige la tabla según el catálogo.
 * Las columnas que una tabla no tiene (por ejemplo hex en tipos) nunca se
 * envían: de eso se encarga toColumns().
 */
interface TaxonomyRow {
  id: string;
  slug: string;
  nameEs: string;
  nameEn: string;
  position: number;
  taglineEs?: string | null;
  taglineEn?: string | null;
  descriptionEs?: string;
  descriptionEn?: string;
  imageUrl?: string | null;
  imageStoragePath?: string | null;
  hex?: string | null;
  // Solo tipos y colecciones tienen esta columna; en colores y materiales
  // llega undefined y se trata como activo.
  isActive?: boolean;
  _count?: { products: number };
}

interface TaxonomyDelegate {
  findMany(args: {
    orderBy: Array<Record<string, "asc" | "desc">>;
    include?: { _count: { select: { products: true } } };
  }): Promise<TaxonomyRow[]>;
  findUnique(args: {
    where: { id: string } | { slug: string };
    include?: { _count: { select: { products: true } } };
  }): Promise<TaxonomyRow | null>;
  findFirst(args: {
    orderBy: Record<string, "asc" | "desc">;
  }): Promise<TaxonomyRow | null>;
  create(args: { data: Record<string, unknown> }): Promise<TaxonomyRow>;
  update(args: { where: { id: string }; data: Record<string, unknown> }): Promise<TaxonomyRow>;
  delete(args: { where: { id: string } }): Promise<TaxonomyRow>;
}

/** La tabla de cada catálogo. */
function table(kind: TaxonomyKind): TaxonomyDelegate {
  switch (kind) {
    case "tipos":
      return prisma.productType as unknown as TaxonomyDelegate;
    case "colecciones":
      return prisma.collection as unknown as TaxonomyDelegate;
    case "colores":
      return prisma.color as unknown as TaxonomyDelegate;
    case "materiales":
      return prisma.material as unknown as TaxonomyDelegate;
  }
}

/** Orden de las listas: por posición y, a igual posición, por nombre. */
const ORDER: Array<Record<string, "asc" | "desc">> = [{ position: "asc" }, { nameEs: "asc" }];

/** Columnas a guardar según el catálogo (solo las que esa tabla tiene). */
function toColumns(kind: TaxonomyKind, data: TaxonomyData): Record<string, unknown> {
  const config = TAXONOMY_CONFIG[kind];
  const columns: Record<string, unknown> = {
    slug: data.slug,
    nameEs: data.nameEs,
    nameEn: data.nameEn,
  };
  if (config.hasTagline) {
    columns.taglineEs = data.taglineEs || null;
    columns.taglineEn = data.taglineEn || null;
  }
  if (config.hasDescription) {
    columns.descriptionEs = data.descriptionEs;
    columns.descriptionEn = data.descriptionEn;
  }
  if (config.hasImage) {
    columns.imageUrl = data.image?.url ?? null;
    columns.imageStoragePath = data.image?.storagePath ?? null;
  }
  if (config.hasHex) {
    columns.hex = data.hex;
  }
  return columns;
}

/** Fila de la base → lo que muestra el panel. */
function toItem(row: TaxonomyRow): TaxonomyItem {
  return {
    id: row.id,
    slug: row.slug,
    nameEs: row.nameEs,
    nameEn: row.nameEn,
    taglineEs: row.taglineEs ?? "",
    taglineEn: row.taglineEn ?? "",
    descriptionEs: row.descriptionEs ?? "",
    descriptionEn: row.descriptionEn ?? "",
    image: row.imageUrl
      ? { url: row.imageUrl, storagePath: row.imageStoragePath ?? null }
      : null,
    hex: row.hex ?? null,
    position: row.position,
    // Los catálogos sin interruptor (colores, materiales) no tienen la
    // columna: se consideran siempre activos.
    isActive: row.isActive ?? true,
    productCount: row._count?.products ?? 0,
  };
}

/* ─────────────────────────────── Lectura ─────────────────────────────── */

/** La lista de un catálogo, en orden, con su número de productos. */
export async function getTaxonomyItems(kind: string): Promise<TaxonomyItem[]> {
  if (!isTaxonomyKind(kind) || !(await isCurrentUserAdmin())) return [];
  const rows = await table(kind).findMany({
    orderBy: ORDER,
    include: { _count: { select: { products: true } } },
  });
  return rows.map(toItem);
}

/** Las cuatro listas para el formulario de producto. */
export async function getProductTaxonomyOptions(): Promise<ProductTaxonomyOptions> {
  const empty = { types: [], collections: [], colors: [], materials: [] };
  if (!(await isCurrentUserAdmin())) return empty;

  const select = { id: true, nameEs: true } as const;
  const orderBy = [{ position: "asc" as const }, { nameEs: "asc" as const }];
  // Tipos y colecciones traen también su estado: el formulario avisa cuando
  // uno está desactivado (si se le asigna un producto, no se vería).
  const selectConEstado = { ...select, isActive: true } as const;
  const [types, collections, colors, materials] = await Promise.all([
    prisma.productType.findMany({ select: selectConEstado, orderBy }),
    prisma.collection.findMany({ select: selectConEstado, orderBy }),
    prisma.color.findMany({ select: { ...select, hex: true }, orderBy }),
    prisma.material.findMany({ select, orderBy }),
  ]);
  return { types, collections, colors, materials };
}

/* ─────────────────────────────── Crear y editar ─────────────────────────────── */

export type SaveTaxonomyResult =
  | { ok: true; item: TaxonomyItem }
  | { ok: false; fieldErrors?: TaxonomyFieldErrors; formError?: string };

/**
 * Crea (id = null) o edita un elemento. El slug debe ser único dentro de su
 * catálogo. Un elemento nuevo va al FINAL de la lista.
 */
export async function saveTaxonomyItem(
  kind: string,
  id: string | null,
  input: unknown,
): Promise<SaveTaxonomyResult> {
  if (!(await isCurrentUserAdmin())) return { ok: false, formError: NOT_ADMIN };
  if (!isTaxonomyKind(kind)) return { ok: false, formError: "Catálogo desconocido." };

  const parsed = validateTaxonomyInput(kind, input);
  if (!parsed.ok) return { ok: false, fieldErrors: parsed.fieldErrors };
  const data = parsed.data;
  const db = table(kind);

  // Slug repetido → error en ese campo (más claro que un error de la base).
  const sameSlug = await db.findUnique({ where: { slug: data.slug } });
  if (sameSlug && sameSlug.id !== id) {
    return {
      ok: false,
      fieldErrors: { slug: "Ya existe otro elemento con este slug. Elige otro." },
    };
  }

  const current = id ? await db.findUnique({ where: { id } }) : null;
  if (id && !current) return { ok: false, formError: "Este elemento ya no existe." };

  let saved: TaxonomyRow;
  try {
    if (current) {
      saved = await db.update({ where: { id: current.id }, data: toColumns(kind, data) });
    } else {
      const last = await db.findFirst({ orderBy: { position: "desc" } });
      saved = await db.create({
        data: { ...toColumns(kind, data), position: (last?.position ?? -1) + 1 },
      });
    }
  } catch (error) {
    console.error("saveTaxonomyItem:", error);
    return { ok: false, formError: "No se pudo guardar. Inténtalo de nuevo." };
  }

  // La foto anterior se quitó o se cambió → su archivo sale del bucket.
  const oldPath = current?.imageStoragePath;
  if (oldPath && oldPath !== data.image?.storagePath) {
    await removeUnusedStorageFiles([oldPath]);
  }

  const withCount = await db.findUnique({
    where: { id: saved.id },
    include: { _count: { select: { products: true } } },
  });
  return { ok: true, item: toItem(withCount ?? saved) };
}

/* ─────────────────────────────── Borrar ─────────────────────────────── */

export type DeleteTaxonomyResult =
  | { ok: true; detachedProducts: number }
  | { ok: false; error: string };

/**
 * Borra un elemento con la regla de protección (ver la cabecera).
 * detachedProducts = productos que quedaron "sin colección" (solo colecciones).
 */
export async function deleteTaxonomyItem(
  kind: string,
  id: string,
): Promise<DeleteTaxonomyResult> {
  if (!(await isCurrentUserAdmin())) return { ok: false, error: NOT_ADMIN };
  if (!isTaxonomyKind(kind)) return { ok: false, error: "Catálogo desconocido." };

  const db = table(kind);
  const row = await db.findUnique({
    where: { id },
    include: { _count: { select: { products: true } } },
  });
  if (!row) return { ok: false, error: "Este elemento ya no existe." };

  const inUse = row._count?.products ?? 0;
  if (inUse > 0 && kind !== "colecciones") {
    const piezas =
      inUse === 1 ? "1 producto lo usa. Cámbialo" : `${inUse} productos lo usan. Cámbialos`;
    return {
      ok: false,
      error: `No se puede borrar "${row.nameEs}": ${piezas} primero a otro ${TAXONOMY_CONFIG[kind].singular} (también cuentan los productos ocultos).`,
    };
  }

  try {
    // Colecciones: la base deja sus productos "sin colección" sola
    // (onDelete: SetNull en schema.prisma).
    await db.delete({ where: { id } });
  } catch (error) {
    console.error("deleteTaxonomyItem:", error);
    return { ok: false, error: "No se pudo borrar. Inténtalo de nuevo." };
  }

  if (row.imageStoragePath) await removeUnusedStorageFiles([row.imageStoragePath]);
  return { ok: true, detachedProducts: kind === "colecciones" ? inUse : 0 };
}

/* ─────────────────────────── Activar / desactivar ─────────────────────────── */

export type SetTaxonomyActiveResult =
  | { ok: true; item: TaxonomyItem }
  | { ok: false; error: string };

/**
 * Enciende o apaga un tipo de producto o una colección.
 *
 * POR QUÉ existe además de "Borrar": borrar está protegido justamente porque
 * un tipo en uso no se puede quitar sin dejar productos huérfanos. Pero sí
 * hace falta poder RETIRAR una línea de la tienda (una temporada que se
 * agotó, fotos pendientes, una colección que todavía no se anuncia) sin
 * perder el tipo, sus textos, sus fotos ni sus productos. Eso es esto:
 *
 *   isActive = false → el elemento NO aparece en la tienda (menú, portada,
 *                      pie, sitemap, su página responde 404) y sus productos
 *                      salen del catálogo y no se pueden comprar ni apartar.
 *   isActive = true  → todo vuelve exactamente como estaba.
 *
 * En el panel se sigue viendo y editando siempre, marcado como "Oculto".
 *
 * Solo tipos y colecciones (canDeactivate en src/lib/taxonomy-schema.ts):
 * colores y materiales son filtros internos y no tienen interruptor.
 */
export async function setTaxonomyActive(
  kind: string,
  id: string,
  isActive: boolean,
): Promise<SetTaxonomyActiveResult> {
  if (!(await isCurrentUserAdmin())) return { ok: false, error: NOT_ADMIN };
  if (!isTaxonomyKind(kind)) return { ok: false, error: "Catálogo desconocido." };

  // El interruptor no existe para colores ni materiales: se rechaza aquí
  // también, no solo escondiendo el botón (una Server Action es pública).
  if (!TAXONOMY_CONFIG[kind].canDeactivate) {
    return {
      ok: false,
      error: `Los ${TAXONOMY_CONFIG[kind].plural.toLowerCase()} no se pueden desactivar.`,
    };
  }

  const db = table(kind);
  const row = await db.findUnique({ where: { id } });
  if (!row) return { ok: false, error: "Este elemento ya no existe." };

  try {
    await db.update({ where: { id }, data: { isActive } });
  } catch (error) {
    console.error("setTaxonomyActive:", error);
    return { ok: false, error: "No se pudo cambiar el estado. Inténtalo de nuevo." };
  }

  // Se devuelve la fila recién guardada CON su número de productos, para que
  // la tabla del panel se actualice sin recargar la página.
  const saved = await db.findUnique({
    where: { id },
    include: { _count: { select: { products: true } } },
  });
  return { ok: true, item: toItem(saved ?? { ...row, isActive }) };
}

/* ─────────────────────────────── Ordenar ─────────────────────────────── */

/**
 * Sube (-1) o baja (+1) un elemento un lugar. Renumera toda la lista
 * (0, 1, 2…) para que las posiciones nunca queden repetidas o con huecos.
 * Devuelve la lista ya ordenada.
 */
export async function moveTaxonomyItem(
  kind: string,
  id: string,
  direction: -1 | 1,
): Promise<{ ok: true; items: TaxonomyItem[] } | { ok: false; error: string }> {
  if (!(await isCurrentUserAdmin())) return { ok: false, error: NOT_ADMIN };
  if (!isTaxonomyKind(kind)) return { ok: false, error: "Catálogo desconocido." };

  const db = table(kind);
  const rows = await db.findMany({ orderBy: ORDER });
  const from = rows.findIndex((r) => r.id === id);
  const to = from + direction;
  if (from === -1) return { ok: false, error: "Este elemento ya no existe." };

  if (to >= 0 && to < rows.length) {
    const reordered = [...rows];
    [reordered[from], reordered[to]] = [reordered[to], reordered[from]];
    try {
      // Solo se actualizan las filas cuya posición cambia.
      await prisma.$transaction(
        reordered
          .map((row, position) => ({ row, position }))
          .filter(({ row, position }) => row.position !== position)
          .map(({ row, position }) =>
            // update() devuelve una consulta "pendiente" que $transaction
            // ejecuta toda junta (todo o nada).
            db.update({ where: { id: row.id }, data: { position } }) as unknown as ReturnType<
              typeof prisma.productType.update
            >,
          ),
      );
    } catch (error) {
      console.error("moveTaxonomyItem:", error);
      return { ok: false, error: "No se pudo cambiar el orden." };
    }
  }

  return { ok: true, items: await getTaxonomyItems(kind) };
}