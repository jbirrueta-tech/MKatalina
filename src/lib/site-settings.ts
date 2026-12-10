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
import { aboutContent, contactContent, faqContent } from "@/data/static-content";
import esMessages from "../../messages/es.json";
import enMessages from "../../messages/en.json";

/** Los grupos en los que el panel ordena los campos. */
export type SettingGroup =
  | "contacto"
  | "direccion"
  | "redes"
  | "imagenes"
  | "portada"
  | "quienes-somos"
  | "pagina-contacto"
  | "faq";

/** Cómo se edita un dato en el panel. */
export type SettingKind =
  | "text"
  | "textarea"
  | "email"
  | "tel"
  | "url"
  | "image";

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
  group: SettingGroup;

  /**
   * Página del panel donde se edita: "identidad" (datos y marca) o "textos"
   * (el contenido del sitio). Se separan para que ninguna quede con un
   * formulario interminable.
   */
  section: "identidad" | "textos";

  /**
   * Solo en los textos que hoy viven en messages/es.json y en.json: su ruta
   * dentro de ese archivo (ej. "homepage.hero.titleLine1").
   *
   * Sirve para dos cosas: tomar de ahí el valor de respaldo, y sobrescribir
   * ese texto en las traducciones al vuelo (ver getSiteTextOverrides), de
   * modo que los componentes que ya usan useTranslations recogen lo que se
   * guarde en el panel SIN cambiarles una línea.
   */
  messagePath?: string;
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

/* ───────────────────── Respaldos de los textos del sitio ─────────────────────
 * Los textos de la portada viven hoy en messages/es.json y en.json. En lugar
 * de copiarlos aquí a mano (dos copias que se desincronizan), se leen de esos
 * archivos: son el respaldo y la única fuente de la versión original.
 */
function msg(path: string, locale: "es" | "en"): string {
  const root = (locale === "en" ? enMessages : esMessages) as Record<string, unknown>;
  const valor = path.split(".").reduce<unknown>((acc, parte) => {
    if (acc && typeof acc === "object") return (acc as Record<string, unknown>)[parte];
    return undefined;
  }, root);
  return typeof valor === "string" ? valor : "";
}

/** Un campo de texto del sitio que hoy vive en messages.json. */
function textoDeMensajes(
  key: string,
  label: string,
  messagePath: string,
  group: SettingGroup,
  kind: SettingKind = "text",
): SettingDef {
  return {
    key,
    label,
    kind,
    bilingual: true,
    group,
    section: "textos",
    messagePath,
    fallback: msg(messagePath, "es"),
    fallbackEn: msg(messagePath, "en"),
  };
}

/** Un campo de texto que hoy vive en src/data/static-content.ts. */
function textoEstatico(
  key: string,
  label: string,
  es: string,
  en: string,
  group: SettingGroup,
  kind: SettingKind = "text",
): SettingDef {
  return {
    key,
    label,
    kind,
    bilingual: true,
    group,
    section: "textos",
    fallback: es,
    fallbackEn: en,
  };
}

const a = aboutContent;
const c = contactContent;
const f = faqContent;

/**
 * Los textos del sitio: portada, Quiénes somos y la cabecera de Contacto.
 *
 * NO están aquí las listas (los valores de la marca, el equipo, las
 * preguntas frecuentes ni las secciones de los documentos legales): ésas se
 * agregan y se reordenan, así que tienen su propio modelo y se editan en
 * /admin/contenido (ver src/lib/site-sections.ts). Aquí están los textos
 * fijos que las rodean: los encabezados de cada bloque y sus llamados a la
 * acción.
 */
const TEXT_DEFS: SettingDef[] = [
  /* ── Portada ── */
  textoDeMensajes("home.hero.eyebrow", "Portada · frase sobre el título", "homepage.hero.eyebrow", "portada"),
  textoDeMensajes("home.hero.titleLine1", "Portada · título, primera línea", "homepage.hero.titleLine1", "portada"),
  textoDeMensajes("home.hero.titleLine2", "Portada · título, segunda línea", "homepage.hero.titleLine2", "portada"),
  textoDeMensajes("home.hero.titleHighlighted", "Portada · palabra destacada del título", "homepage.hero.titleHighlighted", "portada"),
  textoDeMensajes("home.hero.description", "Portada · texto de entrada", "homepage.hero.description", "portada", "textarea"),
  textoDeMensajes("home.hero.ctaPrimary", "Portada · botón principal", "homepage.hero.ctaPrimary", "portada"),
  textoDeMensajes("home.hero.ctaSecondary", "Portada · botón secundario", "homepage.hero.ctaSecondary", "portada"),
  {
    key: "home.hero.image",
    label: "Portada · imagen hero",
    help: "Foto editorial de la modelo luciendo la nueva colección. Si no subes nada, se muestra el marcador de posición de texto. Recomendado vertical 4:5, al menos 1200×1500 px.",
    kind: "image",
    group: "portada",
    section: "textos",
    fallback: "",
  },

  textoDeMensajes("home.categories.eyebrow", "Secciones · frase sobre el título", "homepage.categoriesGrid.eyebrow", "portada"),
  textoDeMensajes("home.categories.title", "Secciones · título", "homepage.categoriesGrid.title", "portada"),

  textoDeMensajes("home.featured.eyebrow", "Lo más nuevo · frase sobre el título", "homepage.featuredProducts.eyebrow", "portada"),
  textoDeMensajes("home.featured.title", "Lo más nuevo · título", "homepage.featuredProducts.title", "portada"),
  textoDeMensajes("home.featured.description", "Lo más nuevo · texto", "homepage.featuredProducts.description", "portada", "textarea"),
  textoDeMensajes("home.featured.ctaViewAll", "Lo más nuevo · enlace", "homepage.featuredProducts.ctaViewAll", "portada"),

  textoDeMensajes("home.brandStory.eyebrow", "Hecho a mano · frase sobre el título", "homepage.brandStory.eyebrow", "portada"),
  textoDeMensajes("home.brandStory.titleLine1", "Hecho a mano · título, primera línea", "homepage.brandStory.titleLine1", "portada"),
  textoDeMensajes("home.brandStory.titleLine2", "Hecho a mano · título, segunda línea", "homepage.brandStory.titleLine2", "portada"),
  textoDeMensajes("home.brandStory.paragraph1", "Hecho a mano · primer párrafo", "homepage.brandStory.paragraph1", "portada", "textarea"),
  textoDeMensajes("home.brandStory.paragraph2", "Hecho a mano · segundo párrafo", "homepage.brandStory.paragraph2", "portada", "textarea"),
  textoDeMensajes("home.brandStory.ctaLink", "Hecho a mano · enlace", "homepage.brandStory.ctaLink", "portada"),

  textoDeMensajes("home.testimonials.eyebrow", "Testimonios · frase sobre el título", "homepage.testimonials.eyebrow", "portada"),
  textoDeMensajes("home.testimonials.title", "Testimonios · título", "homepage.testimonials.title", "portada"),

  textoDeMensajes("home.reservation.eyebrow", "Apartados · frase sobre el título", "homepage.reservationCTA.eyebrow", "portada"),
  textoDeMensajes("home.reservation.title", "Apartados · título", "homepage.reservationCTA.title", "portada"),
  textoDeMensajes("home.reservation.description", "Apartados · texto", "homepage.reservationCTA.description", "portada", "textarea"),
  textoDeMensajes("home.reservation.ctaButton", "Apartados · botón", "homepage.reservationCTA.ctaButton", "portada"),

  /* ── Quiénes somos ── */
  textoEstatico("about.hero.eyebrow", "Encabezado · frase sobre el título", a.hero.eyebrow.es, a.hero.eyebrow.en, "quienes-somos"),
  textoEstatico("about.hero.title", "Encabezado · título", a.hero.title.es, a.hero.title.en, "quienes-somos"),
  textoEstatico("about.hero.subtitle", "Encabezado · texto", a.hero.subtitle.es, a.hero.subtitle.en, "quienes-somos", "textarea"),
  textoEstatico("about.story.eyebrow", "Historia · frase sobre el título", a.story.eyebrow.es, a.story.eyebrow.en, "quienes-somos"),
  textoEstatico("about.story.title", "Historia · título", a.story.title.es, a.story.title.en, "quienes-somos"),
  {
    key: "about.story.paragraphs",
    label: "Historia · párrafos",
    help: "Un párrafo por bloque: separa cada uno con una línea en blanco.",
    kind: "textarea",
    bilingual: true,
    group: "quienes-somos",
    section: "textos",
    fallback: a.story.paragraphs.es.join("\n\n"),
    fallbackEn: a.story.paragraphs.en.join("\n\n"),
  },
  textoEstatico("about.values.eyebrow", "Valores · frase sobre el título", a.values.eyebrow.es, a.values.eyebrow.en, "quienes-somos"),
  textoEstatico("about.values.title", "Valores · título", a.values.title.es, a.values.title.en, "quienes-somos"),
  textoEstatico("about.team.eyebrow", "Equipo · frase sobre el título", a.team.eyebrow.es, a.team.eyebrow.en, "quienes-somos"),
  textoEstatico("about.team.title", "Equipo · título", a.team.title.es, a.team.title.en, "quienes-somos"),
  textoEstatico("about.cta.title", "Cierre · título", a.cta.title.es, a.cta.title.en, "quienes-somos"),
  textoEstatico("about.cta.description", "Cierre · texto", a.cta.description.es, a.cta.description.en, "quienes-somos", "textarea"),
  textoEstatico("about.cta.buttonText", "Cierre · botón", a.cta.buttonText.es, a.cta.buttonText.en, "quienes-somos"),

  /* ── Preguntas frecuentes (las preguntas, en /admin/contenido/faq) ── */
  textoEstatico("faq.hero.eyebrow", "Encabezado · frase sobre el título", f.hero.eyebrow.es, f.hero.eyebrow.en, "faq"),
  textoEstatico("faq.hero.title", "Encabezado · título", f.hero.title.es, f.hero.title.en, "faq"),
  textoEstatico("faq.hero.subtitle", "Encabezado · texto", f.hero.subtitle.es, f.hero.subtitle.en, "faq", "textarea"),
  textoEstatico("faq.searchPlaceholder", "Buscador · texto de ejemplo", f.searchPlaceholder.es, f.searchPlaceholder.en, "faq"),
  textoEstatico("faq.searchingFor", "Buscador · aviso de resultados", f.searchingFor.es, f.searchingFor.en, "faq"),
  textoEstatico("faq.noResults.title", "Sin resultados · título", f.noResults.title.es, f.noResults.title.en, "faq"),
  textoEstatico("faq.noResults.description", "Sin resultados · texto", f.noResults.description.es, f.noResults.description.en, "faq", "textarea"),
  textoEstatico("faq.cta.title", "Cierre · título", f.cta.title.es, f.cta.title.en, "faq"),
  textoEstatico("faq.cta.description", "Cierre · texto", f.cta.description.es, f.cta.description.en, "faq", "textarea"),
  textoEstatico("faq.cta.button", "Cierre · botón", f.cta.button.es, f.cta.button.en, "faq"),

  /* ── Página de contacto ── */
  textoEstatico("contactPage.hero.eyebrow", "Encabezado · frase sobre el título", c.hero.eyebrow.es, c.hero.eyebrow.en, "pagina-contacto"),
  textoEstatico("contactPage.hero.title", "Encabezado · título", c.hero.title.es, c.hero.title.en, "pagina-contacto"),
  textoEstatico("contactPage.hero.subtitle", "Encabezado · texto", c.hero.subtitle.es, c.hero.subtitle.en, "pagina-contacto", "textarea"),
];

export const SITE_SETTING_DEFS: SettingDef[] = [
  /* ── Contacto ── */
  {
    key: "contact.email",
    label: "Correo de contacto",
    help: "El que se muestra en el sitio y recibe los mensajes del formulario.",
    kind: "email",
    group: "contacto",
    section: "identidad",
    fallback: d.email,
  },
  {
    key: "contact.phone",
    label: "Teléfono (para marcar)",
    help: "Con lada internacional, sin espacios ni paréntesis. Ej: +526691234567",
    kind: "tel",
    group: "contacto",
    section: "identidad",
    fallback: d.phone,
  },
  {
    key: "contact.phoneDisplay",
    label: "Teléfono (como se muestra)",
    help: "La forma legible, con espacios. Ej: +52 669 123 4567",
    kind: "text",
    group: "contacto",
    section: "identidad",
    fallback: d.phoneDisplay,
  },
  {
    key: "contact.hours",
    label: "Horarios",
    kind: "text",
    bilingual: true,
    group: "contacto",
    section: "identidad",
    fallback: d.hours.es,
    fallbackEn: d.hours.en,
  },

  /* ── Dirección ── */
  {
    key: "address.street",
    label: "Calle y número",
    kind: "text",
    group: "direccion",
    section: "identidad",
    fallback: d.address.street,
  },
  {
    key: "address.neighborhood",
    label: "Colonia",
    kind: "text",
    group: "direccion",
    section: "identidad",
    fallback: d.address.neighborhood,
  },
  {
    key: "address.city",
    label: "Ciudad y estado",
    kind: "text",
    group: "direccion",
    section: "identidad",
    fallback: d.address.city,
  },
  {
    key: "address.postalCode",
    label: "Código postal",
    kind: "text",
    group: "direccion",
    section: "identidad",
    fallback: d.address.postalCode,
  },
  {
    key: "address.country",
    label: "País",
    kind: "text",
    bilingual: true,
    group: "direccion",
    section: "identidad",
    fallback: d.address.country.es,
    fallbackEn: d.address.country.en,
  },

  /* ── Redes ── */
  {
    key: "social.instagram.handle",
    label: "Instagram: nombre visible",
    kind: "text",
    group: "redes",
    section: "identidad",
    fallback: d.social.instagram.handle,
  },
  {
    key: "social.instagram.url",
    label: "Instagram: dirección",
    kind: "url",
    group: "redes",
    section: "identidad",
    fallback: d.social.instagram.url,
  },
  {
    key: "social.facebook.handle",
    label: "Facebook: nombre visible",
    kind: "text",
    group: "redes",
    section: "identidad",
    fallback: d.social.facebook.handle,
  },
  {
    key: "social.facebook.url",
    label: "Facebook: dirección",
    kind: "url",
    group: "redes",
    section: "identidad",
    fallback: d.social.facebook.url,
  },

  /* ── Imágenes de marca ── */
  {
    key: "brand.logo",
    label: "Logotipo",
    help: "Se muestra en el encabezado y el pie. Si lo dejas vacío, se usa el logotipo dibujado del sitio. Conviene PNG o SVG con fondo transparente.",
    kind: "image",
    group: "imagenes",
    section: "identidad",
    fallback: "",
  },
  {
    key: "brand.favicon",
    label: "Favicon",
    help: "El iconito de la pestaña del navegador. Cuadrado, idealmente 512×512.",
    kind: "image",
    group: "imagenes",
    section: "identidad",
    fallback: "",
  },
  {
    key: "brand.ogImage",
    label: "Imagen al compartir",
    help: "La que se ve cuando alguien comparte un enlace de la tienda en WhatsApp o redes. Horizontal, idealmente 1200×630.",
    kind: "image",
    group: "imagenes",
    section: "identidad",
    fallback: "",
  },

  // Los textos del sitio (portada, Quiénes somos, Contacto).
  ...TEXT_DEFS,
];

/** Los nombres de los grupos, para los encabezados del panel. */
export const SETTING_GROUP_LABELS: Record<SettingGroup, string> = {
  contacto: "Contacto",
  direccion: "Dirección",
  redes: "Redes sociales",
  imagenes: "Imágenes de marca",
  portada: "Portada",
  "quienes-somos": "Quiénes somos",
  "pagina-contacto": "Página de contacto",
  faq: "Preguntas frecuentes",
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

/* ──────────────── Inyectar los textos guardados en las traducciones ────────────────
 *
 * POR QUÉ ASÍ
 * Los textos de la portada los piden ocho componentes distintos con
 * useTranslations("homepage.…"). Pasarlos como props obligaría a tocar todos
 * esos componentes y a enhebrar props por media aplicación.
 *
 * En lugar de eso, el layout toma las traducciones del idioma y le sobrepone
 * lo que haya guardado en el panel ANTES de entregarlas. Los componentes no
 * cambian una línea y siguen funcionando igual; simplemente reciben el texto
 * del panel donde exista.
 *
 * Solo se sobrescribe lo que tiene valor: un campo vacío deja intacta la
 * traducción original, que es justamente el respaldo.
 */

/** Copia el objeto de mensajes con un texto reemplazado en su ruta. */
function setIn(
  target: Record<string, unknown>,
  path: string,
  value: string,
): void {
  const partes = path.split(".");
  const ultima = partes.pop();
  if (!ultima) return;

  let nodo: Record<string, unknown> = target;
  for (const parte of partes) {
    const siguiente = nodo[parte];
    // Se clona cada nivel para no modificar el objeto de traducciones
    // original, que Next.js reutiliza entre peticiones.
    const clon: Record<string, unknown> =
      siguiente && typeof siguiente === "object"
        ? { ...(siguiente as Record<string, unknown>) }
        : {};
    nodo[parte] = clon;
    nodo = clon;
  }
  nodo[ultima] = value;
}

/**
 * Las traducciones del idioma con los textos del panel ya aplicados.
 *
 * `messages` es lo que devuelve getMessages() de next-intl.
 */
export async function applySiteTextOverrides<T extends Record<string, unknown>>(
  messages: T,
  locale: string,
): Promise<T> {
  const settings = await getSiteSettings();

  // Solo los campos que corresponden a un texto de messages.json.
  const conRuta = SITE_SETTING_DEFS.filter((def) => def.messagePath);
  if (conRuta.length === 0) return messages;

  const copia: Record<string, unknown> = { ...messages };
  let huboCambios = false;

  for (const def of conRuta) {
    const valor = settings.get(def.key, locale);
    // Si coincide con el respaldo no hace falta tocar nada.
    const respaldo = locale === "en" ? (def.fallbackEn ?? def.fallback) : def.fallback;
    if (!valor || valor === respaldo) continue;

    setIn(copia, def.messagePath!, valor);
    huboCambios = true;
  }

  return (huboCambios ? copia : messages) as T;
}
