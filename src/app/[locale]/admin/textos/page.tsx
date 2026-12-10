/**
 * ============================================================================
 * PAGE: /[locale]/admin/textos — MKATALINA · Textos del sitio
 * ============================================================================
 *
 * Los textos de la portada, de Quiénes somos y del encabezado de Contacto,
 * que antes estaban escritos en el código (messages/es.json, en.json y
 * src/data/static-content.ts).
 *
 * Se separa de /admin/identidad a propósito: juntos serían un formulario
 * interminable. Aquí van los TEXTOS; allá los datos de contacto y las
 * imágenes de marca.
 *
 * Lo que no está aquí son las LISTAS: los valores de la marca, el equipo,
 * las preguntas frecuentes y las secciones de los documentos legales. Esas
 * se agregan, se reordenan y se quitan, así que necesitan su propio modelo y
 * van en la etapa siguiente.
 *
 * force-dynamic: siempre lee lo último de la base.
 * ============================================================================
 */

import { getAdminSiteSettings } from "@/actions/admin-site-settings";
import { SiteSettingsForm } from "@/components/admin/SiteSettingsForm";
import { SITE_SETTING_DEFS, SETTING_GROUP_LABELS } from "@/lib/site-settings";

export const dynamic = "force-dynamic";

export default async function AdminTextsPage() {
  const initial = await getAdminSiteSettings();

  const defs = SITE_SETTING_DEFS.filter((def) => def.section === "textos").map(
    (def) => ({
      key: def.key,
      label: def.label,
      help: def.help,
      kind: def.kind,
      bilingual: def.bilingual,
      group: def.group,
      fallback: def.fallback,
      fallbackEn: def.fallbackEn,
    }),
  );

  return (
    <SiteSettingsForm
      defs={defs}
      groupLabels={SETTING_GROUP_LABELS}
      initial={initial}
      intro="Los textos de la portada, de Quiénes somos y del encabezado de Contacto, en los dos idiomas. Lo que dejes vacío se muestra con el texto que aparece en gris dentro del campo, que es el que el sitio usa hoy."
    />
  );
}
