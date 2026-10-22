/**
 * ============================================================================
 *  MKatalina · Migrar a tipos, colores y materiales en la base · Etapa 9A
 * ============================================================================
 *
 *  QUÉ HACE
 *  --------
 *  Antes de la Etapa 9A, cada producto guardaba su clasificación como texto
 *  fijo: category "Aretes", material "plata-925", color "dorado". Ahora esas
 *  listas son TABLAS que el admin administra (product_types, colors,
 *  materials, collections). Este script:
 *
 *    1. Crea los 4 tipos actuales (Aretes, Collares, Pulseras, Gargantillas)
 *       con sus nombres en inglés, frases de portada y descripciones (los
 *       mismos textos que hoy muestra la tienda). Quedan SIN foto: la portada
 *       usaba rutas de ejemplo que no existen; sube las fotos reales desde
 *       el panel (Catálogo → Tipos de producto → Editar).
 *    2. Crea los 6 materiales y los 5 colores actuales, con nombres en los
 *       dos idiomas y la muestra de cada color.
 *    3. A CADA producto le asigna su tipo, su color y su material según los
 *       valores de texto que ya tenía.
 *    4. Si encuentra un valor que no está en las listas de arriba (por
 *       ejemplo una categoría escrita distinto), crea el elemento con ese
 *       nombre para no perder nada; luego puedes editarlo en el panel.
 *
 *  Las colecciones empiezan vacías: se crean desde el panel.
 *
 *  CÓMO SE CORRE (una vez, después de `npx prisma db push`):
 *
 *      npx tsx prisma/migrate-taxonomies.ts
 *
 *  ES SEGURO CORRERLO MÁS DE UNA VEZ
 *  ---------------------------------
 *  - Un tipo, color o material que YA existe (mismo slug) no se toca: si ya
 *    lo editaste en el panel, se respetan tus cambios.
 *  - A un producto solo se le asigna tipo si aún NO tiene, y colores o
 *    materiales solo si aún NO tiene ninguno.
 *  Al final imprime un resumen de lo que hizo.
 * ============================================================================
 */

import { PrismaClient } from "@prisma/client";

// Cliente propio del script (src/lib/prisma.ts está pensado para Next.js).
const prisma = new PrismaClient();

/* ─────────────────────────── Datos actuales de la tienda ───────────────────────────
 * Copiados de messages/es.json y messages/en.json (product.categories,
 * homepage.categoriesGrid.taglines, catalog.categoryDescriptions,
 * product.materialsShort y product.colors).
 */

const TYPES = [
  {
    slug: "aretes",
    nameEs: "Aretes",
    nameEn: "Earrings",
    taglineEs: "Desde minimalistas hasta statement",
    taglineEn: "From minimalist to statement",
    descriptionEs:
      "Desde minimalistas para uso diario hasta piezas statement para ocasiones especiales. Hechos a mano con plata 925, oro rosa, acero quirúrgico y piedras naturales.",
    descriptionEn:
      "From minimalist designs for daily use to statement pieces for special occasions. Handmade with sterling silver 925, rose gold, surgical steel and natural stones.",
  },
  {
    slug: "collares",
    nameEs: "Collares",
    nameEn: "Necklaces",
    taglineEs: "Dijes, cadenas y personalizados",
    taglineEn: "Pendants, chains and personalized",
    descriptionEs:
      "Cadenas finas, dijes con significado y collares statement. Piezas para llevar todos los días o reservar para momentos especiales.",
    descriptionEn:
      "Delicate chains, meaningful pendants and statement necklaces. Pieces to wear every day or reserve for special moments.",
  },
  {
    slug: "pulseras",
    nameEs: "Pulseras",
    nameEn: "Bracelets",
    taglineEs: "Brazaletes, charms y tejidas",
    taglineEn: "Bangles, charms and woven",
    descriptionEs:
      "Tejidas a mano, pulseras de plata y opciones ajustables. Cómodas para uso diario y perfectas para crear capas.",
    descriptionEn:
      "Hand-woven bracelets, silver options and adjustable styles. Comfortable for daily wear and perfect for layering.",
  },
  {
    slug: "gargantillas",
    nameEs: "Gargantillas",
    nameEn: "Chokers",
    taglineEs: "Piezas que abrazan con elegancia",
    taglineEn: "Pieces that embrace with elegance",
    descriptionEs:
      "Diseños cercanos al cuello con materiales nobles. Desde terciopelo hasta plata 925 con piedras naturales.",
    descriptionEn:
      "Close-to-neck designs with noble materials. From velvet to sterling silver 925 with natural stones.",
  },
];

const MATERIALS = [
  { slug: "plata-925", nameEs: "Plata 925", nameEn: "Sterling Silver" },
  { slug: "oro-rosa", nameEs: "Oro rosa", nameEn: "Rose gold" },
  { slug: "acero-quirurgico", nameEs: "Acero quirúrgico", nameEn: "Surgical steel" },
  { slug: "piedras-naturales", nameEs: "Piedras naturales", nameEn: "Natural stones" },
  { slug: "cuero", nameEs: "Cuero", nameEn: "Leather" },
  { slug: "terciopelo", nameEs: "Terciopelo", nameEn: "Velvet" },
];

const COLORS = [
  { slug: "dorado", nameEs: "Dorado", nameEn: "Gold-tone", hex: "#C9A54C" },
  { slug: "plateado", nameEs: "Plateado", nameEn: "Silver-tone", hex: "#BFC1C2" },
  { slug: "rosa", nameEs: "Rosa", nameEn: "Rose", hex: "#E0A9A0" },
  { slug: "negro", nameEs: "Negro", nameEn: "Black", hex: "#1F1B1A" },
  // Sin muestra fija: la tienda dibuja un círculo de varios colores.
  { slug: "multicolor", nameEs: "Multicolor", nameEn: "Multicolor", hex: null },
];

/* ─────────────────────────── Ayudantes ─────────────────────────── */

/** "Piedras Naturales" → "piedras-naturales" (sin acentos ni espacios). */
function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

/** "plata-925" → "Plata 925" (nombre provisional para valores desconocidos). */
function titleFromSlug(slug: string): string {
  const text = slug.replace(/-/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/* ─────────────────────────── Script ─────────────────────────── */

async function main() {
  const summary = { types: 0, materials: 0, colors: 0, products: 0, extras: [] as string[] };

  // 1) y 2) Crear las listas (si ya existen, no se tocan: update vacío).
  for (const [position, type] of TYPES.entries()) {
    const existed = await prisma.productType.findUnique({ where: { slug: type.slug } });
    await prisma.productType.upsert({
      where: { slug: type.slug },
      update: {},
      create: { ...type, position },
    });
    if (!existed) summary.types++;
  }
  for (const [position, material] of MATERIALS.entries()) {
    const existed = await prisma.material.findUnique({ where: { slug: material.slug } });
    await prisma.material.upsert({
      where: { slug: material.slug },
      update: {},
      create: { ...material, position },
    });
    if (!existed) summary.materials++;
  }
  for (const [position, color] of COLORS.entries()) {
    const existed = await prisma.color.findUnique({ where: { slug: color.slug } });
    await prisma.color.upsert({
      where: { slug: color.slug },
      update: {},
      create: { ...color, position },
    });
    if (!existed) summary.colors++;
  }

  /**
   * Busca (o crea) un elemento por slug. Los desconocidos van al final de su
   * lista y se anotan en el resumen.
   */
  async function typeIdFor(category: string): Promise<string> {
    const slug = slugify(category);
    const found =
      (await prisma.productType.findUnique({ where: { slug } })) ??
      (await prisma.productType.findFirst({
        where: { nameEs: { equals: category, mode: "insensitive" } },
      }));
    if (found) return found.id;
    const last = await prisma.productType.findFirst({ orderBy: { position: "desc" } });
    const created = await prisma.productType.create({
      data: { slug, nameEs: category, nameEn: category, position: (last?.position ?? -1) + 1 },
    });
    summary.extras.push(`tipo "${category}"`);
    return created.id;
  }

  async function materialIdFor(value: string): Promise<string> {
    const slug = slugify(value);
    const found = await prisma.material.findUnique({ where: { slug } });
    if (found) return found.id;
    const last = await prisma.material.findFirst({ orderBy: { position: "desc" } });
    const name = titleFromSlug(slug);
    const created = await prisma.material.create({
      data: { slug, nameEs: name, nameEn: name, position: (last?.position ?? -1) + 1 },
    });
    summary.extras.push(`material "${value}"`);
    return created.id;
  }

  async function colorIdFor(value: string): Promise<string> {
    const slug = slugify(value);
    const found = await prisma.color.findUnique({ where: { slug } });
    if (found) return found.id;
    const last = await prisma.color.findFirst({ orderBy: { position: "desc" } });
    const name = titleFromSlug(slug);
    const created = await prisma.color.create({
      data: { slug, nameEs: name, nameEn: name, hex: null, position: (last?.position ?? -1) + 1 },
    });
    summary.extras.push(`color "${value}"`);
    return created.id;
  }

  // 3) Asignar a cada producto lo que le falte.
  const products = await prisma.product.findMany({
    select: {
      id: true,
      slug: true,
      category: true,
      material: true,
      color: true,
      typeId: true,
      _count: { select: { colors: true, materials: true } },
    },
  });

  for (const product of products) {
    const data: Record<string, unknown> = {};
    if (!product.typeId && product.category) {
      data.typeId = await typeIdFor(product.category);
    }
    if (product._count.materials === 0 && product.material) {
      data.materials = { connect: [{ id: await materialIdFor(product.material) }] };
    }
    if (product._count.colors === 0 && product.color) {
      data.colors = { connect: [{ id: await colorIdFor(product.color) }] };
    }
    if (Object.keys(data).length > 0) {
      await prisma.product.update({ where: { id: product.id }, data });
      summary.products++;
    }
  }

  // Resumen.
  const withoutType = await prisma.product.count({ where: { typeId: null } });
  console.log("✓ Migración de catálogos terminada");
  console.log(`  Tipos creados:      ${summary.types}`);
  console.log(`  Materiales creados: ${summary.materials}`);
  console.log(`  Colores creados:    ${summary.colors}`);
  console.log(`  Productos actualizados: ${summary.products} de ${products.length}`);
  if (summary.extras.length > 0) {
    console.log(`  Valores que no estaban en las listas (revísalos en el panel): ${summary.extras.join(", ")}`);
  }
  if (withoutType > 0) {
    console.log(`  ⚠ ${withoutType} producto(s) siguen sin tipo: asígnalo en el panel.`);
  }
}

main()
  .catch((error) => {
    console.error("✗ La migración falló:", error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());