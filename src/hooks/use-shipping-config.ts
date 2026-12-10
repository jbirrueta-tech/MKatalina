/**
 * ============================================================================
 *  MKatalina · Hook: tarifas de envío para el navegador · Fase 13 · Etapa 10
 * ============================================================================
 *
 *  const config = useShippingConfig(); // null mientras carga
 *
 *  Las tarifas ya no están en el código (viven en la base y se editan en
 *  /admin/envios), así que el checkout y el modal de apartados las piden al
 *  servidor con getPublicShippingConfig. Se pide UNA vez por visita: la
 *  promesa queda guardada y la comparten todos los componentes.
 *
 *  Si la petición falla, se olvida la promesa para reintentar en el
 *  siguiente montaje (en lugar de dejar el checkout sin envíos para siempre).
 *
 *  OJO: lo que muestra el navegador es solo informativo. Al cobrar, el
 *  servidor recalcula el envío con la base (src/actions/paypal.ts).
 * ============================================================================
 */

"use client";

import { useEffect, useState } from "react";
import { getPublicShippingConfig } from "@/actions/shipping";
import type { ShippingConfig } from "@/lib/shipping-rates";

let pending: Promise<ShippingConfig> | null = null;
let loaded: ShippingConfig | null = null;

export function useShippingConfig(): ShippingConfig | null {
  const [config, setConfig] = useState<ShippingConfig | null>(loaded);

  useEffect(() => {
    if (loaded) return;
    let cancelled = false;
    pending ??= getPublicShippingConfig();
    pending
      .then((result) => {
        loaded = result;
        if (!cancelled) setConfig(result);
      })
      .catch((error) => {
        console.error("[envíos] No se pudieron cargar las tarifas:", error);
        pending = null;
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return config;
}
