import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';
import { initEarlyPWAPromptCapture } from './utils/pwaPromptBridge';
import { BACKEND_AUTO_SYNC_INTERVAL_MS } from './utils/backgroundSync';

initEarlyPWAPromptCapture();

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  registerSW({
    immediate: true,
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      window.setInterval(() => {
        if (navigator.onLine && document.visibilityState !== 'hidden') {
          void registration.update().catch(() => {
            // ignore transient SW update check failures while offline
          });
        }
      }, BACKEND_AUTO_SYNC_INTERVAL_MS);
    },
    onRegisterError() {
      // ignore SW registration failure in restricted environments
    },
  });
}

createRoot(document.getElementById('root')!).render(<App />);
