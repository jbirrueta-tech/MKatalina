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
 *  DOS NIVELES
 *  Las preguntas frecuentes son categorías que contienen preguntas. Una
 *  pregunta es una fila con `parentId`. Mover y renumerar ocurre siempre
 *  dentro del mismo grupo de hermanas, así que las preguntas de una
 *  categoría no se mezclan con las de otra.
 *
 *  `parentId` es un campo suelto, sin llave foránea, así que borrar una
 *  categoría borra sus preguntas aquí a mano: si no, quedarían filas hijas
 *  sin madre, invisibles en el panel y en la tienda.
 *
 *  Cada acción comprueba que quien llama sea administrador y que el bloque
 *  exista: una Server Action es un punto de entrada público.
 * ============================================================================
 */

"use server";

import { prisma } from "@/lib/prisma";
import { isCurrentUserAdmin } from "@/lib/auth";
import {
  getSectionBlockDef,
  isValueIcon,
  VALUE_ICONS,
  type FallbackRow,
} from "@/lib/site-sections";

const NOT_ADMIN = "Tu cuenta no tiene permiso de administrador.";
const UNKNOWN_BLOCK = "Esa lista de contenido no existe.";

/** Una fila como la edita el panel. */
export interface AdminSection {
  id: string;
  titleEs: string;
  titleEn: string;
  subtitleEs: string;
  subtitleEn: string;
  bodyEs: string;
  bodyEn: string;
  icon: string;
  position: number;
  /** Solo en las listas de dos niveles. */
  children: AdminSection[];
}

export type SectionResult =
  | { ok: true; sections: AdminSection[] }
  | { ok: false; error: string };

/** Lo que el panel manda al guardar una fila. */
export interface SectionInput {
  titleEs: string;
  titleEn: string;
  subtitleEs?: string;
  subtitleEn?: string;
  bodyEs?: string;
  bodyEn?: string;
  icon?: string;
}

const SELECT = {
  id: true,
  parentId: true,
  titleEs: true,
  titleEn: true,
  subtitleEs: true,
  subtitleEn: true,
  bodyEs: true,
  bodyEn: true,
  icon: true,
  position: true,
} as const;

type Fila = {
  id: string;
  parentId: string | null;
  titleEs: string;
  titleEn: string;
  subtitleEs: string;
  subtitleEn: string;
  bodyEs: string;
  bodyEn: string;
  icon: string;
  position: number;
};

/** Todas las filas de una lista, en orden, con madres e hijas revueltas. */
async function filas(block: string): Promise<Fila[]> {
  return prisma.siteSection.findMany({
    where: { block },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    select: SELECT,
  });
}

/** Filas planas → filas de primer nivel, cada una con sus hijas. */
function armar(todas: Fila[]): AdminSection[] {
  const hijas = (parentId: string) =>
    todas
      .filter((fila) => fila.parentId === parentId)
      .map((fila) => ({ ...fila, children: [] as AdminSection[] }));

  return todas
    .filter((fila) => fila.parentId === null)
    .map((fila) => ({ ...fila, children: hijas(fila.id) }));
}

/** Las filas de una lista, armadas. */
async function leer(block: string): Promise<AdminSection[]> {
  return armar(await filas(block));
}

/** Los ids de un grupo de hermanas, en orden. */
function hermanas(todas: Fila[], parentId: string | null): string[] {
  return todas.filter((fila) => fila.parentId === parentId).map((fila) => fila.id);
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

/**
 * Agrega una fila al final de su grupo.
 *
 * Con `parentId` nace dentro de esa categoría; sin él, en el primer nivel.
 * Se comprueba que la madre exista y sea del mismo bloque: el id viaja desde
 * el navegador.
 */
export async function createSection(
  block: string,
  parentId?: string,
): Promise<SectionResult> {
  if (!(await isCurrentUserAdmin())) return { ok: false, error: NOT_ADMIN };
  const def = getSectionBlockDef(block);
  if (!def) return { ok: false, error: UNKNOWN_BLOCK };

  try {
    const todas = await filas(block);

    if (parentId) {
      const madre = todas.find(
        (fila) => fila.id === parentId && fila.parentId === null,
      );
      if (!madre) return { ok: false, error: "Esa categoría ya no existe." };
    }

    // Nace con un título de arranque: una fila sin nada no se distingue de un
    // error al guardar.
    const nueva = parentId
      ? { titleEs: "Pregunta nueva", titleEn: "New question" }
      : def.kind === "nested"
        ? { titleEs: "Categoría nueva", titleEn: "New category" }
        : { titleEs: "Sección nueva", titleEn: "New section" };

    await prisma.siteSection.create({
      data: {
        block,
        parentId: parentId ?? null,
        position: hermanas(todas, parentId ?? null).length,
        ...nueva,
        // Donde la lista lleva icono, nace con uno: la tarjeta siempre
        // dibuja un icono, así que una fila sin él se vería incompleta.
        icon: def.hasIcon ? VALUE_ICONS[0] : "",
      },
    });
  } catch (error) {
    console.error("createSection:", error);
    return { ok: false, error: "No se pudo agregar." };
  }
  return { ok: true, sections: await leer(block) };
}

/* ─────────────────────────────── Guardar ─────────────────────────────── */

export async function updateSection(
  block: string,
  id: string,
  data: SectionInput,
): Promise<SectionResult> {
  if (!(await isCurrentUserAdmin())) return { ok: false, error: NOT_ADMIN };
  const def = getSectionBlockDef(block);
  if (!def) return { ok: false, error: UNKNOWN_BLOCK };

  const titleEs = data.titleEs.trim();
  if (!titleEs) {
    return { ok: false, error: "Hace falta el título en español." };
  }

  // El icono se guarda solo donde la lista lo usa, y solo si es uno de los
  // conocidos: un nombre inventado dejaría la tarjeta sin icono en la tienda.
  const icon = data.icon?.trim() ?? "";
  if (def.hasIcon && !isValueIcon(icon)) {
    return { ok: false, error: "Elige uno de los iconos disponibles." };
  }

  try {
    await prisma.siteSection.update({
      where: { id },
      data: {
        titleEs,
        // Sin título en inglés se usa el español, para no publicar un hueco.
        titleEn: data.titleEn.trim() || titleEs,
        subtitleEs: data.subtitleEs?.trim() ?? "",
        subtitleEn: data.subtitleEn?.trim() ?? "",
        bodyEs: data.bodyEs?.trim() ?? "",
        bodyEn: data.bodyEn?.trim() ?? "",
        icon: def.hasIcon ? icon : "",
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
    const todas = await filas(block);
    const fila = todas.find((f) => f.id === id);
    if (!fila) return { ok: false, error: "Esa fila ya no existe." };

    // Se mueve dentro de su propio grupo: una pregunta no cambia de categoría
    // al subirla.
    const orden = hermanas(todas, fila.parentId);
    const from = orden.indexOf(id);
    const to = from + direction;
    // En un extremo no hay nada que hacer; no es un error.
    if (to < 0 || to >= orden.length) {
      return { ok: true, sections: await leer(block) };
    }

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
    const todas = await filas(block);
    const fila = todas.find((f) => f.id === id);
    if (!fila) return { ok: true, sections: await leer(block) };

    // `parentId` no tiene llave foránea, así que las hijas se borran aquí.
    await prisma.siteSection.deleteMany({
      where: { block, OR: [{ id }, { parentId: id }] },
    });

    // Se cierra el hueco que dejó, en su propio grupo.
    const quedan = await filas(block);
    await renumerar(hermanas(quedan, fila.parentId));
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
 *
 * Las filas de primer nivel se crean una por una porque hay que conocer el
 * id de cada una para colgarle sus hijas.
 */
export async function seedSectionsFromCode(
  block: string,
): Promise<SectionResult> {
  if (!(await isCurrentUserAdmin())) return { ok: false, error: NOT_ADMIN };

  const def = getSectionBlockDef(block);
  if (!def) return { ok: false, error: UNKNOWN_BLOCK };

  const datos = (fila: FallbackRow) => ({
    titleEs: fila.titleEs,
    titleEn: fila.titleEn,
    subtitleEs: fila.subtitleEs ?? "",
    subtitleEn: fila.subtitleEn ?? "",
    // Los párrafos se guardan separados por una línea en blanco, que es
    // como se editan en el panel.
    bodyEs: fila.bodyEs ?? "",
    bodyEn: fila.bodyEn ?? "",
    icon: fila.icon ?? "",
  });

  try {
    const actuales = await filas(block);
    if (actuales.length > 0) {
      return {
        ok: false,
        error: "Esta lista ya tiene contenido en la base; no se copió nada.",
      };
    }

    for (const [position, fila] of def.fallbackRows.entries()) {
      const madre = await prisma.siteSection.create({
        data: { block, position, ...datos(fila) },
        select: { id: true },
      });

      if (fila.children?.length) {
        await prisma.siteSection.createMany({
          data: fila.children.map((hija, i) => ({
            block,
            parentId: madre.id,
            position: i,
            ...datos(hija),
          })),
        });
      }
    }
  } catch (error) {
    console.error("seedSectionsFromCode:", error);
    return { ok: false, error: "No se pudo copiar el texto actual." };
  }
  return { ok: true, sections: await leer(block) };
}
