-- ============================================================================
--  MKatalina · Migración inicial (baseline)
-- ============================================================================
--  Refleja el esquema que ya existía en la base cuando se adoptaron las
--  migraciones versionadas (diciembre 2026). En las bases que ya tenían este
--  esquema, esta migración se marcó como aplicada sin ejecutarla; en una base
--  nueva, la crea desde cero.
-- ============================================================================

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('PENDIENTE', 'PAGADO', 'PROCESANDO', 'ENVIADO', 'ENTREGADO', 'CANCELADO');

-- CreateEnum
CREATE TYPE "ReservationStatus" AS ENUM ('ACTIVO', 'COMPLETADO', 'EXPIRADO', 'CANCELADO');

-- CreateTable
CREATE TABLE "profiles" (
    "id" uuid NOT NULL,
    "email" text NOT NULL,
    "firstName" text,
    "lastName" text,
    "phone" text,
    "locale" text DEFAULT 'es'::text NOT NULL,
    "role" text DEFAULT 'customer'::text NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL,

    CONSTRAINT "profiles_pkey" PRIMARY KEY (id)
);

-- CreateTable
CREATE TABLE "addresses" (
    "id" text NOT NULL,
    "profileId" uuid NOT NULL,
    "recipientName" text NOT NULL,
    "phone" text NOT NULL,
    "street" text NOT NULL,
    "extNumber" text NOT NULL,
    "intNumber" text,
    "colonia" text NOT NULL,
    "city" text NOT NULL,
    "state" text NOT NULL,
    "postalCode" text NOT NULL,
    "country" text DEFAULT 'MX'::text NOT NULL,
    "isDefault" boolean DEFAULT false NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL,

    CONSTRAINT "addresses_pkey" PRIMARY KEY (id)
);

-- CreateTable
CREATE TABLE "product_types" (
    "id" text NOT NULL,
    "slug" text NOT NULL,
    "nameEs" text NOT NULL,
    "nameEn" text NOT NULL,
    "taglineEs" text,
    "taglineEn" text,
    "descriptionEs" text DEFAULT ''::text NOT NULL,
    "descriptionEn" text DEFAULT ''::text NOT NULL,
    "imageUrl" text,
    "imageStoragePath" text,
    "position" integer DEFAULT 0 NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL,

    CONSTRAINT "product_types_pkey" PRIMARY KEY (id)
);

-- CreateTable
CREATE TABLE "collections" (
    "id" text NOT NULL,
    "slug" text NOT NULL,
    "nameEs" text NOT NULL,
    "nameEn" text NOT NULL,
    "descriptionEs" text DEFAULT ''::text NOT NULL,
    "descriptionEn" text DEFAULT ''::text NOT NULL,
    "imageUrl" text,
    "imageStoragePath" text,
    "position" integer DEFAULT 0 NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL,

    CONSTRAINT "collections_pkey" PRIMARY KEY (id)
);

-- CreateTable
CREATE TABLE "colors" (
    "id" text NOT NULL,
    "slug" text NOT NULL,
    "nameEs" text NOT NULL,
    "nameEn" text NOT NULL,
    "hex" text,
    "position" integer DEFAULT 0 NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL,

    CONSTRAINT "colors_pkey" PRIMARY KEY (id)
);

-- CreateTable
CREATE TABLE "materials" (
    "id" text NOT NULL,
    "slug" text NOT NULL,
    "nameEs" text NOT NULL,
    "nameEn" text NOT NULL,
    "position" integer DEFAULT 0 NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL,

    CONSTRAINT "materials_pkey" PRIMARY KEY (id)
);

-- CreateTable
CREATE TABLE "products" (
    "id" text NOT NULL,
    "slug" text NOT NULL,
    "nameEs" text NOT NULL,
    "nameEn" text NOT NULL,
    "descriptionEs" text NOT NULL,
    "descriptionEn" text NOT NULL,
    "typeId" text,
    "collectionId" text,
    "category" text NOT NULL,
    "material" text NOT NULL,
    "color" text NOT NULL,
    "price" integer NOT NULL,
    "originalPrice" integer,
    "badge" text,
    "stock" integer DEFAULT 0 NOT NULL,
    "isActive" boolean DEFAULT true NOT NULL,
    "lengthCm" double precision,
    "widthCm" double precision,
    "heightCm" double precision,
    "weightG" double precision,
    "dimensionNotesEs" text,
    "dimensionNotesEn" text,
    "careInstructionsEs" text[],
    "careInstructionsEn" text[],
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL,
    "sku" character varying(8),

    CONSTRAINT "products_pkey" PRIMARY KEY (id)
);

-- CreateTable
CREATE TABLE "product_images" (
    "id" text NOT NULL,
    "productId" text NOT NULL,
    "url" text NOT NULL,
    "alt" text DEFAULT ''::text NOT NULL,
    "position" integer DEFAULT 0 NOT NULL,
    "storagePath" text,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,

    CONSTRAINT "product_images_pkey" PRIMARY KEY (id)
);

-- CreateTable
CREATE TABLE "orders" (
    "id" text NOT NULL,
    "profileId" uuid,
    "email" text NOT NULL,
    "phone" text NOT NULL,
    "firstName" text NOT NULL,
    "lastName" text NOT NULL,
    "address" text NOT NULL,
    "addressLine2" text,
    "neighborhood" text NOT NULL,
    "city" text NOT NULL,
    "state" text NOT NULL,
    "postalCode" text NOT NULL,
    "country" text DEFAULT 'MX'::text NOT NULL,
    "notes" text,
    "shippingMethodId" text NOT NULL,
    "shippingLabel" text NOT NULL,
    "shippingCost" integer NOT NULL,
    "subtotal" integer NOT NULL,
    "total" integer NOT NULL,
    "currency" text DEFAULT 'MXN'::text NOT NULL,
    "status" "OrderStatus" DEFAULT 'PAGADO'::"OrderStatus" NOT NULL,
    "locale" text DEFAULT 'es'::text NOT NULL,
    "paypalOrderId" text,
    "carrier" text,
    "trackingNumber" text,
    "shippedAt" timestamp(3) without time zone,
    "deliveredAt" timestamp(3) without time zone,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL,

    CONSTRAINT "orders_pkey" PRIMARY KEY (id)
);

-- CreateTable
CREATE TABLE "order_items" (
    "id" text NOT NULL,
    "orderId" text NOT NULL,
    "productSlug" text NOT NULL,
    "nameSnapshot" text NOT NULL,
    "unitPrice" integer NOT NULL,
    "quantity" integer NOT NULL,
    "lineTotal" integer NOT NULL,
    "imageSnapshot" text,
    "categorySnapshot" text,

    CONSTRAINT "order_items_pkey" PRIMARY KEY (id)
);

-- CreateTable
CREATE TABLE "reservations" (
    "id" text NOT NULL,
    "profileId" uuid NOT NULL,
    "productSnapshot" jsonb NOT NULL,
    "depositAmount" integer NOT NULL,
    "remainingAmount" integer NOT NULL,
    "status" "ReservationStatus" DEFAULT 'ACTIVO'::"ReservationStatus" NOT NULL,
    "deliveryMethod" text,
    "expiresAt" timestamp(3) without time zone NOT NULL,
    "completedAt" timestamp(3) without time zone,
    "paypalOrderId" text,
    "locale" text DEFAULT 'es'::text NOT NULL,
    "completionPaypalOrderId" text,
    "shippingMethodId" text,
    "shippingCost" integer DEFAULT 0 NOT NULL,
    "shippingAddress" jsonb,
    "carrier" text,
    "trackingNumber" text,
    "shippedAt" timestamp(3) without time zone,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL,

    CONSTRAINT "reservations_pkey" PRIMARY KEY (id)
);

-- CreateTable
CREATE TABLE "reviews" (
    "id" text NOT NULL,
    "profileId" uuid NOT NULL,
    "productSlug" text NOT NULL,
    "rating" integer NOT NULL,
    "title" text,
    "body" text NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL,

    CONSTRAINT "reviews_pkey" PRIMARY KEY (id)
);

-- CreateTable
CREATE TABLE "wishlist_items" (
    "id" text NOT NULL,
    "profileId" uuid NOT NULL,
    "productSlug" text NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,

    CONSTRAINT "wishlist_items_pkey" PRIMARY KEY (id)
);

-- CreateTable
CREATE TABLE "cart_items" (
    "id" text NOT NULL,
    "profileId" uuid NOT NULL,
    "productSlug" text NOT NULL,
    "quantity" integer DEFAULT 1 NOT NULL,
    "createdAt" timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    "updatedAt" timestamp(3) without time zone NOT NULL,

    CONSTRAINT "cart_items_pkey" PRIMARY KEY (id)
);

-- CreateTable
CREATE TABLE "_ColorToProduct" (
    "A" text NOT NULL,
    "B" text NOT NULL,

    CONSTRAINT "_ColorToProduct_AB_pkey" PRIMARY KEY ("A", "B")
);

-- CreateTable
CREATE TABLE "_MaterialToProduct" (
    "A" text NOT NULL,
    "B" text NOT NULL,

    CONSTRAINT "_MaterialToProduct_AB_pkey" PRIMARY KEY ("A", "B")
);

-- CreateIndex
CREATE UNIQUE INDEX "profiles_email_key" ON "profiles" USING btree (email);

-- CreateIndex
CREATE INDEX "addresses_profileId_idx" ON "addresses" USING btree ("profileId");

-- CreateIndex
CREATE UNIQUE INDEX "product_types_slug_key" ON "product_types" USING btree (slug);

-- CreateIndex
CREATE UNIQUE INDEX "collections_slug_key" ON "collections" USING btree (slug);

-- CreateIndex
CREATE UNIQUE INDEX "colors_slug_key" ON "colors" USING btree (slug);

-- CreateIndex
CREATE UNIQUE INDEX "materials_slug_key" ON "materials" USING btree (slug);

-- CreateIndex
CREATE UNIQUE INDEX "products_slug_key" ON "products" USING btree (slug);

-- CreateIndex
CREATE UNIQUE INDEX "products_sku_key" ON "products" USING btree (sku);

-- CreateIndex
CREATE INDEX "products_typeId_isActive_idx" ON "products" USING btree ("typeId", "isActive");

-- CreateIndex
CREATE INDEX "products_collectionId_isActive_idx" ON "products" USING btree ("collectionId", "isActive");

-- CreateIndex
CREATE INDEX "products_createdAt_idx" ON "products" USING btree ("createdAt");

-- CreateIndex
CREATE INDEX "product_images_productId_position_idx" ON "product_images" USING btree ("productId", "position");

-- CreateIndex
CREATE INDEX "orders_profileId_idx" ON "orders" USING btree ("profileId");

-- CreateIndex
CREATE INDEX "orders_status_idx" ON "orders" USING btree (status);

-- CreateIndex
CREATE INDEX "order_items_orderId_idx" ON "order_items" USING btree ("orderId");

-- CreateIndex
CREATE INDEX "reservations_profileId_idx" ON "reservations" USING btree ("profileId");

-- CreateIndex
CREATE INDEX "reservations_status_idx" ON "reservations" USING btree (status);

-- CreateIndex
CREATE INDEX "reservations_expiresAt_idx" ON "reservations" USING btree ("expiresAt");

-- CreateIndex
CREATE INDEX "reviews_productSlug_idx" ON "reviews" USING btree ("productSlug");

-- CreateIndex
CREATE UNIQUE INDEX "reviews_profileId_productSlug_key" ON "reviews" USING btree ("profileId", "productSlug");

-- CreateIndex
CREATE INDEX "wishlist_items_profileId_idx" ON "wishlist_items" USING btree ("profileId");

-- CreateIndex
CREATE UNIQUE INDEX "wishlist_items_profileId_productSlug_key" ON "wishlist_items" USING btree ("profileId", "productSlug");

-- CreateIndex
CREATE INDEX "cart_items_profileId_idx" ON "cart_items" USING btree ("profileId");

-- CreateIndex
CREATE UNIQUE INDEX "cart_items_profileId_productSlug_key" ON "cart_items" USING btree ("profileId", "productSlug");

-- CreateIndex
CREATE INDEX "_ColorToProduct_B_index" ON "_ColorToProduct" USING btree ("B");

-- CreateIndex
CREATE INDEX "_MaterialToProduct_B_index" ON "_MaterialToProduct" USING btree ("B");

-- AddForeignKey
ALTER TABLE "addresses" ADD CONSTRAINT "addresses_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profiles"(id) ON UPDATE CASCADE ON DELETE CASCADE;

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "products_typeId_fkey" FOREIGN KEY ("typeId") REFERENCES "product_types"(id) ON UPDATE CASCADE ON DELETE RESTRICT;

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "products_collectionId_fkey" FOREIGN KEY ("collectionId") REFERENCES "collections"(id) ON UPDATE CASCADE ON DELETE SET NULL;

-- AddForeignKey
ALTER TABLE "product_images" ADD CONSTRAINT "product_images_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"(id) ON UPDATE CASCADE ON DELETE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profiles"(id) ON UPDATE CASCADE ON DELETE SET NULL;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"(id) ON UPDATE CASCADE ON DELETE CASCADE;

-- AddForeignKey
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profiles"(id) ON UPDATE CASCADE ON DELETE CASCADE;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profiles"(id) ON UPDATE CASCADE ON DELETE CASCADE;

-- AddForeignKey
ALTER TABLE "wishlist_items" ADD CONSTRAINT "wishlist_items_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profiles"(id) ON UPDATE CASCADE ON DELETE CASCADE;

-- AddForeignKey
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "profiles"(id) ON UPDATE CASCADE ON DELETE CASCADE;

-- AddForeignKey
ALTER TABLE "_ColorToProduct" ADD CONSTRAINT "_ColorToProduct_A_fkey" FOREIGN KEY ("A") REFERENCES "colors"(id) ON UPDATE CASCADE ON DELETE CASCADE;

-- AddForeignKey
ALTER TABLE "_ColorToProduct" ADD CONSTRAINT "_ColorToProduct_B_fkey" FOREIGN KEY ("B") REFERENCES "products"(id) ON UPDATE CASCADE ON DELETE CASCADE;

-- AddForeignKey
ALTER TABLE "_MaterialToProduct" ADD CONSTRAINT "_MaterialToProduct_A_fkey" FOREIGN KEY ("A") REFERENCES "materials"(id) ON UPDATE CASCADE ON DELETE CASCADE;

-- AddForeignKey
ALTER TABLE "_MaterialToProduct" ADD CONSTRAINT "_MaterialToProduct_B_fkey" FOREIGN KEY ("B") REFERENCES "products"(id) ON UPDATE CASCADE ON DELETE CASCADE;
