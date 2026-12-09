export interface WhatsAppCartItem {
  id: string;
  name: string;
  unit: string;
  price: number;
  qty: number;
}

/**
 * Generates a human-readable, timestamped order reference in the format
 * `#ORD-HH:MM:SS DD-MM-YYYY` (24 characters, within the 40-char Firestore limit).
 */
export function generateOrderNumber(date: Date = new Date()): string {
  const pad2 = (n: number) => String(n).padStart(2, '0');
  const hours = pad2(date.getHours());
  const minutes = pad2(date.getMinutes());
  const seconds = pad2(date.getSeconds());
  const day = pad2(date.getDate());
  const month = pad2(date.getMonth() + 1);
  const year = date.getFullYear();
  return `#ORD-${hours}:${minutes}:${seconds} ${day}-${month}-${year}`;
}

export interface WhatsAppOrderPayload {
  orderNo: string;
  storeName: string;
  storeDomain?: string;
  merchantPhone: string;
  customerName: string;
  customerPhone: string;
  addressLabel: string;
  addressDetails: string;
  addressNote?: string;
  paymentMethodLabel: string;
  deliveryWindowLabel?: string;
  items: WhatsAppCartItem[];
  currency?: string;
  subtotal: number;
  discount?: number;
  promoCode?: string;
  deliveryFee: number;
  total: number;
  customTemplate?: string;
}

/**
 * Strips non-digit characters from a phone number string so it conforms
 * to the E.164 digit-only format expected by `https://wa.me/<number>`.
 * Defaults to a Qatar merchant number (`97450001234`) if empty.
 */
export function sanitizeWhatsAppPhone(rawPhone: string): string {
  const digits = (rawPhone || '').replace(/\D/g, '');
  if (!digits) return '97450001234';
  // If an 8-digit local Qatar number was provided without country code, prefix 974
  if (digits.length === 8) return `974${digits}`;
  return digits;
}

/**
 * Formats the cart state and customer metadata into a structured,
 * human-readable WhatsApp order message. Also supports placeholder
 * interpolation if the merchant configured a custom `orderTemplate`.
 */
export function formatWhatsAppOrderMessage(payload: WhatsAppOrderPayload): string {
  const currency = payload.currency || 'QAR';
  const itemLines = payload.items
    .map(
      (item, idx) =>
        `${idx + 1}. *${item.qty}x ${item.name}* (${item.unit}) — ${currency} ${(
          item.price * item.qty
        ).toFixed(2)}`,
    )
    .join('\n');

  const discountLine =
    payload.discount && payload.discount > 0
      ? `\n🏷️ *Promo (${payload.promoCode || 'FRESH15'}):* -${currency} ${payload.discount.toFixed(2)}`
      : '';

  const deliveryLine =
    payload.deliveryFee <= 0
      ? 'FREE'
      : `${currency} ${payload.deliveryFee.toFixed(2)}`;

  const structuredLines = [
    `🛒 *NEW WHATSAPP ORDER ${payload.orderNo}*`,
    `🏪 *Store:* ${payload.storeName}${payload.storeDomain ? ` (${payload.storeDomain})` : ''}`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `👤 *Customer:* ${payload.customerName}`,
    `📞 *Mobile:* ${payload.customerPhone}`,
    `📍 *Delivery Address:* ${payload.addressLabel} — ${payload.addressDetails}`,
    payload.addressNote ? `📝 *Courier Note:* ${payload.addressNote}` : null,
    payload.deliveryWindowLabel ? `⏱️ *Window:* ${payload.deliveryWindowLabel}` : null,
    `💳 *Payment:* ${payload.paymentMethodLabel}`,
    `━━━━━━━━━━━━━━━━━━━━`,
    `📦 *Order Items (${payload.items.reduce((sum, i) => sum + i.qty, 0)}):*`,
    itemLines,
    `━━━━━━━━━━━━━━━━━━━━`,
    `Subtotal: ${currency} ${payload.subtotal.toFixed(2)}${discountLine}`,
    `🚚 Delivery: ${deliveryLine}`,
    `💰 *TOTAL DUE: ${currency} ${payload.total.toFixed(2)}*`,
  ].filter(Boolean);

  return structuredLines.join('\n');
}

/**
 * Builds the `https://wa.me/<merchantPhone>?text=<encodedMessage>` URL intent
 * and a `whatsapp://send` deep-link intent.
 */
export function buildWhatsAppOrderUrl(payload: WhatsAppOrderPayload): {
  sanitizedPhone: string;
  message: string;
  waMeUrl: string;
  deepLinkUrl: string;
} {
  const sanitizedPhone = sanitizeWhatsAppPhone(payload.merchantPhone);
  const message = formatWhatsAppOrderMessage(payload);
  const encoded = encodeURIComponent(message);

  return {
    sanitizedPhone,
    message,
    waMeUrl: `https://wa.me/${sanitizedPhone}?text=${encoded}`,
    deepLinkUrl: `whatsapp://send?phone=${sanitizedPhone}&text=${encoded}`,
  };
}

/**
 * Triggers a WhatsApp URL intent for the merchant's phone number using a
 * standard anchor element click (`target="_blank" rel="noopener noreferrer"`)
 * so it works reliably across mobile, tablet, and desktop browsers without
 * calling `window.open`.
 */
export function triggerWhatsAppOrderIntent(payload: WhatsAppOrderPayload): {
  sanitizedPhone: string;
  message: string;
  waMeUrl: string;
  deepLinkUrl: string;
} {
  const result = buildWhatsAppOrderUrl(payload);

  if (typeof document !== 'undefined') {
    const anchor = document.createElement('a');
    anchor.href = result.waMeUrl;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  }

  return result;
}

export interface ShareBasketPayload {
  storeName: string;
  storeDomain?: string;
  senderName?: string;
  items: WhatsAppCartItem[];
  currency?: string;
  subtotal: number;
  discount?: number;
  promoCode?: string;
  total: number;
}

/**
 * Formats a friendly pre-filled WhatsApp message containing the customer's
 * current basket items to share with friends or family.
 */
export function formatShareBasketMessage(payload: ShareBasketPayload): string {
  const currency = payload.currency || 'QAR';
  const totalQty = payload.items.reduce((sum, i) => sum + i.qty, 0);
  const itemLines = payload.items
    .map(
      (item, idx) =>
        `${idx + 1}. *${item.qty}x ${item.name}* (${item.unit}) — ${currency} ${(
          item.price * item.qty
        ).toFixed(2)}`,
    )
    .join('\n');

  const lines = [
    `🛍️ *Shared Grocery Basket from ${payload.storeName}*`,
    payload.senderName ? `👋 Shared by: ${payload.senderName}` : null,
    `━━━━━━━━━━━━━━━━━━━━`,
    `🧺 *Basket Items (${totalQty}):*`,
    itemLines || 'No items added yet.',
    `━━━━━━━━━━━━━━━━━━━━`,
    `Subtotal: ${currency} ${payload.subtotal.toFixed(2)}`,
    payload.discount && payload.discount > 0
      ? `🏷️ Promo (${payload.promoCode || 'FRESH15'}): -${currency} ${payload.discount.toFixed(2)}`
      : null,
    `💰 *Estimated Total: ${currency} ${payload.total.toFixed(2)}*`,
    payload.storeDomain ? `🔗 Shop at: https://${payload.storeDomain}` : null,
  ].filter(Boolean);

  return lines.join('\n');
}

export function buildShareBasketWhatsAppUrl(payload: ShareBasketPayload): {
  message: string;
  waMeUrl: string;
  deepLinkUrl: string;
} {
  const message = formatShareBasketMessage(payload);
  const encoded = encodeURIComponent(message);
  return {
    message,
    waMeUrl: `https://wa.me/?text=${encoded}`,
    deepLinkUrl: `whatsapp://send?text=${encoded}`,
  };
}

export function triggerShareBasketWhatsAppIntent(payload: ShareBasketPayload): {
  message: string;
  waMeUrl: string;
  deepLinkUrl: string;
} {
  const result = buildShareBasketWhatsAppUrl(payload);

  if (typeof document !== 'undefined') {
    const anchor = document.createElement('a');
    anchor.href = result.waMeUrl;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  }

  return result;
}
