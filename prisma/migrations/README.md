# Migraciones de la base de datos

Desde diciembre de 2026 el esquema de MKatalina se versiona aquí. Antes se
sincronizaba a mano con `prisma db push`, y eso causó una caída: se desplegó
código que pedía la columna `products.sku` contra una base que todavía no la
tenía.

## Cómo hacer un cambio de esquema

1. Edita `prisma/schema.prisma`.
2. Crea la migración y aplícala a tu base local:

   ```bash
   npm run migrate -- --name describe_el_cambio
   ```

   Esto genera una carpeta nueva en `prisma/migrations/` con su `migration.sql`.

3. Sube la carpeta junto con el cambio de `schema.prisma` en el mismo commit.
   Nunca uno sin el otro: el código y el esquema viajan juntos.

Al hacer merge a `main`, el build de producción ejecuta
`scripts/migrate-deploy.mjs`, que aplica las migraciones pendientes antes de
compilar. Si una migración falla, el deploy se detiene y la tienda sigue con la
versión anterior en lugar de quedar servida contra un esquema incorrecto.

## Qué es `0_init`

Es la foto del esquema tal como existía cuando se adoptaron las migraciones.
En la base que ya tenía ese esquema se registró como aplicada sin ejecutarla;
en una base nueva lo crea todo desde cero.

## Preview comparte base con producción

Hoy los deployments de preview usan las mismas variables que producción, así que
`migrate-deploy.mjs` solo migra cuando `VERCEL_ENV` es `production`. Si en el
futuro se crea una base aparte para preview, se puede quitar esa condición.
