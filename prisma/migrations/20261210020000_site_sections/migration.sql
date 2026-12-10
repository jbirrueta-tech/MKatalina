-- Listas de contenido del sitio editables desde el panel.
--
-- Para las partes que no son un texto suelto sino una lista que crece: las
-- secciones de Políticas, Privacidad y Términos, las preguntas frecuentes,
-- los valores de la marca y el equipo. Se agregan, se reordenan y se quitan,
-- así que no caben en site_settings, que tiene una fila por clave fija.
--
-- parentId permite listas de dos niveles: en las preguntas frecuentes, la
-- categoría es una fila sin padre y cada pregunta apunta a su categoría.
--
-- Nace VACÍA. Mientras una lista no tenga filas, el sitio muestra la que
-- está hoy en el código, así que no hay que recapturar nada de golpe.

CREATE TABLE "site_sections" (
    "id" TEXT NOT NULL,
    "block" TEXT NOT NULL,
    "parentId" TEXT,
    "position" INTEGER NOT NULL DEFAULT 0,
    "titleEs" TEXT NOT NULL,
    "titleEn" TEXT NOT NULL,
    "subtitleEs" TEXT NOT NULL DEFAULT '',
    "subtitleEn" TEXT NOT NULL DEFAULT '',
    "bodyEs" TEXT NOT NULL DEFAULT '',
    "bodyEn" TEXT NOT NULL DEFAULT '',
    "icon" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "site_sections_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "site_sections_block_position_idx" ON "site_sections"("block", "position");
CREATE INDEX "site_sections_parentId_idx" ON "site_sections"("parentId");
