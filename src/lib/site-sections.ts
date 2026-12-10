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
  aboutContent,
  faqContent,
  policiesContent,
  privacyContent,
  termsContent,
  type FaqCategory,
  type LegalSection,
} from "@/data/static-content";

/** Las listas que hoy se pueden editar. */
export type SectionBlock =
  | "policies"
  | "privacy"
  | "terms"
  | "faq"
  | "values"
  | "team";

/**
 * Qué forma tiene cada lista, que es lo que decide qué campos muestra el
 * panel:
 *
 *   sections → título + texto (los documentos legales).
 *   items    → título + texto, y según el caso un icono o un subtítulo
 *              (los valores de la marca, el equipo).
 *   nested   → dos niveles: categorías que contienen filas
 *              (las preguntas frecuentes).
 */
export type SectionBlockKind = "sections" | "items" | "nested";

/**
 * Los iconos que puede llevar un valor de la marca.
 *
 * Es una lista cerrada a propósito: el icono se dibuja buscándolo por
 * nombre, así que un nombre que no exista rompería la página. El panel solo
 * ofrece estos, y al mostrarlos se vuelve a comprobar.
 */
export const VALUE_ICONS = ["Heart", "Sparkles", "MapPin"] as const;
export type ValueIcon = (typeof VALUE_ICONS)[number];

export function isValueIcon(value: string): value is ValueIcon {
  return (VALUE_ICONS as readonly string[]).includes(value);
}

/** Cómo se presenta cada lista en el panel. */
export interface SectionBlockDef {
  block: SectionBlock;
  label: string;
  /** Dónde se ve en la tienda, para que el panel lo diga. */
  where: string;
  /** Nombre corto, para la pestaña del panel. */
  navLabel: string;
  kind: SectionBlockKind;
  /** Cómo se llama una fila en el panel ("sección", "pregunta", "valor"…). */
  rowLabel: string;
  /** El plural de lo anterior, que en español no se deduce quitando la "s". */
  rowLabelPlural: string;
  /** Cómo se llama el campo del título ("Título", "Nombre", "Categoría"…). */
  titleLabel: string;
  /**
   * Si el título se captura en los dos idiomas.
   *
   * El nombre de una persona no se traduce: en el equipo se captura una vez
   * y se guarda igual en ambos.
   */
  titleBilingual: boolean;
  /** Cómo se llama el campo de texto ("Texto", "Descripción", "Biografía"…). */
  bodyLabel: string;
  /** Solo en los valores de la marca: el campo de icono. */
  hasIcon?: boolean;
  /** Solo en el equipo: el campo de subtítulo (el rol). */
  subtitleLabel?: string;
  /** Cuántas filas tiene hoy la versión del código (para el aviso). */
  fallbackCount: number;
  /** La lista que está hoy en el código, en filas listas para copiar. */
  fallbackRows: FallbackRow[];
}

/** Una fila de respaldo, en el formato de la tabla. */
export interface FallbackRow {
  titleEs: string;
  titleEn: string;
  subtitleEs?: string;
  subtitleEn?: string;
  bodyEs?: string;
  bodyEn?: string;
  icon?: string;
  /** Solo en las listas de dos niveles: las filas que contiene. */
  children?: FallbackRow[];
}

/** Secciones legales → filas de respaldo. */
function legalRows(sections: LegalSection[]): FallbackRow[] {
  return sections.map((section) => ({
    titleEs: section.title.es,
    titleEn: section.title.en,
    bodyEs: section.paragraphs.es.join("\n\n"),
    bodyEn: section.paragraphs.en.join("\n\n"),
  }));
}

/** Preguntas frecuentes → filas de respaldo, en dos niveles. */
function faqRows(categories: FaqCategory[]): FallbackRow[] {
  return categories.map((category) => ({
    titleEs: category.title.es,
    titleEn: category.title.en,
    children: category.questions.map((question) => ({
      titleEs: question.question.es,
      titleEn: question.question.en,
      bodyEs: question.answer.es.join("\n\n"),
      bodyEn: question.answer.en.join("\n\n"),
    })),
  }));
}

/** Valores de la marca → filas de respaldo (llevan icono). */
function valueRows(): FallbackRow[] {
  return aboutContent.values.items.map((item) => ({
    titleEs: item.title.es,
    titleEn: item.title.en,
    bodyEs: item.description.es,
    bodyEn: item.description.en,
    icon: item.icon,
  }));
}

/**
 * Equipo → filas de respaldo.
 *
 * El nombre de una persona no se traduce, así que va igual en los dos
 * idiomas; el rol sí, y va en el subtítulo.
 */
function teamRows(): FallbackRow[] {
  return aboutContent.team.members.map((member) => ({
    titleEs: member.name,
    titleEn: member.name,
    subtitleEs: member.role.es,
    subtitleEn: member.role.en,
    bodyEs: member.bio.es,
    bodyEn: member.bio.en,
  }));
}

export const SECTION_BLOCK_DEFS: SectionBlockDef[] = [
  {
    block: "policies",
    navLabel: "Políticas",
    label: "Políticas de la tienda",
    where: "/politicas — envíos, devoluciones, garantía",
    kind: "sections",
    rowLabel: "sección",
    rowLabelPlural: "secciones",
    titleLabel: "Título",
    titleBilingual: true,
    bodyLabel: "Texto",
    fallbackCount: policiesContent.sections.length,
    fallbackRows: legalRows(policiesContent.sections),
  },
  {
    block: "privacy",
    navLabel: "Privacidad",
    label: "Aviso de privacidad",
    where: "/privacidad — tratamiento de datos personales",
    kind: "sections",
    rowLabel: "sección",
    rowLabelPlural: "secciones",
    titleLabel: "Título",
    titleBilingual: true,
    bodyLabel: "Texto",
    fallbackCount: privacyContent.sections.length,
    fallbackRows: legalRows(privacyContent.sections),
  },
  {
    block: "terms",
    navLabel: "Términos",
    label: "Términos y condiciones",
    where: "/terminos — condiciones de uso y de compra",
    kind: "sections",
    rowLabel: "sección",
    rowLabelPlural: "secciones",
    titleLabel: "Título",
    titleBilingual: true,
    bodyLabel: "Texto",
    fallbackCount: termsContent.sections.length,
    fallbackRows: legalRows(termsContent.sections),
  },
  {
    block: "faq",
    navLabel: "Preguntas",
    label: "Preguntas frecuentes",
    where: "/faq — categorías, y las preguntas dentro de cada una",
    kind: "nested",
    rowLabel: "categoría",
    rowLabelPlural: "categorías",
    titleLabel: "Categoría",
    titleBilingual: true,
    bodyLabel: "Respuesta",
    fallbackCount: faqContent.categories.length,
    fallbackRows: faqRows(faqContent.categories),
  },
  {
    block: "values",
    navLabel: "Valores",
    label: "Valores de la marca",
    where: "/quienes-somos — las tres ideas, con su icono",
    kind: "items",
    rowLabel: "valor",
    rowLabelPlural: "valores",
    titleLabel: "Título",
    titleBilingual: true,
    bodyLabel: "Descripción",
    hasIcon: true,
    fallbackCount: aboutContent.values.items.length,
    fallbackRows: valueRows(),
  },
  {
    block: "team",
    navLabel: "Equipo",
    label: "Equipo",
    where: "/quienes-somos — quién está detrás",
    kind: "items",
    rowLabel: "integrante",
    rowLabelPlural: "integrantes",
    titleLabel: "Nombre",
    titleBilingual: false,
    bodyLabel: "Biografía",
    subtitleLabel: "Puesto o rol",
    fallbackCount: aboutContent.team.members.length,
    fallbackRows: teamRows(),
  },
];

export function getSectionBlockDef(block: string): SectionBlockDef | undefined {
  return SECTION_BLOCK_DEFS.find((def) => def.block === block);
}

/** Las secciones que están hoy en el código, por documento. */
const LEGAL_FALLBACKS: Partial<Record<SectionBlock, LegalSection[]>> = {
  policies: policiesContent.sections,
  privacy: privacyContent.sections,
  terms: termsContent.sections,
};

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
    const respaldo = LEGAL_FALLBACKS[block] ?? [];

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

/* ========================================================================= */
/*  Preguntas frecuentes                                                     */
/* ========================================================================= */

/**
 * Las categorías del FAQ con sus preguntas, listas para la página.
 *
 * Dos niveles: las categorías son las filas sin padre, y cada pregunta es
 * una fila hija. Una categoría sin preguntas no se devuelve: en la tienda
 * se vería como un encabezado que no abre nada.
 *
 * Mismo respaldo por lista completa que los documentos legales: sin filas en
 * la base (o sin base), manda el código.
 */
export const getFaqCategories = cache(async (): Promise<FaqCategory[]> => {
  const respaldo = faqContent.categories;

  try {
    const rows = await prisma.siteSection.findMany({
      where: { block: "faq" },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        parentId: true,
        titleEs: true,
        titleEn: true,
        bodyEs: true,
        bodyEn: true,
      },
    });
    if (rows.length === 0) return respaldo;

    const categorias = rows.filter((row) => row.parentId === null);

    return categorias
      .map((categoria) => ({
        id: categoria.id,
        title: { es: categoria.titleEs, en: categoria.titleEn },
        questions: rows
          .filter((row) => row.parentId === categoria.id)
          .map((row) => ({
            id: row.id,
            question: { es: row.titleEs, en: row.titleEn },
            answer: {
              es: splitParagraphs(row.bodyEs),
              en: splitParagraphs(row.bodyEn),
            },
          })),
      }))
      .filter((categoria) => categoria.questions.length > 0);
  } catch (error) {
    console.error("getFaqCategories:", error);
    return respaldo;
  }
});

/* ========================================================================= */
/*  Quiénes somos: valores y equipo                                          */
/* ========================================================================= */

/** Un valor de la marca, como lo espera la página. */
export interface AboutValue {
  icon: ValueIcon;
  title: { es: string; en: string };
  description: { es: string; en: string };
}

/** Un integrante del equipo, como lo espera la página. */
export interface AboutMember {
  name: string;
  role: { es: string; en: string };
  bio: { es: string; en: string };
}

/**
 * Los valores de la marca.
 *
 * El icono se vuelve a comprobar aquí aunque el panel solo ofrezca los tres
 * válidos: la fila podría venir de una edición directa en la base, y un
 * nombre inventado dejaría la tarjeta sin icono o rompería la página. Si no
 * es uno de los conocidos, se usa el primero.
 */
export const getAboutValues = cache(async (): Promise<AboutValue[]> => {
  const respaldo: AboutValue[] = aboutContent.values.items.map((item) => ({
    icon: item.icon,
    title: item.title,
    description: item.description,
  }));

  try {
    const rows = await prisma.siteSection.findMany({
      where: { block: "values", parentId: null },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      select: {
        titleEs: true,
        titleEn: true,
        bodyEs: true,
        bodyEn: true,
        icon: true,
      },
    });
    if (rows.length === 0) return respaldo;

    return rows.map((row) => ({
      icon: isValueIcon(row.icon) ? row.icon : VALUE_ICONS[0],
      title: { es: row.titleEs, en: row.titleEn },
      description: { es: row.bodyEs, en: row.bodyEn },
    }));
  } catch (error) {
    console.error("getAboutValues:", error);
    return respaldo;
  }
});

/**
 * El equipo.
 *
 * El nombre no se traduce: se guarda igual en los dos idiomas y se lee el
 * español, que es el que siempre está lleno.
 */
export const getAboutTeam = cache(async (): Promise<AboutMember[]> => {
  const respaldo: AboutMember[] = aboutContent.team.members.map((member) => ({
    name: member.name,
    role: member.role,
    bio: member.bio,
  }));

  try {
    const rows = await prisma.siteSection.findMany({
      where: { block: "team", parentId: null },
      orderBy: [{ position: "asc" }, { createdAt: "asc" }],
      select: {
        titleEs: true,
        subtitleEs: true,
        subtitleEn: true,
        bodyEs: true,
        bodyEn: true,
      },
    });
    if (rows.length === 0) return respaldo;

    return rows.map((row) => ({
      name: row.titleEs,
      role: { es: row.subtitleEs, en: row.subtitleEn },
      bio: { es: row.bodyEs, en: row.bodyEn },
    }));
  } catch (error) {
    console.error("getAboutTeam:", error);
    return respaldo;
  }
});
