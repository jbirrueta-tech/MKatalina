/**
 * ============================================================================
 * ADMIN REVIEWS TABLE — MKATALINA · Aprobar reseñas
 * ============================================================================
 *
 * La cola de reseñas del panel. La página de servidor le pasa la lista ya
 * leída de la base (pendientes primero) y aquí se puede:
 *
 *   - PUBLICAR una reseña pendiente → aparece en la ficha del producto.
 *   - RETIRAR una publicada → vuelve a pendiente. NO se borra: se puede
 *     volver a publicar cuando quieras.
 *   - BORRAR, con confirmación, para spam, insultos o datos personales. Eso
 *     sí es definitivo, y la clienta podría escribir otra reseña después.
 *
 * Arriba se muestra cuántas están esperando revisión, y un filtro para ver
 * solo las pendientes (lo normal al entrar), solo las publicadas, o todas.
 *
 * Cada acción llama a src/actions/admin-reviews.ts y, si sale bien,
 * actualiza la fila aquí mismo sin recargar la página.
 * Solo español: es el panel interno.
 * ============================================================================
 */

"use client";

import { useMemo, useState } from "react";
import { Star } from "lucide-react";
import { toast } from "sonner";
import {
  deleteReviewItem,
  setReviewApproved,
  type AdminReview,
} from "@/actions/admin-reviews";
import { cn } from "@/lib/utils";

/** Qué subconjunto de la cola se está viendo. */
type Filtro = "pendientes" | "publicadas" | "todas";

export function AdminReviewsTable({
  initialReviews,
}: {
  initialReviews: AdminReview[];
}) {
  const [reviews, setReviews] = useState(initialReviews);
  const [filtro, setFiltro] = useState<Filtro>("pendientes");
  // Qué fila está guardando algo (para desactivar sus botones).
  const [busyId, setBusyId] = useState<string | null>(null);
  // Qué fila pide confirmación para borrar.
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const pendientes = reviews.filter((r) => !r.isApproved).length;

  const visibles = useMemo(() => {
    if (filtro === "pendientes") return reviews.filter((r) => !r.isApproved);
    if (filtro === "publicadas") return reviews.filter((r) => r.isApproved);
    return reviews;
  }, [reviews, filtro]);

  /* ───────────── Acciones ───────────── */

  const handleToggle = async (review: AdminReview) => {
    const publicar = !review.isApproved;
    setBusyId(review.id);
    const res = await setReviewApproved(review.id, publicar);
    setBusyId(null);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setReviews((rows) => rows.map((r) => (r.id === res.review.id ? res.review : r)));
    toast.success(
      publicar
        ? `Reseña publicada en "${review.productName}".`
        : `Reseña retirada de la tienda; queda pendiente.`,
    );
  };

  const handleDelete = async (review: AdminReview) => {
    setConfirmDeleteId(null);
    setBusyId(review.id);
    const res = await deleteReviewItem(review.id);
    setBusyId(null);
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    setReviews((rows) => rows.filter((r) => r.id !== review.id));
    toast.success("Reseña borrada.");
  };

  /* ───────────── Interfaz ───────────── */

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted-foreground">
          Solo las clientas que compraron una pieza y ya la recibieron pueden
          reseñarla, así que todo lo que aparece aquí viene de una compra real.
          Lo que decides es si el texto se publica. Una reseña no se ve en la
          tienda hasta que la publicas, y retirarla no la borra.
        </p>
        {pendientes > 0 && (
          <span className="inline-flex items-center gap-2 rounded-full bg-accent/10 px-3 py-1 text-xs text-accent">
            {pendientes === 1
              ? "1 reseña esperando revisión"
              : `${pendientes} reseñas esperando revisión`}
          </span>
        )}
      </div>

      {/* Filtro */}
      <div className="flex gap-2">
        {(
          [
            ["pendientes", "Pendientes"],
            ["publicadas", "Publicadas"],
            ["todas", "Todas"],
          ] as const
        ).map(([valor, etiqueta]) => (
          <button
            key={valor}
            type="button"
            onClick={() => setFiltro(valor)}
            className={cn(
              "h-9 px-4 rounded-md border text-xs",
              filtro === valor
                ? "border-accent bg-accent/10 text-accent font-medium"
                : "border-border hover:bg-muted",
            )}
          >
            {etiqueta}
          </button>
        ))}
      </div>

      {visibles.length === 0 ? (
        <p className="py-8 text-sm text-muted-foreground">
          {filtro === "pendientes"
            ? "No hay reseñas esperando revisión."
            : filtro === "publicadas"
              ? "Todavía no hay reseñas publicadas."
              : "Aún no hay reseñas. Aparecerán aquí cuando una clienta reseñe una pieza que compró."}
        </p>
      ) : (
        <ul className="space-y-4">
          {visibles.map((review) => {
            const busy = busyId === review.id;
            return (
              <li
                key={review.id}
                className={cn(
                  "border border-border rounded-md p-5 space-y-3",
                  // Pendiente: se distingue de un golpe de vista.
                  !review.isApproved && "bg-muted/20",
                )}
              >
                {/* Pieza, estrellas y estado */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <p className="font-medium">{review.productName}</p>
                    <div className="flex items-center gap-2">
                      <Estrellas rating={review.rating} />
                      <span className="text-xs text-muted-foreground">
                        {new Date(review.createdAt).toLocaleDateString("es-MX", {
                          day: "numeric",
                          month: "long",
                          year: "numeric",
                        })}
                      </span>
                    </div>
                  </div>
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs shrink-0",
                      review.isApproved
                        ? "bg-emerald-500/10 text-emerald-700"
                        : "bg-muted text-muted-foreground",
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "h-1.5 w-1.5 rounded-full",
                        review.isApproved ? "bg-emerald-600" : "bg-muted-foreground/60",
                      )}
                    />
                    {review.isApproved ? "Publicada" : "Pendiente"}
                  </span>
                </div>

                {/* Texto de la reseña */}
                <div className="space-y-1">
                  {review.title && <p className="text-sm font-medium">{review.title}</p>}
                  <p className="text-sm text-muted-foreground whitespace-pre-line">
                    {review.body}
                  </p>
                </div>

                {/* Quién la escribió + acciones */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <p className="text-xs text-muted-foreground">
                    {review.authorName}
                    {review.authorEmail && ` · ${review.authorEmail}`}
                  </p>

                  {confirmDeleteId === review.id ? (
                    <span className="inline-flex items-center gap-2">
                      <span className="text-xs text-muted-foreground">
                        ¿Borrar para siempre?
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDelete(review)}
                        className="h-8 px-3 rounded-md bg-destructive text-xs font-medium text-white hover:opacity-90"
                      >
                        Sí, borrar
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="h-8 px-3 rounded-md border border-border text-xs hover:bg-muted"
                      >
                        No
                      </button>
                    </span>
                  ) : (
                    <span className="inline-flex gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleToggle(review)}
                        className={cn(
                          "h-8 px-3 rounded-md text-xs disabled:opacity-50",
                          review.isApproved
                            ? "border border-border hover:bg-muted"
                            : "bg-accent text-white font-medium hover:opacity-90",
                        )}
                      >
                        {review.isApproved ? "Retirar" : "Publicar"}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirmDeleteId(review.id)}
                        className="h-8 px-3 rounded-md border border-destructive/40 text-xs text-destructive hover:bg-destructive/10 disabled:opacity-50"
                      >
                        Borrar
                      </button>
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** Las cinco estrellas, con las de la calificación rellenas. */
function Estrellas({ rating }: { rating: number }) {
  return (
    <span className="inline-flex gap-0.5" aria-label={`${rating} de 5 estrellas`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          aria-hidden="true"
          className={cn(
            "h-3.5 w-3.5",
            star <= rating ? "fill-accent text-accent" : "fill-none text-muted-foreground",
          )}
        />
      ))}
    </span>
  );
}
