import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFreshHandoverEnvText,
  deriveFreshStoreBootConfig,
  normalizeStoreSlug,
} from './freshStoreConfig';

test('deriveFreshStoreBootConfig stays disabled when VITE_FRESH_STORE is unset', () => {
  const cfg = deriveFreshStoreBootConfig({});
  assert.equal(cfg.enabled, false);
});

test('deriveFreshStoreBootConfig derives clean fresh store config from env vars', () => {
  const cfg = deriveFreshStoreBootConfig({
    VITE_FRESH_STORE: 'true',
    VITE_STORE_NAME: 'Zadal Sama Market',
    VITE_STORE_DOMAIN: 'https://storefront.technzones.com/',
    VITE_STORE_WHATSAPP: '+974 5555 8899',
    VITE_STORE_CURRENCY: 'usd',
    VITE_ADMIN_NAME: 'Murshid',
    VITE_ADMIN_EMAIL: 'owner@technzones.com',
    VITE_ADMIN_PASSWORD: 'SecretPass99',
  });

  assert.equal(cfg.enabled, true);
  assert.equal(cfg.storeName, 'Zadal Sama Market');
  assert.equal(cfg.storeSlugKey, 'zadalsamamarket');
  assert.equal(cfg.customDomain, 'storefront.technzones.com');
  assert.equal(cfg.whatsappNumber, '+974 5555 8899');
  assert.equal(cfg.currencyCode, 'USD');
  assert.equal(cfg.adminName, 'Murshid');
  assert.equal(cfg.adminEmail, 'owner@technzones.com');
  assert.equal(cfg.adminPassword, 'SecretPass99');
});

test('deriveFreshStoreBootConfig infers store name and admin email from domain when omitted', () => {
  const cfg = deriveFreshStoreBootConfig({
    VITE_FRESH_STORE: '1',
    VITE_STORE_DOMAIN: 'shop.fresh-oasis.qa',
  });

  assert.equal(cfg.enabled, true);
  assert.equal(cfg.storeName, 'Shop');
  assert.equal(cfg.adminEmail, 'admin@shop.fresh-oasis.qa');
});

test('normalizeStoreSlug strips unsafe characters', () => {
  assert.equal(normalizeStoreSlug('Al-Noor Fresh! 24/7'), 'alnoorfresh247');
});

test('buildFreshHandoverEnvText produces complete .env handover block', () => {
  const envText = buildFreshHandoverEnvText({
    storeName: 'Cedar Fresh',
    customDomain: 'https://storefront.technzones.com/store',
    whatsappNumber: '+974 5000 1234',
  });

  assert.match(envText, /VITE_FRESH_STORE=true/);
  assert.match(envText, /VITE_STORE_NAME=Cedar Fresh/);
  assert.match(envText, /VITE_STORE_DOMAIN=storefront\.technzones\.com/);
  assert.match(envText, /VITE_ADMIN_EMAIL=admin@storefront\.technzones\.com/);
});
