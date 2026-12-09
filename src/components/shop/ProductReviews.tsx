/**
 * ============================================================================
 * PRODUCT REVIEWS — MKATALINA (reseñas reales, solo de quien compró)
 * ============================================================================
 *
 * La sección de reseñas de la ficha de producto. Recibe del servidor:
 *   - initialReviews / initialStats → solo reseñas APROBADAS (la página las
 *     lee con src/lib/reviews-db.ts);
 *   - permission → qué puede hacer quien está viendo la ficha.
 *
 * SEGÚN EL PERMISO SE MUESTRA UNA COSA DISTINTA:
 *   guest      → invitación a entrar o registrarse;
 *   noPurchase → aviso de que las reseñas son de clientas que compraron;
 *   canReview  → el formulario;
 *   pending    → "tu reseña está en revisión";
 *   published  → "ya publicaste tu reseña de esta pieza".
 *
 * El permiso que importa es el del SERVIDOR: la acción submitReview lo
 * vuelve a calcular antes de guardar. Esto de aquí es la interfaz, no la
 * cerradura.
 *
 * AL ENVIAR no se agrega la reseña a la lista: nace pendiente de aprobación
 * en el panel, así que fingir que ya se publicó sería engañoso. Se muestra
 * un aviso de que quedó en revisión.
 *
 * Antes este componente guardaba las reseñas solo en memoria (se perdían al
 * recargar) y la ficha mostraba 16 reseñas inventadas desde el código.
 * ============================================================================
 */

"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Clock, LogIn, ShieldCheck } from "lucide-react";
import { Container } from "@/components/layout/Container";
import { Button } from "@/components/ui/button";
import { ReviewSummary } from "@/components/shop/ReviewSummary";
import { ReviewForm } from "@/components/shop/ReviewForm";
import { ReviewsList } from "@/components/shop/ReviewsList";
import { cn } from "@/lib/utils";
import type { Review, NewReviewInput, ReviewStats } from "@/types/review";
import type { ReviewPermission } from "@/lib/reviews-db";
import { submitReview } from "@/actions/reviews";

interface ProductReviewsProps {
  productSlug: string;
  /**
   * Nombre del producto YA RESUELTO al locale activo (string, no LocalizedString).
   * El padre (productos/[slug]/page.tsx) lo resuelve antes de pasarlo.
   */
  productName: string;
  initialReviews: Review[];
  initialStats: ReviewStats;
  /** Qué puede hacer quien está viendo la ficha (lo calcula el servidor). */
  permission: ReviewPermission;
}

export function ProductReviews({
  productSlug,
  productName,
  initialReviews,
  initialStats,
  permission,
}: ProductReviewsProps) {
  const t = useTranslations("reviews");

  // Las reseñas publicadas no cambian en el navegador: una nueva queda
  // pendiente de aprobación, así que no se agrega a la lista.
  const reviews = initialReviews;
  const stats = initialStats;

  // true cuando la persona acaba de enviar su reseña en esta visita.
  const [justSent, setJustSent] = useState(false);

  /**
   * Envía la reseña al servidor. Devuelve el error para que el formulario lo
   * muestre junto a los campos; si sale bien, se cambia el formulario por el
   * aviso de revisión.
   */
  const handleSubmit = async (input: NewReviewInput) => {
    const res = await submitReview(productSlug, input);
    if (!res.ok) {
      // ReviewForm espera que un fallo se lance, para no limpiar lo escrito.
      throw new Error(res.error);
    }
    setJustSent(true);
  };

  /** Qué va en el lugar del formulario, según el permiso. */
  const renderFormArea = () => {
    if (justSent || permission.state === "pending") return <PendingNotice />;
    if (permission.state === "published") return <AlreadyReviewedNotice />;
    if (permission.state === "canReview") {
      return <ReviewForm productName={productName} onSubmit={handleSubmit} />;
    }
    if (permission.state === "noPurchase") return <BuyersOnlyNotice />;
    return <LoginPrompt />;
  };

  return (
    <section className="border-t border-border" id="reviews">
      <Container>
        <div className="py-16">
          {/* Header de la sección */}
          <header className="text-center mb-10">
            <p className="text-xs uppercase tracking-[0.3em] text-accent mb-3">
              {t("header.eyebrow")}
            </p>
            <h2 className="font-display text-3xl md:text-4xl font-medium">
              {t("header.title")}
              {stats.totalReviews > 0 && (
                <span className="text-muted-foreground ml-2 tabular-nums">
                  ({stats.totalReviews})
                </span>
              )}
            </h2>
          </header>

          {/* Resumen agregado (solo si hay reseñas) */}
          <ReviewSummary stats={stats} />

          {/* Formulario, invitación a entrar o aviso, según el permiso */}
          <div className="py-8">{renderFormArea()}</div>

          {/* Lista de reseñas o estado vacío */}
          {reviews.length > 0 ? (
            <ReviewsList reviews={reviews} />
          ) : (
            <EmptyState />
          )}
        </div>
      </Container>
    </section>
  );
}

/**
 * LoginPrompt — banner para usuarios sin sesión.
 * Textos del namespace reviews.loginPrompt.
 */
function LoginPrompt() {
  const t = useTranslations("reviews.loginPrompt");

  return (
    <div
      className={cn(
        "border border-border rounded-md p-8",
        "text-center",
        "bg-muted/30"
      )}
    >
      <LogIn className="h-6 w-6 mx-auto text-accent mb-3" />
      <h3 className="font-display text-xl font-medium mb-2">{t("title")}</h3>
      <p className="text-sm text-muted-foreground max-w-md mx-auto mb-5">
        {t("description")}
      </p>
      <div className="flex flex-col sm:flex-row gap-3 justify-center">
        <Button asChild>
          <Link href="/login">{t("loginButton")}</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/registro">{t("registerButton")}</Link>
        </Button>
      </div>
    </div>
  );
}

/**
 * EmptyState — cuando aún no hay reseñas del producto.
 * Mensaje varía según si el usuario está logueado o no.
 */
function EmptyState() {
  const t = useTranslations("reviews.empty");

  return (
    <div className="py-12 text-center">
      <h3 className="font-display text-xl font-medium mb-2">{t("title")}</h3>
      <p className="text-sm text-muted-foreground max-w-md mx-auto">
        {t("description")}
      </p>
    </div>
  );
}

/**
 * BuyersOnlyNotice — tiene sesión pero no compró esta pieza (o aún no le
 * llega). Se explica el motivo en lugar de esconder el formulario sin más.
 */
function BuyersOnlyNotice() {
  const t = useTranslations("reviews.buyersOnly");

  return (
    <div className="border border-border rounded-md p-8 text-center bg-muted/30">
      <ShieldCheck className="h-6 w-6 mx-auto text-accent mb-3" />
      <h3 className="font-display text-xl font-medium mb-2">{t("title")}</h3>
      <p className="text-sm text-muted-foreground max-w-md mx-auto">
        {t("description")}
      </p>
    </div>
  );
}

/** PendingNotice — ya envió su reseña y está esperando aprobación. */
function PendingNotice() {
  const t = useTranslations("reviews.pending");

  return (
    <div className="border border-border rounded-md p-8 text-center bg-muted/30">
      <Clock className="h-6 w-6 mx-auto text-accent mb-3" />
      <h3 className="font-display text-xl font-medium mb-2">{t("title")}</h3>
      <p className="text-sm text-muted-foreground max-w-md mx-auto">
        {t("description")}
      </p>
    </div>
  );
}

/** AlreadyReviewedNotice — su reseña ya está publicada en esta ficha. */
function AlreadyReviewedNotice() {
  const t = useTranslations("reviews.alreadyReviewed");

  return (
    <div className="border border-border rounded-md p-8 text-center bg-muted/30">
      <ShieldCheck className="h-6 w-6 mx-auto text-accent mb-3" />
      <h3 className="font-display text-xl font-medium mb-2">{t("title")}</h3>
      <p className="text-sm text-muted-foreground max-w-md mx-auto">
        {t("description")}
      </p>
    </div>
  );
}
