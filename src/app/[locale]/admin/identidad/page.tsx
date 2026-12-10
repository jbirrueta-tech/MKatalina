/**
 * ============================================================================
 * PAGE: /[locale]/admin/identidad — MKATALINA · Identidad de la tienda
 * ============================================================================
 *
 * Los datos del sitio que antes estaban escritos en el código: correo,
 * teléfono, dirección, horarios, redes e imágenes de marca.
 *
 *   1. SITE_SETTING_DEFS declara qué campos existen y cuál es el valor de
 *      respaldo de cada uno (lo que el sitio muestra hoy).
 *   2. getAdminSiteSettings trae lo que ya se haya guardado.
 *   3. SiteSettingsForm dibuja el formulario a partir de esa declaración, así
 *      que agregar un campo nuevo no necesita tocar la interfaz.
 *
 * force-dynamic: siempre lee lo último de la base.
 * Solo español, como el resto del panel.
 * ============================================================================
 */

import { getAdminSiteSettings } from "@/actions/admin-site-settings";
import { SiteSettingsForm } from "@/components/admin/SiteSettingsForm";
import { SITE_SETTING_DEFS, SETTING_GROUP_LABELS } from "@/lib/site-settings";

export const dynamic = "force-dynamic";

export default async function AdminIdentityPage() {
  const initial = await getAdminSiteSettings();

  /*
   * Las declaraciones se pasan al formulario como datos simples: el
   * formulario es un componente de navegador y site-settings.ts es de
   * servidor (lee la base), así que no puede importarlo.
   */
  const defs = SITE_SETTING_DEFS.filter((def) => def.section === "identidad").map((def) => ({
    key: def.key,
    label: def.label,
    help: def.help,
    kind: def.kind,
    bilingual: def.bilingual,
    group: def.group,
    fallback: def.fallback,
    fallbackEn: def.fallbackEn,
  }));

  return (
    <SiteSettingsForm
      defs={defs}
      groupLabels={SETTING_GROUP_LABELS}
      initial={initial}
      intro="Estos datos se usan en la página de contacto, el pie del sitio, el encabezado y la información que ven Google y las redes sociales. Lo que dejes vacío se muestra con el valor que aparece en gris dentro del campo, que es el que el sitio usa hoy."
    />
  );
}
