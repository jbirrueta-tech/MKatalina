/**
 * ============================================================================
 * SEO HELPERS — MKATALINA (rebrand: constantes globales actualizadas)
 * ============================================================================
 *
 * Cambios respecto a la versión anterior:
 *   - SITE_URL: "https://katalina.mx" → "https://mkatalina.mx"
 *   - SITE_NAME: "Katalina" → "MKatalina"
 *   - SITE_DESCRIPTION: ahora menciona "MKatalina" implícitamente (es la
 *     descripción del sitio, no menciona el nombre directo pero es info
 *     del sitio rebrandeado)
 *   - TWITTER_HANDLE: ya no se usa (no hay cuenta de X)
 *
 * Lo que NO cambia:
 *   - SITE_LOCALE y SITE_LANG (sigue siendo es_MX / es-MX)
 *   - GOOGLE_SITE_VERIFICATION (sigue vacío hasta producción)
 *   - absoluteUrl() function (sin cambios)
 *
 * ─── IMPACTO DE ESTOS CAMBIOS ──────────────────────────────────────────
 *
 * SITE_URL afecta:
 *   - sitemap.xml: todas las URLs incluyen este prefijo
 *   - Open Graph URLs (preview en WhatsApp/Twitter/Facebook)
 *   - canonical URLs en metadata
 *   - Structured data @id en JSON-LD
 *   - absoluteUrl() helper que se usa en TODA la app
 *
 * SITE_NAME afecta:
 *   - <title> de páginas
 *   - Open Graph title fallback
 *   - JSON-LD Organization name
 *   - mensajes que usan {siteName} via messages.json
 *
 * TWITTER_HANDLE afecta:
 *   - Twitter Cards meta tag
 *
 * ─── PENDIENTES PARA PRODUCCIÓN ────────────────────────────────────────
 *
 * Cuando llegue el momento de lanzar:
 *   1. HECHO (diciembre 2026): el dominio real es www.mkatalina.com
 *   2. Subir og-default.png al /public/ del proyecto (1200x630)
 *   3. Configurar GOOGLE_SITE_VERIFICATION con el código real de Search Console
 *   4. HECHO (diciembre 2026): no hay cuenta de X; las redes son
 *      Instagram y Facebook
 * ─────────────────────────────────────────────────────────────────────
 * ============================================================================
 */

/**
 * URL canónica del sitio en producción.
 *
 * Es el dominio donde de verdad vive la tienda. De aquí salen el canonical
 * de cada página, las versiones por idioma (hreflang), el og:url, el
 * sitemap y los datos estructurados: si apunta a otro lado, se le está
 * diciendo a Google que la versión buena de cada página está en ese otro
 * sitio, y las páginas reales pueden quedar fuera del índice.
 *
 * Diciembre 2026: estaba en "https://mkatalina.mx", un dominio que NO
 * responde, mientras la tienda se sirve en www.mkatalina.com. Se corrigió.
 * mkatalina.com (sin www) redirige a www.mkatalina.com, así que el canonical
 * es la versión con www: debe haber una sola dirección canónica.
 *
 * Convención: SIN slash al final. Con "https://…/" quedarían URLs con doble
 * slash al concatenar rutas como "/aretes".
 */
export const SITE_URL = "https://www.mkatalina.com";

/**
 * Nombre de la marca. Se usa en titles, OG, structured data.
 */
export const SITE_NAME = "MKatalina";

/**
 * Descripción global del sitio. Aparece como meta description por defecto
 * en páginas que no definen una específica.
 *
 * Nota: el copy NO menciona "MKatalina" explícitamente (es opcional) —
 * describe los productos del sitio. El nombre aparece en el <title>
 * automáticamente vía templates de Next metadata.
 */
export const SITE_DESCRIPTION =
  "Joyería artesanal mexicana hecha a mano. Aretes, collares, pulseras y chokers en plata 925, oro rosa y piedras naturales.";

/**
 * Locale del sitio. Por ahora español de México únicamente.
 * En Fase 12 con next-intl se extenderá a múltiples locales.
 */
export const SITE_LOCALE = "es_MX";
export const SITE_LANG = "es-MX";

/**
 * Imagen Open Graph por defecto.
 * Apunta a /og-default.png en /public/.
 *
 * Importante: cuando regeneres esta imagen (con el branding nuevo de
 * MKatalina), debes mantener el nombre del archivo o actualizar esta
 * constante.
 */
export const OG_DEFAULT_IMAGE = `${SITE_URL}/og-default.png`;

/**
 * Cuenta de X (antes Twitter) de la tienda.
 *
 * MKatalina NO tiene cuenta en X: sus redes son Instagram y Facebook
 * (@mkatalina.mx en las dos). Aquí había un handle inventado,
 * "@mkatalina_mx", que se publicaba en cada página como la cuenta oficial
 * del sitio; al compartir un enlace, X lo mostraba como autor y llevaba a
 * una cuenta que no es de la tienda.
 *
 * Queda en null y las etiquetas de X se publican sin autor (la tarjeta con
 * la imagen y el texto se sigue viendo igual). Si algún día abre cuenta,
 * poner aquí su handle con @ y volver a pasarlo en src/app/[locale]/layout.tsx.
 */
export const TWITTER_HANDLE: string | null = null;

/**
 * Verificación de Google Search Console.
 * Sigue vacío hasta que se configure en producción.
 */
export const GOOGLE_SITE_VERIFICATION = "";

/**
 * absoluteUrl — construye una URL absoluta a partir de un path relativo.
 *
 * Ejemplos:
 *   absoluteUrl("/aretes") → "https://www.mkatalina.com/aretes"
 *   absoluteUrl("/")       → "https://www.mkatalina.com"
 *   absoluteUrl("aretes")  → "https://www.mkatalina.com/aretes"
 */
export function absoluteUrl(path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  if (normalizedPath === "/") return SITE_URL;
  return `${SITE_URL}${normalizedPath}`;
}