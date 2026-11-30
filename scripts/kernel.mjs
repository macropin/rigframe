// Registers the OpenCascade kernel once, for the tests and scripts. The library
// itself never does: that is its caller's job.
//
//   import './kernel.mjs';
//
// The kernel's own console chatter (the STEP writer's transfer statistics) is
// silenced; its errors stay on stderr.

import { OcctWasmAdapter, registerKernel } from 'brepjs';
import { OcctKernel } from 'occt-wasm';
// The Emscripten glue: its factory takes the module's print hooks.
import factory from 'occt-wasm/dist/occt-wasm.js';

const createModule = (options) =>
  factory({ ...options, print: () => {}, printErr: (line) => process.stderr.write(`${line}\n`) });

registerKernel('occt-wasm', OcctWasmAdapter.fromKernel(await OcctKernel.init({ createModule })));
