import { Capacitor } from '@capacitor/core';

export function registerOfflineApp(): void {
  if (!import.meta.env.PROD || !window.isSecureContext ||
      !('serviceWorker' in navigator) || Capacitor.isNativePlatform()) return;

  const worker = new URL('sw.js', document.baseURI);
  void navigator.serviceWorker.register(worker).catch((error: unknown) => {
    console.warn('Could not install offline files for Kotti.', error);
  });
}
