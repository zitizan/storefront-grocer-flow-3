import { useEffect, useState } from 'react';
import { Icon } from './Icon';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstallable, setIsInstallable] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);

  useEffect(() => {
    if (window.matchMedia('(display-mode: standalone)').matches) {
      setIsInstalled(true);
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setIsInstallable(true);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setIsInstallable(false);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const installPWA = async (): Promise<'accepted' | 'dismissed' | 'fallback'> => {
    if (!deferredPrompt) return 'fallback';

    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;

    if (outcome === 'accepted') {
      setDeferredPrompt(null);
      setIsInstallable(false);
    }
    return outcome;
  };

  return { isInstallable, isInstalled, installPWA };
}

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { isInstallable, isInstalled, installPWA } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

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
        aria-label="Install Storefront App"
        title="Install Daily Essentials Storefront App"
        className={
          compact
            ? 'pwa-light-loop h-9 px-3 rounded-full text-white flex items-center gap-1 text-[12px] font-bold border border-[#A5F396]/80 shrink-0 cursor-pointer'
            : 'pwa-light-loop inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-white font-label text-label-md font-semibold border border-[#A5F396]/80 cursor-pointer'
        }
      >
        <Icon name="install_mobile" className="text-[16px] relative z-10" />
        <span className="relative z-10">App</span>
      </button>

      {showGuideModal && (
        <div
          className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowGuideModal(false)}
        >
          <div
            className="w-full max-w-[380px] rounded-2xl bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant/30 dark:border-dark-outline-variant/30 p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 mb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-light-primary text-light-on-primary flex items-center justify-center shadow-sm">
                  <Icon name="shopping_basket" className="text-[20px]" />
                </div>
                <div>
                  <h3 className="font-headline text-[16px] font-bold text-light-on-surface dark:text-dark-on-surface leading-tight">
                    Install Daily Essentials App
                  </h3>
                  <p className="font-mono text-[11px] text-light-primary dark:text-dark-primary">
                    store.dailyessentials.com
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="w-7 h-7 rounded-full bg-light-surface-container-high dark:bg-dark-surface-container-high flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant cursor-pointer"
              >
                <Icon name="close" className="text-[16px]" />
              </button>
            </div>

            <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed mb-3.5">
              This storefront is configured with a Web App Manifest &amp; Service Worker for standalone home-screen installation and offline catalog caching:
            </p>

            <div className="space-y-2.5 mb-4">
              <div className="p-2.5 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/20 dark:border-dark-outline-variant/20 flex items-start gap-2.5">
                <Icon name="desktop_windows" className="text-[18px] text-light-primary dark:text-dark-primary shrink-0 mt-0.5" />
                <div className="text-[11px] text-light-on-surface dark:text-dark-on-surface">
                  <p className="font-bold">Chrome / Edge Desktop &amp; Android</p>
                  <p className="text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                    Open in a top-level browser tab and click the <strong>Install DailyStore</strong> icon in the address bar.
                  </p>
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant/20 dark:border-dark-outline-variant/20 flex items-start gap-2.5">
                <Icon name="phone_iphone" className="text-[18px] text-light-primary dark:text-dark-primary shrink-0 mt-0.5" />
                <div className="text-[11px] text-light-on-surface dark:text-dark-on-surface">
                  <p className="font-bold">iOS Safari (iPhone &amp; iPad)</p>
                  <p className="text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                    Tap the <strong>Share</strong> button in Safari and choose <strong>Add to Home Screen</strong>.
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-light-outline-variant/20 dark:border-dark-outline-variant/20">
              <span className="font-mono text-[10px] text-light-primary dark:text-dark-primary flex items-center gap-1">
                <Icon name="offline_pin" className="text-[14px]" />
                Service Worker Active
              </span>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="px-4 py-1.5 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-[12px] font-bold cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineIndicator() {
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
      <span>Offline Mode — Browsing cached Daily Essentials catalog</span>
    </div>
  );
}
