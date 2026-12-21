import { registerSW } from 'virtual:pwa-register';

let initialized = false;

/**
 * Keeps desktop and mobile/PWA sessions automatically up to date whenever new builds are published,
 * without requiring users to manually hard-refresh or clear browser cache.
 */
export function initAutoUpdate(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  if (!('serviceWorker' in navigator)) return;

  if (import.meta.env.DEV) {
    void navigator.serviceWorker.getRegistrations().then((registrations) => {
      registrations.forEach((registration) => {
        void registration.unregister();
      });
    });
    if ('caches' in window) {
      void caches.keys().then((cacheNames) => {
        cacheNames.forEach((name) => {
          if (name.includes('workbox')) {
            void caches.delete(name);
          }
        });
      });
    }
    return;
  }

  const hadControllerAtBoot = Boolean(navigator.serviceWorker.controller);
  let hasReloaded = false;
  let lastCheckAt = 0;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadControllerAtBoot || hasReloaded) return;
    hasReloaded = true;
    window.location.reload();
  });

  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      void updateSW(true);
    },
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;

      const checkForUpdate = () => {
        if (!navigator.onLine) return;
        const now = Date.now();
        if (now - lastCheckAt < 30_000) return;
        lastCheckAt = now;
        void registration.update().catch(() => {
          // ignore transient offline/network update check errors
        });
      };

      // Check whenever user returns to app on mobile (app switch / screen wake)
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          checkForUpdate();
        }
      });

      window.addEventListener('focus', checkForUpdate);
      window.addEventListener('online', checkForUpdate);

      // Periodic check for long-running open sessions
      window.setInterval(checkForUpdate, 5 * 60 * 1000);
    },
  });
}
