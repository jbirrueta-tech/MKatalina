-- ============================================================================
--  Envíos por paquetería en la base de datos (Fase 13 · Etapa 10)
-- ============================================================================
--
--  QUÉ HACE, EN ORDEN
--    1. Crea las tablas de CONFIGURACIÓN (zonas, métodos, tarifas y
--       paqueterías) y las de SEGUIMIENTO (envíos y su historial).
--    2. Las llena con lo que hoy estaba escrito en el código
--       (src/lib/shipping-rates.ts y shipping-carriers.ts), con los MISMOS
--       precios. El día que se aplica, el checkout cobra exactamente igual.
--    3. Vacía los pedidos, apartados y reseñas, que hasta hoy eran pruebas
--       (decisión de la tienda; el stock no se ajusta).
--    4. Borra las columnas viejas de "orders" y "reservations" (carrier,
--       trackingNumber, shippedAt, deliveredAt), que ya no usa el código.
--
--  Todo corre en una sola transacción (prisma migrate deploy): si algo
--  falla, no se aplica nada y la tienda sigue como estaba.
-- ============================================================================

-- ─────────────────────────── 1) Tablas ───────────────────────────

CREATE TYPE "ShipmentStatus" AS ENUM ('PREPARANDO', 'ENVIADO', 'EN_TRANSITO', 'EN_REPARTO', 'ENTREGADO', 'INCIDENCIA');

CREATE TABLE "shipping_zones" (
    "id" TEXT NOT NULL,
    "nameEs" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "countries" TEXT[],
    "isFallback" BOOLEAN NOT NULL DEFAULT false,
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "shipping_zones_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "carriers" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "nameEs" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "trackingUrlTemplate" TEXT,
    "needsTracking" BOOLEAN NOT NULL DEFAULT true,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "carriers_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "shipping_methods" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "nameEs" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "minDays" INTEGER,
    "maxDays" INTEGER,
    "postalCodePrefixes" TEXT[],
    "defaultCarrierId" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "shipping_methods_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "shipping_rates" (
    "id" TEXT NOT NULL,
    "methodId" TEXT NOT NULL,
    "zoneId" TEXT NOT NULL,
    "price" INTEGER NOT NULL,

    CONSTRAINT "shipping_rates_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "shipments" (
    "id" TEXT NOT NULL,
    "orderId" TEXT,
    "reservationId" TEXT,
    "status" "ShipmentStatus" NOT NULL DEFAULT 'PREPARANDO',
    "carrierId" TEXT,
    "trackingNumber" TEXT,
    "shippedAt" TIMESTAMP(3),
    "estimatedDeliveryAt" DATE,
    "deliveredAt" TIMESTAMP(3),
    "labelCost" INTEGER,
    "labelStoragePath" TEXT,
    "labelFileName" TEXT,
    "internalNotes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "shipments_pkey" PRIMARY KEY ("id"),
    -- Cada envío pertenece a UN pedido o a UN apartado, nunca a los dos ni a
    -- ninguno. (Prisma no sabe declarar esta regla; por eso va aquí.)
    CONSTRAINT "shipments_owner_check" CHECK (("orderId" IS NULL) <> ("reservationId" IS NULL)),
    -- Los montos nunca son negativos.
    CONSTRAINT "shipments_labelCost_check" CHECK ("labelCost" IS NULL OR "labelCost" >= 0)
);

CREATE TABLE "shipment_events" (
    "id" TEXT NOT NULL,
    "shipmentId" TEXT NOT NULL,
    "status" "ShipmentStatus" NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "note" TEXT,
    "notifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "shipment_events_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "shipping_rates" ADD CONSTRAINT "shipping_rates_price_check" CHECK ("price" >= 0);

CREATE UNIQUE INDEX "carriers_slug_key" ON "carriers"("slug");
CREATE UNIQUE INDEX "shipping_methods_slug_key" ON "shipping_methods"("slug");
CREATE UNIQUE INDEX "shipping_rates_methodId_zoneId_key" ON "shipping_rates"("methodId", "zoneId");
CREATE INDEX "shipping_rates_zoneId_idx" ON "shipping_rates"("zoneId");
CREATE UNIQUE INDEX "shipments_orderId_key" ON "shipments"("orderId");
CREATE UNIQUE INDEX "shipments_reservationId_key" ON "shipments"("reservationId");
CREATE INDEX "shipments_status_idx" ON "shipments"("status");
CREATE INDEX "shipment_events_shipmentId_occurredAt_idx" ON "shipment_events"("shipmentId", "occurredAt");

ALTER TABLE "shipping_methods" ADD CONSTRAINT "shipping_methods_defaultCarrierId_fkey" FOREIGN KEY ("defaultCarrierId") REFERENCES "carriers"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "shipping_rates" ADD CONSTRAINT "shipping_rates_methodId_fkey" FOREIGN KEY ("methodId") REFERENCES "shipping_methods"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "shipping_rates" ADD CONSTRAINT "shipping_rates_zoneId_fkey" FOREIGN KEY ("zoneId") REFERENCES "shipping_zones"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_reservationId_fkey" FOREIGN KEY ("reservationId") REFERENCES "reservations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "shipments" ADD CONSTRAINT "shipments_carrierId_fkey" FOREIGN KEY ("carrierId") REFERENCES "carriers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "shipment_events" ADD CONSTRAINT "shipment_events_shipmentId_fkey" FOREIGN KEY ("shipmentId") REFERENCES "shipments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Como el resto de las tablas: RLS activo y sin políticas. La tienda entra
-- con Prisma (rol postgres), así que nadie puede leerlas con la llave
-- pública de Supabase. Importa sobre todo en "shipments": guarda el costo
-- real de la guía y notas internas.
ALTER TABLE "shipping_zones" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "carriers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "shipping_methods" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "shipping_rates" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "shipments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "shipment_events" ENABLE ROW LEVEL SECURITY;

-- ───────────── 2) Configuración inicial = lo que estaba en el código ─────────────
-- Ids legibles a propósito: así se reconocen en la base. Los registros que
-- se creen desde el panel reciben un UUID.

-- Paqueterías (antes: src/lib/shipping-carriers.ts).
INSERT INTO "carriers" ("id", "slug", "nameEs", "nameEn", "trackingUrlTemplate", "needsTracking", "position", "updatedAt") VALUES
  -- Estafeta no publica un enlace directo a una guía: se abre su página de
  -- rastreo y se le pide al cliente pegar el número (por eso no lleva {guia}).
  ('carrier-estafeta', 'estafeta', 'Estafeta', 'Estafeta', 'https://www.estafeta.com/rastrear-envio', true, 0, CURRENT_TIMESTAMP),
  ('carrier-dhl', 'dhl', 'DHL', 'DHL', 'https://www.dhl.com/mx-es/home/rastreo.html?tracking-id={guia}&submit=1', true, 1, CURRENT_TIMESTAMP),
  ('carrier-local', 'local', 'Entrega local en Mazatlán', 'Local delivery in Mazatlán', NULL, false, 2, CURRENT_TIMESTAMP);

-- Zonas (antes: ZONES en src/lib/shipping-rates.ts; guía DHL Express
-- México 2026). DHL usa códigos propios para algunas islas del Caribe
-- (XB, XC, XN, XY, XE, XM); aquí van con su código ISO (BQ, CW, KN, BL, SX, MF).
INSERT INTO "shipping_zones" ("id", "nameEs", "nameEn", "countries", "isFallback", "position", "updatedAt") VALUES
  ('zone-mx', 'México', 'Mexico', ARRAY['MX'], false, 0, CURRENT_TIMESTAMP),
  ('zone-1', 'Norteamérica', 'North America', ARRAY['CA','US','PR'], false, 1, CURRENT_TIMESTAMP),
  ('zone-2', 'Latinoamérica', 'Latin America', ARRAY['AR','BZ','BO','BR','CL','CO','CR','EC','SV','GT','HN','NI','PA','PY','PE','UY','VE'], false, 2, CURRENT_TIMESTAMP),
  ('zone-3', 'Caribe', 'Caribbean', ARRAY['AI','AG','AW','BS','BB','BM','BQ','KY','CW','DM','GD','GP','GY','GF','HT','TC','VG','VI','JM','MQ','MS','BL','KN','SX','MF','VC','LC','SR','TT','DO'], false, 3, CURRENT_TIMESTAMP),
  ('zone-4', 'Europa', 'Europe', ARRAY['DE','AD','BE','AT','BG','CY','HR','DK','SK','SI','ES','EE','FI','FR','GR','GG','HU','IS','IT','LV','LI','LT','LU','MT','MC','NO','NL','PL','PT','GB','CZ','RO','IE','SM','SE','CH','VA'], false, 4, CURRENT_TIMESTAMP),
  ('zone-5', 'Asia-Pacífico', 'Asia-Pacific', ARRAY['AU','CN','KR','HK','IN','JP','MY','NZ','PH','SG','TW','TH','VN'], false, 5, CURRENT_TIMESTAMP),
  -- "Resto del mundo": cualquier país que no esté en otra zona.
  ('zone-6', 'Resto del mundo', 'Rest of the world', ARRAY[]::TEXT[], true, 6, CURRENT_TIMESTAMP);

-- Métodos (antes: METHOD_TEXT en src/lib/shipping-rates.ts). Los slugs son
-- los mismos que ya guardan los pedidos viejos.
INSERT INTO "shipping_methods" ("id", "slug", "nameEs", "nameEn", "minDays", "maxDays", "postalCodePrefixes", "defaultCarrierId", "isActive", "position", "updatedAt") VALUES
  ('method-estandar', 'estandar', 'Envío estándar', 'Standard shipping', 3, 5, ARRAY[]::TEXT[], NULL, true, 0, CURRENT_TIMESTAMP),
  ('method-express', 'express', 'Envío express', 'Express shipping', 1, 2, ARRAY[]::TEXT[], NULL, true, 1, CURRENT_TIMESTAMP),
  ('method-internacional', 'internacional', 'Envío internacional DHL Express', 'International shipping · DHL Express', 2, 5, ARRAY[]::TEXT[], 'carrier-dhl', true, 2, CURRENT_TIMESTAMP),
  -- NUEVO: entrega local en Mazatlán, limitada a los códigos postales que
  -- empiezan con 820 y 821. Nace INACTIVA y en $0: se activa desde el panel
  -- después de ponerle precio y revisar los códigos postales.
  ('method-local', 'local', 'Entrega local en Mazatlán', 'Local delivery in Mazatlán', 0, 1, ARRAY['820','821'], 'carrier-local', false, 3, CURRENT_TIMESTAMP);

-- Tarifas en pesos (antes: NATIONAL_PRICES y ZONES).
INSERT INTO "shipping_rates" ("id", "methodId", "zoneId", "price") VALUES
  ('rate-estandar-mx', 'method-estandar', 'zone-mx', 99),
  ('rate-express-mx', 'method-express', 'zone-mx', 199),
  ('rate-local-mx', 'method-local', 'zone-mx', 0),
  ('rate-internacional-1', 'method-internacional', 'zone-1', 1190),
  ('rate-internacional-2', 'method-internacional', 'zone-2', 1590),
  ('rate-internacional-3', 'method-internacional', 'zone-3', 1690),
  ('rate-internacional-4', 'method-internacional', 'zone-4', 1790),
  ('rate-internacional-5', 'method-internacional', 'zone-5', 2090),
  ('rate-internacional-6', 'method-internacional', 'zone-6', 3190);

-- ───────────── 3) Vaciar los pedidos, apartados y reseñas de PRUEBA ─────────────
-- Decisión de la tienda (diciembre 2026): todo lo que hay hasta hoy son
-- ejemplos y pruebas, así que la tienda arranca con estas tablas vacías.
--   - El inventario (products.stock) NO se ajusta: la tienda lo captura a mano.
--   - La configuración de envíos de arriba, los productos, los clientes, el
--     carrito y la lista de deseos NO se tocan.
-- Como migración, corre UNA sola vez por base: en una base nueva no hay nada
-- que borrar y no hace nada.
-- Por eso tampoco se pasan guías viejas a la tabla "shipments": se borran
-- junto con sus pedidos.

DELETE FROM "reviews";
DELETE FROM "order_items";
DELETE FROM "orders";
DELETE FROM "reservations";

-- ───────────── 4) Quitar las columnas viejas ─────────────

ALTER TABLE "orders" DROP COLUMN "carrier",
DROP COLUMN "deliveredAt",
DROP COLUMN "shippedAt",
DROP COLUMN "trackingNumber";

ALTER TABLE "reservations" DROP COLUMN "carrier",
DROP COLUMN "shippedAt",
DROP COLUMN "trackingNumber";
