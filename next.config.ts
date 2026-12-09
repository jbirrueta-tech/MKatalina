/**
 * ============================================================================
 *  MKatalina · Configuración de Next.js
 * ============================================================================
 *
 *  - next-intl: el plugin conecta la configuración de idiomas (src/i18n).
 *
 *  - images.remotePatterns (NUEVO, Fase 13 · Etapa 2):
 *    <Image> de Next.js solo optimiza imágenes de dominios autorizados aquí.
 *    Autorizamos ÚNICAMENTE la carpeta pública del bucket "product-images" de
 *    tu proyecto de Supabase, donde el panel sube las fotos de productos.
 *    Sin esto, una foto subida daría el error "hostname is not configured".
 *
 *    El dominio se lee de NEXT_PUBLIC_SUPABASE_URL (Next.js carga el .env
 *    antes de leer este archivo; en Vercel viene de sus variables). Si por
 *    alguna razón faltara, se usa el dominio de tu proyecto como respaldo.
 *
 *  - redirects (NUEVO): el tipo de producto "Gargantillas" pasó a llamarse
 *    "Chokers" y su página se movió de /gargantillas a /chokers. La dirección
 *    vieja responde con una redirección PERMANENTE (301) para no perder el
 *    posicionamiento en Google ni romper enlaces y favoritos.
 *
 *  Si cambias este archivo, REINICIA `npm run dev`: no se recarga solo.
 * ============================================================================
 */

import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

/** Dominio de Supabase (ej. "odylqbhkokulqffwniuz.supabase.co"). */
const supabaseHost = process.env.NEXT_PUBLIC_SUPABASE_URL
  ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname
  : "odylqbhkokulqffwniuz.supabase.co";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: supabaseHost,
        // Solo los archivos públicos de ESTE bucket, nada más del dominio.
        pathname: "/storage/v1/object/public/product-images/**",
      },
    ],
  },

  /**
   * Direcciones viejas que deben seguir funcionando.
   *
   * /gargantillas → /chokers, con 301 (permanent: true), en los dos idiomas
   * y también sin prefijo de idioma (next-intl redirige "/" al idioma que
   * corresponda). Se conserva lo que venga después, por si algún día hay
   * subpáginas: /gargantillas/terciopelo → /chokers/terciopelo.
   */
  async redirects() {
    return [
      {
        source: "/:locale(es|en)/gargantillas",
        destination: "/:locale/chokers",
        permanent: true,
      },
      {
        source: "/:locale(es|en)/gargantillas/:path*",
        destination: "/:locale/chokers/:path*",
        permanent: true,
      },
      {
        source: "/gargantillas",
        destination: "/chokers",
        permanent: true,
      },
      {
        source: "/gargantillas/:path*",
        destination: "/chokers/:path*",
        permanent: true,
      },
    ];
  },
};

export default withNextIntl(nextConfig);