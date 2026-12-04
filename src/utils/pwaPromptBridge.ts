export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

type PromptListener = () => void;

let deferredPromptEvent: BeforeInstallPromptEvent | null = null;
let appInstalledFlag = false;
let initialized = false;
const listeners = new Set<PromptListener>();

function notifyListeners() {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore subscriber failure
    }
  });
}

export function initEarlyPWAPromptCapture() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  if (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: window-controls-overlay)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  ) {
    appInstalledFlag = true;
  }

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    deferredPromptEvent = e as BeforeInstallPromptEvent;
    notifyListeners();
  });

  window.addEventListener('appinstalled', () => {
    appInstalledFlag = true;
    deferredPromptEvent = null;
    notifyListeners();
  });
}

export function subscribePWAPromptBridge(listener: PromptListener): () => void {
  initEarlyPWAPromptCapture();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getDeferredInstallPrompt(): BeforeInstallPromptEvent | null {
  return deferredPromptEvent;
}

export function clearDeferredInstallPrompt() {
  deferredPromptEvent = null;
  notifyListeners();
}

export function isPWAStandaloneOrInstalled(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    appInstalledFlag ||
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: window-controls-overlay)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}
