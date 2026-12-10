-- Activa Row Level Security (RLS) en las 3 tablas que todavía no lo tenían.
--
-- POR QUÉ
-- -------
-- Supabase expone automáticamente cada tabla del schema `public` en su API
-- REST. Sin RLS, cualquiera que tenga la llave pública
-- (NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, que va en el navegador y es
-- visible para cualquier visitante) podría leer y MODIFICAR estas tablas
-- directamente, sin pasar por la tienda:
--
--   · site_settings  → datos de contacto, logo, aviso de impuestos…
--                      (alguien podría cambiar el correo o teléfono del sitio)
--   · site_sections  → textos editables de la portada, FAQ, etc.
--   · _prisma_migrations → historial de migraciones (alterarlo puede hacer
--                          que un deploy aplique o salte migraciones de más)
--
-- Las tablas site_settings y site_sections se crearon con migraciones de
-- Prisma DESPUÉS de la migración manual "enable_rls_all_public_tables"
-- (9 dic 2026), por eso se quedaron sin RLS. _prisma_migrations nunca lo tuvo.
--
-- POR QUÉ NO SE AGREGAN POLÍTICAS
-- -------------------------------
-- Es el mismo criterio que el resto de las tablas: RLS activado y CERO
-- políticas = la API pública no puede leer ni escribir nada. La tienda no se
-- ve afectada porque NO usa la API pública para estas tablas: las lee y
-- escribe con Prisma, que se conecta con el rol `postgres`. Ese rol es el
-- dueño de las tablas y tiene BYPASSRLS, así que RLS no le aplica
-- (verificado en producción el 10 dic 2026, igual que en products u orders).
--
-- Tampoco afecta a `prisma migrate deploy`: escribe en _prisma_migrations con
-- ese mismo rol `postgres`.
--
-- No se usa FORCE ROW LEVEL SECURITY a propósito: eso sí obligaría al dueño
-- (Prisma) a cumplir RLS y, sin políticas, la tienda dejaría de funcionar.
--
-- Es idempotente: si RLS ya estuviera activado, ENABLE no hace nada.

ALTER TABLE "site_settings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "site_sections" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "_prisma_migrations" ENABLE ROW LEVEL SECURITY;
