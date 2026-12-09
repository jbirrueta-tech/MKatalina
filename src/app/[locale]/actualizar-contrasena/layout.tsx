/**
 * Layout mínimo de /actualizar-contrasena, solo para marcar la página como NO indexable.
 *
 * Su page.tsx es un componente de cliente y no puede exportar metadata, así
 * que la declara este layout (ver src/lib/private-page-metadata.ts).
 * No agrega nada al HTML: deja pasar a sus hijos tal cual.
 */

import { PRIVATE_PAGE_METADATA } from "@/lib/private-page-metadata";

export const metadata = PRIVATE_PAGE_METADATA;

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
