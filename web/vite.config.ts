// The configurator: a static site that builds the frame in the browser.
//
//   npx vite web          dev server (make web)
//   npx vite build web    production build into web/dist (make web-build)
//
// Asset URLs are relative, so the build serves from any path. BASE_PATH sets an
// absolute one instead.
import { statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const require = createRequire(import.meta.url);
const kernel = require.resolve('occt-wasm/dist/occt-wasm.wasm');

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  base: process.env.BASE_PATH ?? './',
  define: {
    // The kernel's size, so its download can show progress whatever encoding it
    // is served with.
    __KERNEL_BYTES__: JSON.stringify(statSync(kernel).size),
  },
  server: {
    port: 5174,
    // The library in ../src.
    fs: { allow: [fileURLToPath(new URL('..', import.meta.url))] },
  },
  preview: { port: 4174 },
  optimizeDeps: {
    // Its glue finds the .wasm next to itself; pre-bundling would move it.
    exclude: ['occt-wasm'],
  },
  worker: { format: 'es' },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
    // The worker carries brepjs: big, but loaded off the main thread.
    chunkSizeWarningLimit: 3000,
  },
});
