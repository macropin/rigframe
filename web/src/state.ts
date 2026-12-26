// The configurator's state: the parameters changed from their defaults, which of
// them apply to the frame as it stands, and the link that carries them.
//
// A change that doesn't apply — a nut pocket with blind bolts, a split at a post
// no longer there — is kept, so it comes back when it applies again, but it is
// neither built nor linked: what the form shows is what is built.

import { defaults, flagsOf, settle, withBays, type RigframeParams, type SettledParams } from '../../src/config.js';
import { editable, fieldOf, fields, type Context, type Field, type ParamName } from './schema.js';

/** A parameter's value as the form holds it. */
export type Value = RigframeParams[ParamName];

/** The parameters changed from their defaults. */
export type Changes = { -readonly [K in ParamName]?: RigframeParams[K] };

export interface Resolved {
  /** The frame as it stands, for the form to show. */
  readonly context: Context;
  /** The changes that apply: what is built and linked. */
  readonly applied: Changes;
}

/**
 * What the form starts from: the library's defaults, but with the panels shown, so the
 * preview has every part the list prints.
 */
const start: RigframeParams = { ...defaults, showPanels: true };

const isList = (value: unknown): value is readonly number[] => Array.isArray(value);

/** Equal values: numbers to within rounding, lists item by item. */
export function same(a: Value | undefined, b: Value | undefined): boolean {
  if (isList(a) || isList(b)) return isList(a) && isList(b) && a.length === b.length && a.every((v, i) => same(v, b[i]));
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) < 1e-9;
  return a === b;
}

function put(changes: Changes, name: ParamName, value: Value): void {
  (changes as Record<ParamName, Value>)[name] = value;
}

const entries = (changes: Changes) => Object.entries(changes) as [ParamName, Value][];

/** Sets a value, or drops it when it is back to its default. */
export function withValue(changes: Changes, name: ParamName, value: Value): Changes {
  const next = { ...changes };
  if (value === undefined || same(value, start[name])) delete next[name];
  else put(next, name, value);
  return next;
}

/** The frame a set of changes describes: every value, and the switches they set. */
export function contextOf(applied: Changes): Context {
  const given: RigframeParams = { ...start, ...applied };
  // Bay heights set the levels and the height; given as well, they would have to agree.
  const bays = withBays({ bayHeights: given.bayHeights, plateThickness: given.plateThickness });
  const values: RigframeParams = { ...given, levels: bays.levels ?? given.levels, boxHeight: bays.boxHeight ?? given.boxHeight };
  let settled: SettledParams | undefined;
  try {
    settled = settle(values);
  } catch {
    settled = undefined; // a size the ISO tables don't carry: the worker reports it
  }
  // flagsOf reads only the switches, none of the values settle() fills in.
  return { values, settled, flags: flagsOf(settled ?? (values as SettledParams)) };
}

/** The value a change applies with, if it applies: split indices only at posts that exist. */
function applying(field: Field, value: Value, c: Context): Value | undefined {
  if (!editable(field, c)) return undefined;
  if (field.kind !== 'splits' || !isList(value)) return value;
  const posts = c.values[field.along];
  const kept = value.filter((i) => i <= posts);
  return kept.length > 0 ? kept : undefined;
}

/**
 * Which changes apply. Whether one applies can turn on another (the thin post depth
 * on the thin style, which needs intermediates), so this settles over a few passes.
 */
export function resolve(changes: Changes): Resolved {
  let applied: Changes = { ...changes };
  let context = contextOf(applied);
  for (let pass = 0; pass < 8; pass++) {
    const next: Changes = {};
    for (const [name, value] of entries(changes)) {
      const field = fieldOf(name);
      const kept = field ? applying(field, value, context) : undefined;
      if (kept !== undefined) put(next, name, kept);
    }
    const stable = entries(next).length === entries(applied).length && entries(next).every(([n, v]) => same(v, applied[n]));
    applied = next;
    context = contextOf(applied);
    if (stable) break;
  }
  return { context, applied };
}

/** The changes as rigframe() takes them: it leaves the panels out of the assembly unless asked. */
export function libraryParams(applied: Changes): Changes {
  const c = contextOf(applied);
  return c.values.showPanels && editable(fieldOf('showPanels')!, c) ? { ...applied, showPanels: true } : applied;
}

/**
 * What the worker builds: the changes that apply, in a stable order, without
 * `explodeGap` — the preview spreads the parts itself, so a gap needs no rebuild.
 */
export function buildParams(applied: Changes): Partial<RigframeParams> {
  return Object.fromEntries(
    entries(libraryParams(applied))
      .filter(([name]) => name !== 'explodeGap')
      .sort(([a], [b]) => (a < b ? -1 : 1)),
  ) as Partial<RigframeParams>;
}

// ---------------------------------------------------------------------------
// The link: #boxWidth=300&postFastening=through&splitWidths=1,2
// ---------------------------------------------------------------------------

const round = (v: number) => Math.round(v * 1e6) / 1e6;

/** A number as the form shows it: enough places for the finest clearance. */
export const formatNumber = (v: number, places = 4) => String(Math.round(v * 10 ** places) / 10 ** places);
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

function format(value: Value): string {
  if (isList(value)) return value.map(round).join(',');
  return typeof value === 'number' ? String(round(value)) : String(value);
}

/** A value from its text in a link, or undefined if it isn't one the field takes. */
export function parse(field: Field, raw: string): Value | undefined {
  const text = raw.trim();
  switch (field.kind) {
    case 'number':
    case 'auto': {
      const n = Number(text);
      if (text === '' || !Number.isFinite(n)) return undefined;
      const v = clamp(n, field.min, field.max);
      return field.kind === 'number' && field.unit === '' ? Math.round(v) : v;
    }
    case 'toggle':
      return text === 'true' || text === '1' ? true : text === 'false' || text === '0' ? false : undefined;
    case 'choice':
      return field.options.find((option) => String(option.value) === text)?.value as Value | undefined;
    case 'bays': {
      if (text === '') return [];
      const heights = text.split(',').map(Number);
      if (!heights.every((h) => Number.isFinite(h) && h > 0)) return undefined;
      return heights.map((h) => clamp(h, field.min, field.max));
    }
    case 'splits': {
      if (text === '') return [];
      const indices = text.split(',').map(Number);
      if (!indices.every((i) => Number.isInteger(i) && i >= 1)) return undefined;
      return [...new Set(indices)].sort((a, b) => a - b);
    }
  }
}

/** The link's text: each change that applies, in the form's order. */
export function encode(applied: Changes): string {
  return fields
    .filter((field) => applied[field.name] !== undefined)
    .map((field) => `${field.name}=${encodeURIComponent(format(applied[field.name])).replaceAll('%2C', ',')}`)
    .join('&');
}

/**
 * The changes a link carries. Names it doesn't know and values a field doesn't
 * take are dropped, numbers are brought into the field's range, and values equal
 * to their defaults are left out: a link may have been edited by hand.
 */
export function decode(text: string): Changes {
  let changes: Changes = {};
  for (const [name, raw] of new URLSearchParams(text.replace(/^#/, ''))) {
    const field = fieldOf(name);
    const value = field ? parse(field, raw) : undefined;
    if (field && value !== undefined) changes = withValue(changes, field.name, value);
  }
  return changes;
}
