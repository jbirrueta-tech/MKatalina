/**
 * ============================================================================
 * PAGE: /[locale]/rastreo — MKATALINA · Fase 13 · Etapa 10
 * ============================================================================
 *
 * Página PÚBLICA para consultar un envío con el número de pedido (MKTL-…)
 * o de apartado (APTD-…) y el correo con el que se compró. Existe sobre todo
 * para quien compró COMO INVITADO, que no tiene "Mis pedidos"; los correos
 * de envío traen el enlace con el número ya escrito (?pedido=MKTL-…).
 *
 * El correo NUNCA va en la dirección: el cliente lo escribe. Así el enlace
 * se puede reenviar sin exponer nada, y nadie puede consultar un pedido
 * ajeno solo con adivinar su número (ver trackShipment, src/actions/shipping.ts).
 *
 * Servidor: metadata (no se indexa: es una herramienta, no contenido) y el
 * número inicial. El formulario y el resultado son un componente cliente.
 * ============================================================================
 */

import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { Container } from "@/components/layout/Container";
import { PageHero } from "@/components/static/PageHero";
import { TrackingLookup } from "@/components/shop/TrackingLookup";

const COPY = {
  es: {
    title: "Rastrea tu pedido",
    eyebrow: "Envíos",
    subtitle: "Escribe tu número de pedido o de apartado y el correo con el que compraste.",
  },
  en: {
    title: "Track your order",
    eyebrow: "Shipping",
    subtitle: "Enter your order or reservation number and the email you used to buy.",
  },
} as const;

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const t = locale === "en" ? COPY.en : COPY.es;
  return {
    title: t.title,
    description: t.subtitle,
    robots: { index: false, follow: true },
  };
}

export default async function TrackingPage({
  searchParams,
}: {
  searchParams: Promise<{ pedido?: string | string[] }>;
}) {
  const locale = await getLocale();
  const t = locale === "en" ? COPY.en : COPY.es;
  const { pedido } = await searchParams;
  const initialId = typeof pedido === "string" ? pedido.slice(0, 60).toUpperCase() : "";

  return (
    <>
      <PageHero eyebrow={t.eyebrow} title={t.title} subtitle={t.subtitle} />
      <Container>
        <div className="max-w-2xl mx-auto pb-20">
          <TrackingLookup initialId={initialId} />
        </div>
      </Container>
    </>
  );
}
