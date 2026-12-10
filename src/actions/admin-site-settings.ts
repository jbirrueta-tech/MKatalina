/**
 * ============================================================================
 *  MKatalina · Acciones de servidor: DATOS DEL SITIO (panel)
 * ============================================================================
 *
 *  Leer y guardar los datos editables del sitio: contacto, dirección, redes
 *  e imágenes de marca. Las claves y sus valores de respaldo están
 *  declaradas en src/lib/site-settings.ts.
 *
 *    getAdminSiteSettings → lo guardado hoy, clave por clave, para llenar el
 *                           formulario del panel.
 *    saveSiteSettings     → guarda todo el formulario de una vez.
 *
 *  REGLAS QUE SE APLICAN AQUÍ, NO EN EL NAVEGADOR
 *    - solo administradores;
 *    - solo se aceptan claves declaradas: cualquier otra se ignora, para que
 *      nadie llene la tabla con datos inventados;
 *    - un campo vacío se guarda vacío y el sitio usa su respaldo, así que
 *      "borrar" un dato nunca deja un hueco en la tienda.
 *
 *  IMÁGENES
 *  Se suben con la misma maquinaria que las fotos de producto (bucket y
 *  rutas "products/<uuid>.<ext>"), que ya está validada en servidor. El
 *  prefijo es un detalle interno; no vale la pena duplicar la validación de
 *  rutas para distinguir una foto de marca de una de producto.
 *  Al reemplazar una imagen, el archivo anterior se borra del bucket DESPUÉS
 *  de guardar en la base: si el borrado falla, queda un archivo de sobra,
 *  que es mucho mejor que una imagen que la tienda ya no encuentra.
 * ============================================================================
 */

"use server";

import { prisma } from "@/lib/prisma";
import { isCurrentUserAdmin } from "@/lib/auth";
import { SITE_SETTING_DEFS } from "@/lib/site-settings";
import { deleteProductImageFile } from "@/actions/product-images";

const NOT_ADMIN = "Tu cuenta no tiene permiso de administrador.";

/** Un dato tal como lo maneja el formulario. */
export interface SiteSettingValue {
  key: string;
  value: string;
  valueEn: string;
  storagePath: string | null;
}

export async function getAdminSiteSettings(): Promise<SiteSettingValue[]> {
  if (!(await isCurrentUserAdmin())) return [];

  const rows = await prisma.siteSetting.findMany({
    select: { key: true, value: true, valueEn: true, storagePath: true },
  });
  const porClave = new Map(rows.map((r) => [r.key, r]));

  // Se devuelve una entrada por dato DECLARADO, aunque no esté en la base:
  // así el formulario siempre muestra todos los campos.
  return SITE_SETTING_DEFS.map((def) => {
    const row = porClave.get(def.key);
    return {
      key: def.key,
      value: row?.value ?? "",
      valueEn: row?.valueEn ?? "",
      storagePath: row?.storagePath ?? null,
    };
  });
}

export type SaveSiteSettingsResult = { ok: true } | { ok: false; error: string };

export async function saveSiteSettings(
  input: SiteSettingValue[],
): Promise<SaveSiteSettingsResult> {
  if (!(await isCurrentUserAdmin())) return { ok: false, error: NOT_ADMIN };

  const declaradas = new Map(SITE_SETTING_DEFS.map((def) => [def.key, def]));

  // Solo claves declaradas, y sin espacios sobrantes alrededor.
  const limpias = input
    .filter((item) => declaradas.has(item.key))
    .map((item) => ({
      key: item.key,
      value: (item.value ?? "").trim(),
      // Solo los datos bilingües guardan versión en inglés.
      valueEn: declaradas.get(item.key)?.bilingual ? (item.valueEn ?? "").trim() : "",
      storagePath: item.storagePath ?? null,
    }));

  if (limpias.length === 0) return { ok: false, error: "No hay nada que guardar." };

  // Las rutas de las imágenes que había antes, para limpiar las sustituidas.
  const anteriores = new Map(
    (
      await prisma.siteSetting.findMany({
        where: { key: { in: limpias.map((i) => i.key) } },
        select: { key: true, storagePath: true },
      })
    ).map((r) => [r.key, r.storagePath]),
  );

  try {
    // Todo en una transacción: o se guarda el formulario completo, o nada.
    await prisma.$transaction(
      limpias.map((item) =>
        prisma.siteSetting.upsert({
          where: { key: item.key },
          create: item,
          update: {
            value: item.value,
            valueEn: item.valueEn,
            storagePath: item.storagePath,
          },
        }),
      ),
    );
  } catch (error) {
    console.error("saveSiteSettings:", error);
    return { ok: false, error: "No se pudo guardar. Inténtalo de nuevo." };
  }

  // Ya guardado: ahora sí se pueden borrar los archivos que quedaron sueltos.
  for (const item of limpias) {
    const anterior = anteriores.get(item.key);
    if (anterior && anterior !== item.storagePath) {
      await deleteProductImageFile(anterior);
    }
  }

  return { ok: true };
}
