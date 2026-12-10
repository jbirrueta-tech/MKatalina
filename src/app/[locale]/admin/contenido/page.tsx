/**
 * /admin/contenido redirige al primer documento, para no mostrar una página
 * intermedia vacía: las pestañas del layout ya son el índice.
 */

import { redirect } from "next/navigation";
import { SECTION_BLOCK_DEFS } from "@/lib/site-sections";

export default async function ContentIndexPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  redirect(`/${locale}/admin/contenido/${SECTION_BLOCK_DEFS[0].block}`);
}
