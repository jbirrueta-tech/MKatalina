/**
 * ============================================================================
 *  MKatalina · Las LISTAS de contenido del sitio
 * ============================================================================
 *
 *  QUÉ RESUELVE
 *  ------------
 *  Políticas, Privacidad y Términos son 26 secciones de título y párrafos
 *  escritas en el código, en dos idiomas. Cambiar una coma en un texto legal
 *  requería pedírmelo y esperar un despliegue.
 *
 *  Ahora se editan en /admin/contenido: agregar, editar, reordenar y quitar
 *  secciones.
 *
 *  RESPALDO POR LISTA COMPLETA (importante, y distinto de los otros datos)
 *  ----------------------------------------------------------------------
 *  En los textos sueltos el respaldo es campo por campo. En una lista eso no
 *  funciona: no se puede "mezclar" seis secciones de la base con cinco del
 *  código sin que el documento quede incoherente.
 *
 *  Así que el respaldo es por lista entera:
 *    - la lista NO tiene filas  → el sitio muestra la del código, tal cual;
 *    - la lista tiene una fila o más → manda la base, completa.
 *
 *  La consecuencia práctica: al editar por primera vez un documento hay que
 *  copiar sus secciones, no agregar una y esperar que se sumen a las de hoy.
 *  El panel lo avisa y ofrece un botón para copiar el texto actual a la base
 *  y empezar desde ahí.
 *
 *  SOLO SERVIDOR (`server-only`).
 * ============================================================================
 */

import "server-only";
import { cache } from "react";
import { prisma } from "@/lib/prisma";
import {
  policiesContent,
  privacyContent,
  termsContent,
  type LegalSection,
} from "@/data/static-content";

/** Las listas que hoy se pueden editar. */
export type SectionBlock = "policies" | "privacy" | "terms";

/** Cómo se presenta cada lista en el panel. */
export interface SectionBlockDef {
  block: SectionBlock;
  label: string;
  /** Dónde se ve en la tienda, para que el panel lo diga. */
  where: string;
  /** La lista que está hoy en el código: respaldo y punto de partida. */
  fallback: LegalSection[];
}

export const SECTION_BLOCK_DEFS: SectionBlockDef[] = [
  {
    block: "policies",
    label: "Políticas de la tienda",
    where: "/politicas — envíos, devoluciones, garantía",
    fallback: policiesContent.sections,
  },
  {
    block: "privacy",
    label: "Aviso de privacidad",
    where: "/privacidad — tratamiento de datos personales",
    fallback: privacyContent.sections,
  },
  {
    block: "terms",
    label: "Términos y condiciones",
    where: "/terminos — condiciones de uso y de compra",
    fallback: termsContent.sections,
  },
];

export function getSectionBlockDef(block: string): SectionBlockDef | undefined {
  return SECTION_BLOCK_DEFS.find((def) => def.block === block);
}

/** Fila de la tabla, con lo que necesita la tienda. */
interface SectionRow {
  id: string;
  titleEs: string;
  titleEn: string;
  bodyEs: string;
  bodyEn: string;
}

/**
 * Parte un cuerpo en párrafos: se separan por una línea en blanco y se
 * descartan los vacíos, para que una línea de más no deje un hueco.
 */
export function splitParagraphs(body: string): string[] {
  return body
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/** Fila → la forma que ya espera LegalPageLayout. */
function toLegalSection(row: SectionRow): LegalSection {
  return {
    id: row.id,
    title: { es: row.titleEs, en: row.titleEn },
    paragraphs: {
      es: splitParagraphs(row.bodyEs),
      en: splitParagraphs(row.bodyEn),
    },
  };
}

/**
 * Las secciones de un documento legal, listas para la página.
 *
 * Si la lista está vacía en la base, devuelve la del código (ver el respaldo
 * por lista completa, arriba). Si la base no responde, también: una caída de
 * la base no debe dejar la tienda sin aviso de privacidad.
 */
export const getLegalSections = cache(
  async (block: SectionBlock): Promise<LegalSection[]> => {
    const def = getSectionBlockDef(block);
    const respaldo = def?.fallback ?? [];

    try {
      const rows = await prisma.siteSection.findMany({
        where: { block, parentId: null },
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
        select: {
          id: true,
          titleEs: true,
          titleEn: true,
          bodyEs: true,
          bodyEn: true,
        },
      });
      if (rows.length === 0) return respaldo;
      return rows.map(toLegalSection);
    } catch (error) {
      console.error("getLegalSections:", error);
      return respaldo;
    }
  },
);
