export function retireOfflineApp(): void {
  if (!('serviceWorker' in navigator)) return;
  void navigator.serviceWorker.getRegistration().then(async (registration) => {
    const expected = new URL('sw.js', document.baseURI).href;
    if (!registration || registration.active?.scriptURL !== expected) return;
    if ('caches' in window) {
      const prefix = `kotti-catering:${registration.scope}:`;
      const keys = await caches.keys();
      await Promise.all(keys.filter((name) => name.startsWith(prefix)).map((name) => caches.delete(name)));
    }
    await registration.unregister();
  }).catch(() => undefined);
}
