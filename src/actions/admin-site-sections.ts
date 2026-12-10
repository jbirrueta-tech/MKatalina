/**
 * ============================================================================
 *  MKatalina · Acciones de servidor: LISTAS DE CONTENIDO (panel)
 * ============================================================================
 *
 *    getAdminSections   → las filas de una lista, en orden.
 *    createSection      → agrega una al final.
 *    updateSection      → guarda los cambios de una.
 *    moveSection        → la sube o la baja un lugar.
 *    deleteSection      → la borra (con confirmación en la interfaz).
 *    seedSectionsFromCode → copia a la base la lista que está hoy en el
 *                           código, para empezar a editar desde ahí.
 *
 *  POR QUÉ EXISTE seedSectionsFromCode
 *  El respaldo de una lista es por lista COMPLETA: mientras no haya filas, la
 *  tienda muestra la del código; en cuanto hay una, manda la base (ver
 *  src/lib/site-sections.ts). Sin este botón, editar una coma del aviso de
 *  privacidad obligaría a recapturar sus nueve secciones a mano, y mientras
 *  tanto el sitio mostraría un documento legal incompleto.
 *
 *  Cada acción comprueba que quien llama sea administrador y que el bloque
 *  exista: una Server Action es un punto de entrada público.
 *
 *  El orden se renumera 0,1,2… en cada cambio, así que nunca queda con
 *  huecos ni posiciones repetidas.
 * ============================================================================
 */

"use server";

import { prisma } from "@/lib/prisma";
import { isCurrentUserAdmin } from "@/lib/auth";
import { getSectionBlockDef } from "@/lib/site-sections";

const NOT_ADMIN = "Tu cuenta no tiene permiso de administrador.";
const UNKNOWN_BLOCK = "Esa lista de contenido no existe.";

/** Una fila como la edita el panel. */
export interface AdminSection {
  id: string;
  titleEs: string;
  titleEn: string;
  bodyEs: string;
  bodyEn: string;
  position: number;
}

export type SectionResult =
  | { ok: true; sections: AdminSection[] }
  | { ok: false; error: string };

const SELECT = {
  id: true,
  titleEs: true,
  titleEn: true,
  bodyEs: true,
  bodyEn: true,
  position: true,
} as const;

/** Las filas de una lista, en orden. Uso interno y respuesta de las acciones. */
async function leer(block: string): Promise<AdminSection[]> {
  return prisma.siteSection.findMany({
    where: { block, parentId: null },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: SELECT,
  });
}

/** Deja las posiciones como 0,1,2… en el orden recibido. */
async function renumerar(ids: string[]) {
  await prisma.$transaction(
    ids.map((id, position) =>
      prisma.siteSection.update({ where: { id }, data: { position } }),
    ),
  );
}

export async function getAdminSections(block: string): Promise<AdminSection[]> {
  if (!(await isCurrentUserAdmin())) return [];
  if (!getSectionBlockDef(block)) return [];
  return leer(block);
}

/* ─────────────────────────────── Agregar ─────────────────────────────── */

export async function createSection(block: string): Promise<SectionResult> {
  if (!(await isCurrentUserAdmin())) return { ok: false, error: NOT_ADMIN };
  if (!getSectionBlockDef(block)) return { ok: false, error: UNKNOWN_BLOCK };

  try {
    const actuales = await leer(block);
    await prisma.siteSection.create({
      data: {
        block,
        position: actuales.length,
        // Nace con un título de arranque: una fila sin nada no se distingue
        // de un error al guardar.
        titleEs: "Sección nueva",
        titleEn: "New section",
      },
    });
  } catch (error) {
    console.error("createSection:", error);
    return { ok: false, error: "No se pudo agregar la sección." };
  }
  return { ok: true, sections: await leer(block) };
}

/* ─────────────────────────────── Guardar ─────────────────────────────── */

export async function updateSection(
  block: string,
  id: string,
  data: { titleEs: string; titleEn: string; bodyEs: string; bodyEn: string },
): Promise<SectionResult> {
  if (!(await isCurrentUserAdmin())) return { ok: false, error: NOT_ADMIN };
  if (!getSectionBlockDef(block)) return { ok: false, error: UNKNOWN_BLOCK };

  const titleEs = data.titleEs.trim();
  if (!titleEs) return { ok: false, error: "La sección necesita un título en español." };

  try {
    await prisma.siteSection.update({
      where: { id },
      data: {
        titleEs,
        // Sin título en inglés se usa el español, para no publicar un hueco.
        titleEn: data.titleEn.trim() || titleEs,
        bodyEs: data.bodyEs.trim(),
        bodyEn: data.bodyEn.trim(),
      },
    });
  } catch (error) {
    console.error("updateSection:", error);
    return { ok: false, error: "No se pudo guardar. Inténtalo de nuevo." };
  }
  return { ok: true, sections: await leer(block) };
}

/* ──────────────────────────────── Mover ──────────────────────────────── */

export async function moveSection(
  block: string,
  id: string,
  direction: -1 | 1,
): Promise<SectionResult> {
  if (!(await isCurrentUserAdmin())) return { ok: false, error: NOT_ADMIN };
  if (!getSectionBlockDef(block)) return { ok: false, error: UNKNOWN_BLOCK };

  try {
    const orden = (await leer(block)).map((s) => s.id);
    const from = orden.indexOf(id);
    const to = from + direction;
    if (from === -1) return { ok: false, error: "Esa sección ya no existe." };
    // En un extremo no hay nada que hacer; no es un error.
    if (to < 0 || to >= orden.length) return { ok: true, sections: await leer(block) };

    [orden[from], orden[to]] = [orden[to], orden[from]];
    await renumerar(orden);
  } catch (error) {
    console.error("moveSection:", error);
    return { ok: false, error: "No se pudo cambiar el orden." };
  }
  return { ok: true, sections: await leer(block) };
}

/* ─────────────────────────────── Borrar ─────────────────────────────── */

export async function deleteSection(
  block: string,
  id: string,
): Promise<SectionResult> {
  if (!(await isCurrentUserAdmin())) return { ok: false, error: NOT_ADMIN };
  if (!getSectionBlockDef(block)) return { ok: false, error: UNKNOWN_BLOCK };

  try {
    await prisma.siteSection.delete({ where: { id } });
    // Se cierra el hueco que dejó.
    await renumerar((await leer(block)).map((s) => s.id));
  } catch (error) {
    console.error("deleteSection:", error);
    return { ok: false, error: "No se pudo borrar. Inténtalo de nuevo." };
  }
  return { ok: true, sections: await leer(block) };
}

/* ───────────────── Copiar a la base el texto actual del sitio ───────────────── */

/**
 * Copia a la base la lista que está hoy en el código.
 *
 * Es el punto de partida para editar: deja en la base exactamente lo que el
 * sitio ya publica, y a partir de ahí se cambia lo que haga falta. Solo
 * funciona si la lista está vacía, para no duplicar nada por un segundo
 * clic.
 */
export async function seedSectionsFromCode(block: string): Promise<SectionResult> {
  if (!(await isCurrentUserAdmin())) return { ok: false, error: NOT_ADMIN };

  const def = getSectionBlockDef(block);
  if (!def) return { ok: false, error: UNKNOWN_BLOCK };

  try {
    const actuales = await leer(block);
    if (actuales.length > 0) {
      return {
        ok: false,
        error: "Esta lista ya tiene secciones en la base; no se copió nada.",
      };
    }

    await prisma.siteSection.createMany({
      data: def.fallback.map((section, position) => ({
        block,
        position,
        titleEs: section.title.es,
        titleEn: section.title.en,
        // Los párrafos se guardan separados por una línea en blanco, que es
        // como se editan en el panel.
        bodyEs: section.paragraphs.es.join("\n\n"),
        bodyEn: section.paragraphs.en.join("\n\n"),
      })),
    });
  } catch (error) {
    console.error("seedSectionsFromCode:", error);
    return { ok: false, error: "No se pudo copiar el texto actual." };
  }
  return { ok: true, sections: await leer(block) };
}
