/**
 * ============================================================================
 *  MKatalina · Plantillas de correos al cliente · Fase 13 · Etapas 6A, 6B y 7
 * ============================================================================
 *
 *  Tres correos para el CLIENTE, cada uno en español o inglés según el idioma
 *  en que compró:
 *
 *    orderConfirmationEmail       → pedido pagado (carrito).
 *    reservationDepositEmail      → anticipo del 20% pagado (apartado creado).
 *    reservationHoldEmail         → (Etapa 10B) carrito guardado como
 *                                   apartados sin anticipo porque no hay
 *                                   envío al país del cliente.
 *    reservationCompletedEmail    → apartado liquidado (80% + envío).
 *
 *  Etapa 10 (avisos de envío, los dispara la tienda desde /admin/envios):
 *    shipmentUpdateEmail          → cada cambio de estado del envío de un
 *                                   pedido o apartado (reemplaza a los dos
 *                                   correos de envío de la Etapa 6B).
 *
 *  Cada función recibe datos SIMPLES (no filas de Prisma) y devuelve
 *  { subject, html, text }. No consultan la base ni envían nada: eso lo hace
 *  src/lib/email/transactional.ts. Separarlo así permite probar cómo se ve
 *  un correo sin base de datos ni Resend.
 *
 *  Etapa 7: las direcciones muestran el PAÍS (para envíos al extranjero) y
 *  el teléfono ya viene con lada ("+1 2125551234").
 *
 *  El diseño viene de src/lib/email/layout.ts. Los textos del cliente
 *  (nombres, dirección, notas) se escapan allí; aquí se usa escapeHtml en los
 *  pocos lugares donde se arma HTML a mano.
 * ============================================================================
 */

import {
  type EmailLocale,
  amountsTable,
  button,
  escapeHtml,
  formatDateTime,
  formatMoney,
  heading,
  infoBox,
  label,
  paragraph,
  renderLayout,
} from "./layout";
import { countryName } from "@/lib/countries";

/** Resultado de una plantilla. */
export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

/** Dirección de envío (pedido o apartado con envío). */
export interface EmailAddress {
  firstName: string;
  lastName: string;
  phone: string;
  address: string;
  addressLine2: string | null;
  neighborhood: string;
  city: string;
  state: string;
  postalCode: string;
  notes: string | null;
  /** País (ISO, ej. "MX"). null en datos anteriores a la Etapa 7 = México. */
  country: string | null;
}

/** Líneas legibles de una dirección (para el correo HTML y el de texto). */
function addressLines(a: EmailAddress, locale: EmailLocale): string[] {
  const phoneLabel = locale === "en" ? "Phone" : "Tel.";
  const notesLabel = locale === "en" ? "Notes" : "Notas";
  return [
    `${a.firstName} ${a.lastName}`,
    `${a.address}${a.addressLine2 ? `, ${a.addressLine2}` : ""}`,
    [a.neighborhood, a.postalCode].filter(Boolean).join(", "),
    [a.city, a.state].filter(Boolean).join(", "),
    countryName(a.country || "MX", locale),
    `${phoneLabel} ${a.phone}`,
    a.notes ? `${notesLabel}: ${a.notes}` : "",
  ].filter(Boolean);
}

/** Saludo con el nombre si lo tenemos. */
function greeting(firstName: string | null, locale: EmailLocale): string {
  const name = firstName?.trim();
  if (locale === "en") return name ? `Hi ${name},` : "Hi,";
  return name ? `Hola ${name}:` : "Hola:";
}

/* ═══════════════════════════ 1) PEDIDO PAGADO ═══════════════════════════ */

export interface OrderEmailData {
  id: string;
  createdAt: Date;
  firstName: string;
  items: { name: string; quantity: number; lineTotal: number }[];
  subtotal: number;
  shippingLabel: string;
  shippingCost: number;
  total: number;
  address: EmailAddress;
  /** true si compró con cuenta: se incluye el botón "Ver mi pedido". */
  hasAccount: boolean;
}

const ORDER_TEXT = {
  es: {
    subject: (id: string) => `Confirmamos tu pedido ${id} · MKatalina`,
    preheader: "Recibimos tu pago. Te avisaremos cuando enviemos tu pedido.",
    title: "¡Gracias por tu compra!",
    intro: "Recibimos tu pago y ya estamos preparando tu pedido. Te avisaremos por correo en cuanto lo enviemos.",
    orderNumber: "Número de pedido",
    date: "Fecha",
    products: "Tu pedido",
    subtotal: "Subtotal",
    total: "Total pagado",
    shipTo: "Enviaremos a",
    viewOrder: "Ver mi pedido",
    keep: "Guarda este correo: es tu comprobante de compra.",
    paidWith: "Pagado con PayPal.",
  },
  en: {
    subject: (id: string) => `Your order ${id} is confirmed · MKatalina`,
    preheader: "We received your payment. We'll let you know when your order ships.",
    title: "Thank you for your purchase!",
    intro: "We received your payment and we're already preparing your order. We'll email you as soon as it ships.",
    orderNumber: "Order number",
    date: "Date",
    products: "Your order",
    subtotal: "Subtotal",
    total: "Total paid",
    shipTo: "Shipping to",
    viewOrder: "View my order",
    keep: "Keep this email: it's your proof of purchase.",
    paidWith: "Paid with PayPal.",
  },
} as const;

export function orderConfirmationEmail(
  data: OrderEmailData,
  locale: EmailLocale,
  siteUrl: string,
): RenderedEmail {
  const t = ORDER_TEXT[locale];
  const money = (n: number) => formatMoney(n, locale);
  const orderUrl = `${siteUrl}/${locale}/mis-pedidos/${encodeURIComponent(data.id)}`;

  const rows = [
    ...data.items.map((item) => ({
      label: `${item.name} × ${item.quantity}`,
      value: money(item.lineTotal),
    })),
    { label: t.subtotal, value: money(data.subtotal), muted: true },
    { label: data.shippingLabel, value: money(data.shippingCost), muted: true },
    { label: t.total, value: money(data.total), strong: true },
  ];

  const body = [
    heading(t.title),
    paragraph(escapeHtml(greeting(data.firstName, locale))),
    paragraph(escapeHtml(t.intro)),
    paragraph(
      `<strong>${escapeHtml(t.orderNumber)}:</strong> ${escapeHtml(data.id)}<br>` +
        `<strong>${escapeHtml(t.date)}:</strong> ${escapeHtml(formatDateTime(data.createdAt, locale))}`,
    ),
    label(t.products),
    amountsTable(rows),
    paragraph(escapeHtml(t.paidWith), { muted: true }),
    label(t.shipTo),
    infoBox(addressLines(data.address, locale)),
    data.hasAccount ? button(t.viewOrder, orderUrl) : "",
    paragraph(escapeHtml(t.keep), { muted: true }),
  ].join("");

  const text = [
    t.title,
    "",
    greeting(data.firstName, locale),
    t.intro,
    "",
    `${t.orderNumber}: ${data.id}`,
    `${t.date}: ${formatDateTime(data.createdAt, locale)}`,
    "",
    `${t.products}:`,
    ...data.items.map((i) => `- ${i.name} × ${i.quantity}: ${money(i.lineTotal)}`),
    `${t.subtotal}: ${money(data.subtotal)}`,
    `${data.shippingLabel}: ${money(data.shippingCost)}`,
    `${t.total}: ${money(data.total)}`,
    "",
    `${t.shipTo}:`,
    ...addressLines(data.address, locale),
    "",
    data.hasAccount ? `${t.viewOrder}: ${orderUrl}` : "",
    t.keep,
  ].join("\n");

  return {
    subject: t.subject(data.id),
    html: renderLayout({ locale, siteUrl, preheader: t.preheader, bodyHtml: body }),
    text,
  };
}

/* ════════════════════════ 2) ANTICIPO DE APARTADO ════════════════════════ */

export interface ReservationDepositEmailData {
  id: string;
  firstName: string | null;
  productName: string;
  productPrice: number;
  depositAmount: number;
  remainingAmount: number;
  expiresAt: Date;
}

const DEPOSIT_TEXT = {
  es: {
    subject: (product: string) => `Apartaste ${product} · MKatalina`,
    preheader: "Tu pieza quedó apartada. Tienes 5 días para liquidarla.",
    title: "¡Tu pieza está apartada!",
    intro: "Recibimos tu anticipo y la pieza ya está reservada para ti. Nadie más puede comprarla mientras tu apartado esté vigente.",
    reservationNumber: "Número de apartado",
    product: "Producto",
    price: "Precio del producto",
    deposit: "Anticipo pagado (20%)",
    remaining: "Por pagar",
    deadlineTitle: "Fecha límite para liquidar",
    deadline: (date: string) =>
      `Tienes hasta el <strong>${date}</strong> para pagar el resto desde “Mis apartados”. Ahí también eliges si la recoges en tienda o te la enviamos.`,
    policy: "Si no se liquida antes de esa fecha, el apartado vence, la pieza vuelve a la tienda y el anticipo no es reembolsable.",
    cta: "Ver mis apartados",
  },
  en: {
    subject: (product: string) => `You reserved ${product} · MKatalina`,
    preheader: "Your piece is on hold. You have 5 days to pay the balance.",
    title: "Your piece is on hold!",
    intro: "We received your deposit and the piece is now reserved for you. No one else can buy it while your reservation is active.",
    reservationNumber: "Reservation number",
    product: "Product",
    price: "Product price",
    deposit: "Deposit paid (20%)",
    remaining: "Balance due",
    deadlineTitle: "Payment deadline",
    deadline: (date: string) =>
      `You have until <strong>${date}</strong> to pay the balance from “My reservations”. There you'll also choose store pickup or shipping.`,
    policy: "If the balance isn't paid by then, the reservation expires, the piece goes back on sale, and the deposit is non-refundable.",
    cta: "View my reservations",
  },
} as const;

export function reservationDepositEmail(
  data: ReservationDepositEmailData,
  locale: EmailLocale,
  siteUrl: string,
): RenderedEmail {
  const t = DEPOSIT_TEXT[locale];
  const money = (n: number) => formatMoney(n, locale);
  const deadline = formatDateTime(data.expiresAt, locale);
  const url = `${siteUrl}/${locale}/mis-apartados`;

  const body = [
    heading(t.title),
    paragraph(escapeHtml(greeting(data.firstName, locale))),
    paragraph(escapeHtml(t.intro)),
    paragraph(
      `<strong>${escapeHtml(t.reservationNumber)}:</strong> ${escapeHtml(data.id)}<br>` +
        `<strong>${escapeHtml(t.product)}:</strong> ${escapeHtml(data.productName)}`,
    ),
    amountsTable([
      { label: t.price, value: money(data.productPrice), muted: true },
      { label: t.deposit, value: money(data.depositAmount) },
      { label: t.remaining, value: money(data.remainingAmount), strong: true },
    ]),
    label(t.deadlineTitle),
    paragraph(t.deadline(escapeHtml(deadline))),
    paragraph(escapeHtml(t.policy), { muted: true }),
    button(t.cta, url),
  ].join("");

  const text = [
    t.title,
    "",
    greeting(data.firstName, locale),
    t.intro,
    "",
    `${t.reservationNumber}: ${data.id}`,
    `${t.product}: ${data.productName}`,
    `${t.price}: ${money(data.productPrice)}`,
    `${t.deposit}: ${money(data.depositAmount)}`,
    `${t.remaining}: ${money(data.remainingAmount)}`,
    "",
    `${t.deadlineTitle}: ${deadline}`,
    t.policy,
    "",
    `${t.cta}: ${url}`,
  ].join("\n");

  return {
    subject: t.subject(data.productName),
    html: renderLayout({ locale, siteUrl, preheader: t.preheader, bodyHtml: body }),
    text,
  };
}

/* ════════════ 2B) APARTADOS SIN ANTICIPO (no hay envío al país) ════════════
 * Etapa 10B: el cliente intentó comprar desde un país al que la tienda no
 * envía por ahora y guardó su carrito como apartados SIN anticipo. Un solo
 * correo con todas las piezas (cada una es un apartado APTD-… aparte).
 */

export interface ReservationHoldEmailData {
  firstName: string | null;
  pieces: { id: string; productName: string; price: number }[];
  expiresAt: Date;
}

const HOLD_TEXT = {
  es: {
    subject: "Guardamos tu pedido en apartados · MKatalina",
    preheader: "Por ahora no tenemos envío a tu país; tus piezas quedaron apartadas.",
    title: "Tu pedido quedó en apartados",
    intro:
      "Por el momento no tenemos envío a tu país, así que guardamos las piezas de tu carrito como apartados, sin anticipo. Nadie más puede comprarlas mientras estén vigentes.",
    pieces: "Piezas apartadas",
    total: "Total por pagar",
    deadlineTitle: "Vigencia",
    deadline: (date: string) =>
      `Tus apartados están vigentes hasta el <strong>${date}</strong>. Desde “Mis apartados” puedes pagarlos y elegir recogerlos en tienda o enviarlos a una dirección donde sí tengamos envío.`,
    help: "¿Necesitas ayuda o quieres que te avisemos cuando tengamos envío a tu país? Responde a este correo o escríbenos a maria.katalina@mkatalina.com.",
    policy: "Si no se pagan antes de esa fecha, los apartados vencen y las piezas vuelven a la tienda. No pagaste anticipo, así que no pierdes nada.",
    cta: "Ver mis apartados",
  },
  en: {
    subject: "We saved your order as reservations · MKatalina",
    preheader: "We don't ship to your country yet; your pieces are on hold.",
    title: "Your order is on hold",
    intro:
      "We don't currently ship to your country, so we saved the pieces in your cart as reservations, with no deposit. No one else can buy them while they're active.",
    pieces: "Pieces on hold",
    total: "Total due",
    deadlineTitle: "Valid until",
    deadline: (date: string) =>
      `Your reservations are active until <strong>${date}</strong>. From “My reservations” you can pay for them and choose store pickup or shipping to an address where we do ship.`,
    help: "Need help, or want us to let you know when we ship to your country? Reply to this email or write to maria.katalina@mkatalina.com.",
    policy: "If they aren't paid by then, the reservations expire and the pieces go back on sale. You paid no deposit, so you lose nothing.",
    cta: "View my reservations",
  },
} as const;

export function reservationHoldEmail(
  data: ReservationHoldEmailData,
  locale: EmailLocale,
  siteUrl: string,
): RenderedEmail {
  const t = HOLD_TEXT[locale];
  const money = (n: number) => formatMoney(n, locale);
  const deadline = formatDateTime(data.expiresAt, locale);
  const url = `${siteUrl}/${locale}/mis-apartados`;
  const total = data.pieces.reduce((sum, p) => sum + p.price, 0);

  const body = [
    heading(t.title),
    paragraph(escapeHtml(greeting(data.firstName, locale))),
    paragraph(escapeHtml(t.intro)),
    label(t.pieces),
    amountsTable([
      ...data.pieces.map((p) => ({ label: `${p.productName} · ${p.id}`, value: money(p.price) })),
      { label: t.total, value: money(total), strong: true },
    ]),
    label(t.deadlineTitle),
    paragraph(t.deadline(escapeHtml(deadline))),
    paragraph(escapeHtml(t.policy), { muted: true }),
    paragraph(escapeHtml(t.help), { muted: true }),
    button(t.cta, url),
  ].join("");

  const text = [
    t.title,
    "",
    greeting(data.firstName, locale),
    t.intro,
    "",
    `${t.pieces}:`,
    ...data.pieces.map((p) => `- ${p.productName} (${p.id}): ${money(p.price)}`),
    `${t.total}: ${money(total)}`,
    "",
    `${t.deadlineTitle}: ${deadline}`,
    t.policy,
    t.help,
    "",
    `${t.cta}: ${url}`,
  ].join("\n");

  return {
    subject: t.subject,
    html: renderLayout({ locale, siteUrl, preheader: t.preheader, bodyHtml: body }),
    text,
  };
}

/* ════════════════════════ 3) APARTADO LIQUIDADO ════════════════════════ */

export interface ReservationCompletedEmailData {
  id: string;
  firstName: string | null;
  productName: string;
  productPrice: number;
  depositAmount: number;
  remainingAmount: number;
  deliveryMethod: "pickup" | "shipping";
  /** Nombre del método de envío ya traducido (solo si es envío). */
  shippingLabel: string | null;
  shippingCost: number;
  /** Dirección de envío (solo si es envío). */
  address: EmailAddress | null;
}

const COMPLETED_TEXT = {
  es: {
    subject: (product: string) => `Apartado liquidado: ${product} · MKatalina`,
    preheader: "Recibimos el pago de tu apartado.",
    title: "¡Liquidaste tu apartado!",
    intro: "Recibimos tu pago. La pieza ya es tuya.",
    reservationNumber: "Número de apartado",
    product: "Producto",
    deposit: "Anticipo pagado antes",
    remaining: "Resto del producto",
    paidNow: "Pagado hoy",
    delivery: "Entrega",
    pickup: "Recoger en tienda. Te escribiremos para coordinar el día y la hora.",
    shipping: "Te avisaremos por correo cuando enviemos tu pieza.",
    shipTo: "Enviaremos a",
    cta: "Ver mis apartados",
  },
  en: {
    subject: (product: string) => `Reservation paid in full: ${product} · MKatalina`,
    preheader: "We received your reservation payment.",
    title: "Your reservation is paid in full!",
    intro: "We received your payment. The piece is all yours.",
    reservationNumber: "Reservation number",
    product: "Product",
    deposit: "Deposit paid earlier",
    remaining: "Remaining balance",
    paidNow: "Paid today",
    delivery: "Delivery",
    pickup: "Store pickup. We'll contact you to arrange the day and time.",
    shipping: "We'll email you when your piece ships.",
    shipTo: "Shipping to",
    cta: "View my reservations",
  },
} as const;

export function reservationCompletedEmail(
  data: ReservationCompletedEmailData,
  locale: EmailLocale,
  siteUrl: string,
): RenderedEmail {
  const t = COMPLETED_TEXT[locale];
  const money = (n: number) => formatMoney(n, locale);
  const url = `${siteUrl}/${locale}/mis-apartados`;
  const isShipping = data.deliveryMethod === "shipping";
  const paidNow = data.remainingAmount + data.shippingCost;

  const rows = [
    { label: t.deposit, value: money(data.depositAmount), muted: true },
    { label: t.remaining, value: money(data.remainingAmount) },
    ...(isShipping && data.shippingLabel
      ? [{ label: data.shippingLabel, value: money(data.shippingCost) }]
      : []),
    { label: t.paidNow, value: money(paidNow), strong: true },
  ];

  const body = [
    heading(t.title),
    paragraph(escapeHtml(greeting(data.firstName, locale))),
    paragraph(escapeHtml(t.intro)),
    paragraph(
      `<strong>${escapeHtml(t.reservationNumber)}:</strong> ${escapeHtml(data.id)}<br>` +
        `<strong>${escapeHtml(t.product)}:</strong> ${escapeHtml(data.productName)}`,
    ),
    amountsTable(rows),
    label(t.delivery),
    paragraph(escapeHtml(isShipping ? t.shipping : t.pickup)),
    isShipping && data.address
      ? label(t.shipTo) + infoBox(addressLines(data.address, locale))
      : "",
    button(t.cta, url),
  ].join("");

  const text = [
    t.title,
    "",
    greeting(data.firstName, locale),
    t.intro,
    "",
    `${t.reservationNumber}: ${data.id}`,
    `${t.product}: ${data.productName}`,
    ...rows.map((r) => `${r.label}: ${r.value}`),
    "",
    `${t.delivery}: ${isShipping ? t.shipping : t.pickup}`,
    ...(isShipping && data.address
      ? ["", `${t.shipTo}:`, ...addressLines(data.address, locale)]
      : []),
    "",
    `${t.cta}: ${url}`,
  ].join("\n");

  return {
    subject: t.subject(data.productName),
    html: renderLayout({ locale, siteUrl, preheader: t.preheader, bodyHtml: body }),
    text,
  };
}

/* ═══════════════ 4) ACTUALIZACIÓN DEL ENVÍO (pedido o apartado) ═══════════════
 * Etapa 10: un solo correo para CADA cambio de estado del envío (Preparando,
 * Enviado, En tránsito, En reparto, Entregado o Incidencia). Reemplaza a los
 * dos correos de la Etapa 6B ("va en camino" y "fue entregado"), que solo
 * cubrían dos momentos.
 *
 * Siempre lleva el estado, la nota que escribió la tienda (si hay) y el botón
 * a la página pública de rastreo (/rastreo), que funciona aunque el cliente
 * haya comprado como invitado. Según el estado agrega la paquetería y la
 * guía, la fecha estimada, la dirección (al enviarse) o la invitación a
 * reseñar (al entregarse).
 */

export interface ShipmentUpdateEmailData {
  /** "order" = pedido del carrito; "reservation" = pieza de un apartado. */
  kind: "order" | "reservation";
  id: string;
  firstName: string | null;
  status: "PREPARANDO" | "ENVIADO" | "EN_TRANSITO" | "EN_REPARTO" | "ENTREGADO" | "INCIDENCIA";
  /** Nota de la tienda para el cliente (ej. "Retraso por clima"). */
  note: string | null;
  /** Productos del paquete (nombre × cantidad). */
  items: { name: string; quantity: number }[];
  /** Nombre visible de la paquetería (ya en el idioma del correo). */
  carrierName: string | null;
  trackingNumber: string | null;
  /** Enlace a la paquetería (null si no hay). */
  carrierTrackingUrl: string | null;
  /** true si el cliente debe pegar la guía en la página de la paquetería. */
  pasteNumber: boolean;
  /** Fecha estimada ya formateada en el idioma del correo. */
  estimatedDelivery: string | null;
  address: EmailAddress | null;
  /** Página pública de seguimiento de la tienda (/rastreo?pedido=…). */
  trackingPageUrl: string;
}

const UPDATE_TEXT = {
  es: {
    subject: {
      PREPARANDO: (id: string) => `Estamos preparando tu pedido ${id} · MKatalina`,
      ENVIADO: (id: string) => `Tu pedido ${id} va en camino · MKatalina`,
      EN_TRANSITO: (id: string) => `Tu pedido ${id} está en tránsito · MKatalina`,
      EN_REPARTO: (id: string) => `Tu pedido ${id} sale hoy a entrega · MKatalina`,
      ENTREGADO: (id: string) => `Tu pedido ${id} fue entregado · MKatalina`,
      INCIDENCIA: (id: string) => `Novedad en el envío de tu pedido ${id} · MKatalina`,
    },
    title: {
      PREPARANDO: "Estamos preparando tu pedido",
      ENVIADO: "¡Tu pedido va en camino!",
      EN_TRANSITO: "Tu pedido está en tránsito",
      EN_REPARTO: "¡Tu pedido sale hoy a entrega!",
      ENTREGADO: "¡Tu pedido fue entregado!",
      INCIDENCIA: "Hay una novedad con tu envío",
    },
    intro: {
      PREPARANDO: "Ya estamos empacando tus piezas con mucho cuidado. Te avisaremos en cuanto salgan.",
      ENVIADO: "Ya enviamos tu paquete. Estos son los datos para que le des seguimiento:",
      EN_TRANSITO: "Tu paquete va avanzando hacia su destino.",
      EN_REPARTO: "La paquetería ya lo tiene en ruta de entrega. Procura que alguien pueda recibirlo.",
      ENTREGADO: "Nos da mucho gusto que tus piezas ya estén contigo. Cada una está hecha a mano con mucho cariño; esperamos que las disfrutes.",
      INCIDENCIA: "La paquetería reportó una novedad con tu envío. Lo estamos revisando; si necesitamos algo de ti, te escribiremos.",
    },
    preheader: "Hay una actualización del envío de tu pedido.",
    number: (kind: "order" | "reservation") =>
      kind === "order" ? "Número de pedido" : "Número de apartado",
    noteLabel: "Mensaje de la tienda",
    carrier: "Paquetería",
    tracking: "Número de guía",
    estimated: "Entrega estimada",
    carrierButton: "Rastrear en la paquetería",
    paste: "En la página de la paquetería, copia y pega tu número de guía para ver dónde va tu paquete.",
    contents: "Contenido del paquete",
    shipTo: "Dirección de entrega",
    trackingPage: "Ver el seguimiento",
    review: "Si te gustaron, nos ayudaría muchísimo que dejes una reseña en la página del producto. Y si algo no está bien, responde a este correo y lo resolvemos.",
  },
  en: {
    subject: {
      PREPARANDO: (id: string) => `We're preparing your order ${id} · MKatalina`,
      ENVIADO: (id: string) => `Your order ${id} is on its way · MKatalina`,
      EN_TRANSITO: (id: string) => `Your order ${id} is in transit · MKatalina`,
      EN_REPARTO: (id: string) => `Your order ${id} is out for delivery · MKatalina`,
      ENTREGADO: (id: string) => `Your order ${id} was delivered · MKatalina`,
      INCIDENCIA: (id: string) => `Update on the delivery of your order ${id} · MKatalina`,
    },
    title: {
      PREPARANDO: "We're preparing your order",
      ENVIADO: "Your order is on its way!",
      EN_TRANSITO: "Your order is in transit",
      EN_REPARTO: "Your order is out for delivery!",
      ENTREGADO: "Your order was delivered!",
      INCIDENCIA: "There's an update on your delivery",
    },
    intro: {
      PREPARANDO: "We're carefully packing your pieces. We'll let you know as soon as they ship.",
      ENVIADO: "Your package has shipped. Here are the details to track it:",
      EN_TRANSITO: "Your package is moving toward its destination.",
      EN_REPARTO: "The carrier has it out for delivery. Please make sure someone can receive it.",
      ENTREGADO: "We're so happy your pieces are with you. Each one is handmade with care; we hope you enjoy them.",
      INCIDENCIA: "The carrier reported an issue with your delivery. We're looking into it and will write to you if we need anything.",
    },
    preheader: "There's an update on your order's delivery.",
    number: (kind: "order" | "reservation") =>
      kind === "order" ? "Order number" : "Reservation number",
    noteLabel: "Message from the store",
    carrier: "Carrier",
    tracking: "Tracking number",
    estimated: "Estimated delivery",
    carrierButton: "Track with the carrier",
    paste: "On the carrier's page, copy and paste your tracking number to see where your package is.",
    contents: "Package contents",
    shipTo: "Delivery address",
    trackingPage: "View tracking",
    review: "If you love them, a review on the product page would help us a lot. And if anything isn't right, just reply to this email and we'll fix it.",
  },
} as const;

export function shipmentUpdateEmail(
  data: ShipmentUpdateEmailData,
  locale: EmailLocale,
  siteUrl: string,
): RenderedEmail {
  const t = UPDATE_TEXT[locale];
  const status = data.status;
  const title = t.title[status];
  const delivered = status === "ENTREGADO";
  // Datos de la paquetería: desde que sale hasta antes de entregarse.
  const showCarrier = status !== "PREPARANDO" && !delivered && data.carrierName;

  const details = [
    `<strong>${escapeHtml(t.number(data.kind))}:</strong> ${escapeHtml(data.id)}`,
    showCarrier ? `<strong>${escapeHtml(t.carrier)}:</strong> ${escapeHtml(data.carrierName)}` : "",
    showCarrier && data.trackingNumber
      ? `<strong>${escapeHtml(t.tracking)}:</strong> <span style="font-family:monospace;font-size:16px;">${escapeHtml(data.trackingNumber)}</span>`
      : "",
    !delivered && data.estimatedDelivery
      ? `<strong>${escapeHtml(t.estimated)}:</strong> ${escapeHtml(data.estimatedDelivery)}`
      : "",
  ]
    .filter(Boolean)
    .join("<br>");

  const body = [
    heading(title),
    paragraph(escapeHtml(greeting(data.firstName, locale))),
    paragraph(escapeHtml(t.intro[status])),
    data.note ? label(t.noteLabel) + paragraph(escapeHtml(data.note)) : "",
    paragraph(details),
    button(t.trackingPage, data.trackingPageUrl),
    showCarrier && data.carrierTrackingUrl
      ? paragraph(
          `<a href="${escapeHtml(data.carrierTrackingUrl)}" style="color:inherit;">${escapeHtml(t.carrierButton)} ↗</a>`,
        )
      : "",
    showCarrier && data.carrierTrackingUrl && data.pasteNumber
      ? paragraph(escapeHtml(t.paste), { muted: true })
      : "",
    label(t.contents),
    paragraph(data.items.map((i) => `${escapeHtml(i.name)} × ${i.quantity}`).join("<br>")),
    status === "ENVIADO" && data.address
      ? label(t.shipTo) + infoBox(addressLines(data.address, locale))
      : "",
    delivered ? paragraph(escapeHtml(t.review), { muted: true }) : "",
  ].join("");

  const text = [
    title,
    "",
    greeting(data.firstName, locale),
    t.intro[status],
    data.note ? `\n${t.noteLabel}: ${data.note}` : "",
    "",
    `${t.number(data.kind)}: ${data.id}`,
    showCarrier ? `${t.carrier}: ${data.carrierName}` : "",
    showCarrier && data.trackingNumber ? `${t.tracking}: ${data.trackingNumber}` : "",
    !delivered && data.estimatedDelivery ? `${t.estimated}: ${data.estimatedDelivery}` : "",
    `${t.trackingPage}: ${data.trackingPageUrl}`,
    showCarrier && data.carrierTrackingUrl ? `${t.carrierButton}: ${data.carrierTrackingUrl}` : "",
    showCarrier && data.carrierTrackingUrl && data.pasteNumber ? t.paste : "",
    "",
    `${t.contents}:`,
    ...data.items.map((i) => `- ${i.name} × ${i.quantity}`),
    ...(status === "ENVIADO" && data.address
      ? ["", `${t.shipTo}:`, ...addressLines(data.address, locale)]
      : []),
    delivered ? `\n${t.review}` : "",
  ]
    .filter((line, index, all) => line !== "" || all[index - 1] !== "")
    .join("\n");

  return {
    subject: t.subject[status](data.id),
    html: renderLayout({ locale, siteUrl, preheader: t.preheader, bodyHtml: body }),
    text,
  };
}
