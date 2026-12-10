/**
 * ============================================================================
 *  MKatalina · Datos del sitio editables desde el panel
 * ============================================================================
 *
 *  QUÉ RESUELVE
 *  ------------
 *  El correo, el teléfono, la dirección, los horarios, las redes y las
 *  imágenes de marca estaban escritos en el código, repartidos en varios
 *  archivos. Cambiar el correo significaba editar 13 lugares, y un dato
 *  desactualizado deja a un cliente sin forma de contactar a la tienda.
 *
 *  Ahora se editan en /admin/identidad y se guardan en la tabla
 *  site_settings, una fila por dato.
 *
 *  RESPALDO (importante)
 *  ---------------------
 *  Cada dato declara su valor DE RESPALDO, que es el que está hoy en el
 *  sitio. Si su fila no existe o quedó vacía, se usa ese respaldo. Así:
 *    - el día que se aplica esto, el sitio se ve idéntico;
 *    - borrar un campo por accidente no deja un hueco en la tienda.
 *
 *  AGREGAR UN DATO NUEVO
 *  ---------------------
 *  Basta agregarlo a SITE_SETTING_DEFS: aparece solo en el panel y queda
 *  disponible en el sitio. No hace falta migración ni tocar la tabla.
 *
 *  SOLO SERVIDOR (`server-only`): lee con Prisma.
 * ============================================================================
 */

import "server-only";
import { cache } from "react";
import { prisma } from "@/lib/prisma";
import { contactContent } from "@/data/static-content";

/** Cómo se edita un dato en el panel. */
export type SettingKind = "text" | "email" | "tel" | "url" | "image";

/** Declaración de un dato editable. */
export interface SettingDef {
  key: string;
  /** Etiqueta en el panel (solo español: el panel es interno). */
  label: string;
  /** Aclaración breve bajo el campo, cuando hace falta. */
  help?: string;
  kind: SettingKind;
  /** true = tiene versión en español y en inglés (horarios, país…). */
  bilingual?: boolean;
  /** Grupo del panel, para no mostrar 20 campos seguidos. */
  group: "contacto" | "direccion" | "redes" | "imagenes";
  /** Valor de respaldo: lo que el sitio muestra hoy. */
  fallback: string;
  /** Respaldo de la versión en inglés, en los bilingües. */
  fallbackEn?: string;
}

const d = contactContent.details;

/**
 * TODOS los datos editables de esta etapa.
 *
 * Los respaldos salen de donde vive hoy cada dato, no de valores escritos
 * otra vez a mano: así no pueden quedar desalineados.
 */
export const SITE_SETTING_DEFS: SettingDef[] = [
  /* ── Contacto ── */
  {
    key: "contact.email",
    label: "Correo de contacto",
    help: "El que se muestra en el sitio y recibe los mensajes del formulario.",
    kind: "email",
    group: "contacto",
    fallback: d.email,
  },
  {
    key: "contact.phone",
    label: "Teléfono (para marcar)",
    help: "Con lada internacional, sin espacios ni paréntesis. Ej: +526691234567",
    kind: "tel",
    group: "contacto",
    fallback: d.phone,
  },
  {
    key: "contact.phoneDisplay",
    label: "Teléfono (como se muestra)",
    help: "La forma legible, con espacios. Ej: +52 669 123 4567",
    kind: "text",
    group: "contacto",
    fallback: d.phoneDisplay,
  },
  {
    key: "contact.hours",
    label: "Horarios",
    kind: "text",
    bilingual: true,
    group: "contacto",
    fallback: d.hours.es,
    fallbackEn: d.hours.en,
  },

  /* ── Dirección ── */
  {
    key: "address.street",
    label: "Calle y número",
    kind: "text",
    group: "direccion",
    fallback: d.address.street,
  },
  {
    key: "address.neighborhood",
    label: "Colonia",
    kind: "text",
    group: "direccion",
    fallback: d.address.neighborhood,
  },
  {
    key: "address.city",
    label: "Ciudad y estado",
    kind: "text",
    group: "direccion",
    fallback: d.address.city,
  },
  {
    key: "address.postalCode",
    label: "Código postal",
    kind: "text",
    group: "direccion",
    fallback: d.address.postalCode,
  },
  {
    key: "address.country",
    label: "País",
    kind: "text",
    bilingual: true,
    group: "direccion",
    fallback: d.address.country.es,
    fallbackEn: d.address.country.en,
  },

  /* ── Redes ── */
  {
    key: "social.instagram.handle",
    label: "Instagram: nombre visible",
    kind: "text",
    group: "redes",
    fallback: d.social.instagram.handle,
  },
  {
    key: "social.instagram.url",
    label: "Instagram: dirección",
    kind: "url",
    group: "redes",
    fallback: d.social.instagram.url,
  },
  {
    key: "social.facebook.handle",
    label: "Facebook: nombre visible",
    kind: "text",
    group: "redes",
    fallback: d.social.facebook.handle,
  },
  {
    key: "social.facebook.url",
    label: "Facebook: dirección",
    kind: "url",
    group: "redes",
    fallback: d.social.facebook.url,
  },

  /* ── Imágenes de marca ── */
  {
    key: "brand.logo",
    label: "Logotipo",
    help: "Se muestra en el encabezado y el pie. Si lo dejas vacío, se usa el logotipo dibujado del sitio. Conviene PNG o SVG con fondo transparente.",
    kind: "image",
    group: "imagenes",
    fallback: "",
  },
  {
    key: "brand.favicon",
    label: "Favicon",
    help: "El iconito de la pestaña del navegador. Cuadrado, idealmente 512×512.",
    kind: "image",
    group: "imagenes",
    fallback: "",
  },
  {
    key: "brand.ogImage",
    label: "Imagen al compartir",
    help: "La que se ve cuando alguien comparte un enlace de la tienda en WhatsApp o redes. Horizontal, idealmente 1200×630.",
    kind: "image",
    group: "imagenes",
    fallback: "",
  },
];

/** Los nombres de los grupos, para los encabezados del panel. */
export const SETTING_GROUP_LABELS: Record<SettingDef["group"], string> = {
  contacto: "Contacto",
  direccion: "Dirección",
  redes: "Redes sociales",
  imagenes: "Imágenes de marca",
};

/**
 * Los valores vigentes: lo guardado en la base y, donde no haya nada, el
 * respaldo del código.
 *
 * `get(key)` devuelve el valor en el idioma pedido; `raw(key)` el valor sin
 * idioma (correo, teléfono, direcciones web).
 */
export interface SiteSettings {
  raw: (key: string) => string;
  get: (key: string, locale: string) => string;
  /** Ruta en el bucket de una imagen, si hay una guardada. */
  storagePath: (key: string) => string | null;
}

function buildSettings(
  rows: { key: string; value: string; valueEn: string; storagePath: string | null }[],
): SiteSettings {
  const porClave = new Map(rows.map((r) => [r.key, r]));
  const defs = new Map(SITE_SETTING_DEFS.map((def) => [def.key, def]));

  const raw = (key: string): string => {
    const guardado = porClave.get(key)?.value?.trim();
    if (guardado) return guardado;
    // Vacío o inexistente → respaldo del código.
    return defs.get(key)?.fallback ?? "";
  };

  const get = (key: string, locale: string): string => {
    const def = defs.get(key);
    if (!def?.bilingual || locale !== "en") return raw(key);

    const guardado = porClave.get(key)?.valueEn?.trim();
    if (guardado) return guardado;
    // Sin inglés guardado se cae al inglés de respaldo y, si tampoco hay,
    // al español: mejor el texto en el otro idioma que un hueco.
    return def.fallbackEn || raw(key);
  };

  const storagePath = (key: string): string | null =>
    porClave.get(key)?.storagePath ?? null;

  return { raw, get, storagePath };
}

/**
 * Los datos del sitio, listos para usar.
 *
 * cache(): una sola consulta por petición, aunque los pidan el pie, la
 * página de contacto y los datos estructurados a la vez.
 *
 * Si la base no responde, devuelve solo los respaldos en lugar de reventar
 * la página: el sitio se ve como antes de que esto existiera.
 */
export const getSiteSettings = cache(async (): Promise<SiteSettings> => {
  try {
    const rows = await prisma.siteSetting.findMany({
      select: { key: true, value: true, valueEn: true, storagePath: true },
    });
    return buildSettings(rows);
  } catch (error) {
    console.error("getSiteSettings:", error);
    return buildSettings([]);
  }
});
