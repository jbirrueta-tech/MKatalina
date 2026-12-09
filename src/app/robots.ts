/**
 * ============================================================================
 * ROBOTS — KATALINA
 * ============================================================================
 *
 * Genera /robots.txt automáticamente.
 *
 * El archivo robots.txt es la primera cosa que un crawler (Google, Bing,
 * etc.) lee al visitar tu sitio. Le dice qué puede y qué no puede indexar.
 *
 * Cómo funciona:
 *   - Allow: páginas que sí pueden indexar (default es allow todo)
 *   - Disallow: páginas que NO deben indexar
 *   - Sitemap: dónde está el sitemap.xml
 *
 * IMPORTANTE: robots.txt es una "sugerencia". Crawlers respetuosos
 * (Google, Bing) lo respetan. Crawlers maliciosos lo ignoran.
 * Para bloqueo real, necesitas autenticación, no solo robots.
 *
 * Qué bloqueamos (rastreo):
 *   - /api/*: endpoints de la aplicación, no son páginas
 *   - /_next/*: archivos internos de Next.js
 *
 * Qué permitimos:
 *   - Todo lo demás. Las páginas privadas (carrito, checkout, entrar,
 *     registrarse, cuenta, panel) SÍ se dejan rastrear y llevan "noindex"
 *     en su metadata: es la única forma de que Google las saque del índice,
 *     porque para leer un noindex tiene que poder entrar. Ver
 *     src/lib/private-page-metadata.ts.
 *
 * Sitemap:
 *   Apuntamos al sitemap.xml que generamos en sitemap.ts. Google
 *   automáticamente lee el sitemap mencionado en robots.txt.
 *
 * En Fase 12 con backend:
 *   Podríamos diferenciar por User-Agent para optimizar el crawl budget
 *   por bot. Por ejemplo, dar a Googlebot acceso pleno pero limitar a
 *   crawlers de scrapers maliciosos. Por ahora KISS — una regla para todos.
 * ============================================================================
 */

import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        /**
         * userAgent: "*" significa "todos los crawlers".
         * Si quisiéramos reglas específicas para Googlebot vs Bingbot,
         * usaríamos múltiples objetos en `rules`.
         */
        userAgent: "*",

        /**
         * allow: por defecto todo está permitido. Lo declaramos explícito
         * para claridad.
         */
        allow: "/",

        /**
         * disallow: lo que NO queremos que se RASTREE.
         *
         * Los wildcards (*) cubren patrones (ej. /api/* cubre todos los
         * endpoints).
         */
        /**
         * Solo rutas TÉCNICAS, que no son páginas.
         *
         * Antes aquí estaban listadas las páginas privadas (/carrito,
         * /checkout, /login, /perfil, /wishlist, /mis-pedidos,
         * /mis-apartados…), con dos problemas:
         *
         *   1. Sin el idioma. Las direcciones reales del sitio son
         *      /es/carrito y /en/carrito, así que "/carrito" no las
         *      bloqueaba: la regla no hacía nada.
         *   2. Bloquear el rastreo es lo contrario de lo que hace falta.
         *      Para que Google SAQUE una página del índice tiene que poder
         *      entrar y leer su "noindex"; si se le bloquea, nunca ve la
         *      instrucción y la dirección puede quedar indexada igual.
         *
         * Ahora esas páginas se dejan rastrear y llevan noindex en su
         * metadata (ver src/lib/private-page-metadata.ts).
         */
        disallow: [
          // Endpoints de la aplicación, no páginas.
          "/api/*",

          // Archivos internos de Next.js.
          "/_next/*",
        ],
      },
    ],

    /**
     * Sitemap: dónde está el sitemap.xml.
     *
     * Importante: debe ser URL absoluta.
     */
    sitemap: `${SITE_URL}/sitemap.xml`,

    /**
     * host: URL canónica del sitio.
     *
     * Útil cuando el sitio responde a múltiples dominios (con www, sin www,
     * con http, con https). Le decimos a Google "esta es la versión oficial".
     */
    host: SITE_URL,
  };
}