import { webcrypto } from 'node:crypto';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

if (!globalThis.crypto?.subtle) {
  Object.defineProperty(globalThis, 'crypto', {
    value: webcrypto,
  });
}

// JSDOM does not decode images or implement object URLs. The browser smoke test
// exercises the real decoder and verifies that it rejects damaged images.
Object.defineProperty(HTMLImageElement.prototype, 'decode', { configurable: true, value: async () => {} });
Object.defineProperties(URL, {
  createObjectURL: { configurable: true, value: () => 'blob:jsdom' },
  revokeObjectURL: { configurable: true, value: () => {} },
});

afterEach(() => {
  cleanup();
});
