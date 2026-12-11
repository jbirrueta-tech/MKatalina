/**
 * ============================================================================
 * SHIPPING BLOCKED NOTICE — MKATALINA · Fase 13 · Etapa 10B
 * ============================================================================
 *
 * Aviso del checkout cuando la tienda NO envía al país elegido (su zona está
 * desactivada en /admin/envios/zonas, o ninguna zona lo cubre).
 *
 * Muestra el mensaje que definió la tienda y dos salidas:
 *   - Cambiar el país (el formulario sigue editable arriba).
 *   - "Guardar mi pedido en apartados": crea un apartado SIN anticipo por
 *     cada pieza del carrito (holdCartAsReservations) y vacía el carrito.
 *     Se hace con BOTÓN (no en automático) para que elegir un país por error
 *     no vacíe el carrito.
 * Los apartados son de una cuenta: a un invitado se le pide iniciar sesión o
 * registrarse; al volver, su carrito sigue ahí (se une a su cuenta).
 *
 * Al terminar llama a onHeld; la página muestra entonces HeldOrderPanel con
 * el mensaje completo ("Su pedido ha quedado dentro de los apartados").
 * ============================================================================
 */

"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Globe2 } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { Button } from "@/components/ui/button";
import { holdCartAsReservations } from "@/actions/reservations";
import { getLocalized } from "@/lib/i18n-helpers";
import { MAX_NO_DEPOSIT_PIECES, type ProductSnapshot } from "@/types/reservation";
import type { useCart } from "@/hooks/use-cart";

/** Correo de contacto que aparece en el mensaje. */
export const SHIPPING_CONTACT_EMAIL = "maria.katalina@mkatalina.com";

/** Textos definidos por la tienda (ES / EN). */
export const BLOCKED_COPY = {
  es: {
    // Mensaje de la tienda, partido para convertir el correo en enlace.
    noShippingBefore:
      "Lo sentimos, por el momento no tenemos envío a su país. Cambie la ubicación de envío o escríbanos a ",
    held: "Su pedido ha quedado dentro de los apartados.",
    holdButton: "Guardar mi pedido en apartados",
    holding: "Guardando…",
    holdHint: (days: number) =>
      `Sin anticipo: cada pieza queda apartada ${days} días. Desde “Mis apartados” podrás pagarla y elegir recogerla en tienda o enviarla a otra dirección.`,
    guestHint: "Para guardar tu pedido en apartados necesitas una cuenta.",
    login: "Iniciar sesión",
    register: "Crear cuenta",
    viewReservations: "Ver mis apartados",
    errors: {
      unavailable: "Alguna pieza de tu carrito ya no tiene existencias. Revisa tu carrito e intenta de nuevo.",
      limit: `Puedes tener como máximo ${MAX_NO_DEPOSIT_PIECES} piezas apartadas sin anticipo. Reduce tu carrito o escríbenos.`,
      notBlocked: "Ya hay envío disponible a tu país. Recarga la página para ver las opciones de envío.",
      notAuthenticated: "Tu sesión terminó. Inicia sesión de nuevo.",
      generic: "No pudimos guardar tu pedido. Intenta de nuevo o escríbenos.",
    },
  },
  en: {
    noShippingBefore:
      "We apologize, but at this time we do not offer shipping to your country. Please change your shipping location or contact us at ",
    held: "Your order has been placed on hold.",
    holdButton: "Place my order on hold",
    holding: "Saving…",
    holdHint: (days: number) =>
      `No deposit: each piece is held for ${days} days. From “My reservations” you can pay for it and choose store pickup or shipping to another address.`,
    guestHint: "You need an account to place your order on hold.",
    login: "Sign in",
    register: "Create account",
    viewReservations: "View my reservations",
    errors: {
      unavailable: "A piece in your cart is no longer in stock. Check your cart and try again.",
      limit: `You can hold at most ${MAX_NO_DEPOSIT_PIECES} pieces without a deposit. Reduce your cart or contact us.`,
      notBlocked: "We now ship to your country. Reload the page to see the shipping options.",
      notAuthenticated: "Your session ended. Please sign in again.",
      generic: "We couldn't save your order. Please try again or contact us.",
    },
  },
} as const;

/** El mensaje de la tienda, con el correo como enlace. */
export function NoShippingMessage({ lang }: { lang: "es" | "en" }) {
  return (
    <p>
      {BLOCKED_COPY[lang].noShippingBefore}
      <a href={`mailto:${SHIPPING_CONTACT_EMAIL}`} className="text-accent underline underline-offset-2">
        {SHIPPING_CONTACT_EMAIL}
      </a>
    </p>
  );
}

type CartLine = ReturnType<typeof useCart>["items"][number];

export function ShippingBlockedNotice({
  lang,
  isAuthenticated,
  items,
  country,
  days,
  onHeld,
}: {
  lang: "es" | "en";
  isAuthenticated: boolean;
  items: CartLine[];
  country: string;
  days: number;
  onHeld: (reservationIds: string[]) => void;
}) {
  const t = BLOCKED_COPY[lang];
  const [holding, setHolding] = useState(false);

  const handleHold = async () => {
    setHolding(true);
    // Textos ya traducidos (como el apartado normal); el precio lo pone el
    // servidor desde la base.
    const snapshots: Record<string, ProductSnapshot> = {};
    for (const line of items) {
      snapshots[line.slug] = {
        slug: line.slug,
        name: getLocalized(line.product.name, lang),
        price: line.product.price,
        originalPrice: line.product.originalPrice,
        category: line.product.category,
        material: line.product.material,
        color: line.product.color,
        image: line.product.images[0]?.src ?? "",
      };
    }
    const res = await holdCartAsReservations({
      items: items.map((i) => ({ slug: i.slug, quantity: i.quantity })),
      snapshots,
      country,
      locale: lang,
    });
    setHolding(false);
    if (res.ok) {
      onHeld(res.reservationIds);
      return;
    }
    const message =
      res.error === "unavailable" || res.error === "limit" || res.error === "notBlocked" || res.error === "notAuthenticated"
        ? t.errors[res.error]
        : t.errors.generic;
    toast.error(message);
  };

  return (
    <div className="flex items-start gap-3 p-4 border border-accent/40 bg-accent/5 rounded-md text-sm" role="status">
      <Globe2 className="h-5 w-5 flex-shrink-0 text-accent mt-0.5" aria-hidden="true" />
      <div className="space-y-3">
        <NoShippingMessage lang={lang} />

        {isAuthenticated ? (
          <>
            <Button type="button" onClick={() => void handleHold()} disabled={holding || items.length === 0}>
              {holding ? t.holding : t.holdButton}
            </Button>
            <p className="text-xs text-muted-foreground">{t.holdHint(days)}</p>
          </>
        ) : (
          <>
            <p className="text-muted-foreground">{t.guestHint}</p>
            <div className="flex flex-wrap gap-2">
              <Button asChild size="sm">
                <Link href="/login?redirect=/checkout">{t.login}</Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link href="/registro?redirect=/checkout">{t.register}</Link>
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/** Lo que ve el cliente después de guardar su pedido en apartados. */
export function HeldOrderPanel({ lang, reservationIds }: { lang: "es" | "en"; reservationIds: string[] }) {
  const t = BLOCKED_COPY[lang];
  return (
    <div className="max-w-xl mx-auto border border-border rounded-md bg-card p-8 space-y-4 text-center">
      <Globe2 className="h-8 w-8 mx-auto text-accent" aria-hidden="true" />
      <div className="space-y-3 text-sm">
        <NoShippingMessage lang={lang} />
        <p className="font-medium text-base">{t.held}</p>
      </div>
      <p className="text-xs text-muted-foreground font-mono">{reservationIds.join(" · ")}</p>
      <Button asChild>
        <Link href="/mis-apartados">{t.viewReservations}</Link>
      </Button>
    </div>
  );
}
