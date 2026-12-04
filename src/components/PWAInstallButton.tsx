import { useEffect, useState } from 'react';
import { useAppState } from '../context/AppStateContext';
import {
  AUTO_PWA_PROMPT_DELAY_MS,
  detectDeviceFormFactor,
  getFormFactorBadgeLabel,
  getPlatformInstallInstructions,
  isIOSFormFactor,
  PWA_DISMISS_STORAGE_KEY,
  shouldShowAutoInstallPrompt,
  type DeviceFormFactor,
} from '../utils/pwaInstall';
import {
  clearDeferredInstallPrompt,
  getDeferredInstallPrompt,
  isPWAStandaloneOrInstalled,
  subscribePWAPromptBridge,
} from '../utils/pwaPromptBridge';
import { Icon } from './Icon';

export function usePWAInstall() {
  const [isInstallable, setIsInstallable] = useState<boolean>(() => Boolean(getDeferredInstallPrompt()));
  const [isInstalled, setIsInstalled] = useState<boolean>(() => isPWAStandaloneOrInstalled());
  const [formFactor, setFormFactor] = useState<DeviceFormFactor>(() =>
    typeof window !== 'undefined'
      ? detectDeviceFormFactor({
          userAgent: window.navigator.userAgent,
          maxTouchPoints: window.navigator.maxTouchPoints,
          viewportWidth: window.innerWidth,
        })
      : 'desktop',
  );

  useEffect(() => {
    const syncBridge = () => {
      setIsInstallable(Boolean(getDeferredInstallPrompt()));
      setIsInstalled(isPWAStandaloneOrInstalled());
    };
    const handleResize = () => {
      setFormFactor(
        detectDeviceFormFactor({
          userAgent: window.navigator.userAgent,
          maxTouchPoints: window.navigator.maxTouchPoints,
          viewportWidth: window.innerWidth,
        }),
      );
    };

    syncBridge();
    const unsub = subscribePWAPromptBridge(syncBridge);
    window.addEventListener('resize', handleResize);
    return () => {
      unsub();
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  const installPWA = async (): Promise<'accepted' | 'dismissed' | 'fallback'> => {
    const promptEvent = getDeferredInstallPrompt();
    if (!promptEvent) return 'fallback';

    try {
      await promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      if (outcome === 'accepted') {
        clearDeferredInstallPrompt();
        setIsInstallable(false);
        setIsInstalled(true);
      }
      return outcome;
    } catch {
      return 'fallback';
    }
  };

  return {
    isInstallable,
    isInstalled,
    formFactor,
    isIOS: isIOSFormFactor(formFactor),
    installPWA,
  };
}

function readDismissedAt(): number | null {
  try {
    const raw = window.localStorage.getItem(PWA_DISMISS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function PWAInstallGuideModal({
  open,
  onClose,
  storeName,
  storeDomain,
  formFactor,
  isInstallable,
  onInstallNow,
}: {
  open: boolean;
  onClose: () => void;
  storeName: string;
  storeDomain: string;
  formFactor: DeviceFormFactor;
  isInstallable: boolean;
  onInstallNow: () => void;
}) {
  if (!open) return null;

  const instructions = getPlatformInstallInstructions(formFactor, storeName);
  const badgeLabel = getFormFactorBadgeLabel(formFactor);

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Install ${storeName} App`}
        className="w-full max-w-[390px] rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/30 dark:border-dark-outline-variant/30 p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-light-primary text-light-on-primary flex items-center justify-center shadow-sm shrink-0">
              <Icon name="shopping_basket" className="text-[20px]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h3 className="font-headline text-[16px] font-bold text-light-on-surface dark:text-dark-on-surface leading-tight truncate">
                  {instructions.title}
                </h3>
              </div>
              <p className="font-mono text-[11px] text-light-primary dark:text-dark-primary truncate">
                {storeDomain && storeDomain !== '—' ? storeDomain : badgeLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close install instructions"
            className="w-7 h-7 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0 cursor-pointer"
          >
            <Icon name="close" className="text-[16px]" />
          </button>
        </div>

        <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed mb-3.5">
          Install as a standalone {badgeLabel.toLowerCase()} with offline catalog browsing and automatic 1-minute background updates:
        </p>

        <div className="space-y-2.5 mb-4">
          <div className="p-2.5 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/20 dark:border-dark-outline-variant/20 flex items-start gap-2.5">
            <Icon name="desktop_windows" className="text-[18px] text-light-primary dark:text-dark-primary shrink-0 mt-0.5" />
            <div className="text-[11px] text-light-on-surface dark:text-dark-on-surface">
              <p className="font-bold">Android, Tablet &amp; Chrome / Edge Web</p>
              <p className="text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                Click the <strong>Install</strong> icon in the address bar or browser menu (<strong>Install app</strong>) to download directly.
              </p>
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/20 dark:border-dark-outline-variant/20 flex items-start gap-2.5">
            <Icon name="phone_iphone" className="text-[18px] text-light-primary dark:text-dark-primary shrink-0 mt-0.5" />
            <div className="text-[11px] text-light-on-surface dark:text-dark-on-surface">
              <p className="font-bold">iPhone &amp; iPad (Safari)</p>
              <p className="text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                {instructions.primaryStep} Then <strong>Add to Home Screen</strong>.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-light-outline-variant/20 dark:border-dark-outline-variant/20">
          <span className="font-mono text-[10px] text-light-primary dark:text-dark-primary flex items-center gap-1">
            <Icon name="offline_pin" className="text-[14px]" />
            Offline &amp; 1-Min Auto Sync
          </span>
          <div className="flex items-center gap-2">
            {isInstallable && (
              <button
                type="button"
                onClick={onInstallNow}
                className="px-3.5 py-1.5 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-[12px] font-bold cursor-pointer"
              >
                Download App
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg bg-light-surface-container-high dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface text-[12px] font-semibold cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { branding } = useAppState();
  const { isInstallable, isInstalled, formFactor, installPWA } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  const storeName = branding.storeName?.trim() || 'Storefront';
  const storeDomain = branding.customDomain?.trim() || '';

  if (isInstalled) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-light-primary-container/60 dark:bg-dark-primary-container/50 text-light-primary dark:text-dark-primary font-mono text-[10px] font-bold">
        <Icon name="check_circle" className="text-[12px]" />
        App Installed
      </span>
    );
  }

  const handleClick = async () => {
    const result = await installPWA();
    if (result === 'fallback') {
      setShowGuideModal(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        aria-label={`Install ${storeName} App`}
        title={`Install ${storeName} App`}
        className={
          compact
            ? 'pwa-light-loop h-9 px-3 rounded-full text-white flex items-center gap-1 text-[12px] font-bold border border-[#A5F396]/80 shrink-0 cursor-pointer'
            : 'pwa-light-loop inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-white font-label text-label-md font-semibold border border-[#A5F396]/80 cursor-pointer'
        }
      >
        <Icon name="install_mobile" className="text-[16px] relative z-10" />
        <span className="relative z-10">App</span>
      </button>

      <PWAInstallGuideModal
        open={showGuideModal}
        onClose={() => setShowGuideModal(false)}
        storeName={storeName}
        storeDomain={storeDomain}
        formFactor={formFactor}
        isInstallable={isInstallable}
        onInstallNow={() => void handleClick()}
      />
    </>
  );
}

export function AutoPWAInstallPrompt() {
  const { branding, route } = useAppState();
  const { isInstallable, isInstalled, formFactor, installPWA } = usePWAInstall();
  const [delayElapsed, setDelayElapsed] = useState(false);
  const [dismissedAt, setDismissedAt] = useState<number | null>(() => readDismissedAt());
  const [showGuideModal, setShowGuideModal] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDelayElapsed(true);
    }, AUTO_PWA_PROMPT_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, []);

  const visible = shouldShowAutoInstallPrompt({
    isStandalone: isPWAStandaloneOrInstalled(),
    isInstalled,
    delayElapsed,
    dismissedAt,
    now: Date.now(),
  });

  const storeName = branding.storeName?.trim() || 'Storefront';
  const storeDomain = branding.customDomain?.trim() || '';
  const instructions = getPlatformInstallInstructions(formFactor, storeName);
  const badgeLabel = getFormFactorBadgeLabel(formFactor);

  const handleDismiss = () => {
    const now = Date.now();
    setDismissedAt(now);
    try {
      window.localStorage.setItem(PWA_DISMISS_STORAGE_KEY, String(now));
    } catch {
      // ignore storage failure
    }
  };

  const handleInstallAction = async () => {
    const outcome = await installPWA();
    if (outcome === 'accepted') {
      handleDismiss();
    } else if (outcome === 'fallback') {
      setShowGuideModal(true);
    }
  };

  const isStorefrontView = route === '/' || route === '/store';

  return (
    <>
      {visible && !showGuideModal && (
        <aside
          role="dialog"
          aria-label={`Download ${storeName} App`}
          className={`fixed z-40 ${
            isStorefrontView
              ? 'bottom-[88px] inset-x-3 sm:inset-x-auto sm:bottom-5 sm:right-5 sm:w-[376px]'
              : 'bottom-4 inset-x-3 sm:inset-x-auto sm:bottom-5 sm:right-5 sm:w-[376px]'
          } rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-primary/30 dark:border-dark-primary/30 p-3.5 shadow-2xl`}
        >
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-light-primary text-light-on-primary flex items-center justify-center shrink-0 overflow-hidden shadow-sm">
              {branding.lightLogoUrl ? (
                <img
                  src={branding.lightLogoUrl}
                  alt={`${storeName} logo`}
                  className="w-full h-full object-cover bg-white"
                />
              ) : (
                <Icon name="shopping_basket" className="text-[22px]" />
              )}
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="inline-block font-mono text-[10px] font-semibold uppercase tracking-wide text-light-primary dark:text-dark-primary">
                    {badgeLabel}
                  </span>
                  <h3 className="font-headline text-[14px] font-bold text-light-on-surface dark:text-dark-on-surface leading-snug">
                    Install {storeName} App
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={handleDismiss}
                  aria-label="Dismiss install prompt"
                  className="w-6 h-6 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0 cursor-pointer"
                >
                  <Icon name="close" className="text-[14px]" />
                </button>
              </div>

              <p className="mt-1 text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant leading-snug">
                {isInstallable
                  ? 'One-tap download for mobile, tablet & web with offline catalog & 1-min background sync.'
                  : `${instructions.primaryStep} Includes offline browsing & 1-min auto sync.`}
              </p>

              <div className="mt-2.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleInstallAction()}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-[12px] font-bold hover:opacity-95 transition-opacity cursor-pointer"
                >
                  <Icon name="download" className="text-[15px]" />
                  <span>{isInstallable ? 'Download App' : 'Install App'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDismiss}
                  className="px-3 py-1.5 rounded-lg bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant text-[12px] font-semibold hover:bg-light-surface-container-high dark:hover:bg-dark-surface-container-high cursor-pointer"
                >
                  Later
                </button>
              </div>
            </div>
          </div>
        </aside>
      )}

      <PWAInstallGuideModal
        open={showGuideModal}
        onClose={() => {
          setShowGuideModal(false);
          handleDismiss();
        }}
        storeName={storeName}
        storeDomain={storeDomain}
        formFactor={formFactor}
        isInstallable={isInstallable}
        onInstallNow={() => void handleInstallAction()}
      />
    </>
  );
}

export function OfflineIndicator() {
  const { branding } = useAppState();
  const [isOffline, setIsOffline] = useState(!navigator.onLine);

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (!isOffline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-600 px-3.5 py-2 text-white text-xs font-semibold shadow-lg">
      <Icon name="wifi_off" className="text-[16px]" />
      <span>Offline Mode — Browsing cached {branding.storeName || 'Storefront'} catalog</span>
    </div>
  );
}
