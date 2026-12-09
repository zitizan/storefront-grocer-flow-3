import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildShareBasketWhatsAppUrl,
  buildWhatsAppOrderUrl,
  formatShareBasketMessage,
  formatWhatsAppOrderMessage,
  generateOrderNumber,
  sanitizeWhatsAppPhone,
  type WhatsAppOrderPayload,
} from './whatsappOrder';

const SAMPLE_PAYLOAD: WhatsAppOrderPayload = {
  orderNo: '#ORD-4933',
  storeName: 'Daily Essentials',
  storeDomain: 'store.dailyessentials.com',
  merchantPhone: '+974 5000 1234',
  customerName: 'Nadia Al-Mansoor',
  customerPhone: '+974 5512 3456',
  addressLabel: 'Home Villa',
  addressDetails: 'Zone 54, Street 812, Bldg 42',
  addressNote: 'Leave with security at gate',
  deliveryWindowLabel: 'Express Rush (25 - 30 mins)',
  paymentMethodLabel: 'Cash on Delivery (QAR)',
  items: [
    {
      id: 'pop_1',
      name: 'Organic Hass Avocados',
      unit: '500g Pack',
      price: 22.0,
      qty: 2,
    },
    {
      id: 'pop_2',
      name: 'Baladna Fresh Full Cream Milk',
      unit: '2L Bottle',
      price: 14.5,
      qty: 1,
    },
  ],
  currency: 'QAR',
  subtotal: 58.5,
  discount: 8.78,
  promoCode: 'FRESH15',
  deliveryFee: 10.0,
  total: 59.72,
};

test('sanitizeWhatsAppPhone strips non-digits and normalizes 8-digit Qatar numbers', () => {
  assert.equal(sanitizeWhatsAppPhone('+974 5000 1234'), '97450001234');
  assert.equal(sanitizeWhatsAppPhone('5512 3456'), '97455123456');
  assert.equal(sanitizeWhatsAppPhone(''), '97450001234');
  assert.equal(sanitizeWhatsAppPhone('+1 (555) 234-5678'), '15552345678');
});

test('formatWhatsAppOrderMessage produces structured human-readable summary', () => {
  const message = formatWhatsAppOrderMessage(SAMPLE_PAYLOAD);
  assert.ok(message.includes('NEW WHATSAPP ORDER #ORD-4933'));
  assert.ok(message.includes('Daily Essentials (store.dailyessentials.com)'));
  assert.ok(message.includes('Nadia Al-Mansoor'));
  assert.ok(message.includes('Home Villa — Zone 54, Street 812, Bldg 42'));
  assert.ok(message.includes('2x Organic Hass Avocados* (500g Pack) — QAR 44.00'));
  assert.ok(message.includes('1x Baladna Fresh Full Cream Milk* (2L Bottle) — QAR 14.50'));
  assert.ok(message.includes('Promo (FRESH15):* -QAR 8.78'));
  assert.ok(message.includes('TOTAL DUE: QAR 59.72'));
});

test('buildWhatsAppOrderUrl returns valid wa.me and deepLink URLs', () => {
  const result = buildWhatsAppOrderUrl(SAMPLE_PAYLOAD);
  assert.equal(result.sanitizedPhone, '97450001234');
  assert.ok(result.waMeUrl.startsWith('https://wa.me/97450001234?text='));
  assert.ok(result.deepLinkUrl.startsWith('whatsapp://send?phone=97450001234&text='));
  assert.equal(decodeURIComponent(result.waMeUrl.split('?text=')[1]), result.message);
});

test('formatShareBasketMessage and buildShareBasketWhatsAppUrl format a shareable basket list for friends and family', () => {
  const shareRes = buildShareBasketWhatsAppUrl({
    storeName: 'Daily Essentials',
    storeDomain: 'store.dailyessentials.com',
    senderName: 'Nadia Al-Mansoor',
    items: SAMPLE_PAYLOAD.items,
    currency: 'QAR',
    subtotal: 58.5,
    discount: 8.78,
    promoCode: 'FRESH15',
    total: 49.72,
  });
  assert.ok(shareRes.message.includes('Shared Grocery Basket from Daily Essentials'));
  assert.ok(shareRes.message.includes('2x Organic Hass Avocados* (500g Pack) — QAR 44.00'));
  assert.ok(shareRes.message.includes('1x Baladna Fresh Full Cream Milk* (2L Bottle) — QAR 14.50'));
  assert.ok(shareRes.waMeUrl.startsWith('https://wa.me/?text='));
  assert.equal(
    decodeURIComponent(shareRes.waMeUrl.split('?text=')[1]),
    formatShareBasketMessage({
      storeName: 'Daily Essentials',
      storeDomain: 'store.dailyessentials.com',
      senderName: 'Nadia Al-Mansoor',
      items: SAMPLE_PAYLOAD.items,
      currency: 'QAR',
      subtotal: 58.5,
      discount: 8.78,
      promoCode: 'FRESH15',
      total: 49.72,
    }),
  );
});

test('generateOrderNumber creates #ORD-TIME DATE format with padded fields', () => {
  const sampleDate = new Date(2026, 11, 5, 8, 4, 9);
  const orderNo = generateOrderNumber(sampleDate);
  assert.equal(orderNo, '#ORD-08:04:09 05-12-2026');
  assert.ok(orderNo.length <= 40);

  const afternoonDate = new Date(2026, 0, 19, 17, 35, 52);
  assert.equal(generateOrderNumber(afternoonDate), '#ORD-17:35:52 19-01-2026');
});

