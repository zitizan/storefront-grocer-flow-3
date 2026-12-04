export type DeviceFormFactor =
  | 'ios-mobile'
  | 'ios-tablet'
  | 'android-mobile'
  | 'android-tablet'
  | 'desktop';

export const AUTO_PWA_PROMPT_DELAY_MS = 10_000;
export const PWA_DISMISS_COOLDOWN_MS = 24 * 60 * 60 * 1000;
export const PWA_DISMISS_STORAGE_KEY = 'gf_pwa_auto_prompt_dismissed_at_v1';

export interface DeviceContext {
  userAgent: string;
  maxTouchPoints?: number;
  viewportWidth?: number;
}

export function detectDeviceFormFactor(ctx: DeviceContext): DeviceFormFactor {
  const ua = (ctx.userAgent || '').toLowerCase();
  const touchPoints = ctx.maxTouchPoints ?? 0;
  const width = ctx.viewportWidth ?? 1280;

  // iPadOS 13+ reports Macintosh in Safari UA with touch points > 1
  const isIPadOSDesktopUA = ua.includes('macintosh') && touchPoints > 1;
  if (ua.includes('ipad') || isIPadOSDesktopUA) {
    return 'ios-tablet';
  }
  if (ua.includes('iphone') || ua.includes('ipod')) {
    return 'ios-mobile';
  }
  if (ua.includes('android')) {
    return ua.includes('mobile') || width < 640 ? 'android-mobile' : 'android-tablet';
  }
  if ((ua.includes('tablet') || ua.includes('silk') || touchPoints > 1) && width >= 600 && width <= 1180) {
    return 'android-tablet';
  }
  return 'desktop';
}

export function isIOSFormFactor(formFactor: DeviceFormFactor): boolean {
  return formFactor === 'ios-mobile' || formFactor === 'ios-tablet';
}

export function getFormFactorBadgeLabel(formFactor: DeviceFormFactor): string {
  switch (formFactor) {
    case 'ios-mobile':
      return 'iPhone App';
    case 'ios-tablet':
      return 'iPad App';
    case 'android-mobile':
      return 'Mobile App';
    case 'android-tablet':
      return 'Tablet App';
    case 'desktop':
    default:
      return 'Desktop & Web App';
  }
}

export interface AutoPromptEvaluationInput {
  isStandalone: boolean;
  isInstalled: boolean;
  delayElapsed: boolean;
  dismissedAt: number | null;
  now: number;
  cooldownMs?: number;
}

export function shouldShowAutoInstallPrompt(input: AutoPromptEvaluationInput): boolean {
  if (input.isStandalone || input.isInstalled) {
    return false;
  }
  if (!input.delayElapsed) {
    return false;
  }
  const cooldown = input.cooldownMs ?? PWA_DISMISS_COOLDOWN_MS;
  if (input.dismissedAt !== null && Number.isFinite(input.dismissedAt)) {
    const elapsedSinceDismiss = input.now - input.dismissedAt;
    if (elapsedSinceDismiss >= 0 && elapsedSinceDismiss < cooldown) {
      return false;
    }
  }
  return true;
}

export function getPlatformInstallInstructions(
  formFactor: DeviceFormFactor,
  storeName: string,
): { title: string; primaryStep: string; secondaryStep: string } {
  const cleanStore = storeName.trim() || 'Storefront';
  if (formFactor === 'ios-mobile') {
    return {
      title: `Install ${cleanStore} on iPhone`,
      primaryStep: 'Tap the Share button at the bottom of Safari.',
      secondaryStep: 'Scroll down and choose Add to Home Screen.',
    };
  }
  if (formFactor === 'ios-tablet') {
    return {
      title: `Install ${cleanStore} on iPad`,
      primaryStep: 'Tap the Share icon in the top-right Safari bar.',
      secondaryStep: 'Select Add to Home Screen for full-screen tablet mode.',
    };
  }
  if (formFactor === 'android-mobile') {
    return {
      title: `Install ${cleanStore} on Android`,
      primaryStep: 'Tap Install App to download directly to your phone.',
      secondaryStep: 'Or open the browser menu (⋮) → Install app / Add to Home screen.',
    };
  }
  if (formFactor === 'android-tablet') {
    return {
      title: `Install ${cleanStore} on Tablet`,
      primaryStep: 'Tap Install App to add the tablet standalone app.',
      secondaryStep: 'Or open browser menu (⋮) → Install app for split-screen & offline sync.',
    };
  }
  return {
    title: `Install ${cleanStore} Desktop Web App`,
    primaryStep: 'Click Install App to launch in its own desktop window.',
    secondaryStep: 'Or click the Install icon on the right side of Chrome or Edge address bar.',
  };
}
