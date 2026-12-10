-- Datos del sitio editables desde el panel (identidad y contacto).
--
-- Una fila por dato, identificada por su clave: "contact.email",
-- "contact.phone", "brand.logo"… Las claves, sus etiquetas y sus valores de
-- respaldo están declaradas en src/lib/site-settings.ts.
--
-- Tabla genérica a propósito: la lista de datos editables va a crecer
-- conforme se hagan editables más partes del sitio, y así agregar uno nuevo
-- no necesita otra migración.
--
-- Nace VACÍA. Mientras no haya filas, el sitio muestra los valores de
-- respaldo del código, o sea exactamente lo que se ve hoy.

CREATE TABLE "site_settings" (
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL DEFAULT '',
    "valueEn" TEXT NOT NULL DEFAULT '',
    "storagePath" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "site_settings_pkey" PRIMARY KEY ("key")
);
