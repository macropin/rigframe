#!/usr/bin/env node
/**
 * The `rigframe` command: a frame's bill of materials, every printable part of it
 * exported as STEP and STL, and the ladders to calibrate its dovetail with, for any
 * set of parameters.
 *
 *   rigframe bom    [--config frame.json] [--set key=value ...]
 *   rigframe export [--config frame.json] [--set key=value ...] [--out dir] [--format step,stl]
 *   rigframe calibrate [--config frame.json] [--set key=value ...] [--out dir] [--format step,stl]
 *   rigframe params [--config frame.json] [--set key=value ...]
 *
 * `--config` reads parameters from a JSON file; each `--set` overrides one, its
 * value read as JSON where it parses (numbers, true/false, [1, 2]) and as a string
 * otherwise; a list can leave its brackets off (1,2). Needs the occt-wasm kernel installed beside brepjs.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

import { compound, exportSTEP, exportSTL, OcctWasmAdapter, registerKernel, unwrap, type AnyShape } from 'brepjs';

import { bom, printableParts } from './bom.js';
import { listParams, type RigframeParams } from './config.js';
import { rigframe } from './frame.js';
import { ladderParts, ladders } from './ladder.js';
import { DesignError } from './params.js';

const USAGE = `usage: rigframe <bom|export|calibrate|params> [--config file.json] [--set key=value ...] [--out dir] [--format step,stl]`;

/** A `--set` value: JSON where it parses, else the bare string. A list's brackets can be left off. */
function value(key: string, raw: string): unknown {
  const bare = listParams.includes(key) && !raw.trim().startsWith('[');
  try {
    return JSON.parse(bare ? `[${raw}]` : raw);
  } catch {
    return raw;
  }
}

function paramsFrom(config: string | undefined, sets: readonly string[]): Partial<RigframeParams> {
  const params: Record<string, unknown> = config ? JSON.parse(readFileSync(config, 'utf8')) : {};
  for (const set of sets) {
    const eq = set.indexOf('=');
    if (eq < 1) throw new Error(`--set ${set}: expected key=value`);
    const key = set.slice(0, eq);
    params[key] = value(key, set.slice(eq + 1));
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

/** Writes a shape as `name`.step and .stl, whichever are asked for. */
async function write(out: string, name: string, shape: AnyShape, formats: ReadonlySet<string>): Promise<void> {
  const file = async (path: string, blob: Blob) => writeFileSync(join(out, path), Buffer.from(await blob.arrayBuffer()));
  if (formats.has('step')) await file(`${name}.step`, unwrap(exportSTEP(shape)));
  if (formats.has('stl')) await file(`${name}.stl`, unwrap(exportSTL(shape, { binary: true })));
}

export async function main(argv: readonly string[]): Promise<number> {
  const { positionals, values } = parseArgs({
    args: [...argv],
    allowPositionals: true,
    options: {
      config: { type: 'string' },
      set: { type: 'string', multiple: true, default: [] },
      out: { type: 'string' },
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
  const formats = new Set((values.format ?? '').split(',').map((f) => f.trim()));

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
    const out = values.out ?? 'out/export';
    mkdirSync(out, { recursive: true });
    const parts = printableParts(frame);
    for (const part of parts) {
      await write(out, part.name, part.shape, formats);
      console.log(`  print ${String(part.count).padStart(2)} × ${part.name}`);
    }
    const manifest = parts.map((p) => ({ name: p.name, kind: p.kind, count: p.count }));
    writeFileSync(join(out, 'parts.json'), `${JSON.stringify({ params: frame.params, parts: manifest, bom: bom(frame) }, null, 2)}\n`);
    console.log(`${parts.length} part(s) -> ${out}/`);
    return 0;
  }
  if (command === 'calibrate') {
    await loadKernel();
    const out = values.out ?? 'out/calibration';
    mkdirSync(out, { recursive: true });
    for (const ladder of ladders(params)) {
      const name = `ladder-${ladder.name}`;
      await write(out, name, compound(ladderParts(ladder).map((part) => part.shape)), formats);
      console.log(`${name}: ${ladder.parameter}, loosest first`);
      const key = (marks: number, value: number) => `  ${marks} ${`${ladder.mark}${marks === 1 ? '' : 's'}`.padEnd(8)}${value}`;
      for (const { marks, value } of ladder.rungs) {
        console.log(key(marks, value) + (value === frame.params[ladder.parameter] ? '  (as set)' : ''));
      }
      for (const { marks, value, reason } of ladder.omitted) console.log(`${key(marks, value)}  left off: ${reason}`);
    }
    console.log(`Ladders -> ${out}/. Print them in this order: see docs/calibration.md.`);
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
