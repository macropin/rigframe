/// <reference types="vite/client" />

/** Size of occt-wasm.wasm in bytes, set by vite.config.ts. */
declare const __KERNEL_BYTES__: number;

/** The kernel's Emscripten glue, untyped: its factory takes the module's print hooks. */
declare module 'occt-wasm/dist/occt-wasm.js' {
  const createModule: (options: Record<string, unknown>) => Promise<unknown>;
  export default createModule;
}
