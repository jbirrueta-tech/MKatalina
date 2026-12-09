/**
 * ============================================================================
 *  MKatalina · Aplicar migraciones antes de compilar
 * ============================================================================
 *
 *  POR QUÉ EXISTE
 *  --------------
 *  Hasta diciembre de 2026 el esquema de la base se sincronizaba a mano
 *  (`prisma db push`). Eso provocó una caída: se desplegó código que pedía la
 *  columna `products.sku` a una base que todavía no la tenía. Con migraciones
 *  versionadas, cada deploy aplica lo que falte antes de compilar y el código
 *  nunca va por delante de la base.
 *
 *  QUÉ HACE
 *  --------
 *  Ejecuta `prisma migrate deploy` SOLO en el deploy de producción de Vercel.
 *  `migrate deploy` aplica las migraciones pendientes de prisma/migrations/ y
 *  no genera ninguna nueva; si no hay pendientes, no toca la base.
 *
 *  POR QUÉ SOLO EN PRODUCCIÓN
 *  --------------------------
 *  Preview y producción comparten hoy la misma base. Si los previews también
 *  migraran, una rama en desarrollo cambiaría el esquema de la tienda en vivo.
 *  Mientras no exista una base aparte para preview, solo migra producción.
 *
 *  EN LOCAL
 *  --------
 *  No hace nada (VERCEL_ENV no existe). Para crear una migración nueva después
 *  de editar schema.prisma:
 *
 *      npx prisma migrate dev --name describe_el_cambio
 *
 *  Eso crea la carpeta en prisma/migrations/ y la aplica a tu base local. Al
 *  hacer merge a main, este script la aplica en producción.
 * ============================================================================
 */

import { execSync } from "node:child_process";

const entorno = process.env.VERCEL_ENV;

if (entorno !== "production") {
  console.log(
    `[migrate] Entorno "${entorno ?? "local"}": no se aplican migraciones ` +
      `(solo se aplican en production).`,
  );
  process.exit(0);
}

if (!process.env.DIRECT_URL && !process.env.DATABASE_URL) {
  console.error(
    "[migrate] Falta DATABASE_URL/DIRECT_URL. Revisa las variables de entorno " +
      "del proyecto en Vercel.",
  );
  process.exit(1);
}

console.log("[migrate] Producción: aplicando migraciones pendientes…");

// stdio heredado para que el log de Vercel muestre qué migraciones se aplican.
// Si alguna falla, execSync lanza y el build se detiene ANTES de compilar:
// preferimos un deploy fallido a una tienda en línea contra un esquema viejo.
execSync("prisma migrate deploy", { stdio: "inherit" });

console.log("[migrate] Listo.");
