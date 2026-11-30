#!/usr/bin/env node
/**
 * The `rigframe` command: a frame's bill of materials, and every printable part
 * of it exported as STEP and STL. The counterpart of the OpenSCAD model's
 * `make bom` / `make export`, for any set of parameters.
 *
 *   rigframe bom    [--config frame.json] [--set key=value ...]
 *   rigframe export [--config frame.json] [--set key=value ...] [--out dir] [--format step,stl]
 *   rigframe params [--config frame.json] [--set key=value ...]
 *
 * `--config` reads parameters from a JSON file; each `--set` overrides one, its
 * value read as JSON where it parses (numbers, true/false, [1, 2]) and as a string
 * otherwise. Needs the occt-wasm kernel installed beside brepjs.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

import { exportSTEP, exportSTL, OcctWasmAdapter, registerKernel, unwrap } from 'brepjs';

import { bom, printableParts } from './bom.js';
import type { RigframeParams } from './config.js';
import { rigframe } from './frame.js';
import { DesignError } from './params.js';

const USAGE = `usage: rigframe <bom|export|params> [--config file.json] [--set key=value ...] [--out dir] [--format step,stl]`;

/** A `--set` value: JSON where it parses, else the bare string. */
function value(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

function paramsFrom(config: string | undefined, sets: readonly string[]): Partial<RigframeParams> {
  const params: Record<string, unknown> = config ? JSON.parse(readFileSync(config, 'utf8')) : {};
  for (const set of sets) {
    const eq = set.indexOf('=');
    if (eq < 1) throw new Error(`--set ${set}: expected key=value`);
    params[set.slice(0, eq)] = value(set.slice(eq + 1));
  }
  return params as Partial<RigframeParams>;
}

type ModuleFactory = (options: Record<string, unknown>) => Promise<unknown>;

/**
 * Registers the OpenCascade kernel, its own console chatter (the STEP writer's
 * transfer statistics) silenced and its errors kept on stderr.
 */
async function loadKernel(): Promise<void> {
  let occt: typeof import('occt-wasm');
  let factory: ModuleFactory;
  try {
    occt = await import('occt-wasm');
    // The Emscripten glue, untyped: its factory takes the module's print hooks.
    const glue = 'occt-wasm/dist/occt-wasm.js';
    factory = ((await import(glue)) as { default: ModuleFactory }).default;
  } catch {
    throw new Error('the occt-wasm kernel is not installed: npm install occt-wasm');
  }
  const createModule: ModuleFactory = (options) =>
    factory({ ...options, print: () => {}, printErr: (line: string) => process.stderr.write(`${line}\n`) });
  registerKernel('occt-wasm', OcctWasmAdapter.fromKernel(await occt.OcctKernel.init({ createModule })));
}

async function writeBlob(path: string, blob: Blob): Promise<void> {
  writeFileSync(path, Buffer.from(await blob.arrayBuffer()));
}

export async function main(argv: readonly string[]): Promise<number> {
  const { positionals, values } = parseArgs({
    args: [...argv],
    allowPositionals: true,
    options: {
      config: { type: 'string' },
      set: { type: 'string', multiple: true, default: [] },
      out: { type: 'string', default: 'out/export' },
      format: { type: 'string', default: 'step,stl' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  const [command] = positionals;
  if (values.help || !command) {
    console.log(USAGE);
    return command ? 0 : 2;
  }
  const params = paramsFrom(values.config, values.set ?? []);
  const frame = rigframe(params);

  if (command === 'params') {
    console.log(JSON.stringify(frame.params, null, 2));
    return 0;
  }
  if (command === 'bom') {
    const rows = bom(frame);
    const width = Math.max(4, ...rows.map((r) => r.part.length));
    console.log('Bill of materials:');
    console.log(`  Qty  ${'Part'.padEnd(width)}  Notes`);
    for (const r of rows) console.log(`  ${String(r.qty).padStart(3)}  ${r.part.padEnd(width)}  ${r.note}`);
    return 0;
  }
  if (command === 'export') {
    await loadKernel();
    const formats = new Set((values.format ?? '').split(',').map((f) => f.trim()));
    const out = values.out ?? 'out/export';
    mkdirSync(out, { recursive: true });
    const parts = printableParts(frame);
    for (const part of parts) {
      if (formats.has('step')) await writeBlob(join(out, `${part.name}.step`), unwrap(exportSTEP(part.shape)));
      if (formats.has('stl')) await writeBlob(join(out, `${part.name}.stl`), unwrap(exportSTL(part.shape, { binary: true })));
      console.log(`  print ${String(part.count).padStart(2)} × ${part.name}`);
    }
    const manifest = parts.map((p) => ({ name: p.name, kind: p.kind, count: p.count }));
    writeFileSync(join(out, 'parts.json'), `${JSON.stringify({ params: frame.params, parts: manifest, bom: bom(frame) }, null, 2)}\n`);
    console.log(`${parts.length} part(s) -> ${out}/`);
    return 0;
  }
  console.error(USAGE);
  return 2;
}

// Run when invoked as a command, not when imported.
if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('/rigframe')) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (error: unknown) => {
      console.error(error instanceof DesignError ? `rigframe: ${error.message}` : error);
      process.exit(1);
    },
  );
}
