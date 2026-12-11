-- ============================================================================
--  Zonas de envío activables (Fase 13 · Etapa 10B)
-- ============================================================================
--  Una zona desactivada deja de ofrecer envío a sus países: el checkout le
--  avisa al cliente y le ofrece guardar su pedido como apartados. Todas las
--  zonas existentes quedan ACTIVAS (default true), así que nada cambia al
--  aplicar esta migración.
-- ============================================================================

ALTER TABLE "shipping_zones" ADD COLUMN "isActive" BOOLEAN NOT NULL DEFAULT true;
