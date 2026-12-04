import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBannerCreatePayload,
  buildCategoryCreatePayload,
  buildCouponCreatePayload,
  buildDepartmentCreatePayload,
  buildDomainBindingPayload,
  buildOrderCreatePayload,
  buildPlatformUserPayload,
  buildProductCreatePayload,
  buildShippingMethodCreatePayload,
  buildStoreCreatePayload,
  buildSystemSettingsPayload,
  buildTenantCreatePayload,
  sanitizeDocId,
  toDomainBindingKey,
} from './firestorePayloads';

const T = 'SERVER_TS';

test('sanitizeDocId enforces safe regex and bounds', () => {
  assert.equal(sanitizeDocId('../admin/escape?'), 'admin_escape');
  assert.equal(sanitizeDocId('a'.repeat(200)).length, 128);
  assert.match(toDomainBindingKey('https://StoreFront.TechnZones.com/store'), /^[a-zA-Z0-9_-]+$/);
  assert.equal(toDomainBindingKey('storefront.technzones.com'), 'storefront_technzones_com');
});

test('buildStoreCreatePayload respects blueprint limits and strips oversized data URLs', () => {
  const payload = buildStoreCreatePayload(
    'mystore',
    'uid_123',
    {
      storeName: '  My Fresh Mart  ',
      tagline: 'x'.repeat(300),
      customDomain: 'shop.myfreshmart.com',
      logoFilename: 'logo.svg',
      lightLogoUrl: 'data:image/png;base64,' + 'A'.repeat(2500),
      faviconFilename: 'favicon.ico',
      faviconUrl: '/favicon.ico',
      whatsappNumber: '+974 5000 1234',
      freeDeliveryThreshold: 'QAR 100',
      orderTemplate: 'Order {order_no}',
    },
    true,
    T,
    T,
  );

  assert.equal(payload.storeId, 'mystore');
  assert.equal(payload.ownerUid, 'uid_123');
  assert.equal(payload.storeName, 'My Fresh Mart');
  assert.equal(payload.tagline.length, 200);
  assert.equal(payload.lightLogoUrl, '');
  assert.equal(payload.faviconUrl, '/favicon.ico');
  assert.equal(payload.isPublic, true);
  assert.equal(payload.createdAt, T);
  assert.equal(payload.updatedAt, T);
});

test('buildProductCreatePayload clamps stock, variants count, and string lengths', () => {
  const payload = buildProductCreatePayload(
    {
      id: 'prd-1',
      name: 'Fresh Mango',
      sku: 'SKU-1',
      category: 'Fruits',
      subcategory: 'Tropical',
      variants: Array.from({ length: 30 }, (_, i) => `Pack ${i}`),
      basePrice: 'QAR 12.00',
      stock: -10,
      description: 'D'.repeat(1200),
    },
    'store1',
    'uid_1',
    T,
    T,
  );

  assert.equal(payload.stock, 0);
  assert.equal(payload.available, false);
  assert.equal(payload.variants.length, 15);
  assert.equal(payload.description.length, 800);
  assert.equal(payload.isPublic, true);
});

test('buildOrderCreatePayload enforces status PENDING_WHATSAPP, bounds itemsCount & itemsSummary', () => {
  const payload = buildOrderCreatePayload(
    {
      id: 'ord-1',
      orderNo: '#ORD-100',
      customer: 'Ahmed',
      phone: '+974 5555 1234',
      status: 'DELIVERED',
      total: 'QAR 55.00',
      address: 'Doha',
      itemsCount: 0,
      channel: 'WhatsApp',
      deliveryFee: 'FREE',
      lineItems: [{ name: 'Apple', variantQty: '1 kg', amount: 'QAR 15.00' }],
      timestamp: 'Just now',
    },
    'store1',
    'owner_1',
    'cust_1',
    T,
    T,
  );

  assert.equal(payload.status, 'PENDING_WHATSAPP');
  assert.equal(payload.itemsCount, 1);
  assert.equal(payload.storeOwnerUid, 'owner_1');
  assert.equal(payload.customerUid, 'cust_1');
  assert.ok(payload.itemsSummary.includes('Apple'));
});

test('domain binding, department, category, banner, coupon, shipping, tenant, user, settings match blueprint keys', () => {
  const binding = buildDomainBindingPayload('shop.test.com', 'store1', 'Test Store', 'uid1', T);
  assert.equal(binding.domainKey, 'shop_test_com');
  assert.equal(binding.isPublic, true);

  const dept = buildDepartmentCreatePayload(
    { id: 'd1', title: 'Produce', subtitle: 'Fresh', badge: 'New' },
    'store1',
    'uid1',
    T,
    T,
  );
  assert.equal(dept.storeId, 'store1');

  const cat = buildCategoryCreatePayload(
    { id: 'c1', name: 'Veg', department: 'Produce', imageUrl: '/x.jpg', subcategories: ['Leafy'], active: true },
    'store1',
    'uid1',
    T,
    T,
  );
  assert.deepEqual(cat.subcategories, ['Leafy']);

  const ban = buildBannerCreatePayload(
    { id: 'b1', title: 'Sale', tag: 'HOT', cta: '/store', imageUrl: '/b.jpg', active: true },
    'store1',
    'uid1',
    T,
    T,
  );
  assert.equal(ban.active, true);

  const cup = buildCouponCreatePayload(
    { id: 'cp1', code: 'SAVE10', description: '10% off', active: true },
    'store1',
    'uid1',
    T,
    T,
  );
  assert.equal(cup.code, 'SAVE10');

  const ship = buildShippingMethodCreatePayload(
    { id: 's1', name: 'Van', regionNote: 'Doha', rate: 'QAR 10', isFree: false },
    'store1',
    'uid1',
    T,
    T,
  );
  assert.equal(ship.isFree, false);

  const ten = buildTenantCreatePayload(
    {
      id: 't1',
      name: 'Fresh',
      subdomain: 'fresh.grocerflow.app',
      customDomain: 'fresh.qa',
      plan: 'Pro',
      ordersLabel: '0 / 0',
      status: 'ACTIVE',
    },
    'uid1',
    T,
    T,
  );
  assert.equal(ten.ownerUid, 'uid1');

  const usr = buildPlatformUserPayload(
    {
      id: 'u1',
      name: 'Admin',
      email: 'ADMIN@TEST.COM',
      role: 'SUPER_ADMIN',
      tenantStore: 'Global',
      lastActive: 'Today',
      status: 'ACTIVE',
    },
    'uid1',
    T,
    T,
  );
  assert.equal(usr.email, 'admin@test.com');

  const sys = buildSystemSettingsPayload(
    {
      platformName: 'GrocerFlow',
      currencySymbol: 'QAR',
      primaryColorHex: '#1CC029',
      faviconFile: 'a',
      lightLogoFile: 'b',
      darkLogoFile: 'c',
      rootDomain: 'grocerflow.app',
      cnameTarget: 'cname.grocerflow.app',
      wildcardSubdomains: true,
      dynamicPwaManifests: true,
      smtpHost: '',
      smtpUser: '',
      smtpToken: '',
      stripeMode: 'Live',
      stripeWebhookStatus: '',
      inMemoryFallback: true,
      enabledChannels: [],
      defaultLanguage: 'English (en)',
      aiWriterMode: '',
    },
    T,
  );
  assert.equal(sys.rootDomain, 'grocerflow.app');
});
