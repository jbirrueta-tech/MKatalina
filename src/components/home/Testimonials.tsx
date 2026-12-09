/**
 * ============================================================================
 * TESTIMONIALS — KATALINA (Fase 12 Turno 3B.3: bilingüe — solo chrome)
 * ============================================================================
 *
 * Cambios respecto a la versión anterior:
 *   - Pasa de Server a Client Component (necesario para useTranslations).
 *   - Eyebrow + título de sección traducidos desde "homepage.testimonials.*".
 *
 * DE DÓNDE SALEN LOS TESTIMONIOS (cambio importante)
 * --------------------------------------------------
 * Antes eran tres testimonios escritos a mano en este archivo: nombres de
 * clientas y textos inventados que se mostraban como opiniones reales. Se
 * eliminaron.
 *
 * Ahora llegan como prop desde la portada (src/app/[locale]/page.tsx), que
 * los lee de la base: reseñas APROBADAS, de 5 estrellas y con texto
 * suficiente (getHomeTestimonials en src/lib/reviews-db.ts). Si todavía no
 * hay ninguna, la sección NO se dibuja: mejor que la portada no tenga
 * testimonios que tenerlos inventados.
 *   - El aria-label del StarRating se construye con t() para que el screen
 *     reader lo lea en el idioma correcto ("X de 5 estrellas" / "X out of
 *     5 stars").
 *
 * Lo que NO cambia (DECISIÓN ARQUITECTURAL):
 *   - Las 3 quotes, autores y productos referenciados SE QUEDAN HARDCODED
 *     EN ESPAÑOL. Razón: son contenido editorial de clientes reales, no
 *     copy de la marca. Es el mismo patrón que usamos con las reviews mock
 *     (review.title, review.comment, review.userName NO se traducen).
 *
 *     Si "María L." dice "Las piezas son una joya..." en español, ese ES
 *     su testimonio real. Traducirlo automáticamente sería:
 *     a) inventar palabras que María nunca dijo
 *     b) editorial inconsistente (¿por qué este testimonio sí y la reseña
 *        de un producto no?)
 *
 *     Cuando integremos backend, cada testimonio podría tener:
 *       - quote: LocalizedString (si el admin curador lo traduce manualmente)
 *       - O quedar en el idioma original del cliente
 *
 * Lo que NO cambia (visual):
 *   - Estructura: 3 cards en desktop, stack en móvil
 *   - Fondo crema sutil (bg-muted/30) para crear "banda" visual
 *   - Estrellas cobre (StarRating)
 *   - Comillas tipográficas en cobre alrededor de cada quote
 *   - Card con border, padding 8, rounded-md
 *
 * ─── PATRÓN PARA EL ARIA-LABEL DEL StarRating ──────────────────────────
 *
 * StarRating es un sub-componente local. Recibe el rating (número) y
 * ahora también recibe el aria-label ya traducido como prop. Razón:
 * StarRating no se renderiza arriba en jerarquía, así que no podemos
 * llamar a useTranslations dentro de Testimonials para pasarle el
 * aria-label ya resuelto.
 *
 * Alternativa rechazada: llamar useTranslations dentro de StarRating
 * también. Funciona, pero estoy pasando t() múltiples veces por el
 * árbol cuando ya tengo el texto resuelto arriba. Es más simple y
 * eficiente pasar el string ya traducido.
 * ─────────────────────────────────────────────────────────────────────
 * ============================================================================
 */

"use client";

import { useTranslations } from "next-intl";
import { Star } from "lucide-react";
import { Container } from "@/components/layout/Container";
import { cn } from "@/lib/utils";

/**
 * Testimonial — un testimonio ya listo para mostrar.
 *
 * Es la misma forma que devuelve getHomeTestimonials: la cita es el texto
 * que escribió la clienta (no se traduce: son sus palabras), el autor es su
 * nombre con la inicial del apellido, y el producto viene ya en el idioma
 * de la visita.
 */
interface Testimonial {
  quote: string;
  author: string;
  product: string;
  rating: number;
}

/**
 * StarRating — sub-componente local para las estrellas.
 *
 * Recibe el rating (número 1-5) y un aria-label ya traducido como string.
 * Esto permite que Testimonials llame a useTranslations una sola vez y
 * pase los textos resueltos hacia abajo.
 */
function StarRating({
  rating,
  ariaLabel,
}: {
  rating: number;
  ariaLabel: string;
}) {
  return (
    <div className="flex gap-0.5" aria-label={ariaLabel}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          className={cn(
            "h-4 w-4",
            star <= rating
              ? "fill-accent text-accent"
              : "fill-none text-muted-foreground"
          )}
          aria-hidden="true"
        />
      ))}
    </div>
  );
}

export function Testimonials({ testimonials }: { testimonials: Testimonial[] }) {
  const t = useTranslations("homepage.testimonials");

  // Sin reseñas publicadas todavía: no se dibuja la sección (ver cabecera).
  if (testimonials.length === 0) return null;

  return (
    <section className="py-24 bg-muted/30">
      <Container>
        {/* Header de sección */}
        <header className="text-center mb-12">
          <p className="text-xs uppercase tracking-[0.3em] text-accent mb-3">
            {t("eyebrow")}
          </p>
          <h2 className="font-display text-4xl md:text-5xl font-medium">
            {t("title")}
          </h2>
        </header>

        {/* Grid: 1 col móvil, 3 cols desktop */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {testimonials.map((testimonial, index) => (
            <div
              key={index}
              className={cn(
                "bg-card p-8",
                "border border-border",
                "rounded-md",
                "flex flex-col gap-4"
              )}
            >
              {/*
               * Estrellas: pasamos el aria-label traducido para que el
               * screen reader lo lea correctamente en cada idioma.
               */}
              <StarRating
                rating={testimonial.rating}
                ariaLabel={t("ratingAriaLabel", { rating: testimonial.rating })}
              />

              {/*
               * Quote con comillas tipográficas en cobre.
               * El texto se queda en español (decisión arquitectural).
               */}
              <blockquote className="text-base text-foreground leading-relaxed flex-1">
                <span className="text-accent text-2xl font-display leading-none mr-1">
                  &ldquo;
                </span>
                {testimonial.quote}
                <span className="text-accent text-2xl font-display leading-none ml-1">
                  &rdquo;
                </span>
              </blockquote>

              {/* Footer: nombre del autor + producto comprado */}
              <footer className="pt-4 border-t border-border">
                <cite className="font-display text-base not-italic text-foreground block">
                  {testimonial.author}
                </cite>
                <p className="text-[11px] uppercase tracking-[0.15em] text-muted-foreground mt-1">
                  {testimonial.product}
                </p>
              </footer>
            </div>
          ))}
        </div>
      </Container>
    </section>
  );
}