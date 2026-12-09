import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildPwaManifest,
  formatShortName,
  normalizeManifestHexColor,
  sanitizeManifestUrl,
} from './pwaManifest.ts';

test('buildPwaManifest includes all required and key W3C PWA manifest fields', () => {
  const manifest = buildPwaManifest();

  assert.equal(manifest.id, '/');
  assert.equal(manifest.start_url, '/');
  assert.equal(manifest.scope, '/');
  assert.equal(manifest.display, 'standalone');
  assert.ok(manifest.name.length > 0);
  assert.ok(manifest.short_name.length > 0 && manifest.short_name.length <= 12);
  assert.ok(manifest.description.length > 0);
  assert.match(manifest.theme_color, /^#[0-9A-F]{6}$/);
  assert.match(manifest.background_color, /^#[0-9A-F]{6}$/);
  assert.equal(manifest.prefer_related_applications, false);
  assert.ok(manifest.categories.includes('shopping'));
  assert.ok(manifest.shortcuts.length >= 2);
  assert.ok(manifest.screenshots.some((s) => s.form_factor === 'wide'));
  assert.ok(manifest.screenshots.some((s) => s.form_factor === 'narrow'));

  // Required 192x192 & 512x512 icons + separate maskable entry (never "any maskable")
  const has192 = manifest.icons.some((i) => i.sizes === '192x192' && i.purpose === 'any');
  const has512 = manifest.icons.some((i) => i.sizes === '512x512' && i.purpose === 'any');
  const hasMaskable = manifest.icons.some((i) => i.sizes === '512x512' && i.purpose === 'maskable');
  assert.equal(has192, true);
  assert.equal(has512, true);
  assert.equal(hasMaskable, true);
  assert.equal(
    manifest.icons.some((i) => String(i.purpose).includes('any') && String(i.purpose).includes('maskable')),
    false,
  );
});

test('sanitizeManifestUrl strips example.com / example.org / unsafe URLs', () => {
  assert.equal(sanitizeManifestUrl('https://example.com/icon.png', '/pwa-512x512.png'), '/pwa-512x512.png');
  assert.equal(sanitizeManifestUrl('http://cdn.example.org/app', '/'), '/');
  assert.equal(sanitizeManifestUrl('javascript:alert(1)', '/'), '/');
  assert.equal(sanitizeManifestUrl('//evil.com/path', '/'), '/');
  assert.equal(sanitizeManifestUrl('/store?cat=produce', '/'), '/store?cat=produce');
  assert.equal(
    sanitizeManifestUrl('https://storefront.technzones.com/icon.png', '/pwa-512x512.png'),
    'https://storefront.technzones.com/icon.png',
  );
});

test('formatShortName enforces max 12 characters and normalizeManifestHexColor validates hex', () => {
  assert.equal(formatShortName('Daily Essentials Grocery Market').length <= 12, true);
  assert.equal(formatShortName('   '), 'DailyStore');
  assert.equal(normalizeManifestHexColor('#1cc029', '#006948'), '#1CC029');
  assert.equal(normalizeManifestHexColor('bad-color', '#006948'), '#006948');
});
