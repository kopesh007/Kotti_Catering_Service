import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

function offlineRelease(): Plugin {
  let outDir: string;
  return {
    name: 'kotti-offline-release',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    async closeBundle() {
      const files = (await readdir(outDir, { recursive: true, withFileTypes: true }))
        .filter((entry) => entry.isFile())
        .map((entry) => resolve(entry.parentPath ?? entry.path, entry.name).slice(outDir.length + 1).replace(/\\/g, '/'))
        .filter((path) => path !== 'sw.js' && path !== 'images/order-sheet-reference.png' && !path.endsWith('.map'))
        .sort();

      const workerPath = resolve(outDir, 'sw.js');
      const worker = await readFile(workerPath, 'utf8');
      const digest = createHash('sha256').update(worker);
      for (const file of files) {
        digest.update(file).update(await readFile(resolve(outDir, file)));
      }
      await writeFile(workerPath, worker
        .replace('__KOTTI_RELEASE__', digest.digest('hex').slice(0, 20))
        .replace('/* __KOTTI_PRECACHE__ */ []', () => JSON.stringify(files)));
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), offlineRelease()],
  server: {
    allowedHosts: ['certified-gully-yoyo.ngrok-free.dev'],
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}'],
  },
});
