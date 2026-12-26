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
 *
 * `export` into a folder that holds an export of another frame removes the parts of it
 * that this one doesn't write, so nothing in the folder is out of date.
 */
import { existsSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { compound, exportSTEP, exportSTL, OcctWasmAdapter, registerKernel, unwrap, type AnyShape } from 'brepjs';

import { bom, printableParts } from './bom.js';
import { listParams, type RigframeParams } from './config.js';
import { rigframe } from './frame.js';
import { ladderParts, ladders } from './ladder.js';
import { DesignError } from './params.js';

const HELP = `usage: rigframe <command> [options]

commands:
  bom                print the bill of materials
  export             write every printable part, and how many of each in parts.json
  calibrate          write the ladders to calibrate a dovetail seam with
  params             print every parameter, the ones left unset filled in

options:
  --config <file>    read parameters from a JSON file
  --set <key=value>  set a parameter, over the file's; once for each
  --out <dir>        write into this folder (out/export, or out/calibration)
  --format <list>    write step, stl or both (step,stl)
  -h, --help         print this`;

const COMMANDS = ['bom', 'export', 'calibrate', 'params'];
const FORMATS = ['step', 'stl'];

/** A command that can't be run as given, or here: reported by its message alone. */
class CommandError extends Error {
  /** What the process exits with: 2 for a mistake in the command. */
  readonly status: number;

  constructor(message: string, status = 2) {
    super(message);
    this.status = status;
  }
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** A `--set` value: JSON where it parses, else the bare string. A list's brackets can be left off. */
function value(key: string, raw: string): unknown {
  const bare = listParams.includes(key) && !raw.trim().startsWith('[');
  try {
    return JSON.parse(bare ? `[${raw}]` : raw);
  } catch {
    return raw;
  }
}

/** The parameters in a JSON file. */
function readConfig(path: string): Record<string, unknown> {
  let config: unknown;
  try {
    config = JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    throw new CommandError(`--config ${path}: ${messageOf(error)}`);
  }
  if (typeof config !== 'object' || config === null || Array.isArray(config)) {
    throw new CommandError(`--config ${path}: expected an object of parameters`);
  }
  return config as Record<string, unknown>;
}

function paramsFrom(config: string | undefined, sets: readonly string[]): Partial<RigframeParams> {
  const params = config === undefined ? {} : readConfig(config);
  for (const set of sets) {
    const eq = set.indexOf('=');
    if (eq < 1) throw new CommandError(`--set ${set}: expected key=value`);
    const key = set.slice(0, eq);
    params[key] = value(key, set.slice(eq + 1));
  }
  return params as Partial<RigframeParams>;
}

function formatsFrom(list: string): ReadonlySet<string> {
  const formats = list.split(',').map((f) => f.trim());
  if (!formats.every((f) => FORMATS.includes(f))) throw new CommandError(`--format ${list}: expected step, stl or step,stl`);
  return new Set(formats);
}

/** The folder to write into, made if it isn't there. */
function folder(path: string): string {
  try {
    mkdirSync(path, { recursive: true });
  } catch (error) {
    throw new CommandError(`--out ${path}: ${messageOf(error)}`);
  }
  return path;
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
    throw new CommandError('the occt-wasm kernel is not installed: npm install occt-wasm', 1);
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

/** What `export` leaves in its folder: the frame, and what to print. */
const MANIFEST = 'parts.json';

/**
 * Removes the files an earlier export of another frame left in a folder, but for the ones
 * about to be written over, and returns their names. Only what that export's manifest lists
 * goes: any other file there is someone else's. An export of the same frame is kept, as the
 * other format may have been written on its own.
 */
function clearStale(out: string, params: object, writing: ReadonlySet<string>): string[] {
  let last: { params?: unknown; parts?: unknown };
  try {
    last = JSON.parse(readFileSync(join(out, MANIFEST), 'utf8')) as typeof last;
  } catch {
    return []; // no export here
  }
  if (!Array.isArray(last?.parts) || JSON.stringify(last.params) === JSON.stringify(params)) return [];
  const stale = last.parts
    .map((part: { name?: unknown } | null) => part?.name)
    // As `printableParts` names them: a path would reach out of the folder.
    .filter((name): name is string => typeof name === 'string' && /^[a-z0-9-]+$/.test(name))
    .flatMap((name) => FORMATS.map((format) => `${name}.${format}`))
    .filter((file) => !writing.has(file) && existsSync(join(out, file)));
  for (const file of stale) rmSync(join(out, file));
  return stale;
}

/** The command line, read: `parseArgs` refuses an option it isn't given here. */
function parse(argv: readonly string[]) {
  try {
    return parseArgs({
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
  } catch (error) {
    // Without its advice on arguments that start with a dash: no command takes one.
    throw new CommandError(messageOf(error).replace(/\. To specify a positional argument.*/s, ''));
  }
}

export async function main(argv: readonly string[]): Promise<number> {
  const { positionals, values } = parse(argv);
  const [command, extra] = positionals;
  if (values.help) {
    console.log(HELP);
    return 0;
  }
  if (command === undefined) {
    console.error(HELP);
    return 2;
  }
  if (!COMMANDS.includes(command)) throw new CommandError(`${command} is not a command: see rigframe --help`);
  if (extra !== undefined) {
    const instead = extra.includes('=') ? `a parameter is set with --set ${extra}` : 'one command at a time';
    throw new CommandError(`unexpected ${extra}: ${instead}`);
  }
  const formats = formatsFrom(values.format);
  const params = paramsFrom(values.config, values.set);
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
    const out = folder(values.out ?? 'out/export');
    await loadKernel();
    const parts = printableParts(frame);
    const writing = new Set(parts.flatMap((part) => [...formats].map((format) => `${part.name}.${format}`)));
    const stale = clearStale(out, frame.params, writing);
    if (stale.length > 0) console.log(`removed ${stale.length} file(s) of the frame exported here before: ${stale.join(', ')}`);
    for (const part of parts) {
      await write(out, part.name, part.shape, formats);
      console.log(`  print ${String(part.count).padStart(2)} × ${part.name}`);
    }
    const manifest = parts.map((p) => ({ name: p.name, kind: p.kind, count: p.count }));
    writeFileSync(join(out, MANIFEST), `${JSON.stringify({ params: frame.params, parts: manifest, bom: bom(frame) }, null, 2)}\n`);
    console.log(`${parts.length} part(s) -> ${out}/`);
    return 0;
  }
  // calibrate
  const out = folder(values.out ?? 'out/calibration');
  await loadKernel();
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

/** Whether Node was started on this file: by any path to it, through a link or without its extension. */
function invoked(): boolean {
  const [, script] = process.argv;
  if (script === undefined) return false;
  try {
    const started = createRequire(import.meta.url).resolve(script);
    return realpathSync(started) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false; // not a file: `node -e`, say
  }
}

// Run when invoked as a command, not when imported.
if (invoked()) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (error: unknown) => {
      const known = error instanceof DesignError || error instanceof CommandError;
      console.error(known ? `rigframe: ${error.message}` : error);
      process.exit(error instanceof CommandError ? error.status : 1);
    },
  );
}
