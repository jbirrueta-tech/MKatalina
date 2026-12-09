/**
 * ============================================================================
 *  MKatalina · Metadata de las páginas PRIVADAS
 * ============================================================================
 *
 *  Hay páginas que no tienen nada que hacer en Google: el carrito y el
 *  checkout (son efímeros y personales), las de entrar y registrarse, las de
 *  la cuenta (pedidos, apartados, wishlist, perfil) y todo el panel de
 *  administración.
 *
 *  Antes se anunciaban como indexables, porque heredaban del layout de
 *  [locale] un `robots: { index: true }` pensado para las páginas públicas.
 *
 *  CÓMO SE APLICA
 *  --------------
 *  Casi todas esas páginas son componentes de CLIENTE, y un componente de
 *  cliente no puede exportar metadata. Por eso cada carpeta privada tiene un
 *  layout mínimo (de servidor) que exporta esto y solo deja pasar a sus
 *  hijos. Las carpetas que ya tenían layout —(account) y admin— lo exportan
 *  directamente.
 *
 *  POR QUÉ "noindex" Y NO BLOQUEARLAS EN robots.txt
 *  ------------------------------------------------
 *  Son cosas distintas: robots.txt impide RASTREAR; noindex impide INDEXAR.
 *  Y para leer un noindex, Google tiene que poder entrar a la página. Si se
 *  bloquea en robots.txt, nunca ve la instrucción, y si alguien enlaza esa
 *  dirección puede acabar indexada igual, sin descripción. Así que estas
 *  páginas se dejan rastrear y se marcan noindex; en robots.txt quedan solo
 *  las rutas técnicas, que no son páginas.
 * ============================================================================
 */

import type { Metadata } from "next";

/**
 * `follow: false` además de `index: false`: estas páginas no llevan a
 * ningún lado que Google deba descubrir por aquí (el contenido público se
 * alcanza desde el menú y el sitemap).
 */
export const PRIVATE_PAGE_METADATA: Metadata = {
  robots: { index: false, follow: false },
};
