import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUTO_PWA_PROMPT_DELAY_MS,
  detectDeviceFormFactor,
  getPlatformInstallInstructions,
  isIOSFormFactor,
  PWA_DISMISS_COOLDOWN_MS,
  shouldShowAutoInstallPrompt,
} from './pwaInstall';

test('AUTO_PWA_PROMPT_DELAY_MS defaults to 10 seconds', () => {
  assert.equal(AUTO_PWA_PROMPT_DELAY_MS, 10_000);
});

test('detectDeviceFormFactor classifies mobile, tablet, iOS/iPadOS, and desktop web accurately', () => {
  assert.equal(
    detectDeviceFormFactor({
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X)',
      maxTouchPoints: 5,
      viewportWidth: 390,
    }),
    'ios-mobile',
  );
  assert.equal(
    detectDeviceFormFactor({
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15',
      maxTouchPoints: 5,
      viewportWidth: 820,
    }),
    'ios-tablet',
  );
  assert.equal(
    detectDeviceFormFactor({
      userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Mobile Safari/537.36',
      maxTouchPoints: 5,
      viewportWidth: 412,
    }),
    'android-mobile',
  );
  assert.equal(
    detectDeviceFormFactor({
      userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-X910) AppleWebKit/537.36 Safari/537.36',
      maxTouchPoints: 5,
      viewportWidth: 960,
    }),
    'android-tablet',
  );
  assert.equal(
    detectDeviceFormFactor({
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36',
      maxTouchPoints: 0,
      viewportWidth: 1440,
    }),
    'desktop',
  );
  assert.equal(isIOSFormFactor('ios-tablet'), true);
  assert.equal(isIOSFormFactor('desktop'), false);
});

test('shouldShowAutoInstallPrompt waits for 10s delay, hides when installed, and respects cooldown', () => {
  const now = 1_700_000_000_000;
  assert.equal(
    shouldShowAutoInstallPrompt({
      isStandalone: false,
      isInstalled: false,
      delayElapsed: false,
      dismissedAt: null,
      now,
    }),
    false,
  );
  assert.equal(
    shouldShowAutoInstallPrompt({
      isStandalone: false,
      isInstalled: false,
      delayElapsed: true,
      dismissedAt: null,
      now,
    }),
    true,
  );
  assert.equal(
    shouldShowAutoInstallPrompt({
      isStandalone: true,
      isInstalled: false,
      delayElapsed: true,
      dismissedAt: null,
      now,
    }),
    false,
  );
  assert.equal(
    shouldShowAutoInstallPrompt({
      isStandalone: false,
      isInstalled: false,
      delayElapsed: true,
      dismissedAt: now - 60_000,
      now,
    }),
    false,
  );
  assert.equal(
    shouldShowAutoInstallPrompt({
      isStandalone: false,
      isInstalled: false,
      delayElapsed: true,
      dismissedAt: now - PWA_DISMISS_COOLDOWN_MS - 1,
      now,
    }),
    true,
  );
});

test('getPlatformInstallInstructions dynamically uses custom store name', () => {
  const info = getPlatformInstallInstructions('ios-tablet', 'Fresh Basket');
  assert.match(info.title, /Fresh Basket/);
  assert.match(info.title, /iPad/);
});
