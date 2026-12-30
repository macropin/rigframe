// The page: the parameter form, the preview, the printable parts and the bill of
// materials. The frame is built in ./worker.ts, so the form stays responsive while
// it builds; this thread holds the parameters and the link that carries them.

import './style.css';

import type { BomRow } from '../../src/bom.js';
import { defaults } from '../../src/config.js';
import {
  groups,
  type AutoField,
  type BaysField,
  type ChoiceField,
  type Field,
  type NumberField,
  type ParamName,
  type SplitsField,
  type ToggleField,
} from './schema.js';
import { buildParams, decode, encode, formatNumber as format, libraryParams, resolve, same, withValue, type Changes, type Resolved, type Value } from './state.js';
import type { FrameParams, PrintableInfo, Request, WorkerMessage } from './protocol.js';
import { Viewer } from './viewer.js';

/** Wait this long after the last change before building. */
const SETTLE_MS = 200;

function element<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`#${id} is missing from index.html`);
  return found as T;
}

const ui = {
  form: element<HTMLFormElement>('params'),
  problem: element('problem'),
  reset: element<HTMLButtonElement>('reset'),
  copy: element<HTMLButtonElement>('copy-link'),
  saveJson: element<HTMLButtonElement>('save-json'),
  overlay: element('overlay'),
  readout: element('readout'),
  exploded: element<HTMLInputElement>('exploded'),
  resetView: element<HTMLButtonElement>('reset-view'),
  status: element('status'),
  parts: element<HTMLTableElement>('parts'),
  partsBody: element('parts-body'),
  partsTotal: element('parts-total'),
  partsEmpty: element('parts-empty'),
  bom: element<HTMLTableElement>('bom'),
  bomBody: element('bom-body'),
  bomEmpty: element('bom-empty'),
  kernel: element('kernel-status'),
};

const unitOf = (unit: string) => (unit ? ` ${unit}` : '');

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

/** Every parameter changed from its default, whether or not it applies. */
let changes: Changes = decode(location.hash);
let resolved: Resolved = resolve(changes);

type KernelState =
  | { state: 'loading'; loaded: number; total: number }
  | { state: 'ready' }
  | { state: 'unavailable'; message: string };
let kernel: KernelState = { state: 'loading', loaded: 0, total: __KERNEL_BYTES__ };

/** The newest build asked of the worker. */
let wanted: { id: number; key: string; params: FrameParams } | undefined;
/** The build the parts list shows, whose parts download. */
let listed: { key: string; params: FrameParams } | undefined;
/** The parts list shown. */
let printable: PrintableInfo[] = [];
/** The frame's size, and how many parts the preview shows. */
let size: [number, number, number] | undefined;
let placedCount = 0;
/** The frame passed its checks and waits on the kernel to build: the status shows the download. */
let kernelWait = false;

/** Sets a parameter, dropping it once it is back to its default, and rebuilds. */
function set(name: ParamName, value: Value): void {
  changes = withValue(changes, name, value);
  update();
}

/** Shows the frame as it now stands, then links and builds it once the edits settle. */
function update(settle = true): void {
  resolved = resolve(changes);
  for (const control of controls) control.update(resolved);
  for (const group of groupElements) {
    group.element.hidden = group.controls.every((c) => c.row.hidden);
    group.element.dataset.changed = String(group.controls.some((c) => resolved.applied[c.field.name] !== undefined));
  }
  ui.reset.disabled = Object.keys(changes).length === 0;
  if (ui.exploded.checked) viewer.explode(explodeGap(), false);
  clearTimeout(settleTimer);
  if (settle) settleTimer = window.setTimeout(settled, SETTLE_MS);
  else settled();
}

let settleTimer: number | undefined;

/**
 * Links the frame and builds it. Not on every step of a slider: browsers limit how
 * often a page may rewrite its address.
 */
function settled(): void {
  clearTimeout(settleTimer);
  writeHash();
  build();
}

const explodeGap = () => resolved.context.values.explodeGap;

// ---------------------------------------------------------------------------
// The link: #boxWidth=300&postFastening=through
// ---------------------------------------------------------------------------

function writeHash(): void {
  const text = encode(resolved.applied);
  const hash = text ? `#${text}` : '';
  if (location.hash !== hash) history.replaceState(null, '', hash || `${location.pathname}${location.search}`);
}

window.addEventListener('hashchange', () => {
  changes = decode(location.hash);
  update(false);
});

// ---------------------------------------------------------------------------
// The worker
// ---------------------------------------------------------------------------

const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
const post = (request: Request) => worker.postMessage(request);

let nextId = 1;
/** Downloads waiting on the worker, by request id. */
const downloads = new Map<number, { file: string; button: HTMLButtonElement }>();

/** Asks the worker for the frame as it stands, unless it is already on it. */
function build(): void {
  const params = buildParams(resolved.applied);
  const key = JSON.stringify(params);
  if (wanted?.key === key) return;
  wanted = { id: nextId++, key, params };
  post({ type: 'build', id: wanted.id, params });
  setStale(true);
  setStatus('busy', 'Checking the parameters…');
}

const current = (id: number) => id === wanted?.id;

worker.onmessage = (event: MessageEvent<WorkerMessage>) => {
  const message = event.data;
  switch (message.type) {
    case 'loading':
      kernel = { state: 'loading', loaded: message.loaded, total: message.total };
      renderKernel();
      break;
    case 'ready':
      kernel = { state: 'ready' };
      renderKernel();
      break;
    case 'unavailable':
      kernel = { state: 'unavailable', message: message.message };
      renderKernel();
      break;
    case 'invalid':
      if (!current(message.id)) break;
      kernelWait = false;
      showInvalid(message.message);
      break;
    case 'frame':
      if (!current(message.id)) break;
      showProblem(undefined);
      size = message.size;
      renderReadout();
      renderBom(message.bom);
      kernelWait = kernel.state === 'loading';
      setStatus('busy', kernelWait ? kernelProgress() : 'Building the frame…');
      break;
    case 'assembly':
      if (!current(message.id)) break;
      kernelWait = false;
      point(undefined, undefined);
      viewer.show(message.parts, ui.exploded.checked ? explodeGap() : 0);
      placedCount = message.parts.length;
      renderReadout();
      setStatus('busy', 'Listing the printable parts…');
      break;
    case 'parts':
      if (!current(message.id) || !wanted) break;
      listed = { key: wanted.key, params: wanted.params };
      renderParts(message.parts);
      setStale(false);
      setStatus('done', `Built in ${(message.ms / 1000).toFixed(1)} s.`);
      break;
    case 'failed':
      if (!current(message.id)) break;
      kernelWait = false;
      showFailure(message.message);
      break;
    case 'exported':
    case 'export-failed': {
      const download = downloads.get(message.id);
      downloads.delete(message.id);
      if (!download) break;
      delete download.button.dataset.busy;
      download.button.disabled = !listed || ui.parts.dataset.stale === 'true';
      if (message.type === 'exported') {
        const type = download.file.endsWith('.stl') ? 'model/stl' : 'model/step';
        save(new Blob([message.file], { type }), download.file);
        setStatus('done', `Saved ${download.file}.`);
      } else {
        setStatus('error', `Couldn't write ${download.file}: ${message.message}`);
      }
      break;
    }
  }
};

worker.onerror = (event) => {
  kernel = { state: 'unavailable', message: event.message || 'the geometry worker failed to start' };
  renderKernel();
};

// ---------------------------------------------------------------------------
// Showing the frame
// ---------------------------------------------------------------------------

const viewer = new Viewer(element('viewer'));

/** Marks the parts list as out of date while a newer frame builds: it can't be downloaded. */
function setStale(stale: boolean): void {
  ui.parts.setAttribute('aria-busy', String(stale));
  ui.parts.dataset.stale = String(stale);
  for (const button of ui.partsBody.querySelectorAll<HTMLButtonElement>('button')) {
    if (!button.dataset.busy) button.disabled = stale || !listed;
  }
}

/** A check the parameters fail: its message by the form, and nothing to preview or print. */
function showInvalid(message: string): void {
  showProblem(message);
  viewer.clear();
  size = undefined;
  placedCount = 0;
  renderReadout();
  listed = undefined;
  renderParts([]);
  renderBom([]);
  const empty = 'Nothing to list until the parameters pass their checks.';
  ui.partsEmpty.textContent = empty;
  ui.bomEmpty.textContent = empty;
  setStatus('error', message, 'This frame fails a check: see the parameters.');
}

function showFailure(message: string): void {
  viewer.clear();
  placedCount = 0;
  renderReadout();
  listed = undefined;
  renderParts([]);
  ui.partsEmpty.textContent = 'Nothing to list: the frame did not build.';
  setStatus('error', message);
}

/** The frame's size and part count, or the part pointed at. */
function renderReadout(): void {
  if (pointedPart) {
    ui.readout.textContent = `${pointedPart.name} · print ${pointedPart.count}`;
    return;
  }
  if (!size) {
    ui.readout.textContent = '';
    return;
  }
  const [x, y, z] = size.map((v) => format(v, 1));
  const parts = placedCount > 0 ? ` · ${placedCount} parts` : '';
  ui.readout.textContent = `${x} × ${y} × ${z} mm${parts}`;
}

function renderBom(rows: readonly BomRow[]): void {
  ui.bomBody.replaceChildren(
    ...rows.map((row) => {
      const tr = document.createElement('tr');
      for (const [text, className] of [
        [String(row.qty), 'num'],
        [row.part, 'part'],
        [row.note, 'note'],
      ] as const) {
        const td = document.createElement('td');
        td.className = className;
        td.textContent = text;
        tr.append(td);
      }
      return tr;
    }),
  );
  ui.bom.hidden = rows.length === 0;
  ui.bomEmpty.hidden = rows.length > 0;
}

function renderParts(parts: readonly PrintableInfo[]): void {
  point(undefined, undefined);
  printable = [...parts];
  ui.partsBody.replaceChildren(...parts.map(partRow));
  const total = parts.reduce((sum, p) => sum + p.count, 0);
  ui.partsTotal.textContent = total > 0 ? `${total} to print` : '';
  ui.parts.hidden = parts.length === 0;
  ui.partsEmpty.hidden = parts.length > 0;
  if (parts.length === 0) {
    ui.partsEmpty.textContent =
      kernel.state === 'unavailable' ? 'The geometry kernel is not available in this browser.' : 'Building…';
  }
}

function partRow(part: PrintableInfo): HTMLTableRowElement {
  const tr = document.createElement('tr');
  tr.dataset.part = part.name;
  tr.innerHTML = `
    <th scope="row"><span class="swatch" aria-hidden="true"></span><span class="part-name"></span></th>
    <td class="num"></td>
    <td class="size"></td>
    <td class="files"></td>`;
  tr.querySelector<HTMLElement>('.swatch')!.style.setProperty('--swatch', part.colour);
  tr.querySelector('.part-name')!.textContent = part.name;
  tr.querySelector('.num')!.textContent = String(part.count);
  tr.querySelector('.size')!.textContent = `${part.size.map((v) => format(v, 1)).join(' × ')} mm`;
  const files = tr.querySelector('.files')!;
  for (const fileFormat of ['stl', 'step'] as const) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'button small';
    button.textContent = fileFormat.toUpperCase();
    button.setAttribute('aria-label', `Download ${part.name} as ${fileFormat.toUpperCase()}`);
    button.disabled = !listed;
    button.addEventListener('click', () => download(part, fileFormat, button));
    files.append(button);
  }
  // Pointing at a part, or tabbing to it, finds it in the preview.
  tr.addEventListener('pointerenter', () => point(tr, part));
  tr.addEventListener('pointerleave', () => point(undefined, undefined));
  tr.addEventListener('focusin', () => point(tr, part));
  tr.addEventListener('focusout', () => point(undefined, undefined));
  return tr;
}

function download(part: PrintableInfo, fileFormat: 'stl' | 'step', button: HTMLButtonElement): void {
  if (!listed) return;
  const id = nextId++;
  const file = `rigframe-${part.name}.${fileFormat}`;
  downloads.set(id, { file, button });
  button.disabled = true;
  button.dataset.busy = 'true';
  setStatus('busy', `Writing ${file}…`);
  post({ type: 'export', id, params: listed.params, part: part.name, format: fileFormat });
}

function save(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

// Pointing at a part in the preview finds it in the parts list.
const canvas = element('viewer');
let pointedRow: HTMLElement | undefined;
let pointedPart: PrintableInfo | undefined;
let pointer: { x: number; y: number } | undefined;
let picking = false;

/** Marks a part in the list and the preview both; none to clear. */
function point(row: HTMLElement | undefined, part: PrintableInfo | undefined): void {
  if (row === pointedRow && part === pointedPart) return;
  pointedRow?.classList.remove('pointed');
  row?.classList.add('pointed');
  pointedRow = row;
  pointedPart = part;
  viewer.highlight(part?.placed);
  renderReadout();
}

canvas.addEventListener('pointermove', (event) => {
  // Not while turning the view.
  pointer = event.buttons === 0 ? { x: event.clientX, y: event.clientY } : undefined;
  if (picking || !pointer) return;
  picking = true;
  requestAnimationFrame(() => {
    picking = false;
    if (!pointer) return;
    const name = viewer.pick(pointer.x, pointer.y);
    const part = name ? printable.find((p) => p.placed.includes(name)) : undefined;
    const row = part ? (ui.partsBody.querySelector<HTMLElement>(`tr[data-part="${CSS.escape(part.name)}"]`) ?? undefined) : undefined;
    point(row, part);
  });
});
canvas.addEventListener('pointerleave', () => {
  pointer = undefined;
  point(undefined, undefined);
});

// ---------------------------------------------------------------------------
// Status
// ---------------------------------------------------------------------------

/** The status line by the preview, and over it while it is busy or has nothing to show. */
function setStatus(kind: 'busy' | 'done' | 'error', text: string, overlay = text): void {
  const sentence = (s: string) => (/[.…!?)%]$/.test(s) ? s : `${s}.`);
  ui.status.dataset.kind = kind;
  ui.status.textContent = sentence(text);
  const over = kind === 'busy' || kind === 'error';
  ui.overlay.hidden = !over;
  ui.overlay.dataset.kind = kind;
  ui.overlay.textContent = over ? sentence(overlay) : '';
}

const kernelProgress = () =>
  kernel.state === 'loading' && kernel.loaded > 0
    ? `Loading the geometry kernel: ${Math.round((100 * kernel.loaded) / kernel.total)}%`
    : 'Loading the geometry kernel…';

function renderKernel(): void {
  const mb = (bytes: number) => (bytes / 1e6).toFixed(1);
  ui.kernel.dataset.state = kernel.state;
  switch (kernel.state) {
    case 'loading':
      ui.kernel.textContent =
        kernel.loaded > 0 ? `Geometry kernel: loading, ${mb(kernel.loaded)} of ${mb(kernel.total)} MB` : 'Geometry kernel: starting';
      if (kernelWait) setStatus('busy', kernelProgress());
      break;
    case 'ready':
      ui.kernel.textContent = 'Geometry kernel: ready';
      if (kernelWait) setStatus('busy', 'Building the frame…');
      kernelWait = false;
      break;
    case 'unavailable':
      ui.kernel.textContent = 'Geometry kernel: unavailable in this browser';
      if (kernelWait) setStatus('error', kernel.message);
      kernelWait = false;
      break;
  }
}

/**
 * A failed check's message by the form, each parameter it names a link to that
 * parameter's field, which is marked. None to clear it.
 */
function showProblem(message: string | undefined): void {
  for (const control of controls) delete control.row.dataset.problem;
  ui.problem.hidden = message === undefined;
  if (message === undefined) {
    ui.problem.replaceChildren();
    return;
  }
  const title = document.createElement('strong');
  title.textContent = 'This frame fails a check: ';
  const text = document.createElement('span');
  const names = new RegExp(`\\b(${controls.map((c) => c.field.name).sort((a, b) => b.length - a.length).join('|')})\\b`, 'g');
  let at = 0;
  for (const match of message.matchAll(names)) {
    const name = match[1] as ParamName;
    const control = controls.find((c) => c.field.name === name);
    text.append(message.slice(at, match.index));
    at = match.index + match[0].length;
    if (!control || control.row.hidden) {
      text.append(match[0]);
      continue;
    }
    control.row.dataset.problem = 'true';
    const link = document.createElement('button');
    link.type = 'button';
    link.className = 'param-link';
    link.textContent = name;
    link.addEventListener('click', () => reveal(control));
    text.append(link);
  }
  text.append(message.slice(at));
  ui.problem.replaceChildren(title, text);
}

/** Opens a field's group, scrolls it into view and focuses it. */
function reveal(control: Control): void {
  const details = control.row.closest('details');
  if (details) details.open = true;
  control.row.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  const input = control.row.querySelector<HTMLElement>('input:not([type="range"]), select') ?? control.row.querySelector<HTMLElement>('.chip');
  input?.focus({ preventScroll: true });
}

// ---------------------------------------------------------------------------
// The form
// ---------------------------------------------------------------------------

interface Control {
  readonly field: Field;
  readonly row: HTMLElement;
  /** Shows the frame as it stands: the value, whether it applies, what sets it. */
  update(r: Resolved): void;
}

/** The field's row, with its label, parameter name, reset and help. */
function fieldRow(field: Field, inputId: string | undefined, resetText: string | undefined): HTMLElement {
  const row = document.createElement('div');
  row.className = `field field-${field.kind}`;
  row.dataset.param = field.name;
  const head = document.createElement('div');
  head.className = 'field-head';
  const label = document.createElement(inputId ? 'label' : 'span');
  label.className = 'field-name';
  label.id = `label-${field.name}`;
  if (inputId) (label as HTMLLabelElement).htmlFor = inputId;
  label.textContent = field.label;
  const param = document.createElement('code');
  param.className = 'field-param';
  param.textContent = field.name;
  head.append(label, param);
  if (resetText !== undefined) {
    const reset = document.createElement('button');
    reset.type = 'button';
    reset.className = 'field-reset';
    reset.title = 'Back to the default';
    reset.textContent = resetText;
    head.append(reset);
  }
  const help = document.createElement('p');
  help.className = 'help';
  help.textContent = field.help;
  row.append(head, help);
  return row;
}

/** Whether the field shows: it applies to the frame as it stands. */
const shows = (field: Field, r: Resolved) => field.applies?.(r.context) ?? true;
const changedIn = (field: Field, r: Resolved) => r.applied[field.name] !== undefined;

function setError(row: HTMLElement, input: HTMLInputElement, message: string | undefined): void {
  let error = row.querySelector<HTMLElement>('.field-error');
  if (!error) {
    error = document.createElement('p');
    error.className = 'field-error';
    row.append(error);
  }
  error.hidden = message === undefined;
  error.textContent = message ?? '';
  if (message === undefined) input.removeAttribute('aria-invalid');
  else input.setAttribute('aria-invalid', 'true');
}

/** A number typed into a box, if the field takes it. */
function typed(input: HTMLInputElement, min: number, max: number, whole: boolean): number | undefined {
  const n = Number(input.value);
  if (input.value.trim() === '' || !Number.isFinite(n) || n < min || n > max || (whole && !Number.isInteger(n))) return undefined;
  return n;
}

const rangeText = (min: number, max: number, unit: string, whole: boolean) =>
  `${whole ? 'A whole number b' : 'B'}etween ${format(min)} and ${format(max)}${unitOf(unit)}.`;

/** A slider and a number box, for a dimension or a count. */
function numberControl(field: NumberField): Control {
  const id = `param-${field.name}`;
  const unit = unitOf(field.unit);
  const whole = field.unit === '';
  const row = fieldRow(field, id, `default ${format(defaults[field.name] as number)}${unit}`);
  row.querySelector('.help')!.textContent = `${field.help} ${format(field.min)}–${format(field.max)}${unit}.`;
  const inputs = document.createElement('div');
  inputs.className = 'field-inputs';
  inputs.innerHTML = `
    <input type="range" aria-hidden="true" tabindex="-1">
    <span class="number"><input type="number" id="${id}" inputmode="decimal"><span class="unit"></span></span>`;
  row.querySelector('.field-head')!.after(inputs);
  const note = document.createElement('p');
  note.className = 'field-note';
  row.append(note);
  const [range, number] = inputs.querySelectorAll('input') as unknown as [HTMLInputElement, HTMLInputElement];
  inputs.querySelector('.unit')!.textContent = field.unit;
  for (const input of [range, number]) {
    input.min = String(field.min);
    input.max = String(field.max);
    input.step = String(field.step);
  }
  let shown = Number.NaN;

  range.addEventListener('input', () => {
    number.value = range.value;
    setError(row, number, undefined);
    set(field.name, Number(range.value));
  });
  number.addEventListener('input', () => {
    const n = typed(number, field.min, field.max, whole);
    setError(row, number, n === undefined ? rangeText(field.min, field.max, field.unit, whole) : undefined);
    if (n === undefined) return;
    range.value = String(n);
    set(field.name, n);
  });
  number.addEventListener('blur', () => {
    // Back to the value in use, if what was typed wasn't one.
    setError(row, number, undefined);
    number.value = format(shown);
  });
  row.querySelector('.field-reset')!.addEventListener('click', () => {
    setError(row, number, undefined);
    set(field.name, defaults[field.name]);
  });

  return {
    field,
    row,
    update(r) {
      row.hidden = !shows(field, r);
      const derived = field.derived?.(r.context);
      const value = derived ?? (r.context.values[field.name] as number);
      row.dataset.changed = String(changedIn(field, r));
      range.disabled = number.disabled = derived !== undefined;
      note.hidden = derived === undefined;
      note.textContent = derived === undefined ? '' : 'Set by the bay heights.';
      if (!Number.isNaN(shown) && same(value, shown)) return;
      shown = value;
      range.value = String(value);
      if (document.activeElement !== number) number.value = format(value);
    },
  };
}

/** What an empty optional field takes, in its help and in its tag. */
const AUTO_SOURCE: Record<AutoField['from'], string> = {
  iso: 'auto',
  common: 'a common size',
  base: 'the base tolerance',
  halfBase: 'half the base tolerance',
  groove: 'half the groove depth',
  corner: "the corner posts' reach",
  bolts: "the room beside the seam posts' bolts",
};
const AUTO_TAG: Record<AutoField['from'], string> = { iso: 'auto · ISO', common: 'auto · common', base: 'auto · base', halfBase: 'auto · ½ base', groove: 'auto · ½ groove', corner: 'auto · corner', bolts: 'auto · bolts' };

/** A number box that may be left empty, for the ISO figure or a common one, the base tolerance or half of it, half the groove depth, the corner's reach or the room beside the bolts. */
function autoControl(field: AutoField): Control {
  const id = `param-${field.name}`;
  const row = fieldRow(field, id, 'auto');
  const inputs = document.createElement('div');
  inputs.className = 'field-inputs';
  inputs.innerHTML = `
    <span class="number"><input type="number" id="${id}" inputmode="decimal"><span class="unit">mm</span></span>
    <span class="auto-tag"></span>`;
  row.querySelector('.field-head')!.after(inputs);
  const number = inputs.querySelector('input')!;
  const tag = inputs.querySelector<HTMLElement>('.auto-tag')!;
  number.min = String(field.min);
  number.max = String(field.max);
  number.step = String(field.step);
  const source = AUTO_SOURCE[field.from];
  row.querySelector('.help')!.textContent = `${field.help} Leave it empty for ${source}.`;

  number.addEventListener('input', () => {
    if (number.value.trim() === '') {
      setError(row, number, undefined);
      set(field.name, undefined);
      return;
    }
    const n = typed(number, field.min, field.max, false);
    setError(row, number, n === undefined ? rangeText(field.min, field.max, 'mm', false) : undefined);
    if (n !== undefined) set(field.name, n);
  });
  number.addEventListener('blur', () => {
    setError(row, number, undefined);
    const value = resolved.context.values[field.name] as number | undefined;
    number.value = value === undefined ? '' : format(value);
  });
  row.querySelector('.field-reset')!.addEventListener('click', () => {
    setError(row, number, undefined);
    number.value = '';
    set(field.name, undefined);
  });

  return {
    field,
    row,
    update(r) {
      row.hidden = !shows(field, r);
      const value = r.context.values[field.name] as number | undefined;
      const auto = r.context.settled?.[field.name] as number | undefined;
      row.dataset.changed = String(changedIn(field, r));
      number.placeholder = auto === undefined ? '' : format(auto);
      tag.textContent = value === undefined ? AUTO_TAG[field.from] : '';
      tag.hidden = value !== undefined;
      if (document.activeElement !== number) number.value = value === undefined ? '' : format(value);
    },
  };
}

/** A switch, for a feature the frame can leave off. */
function toggleControl(field: ToggleField): Control {
  const id = `param-${field.name}`;
  const row = fieldRow(field, undefined, undefined);
  const head = row.querySelector('.field-head')!;
  const label = head.querySelector('.field-name')!;
  const toggle = document.createElement('label');
  toggle.className = 'switch';
  toggle.htmlFor = id;
  toggle.innerHTML = `<input type="checkbox" role="switch" id="${id}"><span class="switch-track" aria-hidden="true"></span>`;
  label.replaceWith(toggle);
  toggle.append(label);
  const input = toggle.querySelector('input')!;
  input.addEventListener('change', () => set(field.name, input.checked));
  return {
    field,
    row,
    update(r) {
      row.hidden = !shows(field, r);
      row.dataset.changed = String(changedIn(field, r));
      input.checked = r.context.values[field.name] === true;
    },
  };
}

/** A select, for one of a few forms of a feature. */
function choiceControl(field: ChoiceField): Control {
  const id = `param-${field.name}`;
  const fallback = field.options.find((o) => o.value === defaults[field.name]);
  const row = fieldRow(field, id, `default ${fallback?.label ?? String(defaults[field.name])}`);
  const select = document.createElement('select');
  select.id = id;
  select.className = 'select';
  select.append(
    ...field.options.map((option) => {
      const item = document.createElement('option');
      item.value = String(option.value);
      item.textContent = option.label;
      return item;
    }),
  );
  row.querySelector('.field-head')!.after(select);
  select.addEventListener('change', () => {
    const option = field.options.find((o) => String(o.value) === select.value);
    if (option) set(field.name, option.value as Value);
  });
  row.querySelector('.field-reset')!.addEventListener('click', () => set(field.name, defaults[field.name]));
  return {
    field,
    row,
    update(r) {
      row.hidden = !shows(field, r);
      row.dataset.changed = String(changedIn(field, r));
      select.value = String(r.context.values[field.name]);
    },
  };
}

/** A row of numbered toggles: the intermediate posts along an edge to split the plates at. */
function splitsControl(field: SplitsField): Control {
  const row = fieldRow(field, undefined, 'none');
  const chips = document.createElement('div');
  chips.className = 'chips';
  chips.setAttribute('role', 'group');
  chips.setAttribute('aria-labelledby', `label-${field.name}`);
  row.querySelector('.field-head')!.after(chips);
  row.querySelector('.field-reset')!.addEventListener('click', () => set(field.name, []));
  let count = -1;
  const selected = () => (resolved.context.values[field.name] as readonly number[]) ?? [];
  return {
    field,
    row,
    update(r) {
      row.hidden = !shows(field, r);
      row.dataset.changed = String(changedIn(field, r));
      const posts = r.context.values[field.along];
      if (posts !== count) {
        count = posts;
        chips.replaceChildren(
          ...Array.from({ length: posts }, (_, i) => {
            const chip = document.createElement('button');
            chip.type = 'button';
            chip.className = 'chip';
            chip.textContent = String(i + 1);
            chip.title = `Split at post ${i + 1}`;
            chip.addEventListener('click', () => {
              const now = selected();
              const next = now.includes(i + 1) ? now.filter((s) => s !== i + 1) : [...now, i + 1].sort((a, b) => a - b);
              set(field.name, next);
            });
            return chip;
          }),
        );
      }
      const on = (r.context.values[field.name] as readonly number[]) ?? [];
      chips.querySelectorAll('button').forEach((chip, i) => chip.setAttribute('aria-pressed', String(on.includes(i + 1))));
    },
  };
}

/** One height per bay, bottom up, or equal bays from the levels and the height. */
function baysControl(field: BaysField): Control {
  const row = fieldRow(field, undefined, undefined);
  const list = document.createElement('div');
  list.className = 'bays';
  const actions = document.createElement('div');
  actions.className = 'bays-actions';
  actions.innerHTML = `
    <button type="button" class="button small" data-act="each">Set each bay's height</button>
    <button type="button" class="button small" data-act="add">Add a bay</button>
    <button type="button" class="button small quiet" data-act="equal">Equal bays</button>`;
  row.querySelector('.field-head')!.after(list, actions);
  const button = (act: string) => actions.querySelector<HTMLButtonElement>(`[data-act="${act}"]`)!;
  const heights = () => [...resolved.context.values.bayHeights];

  /** The equal bays the levels and the height make now. */
  const equalBays = (): number[] => {
    const v = resolved.context.values;
    const each = (v.boxHeight - (v.levels + 1) * v.plateThickness) / v.levels;
    return Array.from({ length: Math.max(1, Math.round(v.levels)) }, () => Math.round((each > 0 ? each : 50) * 100) / 100);
  };

  button('each').addEventListener('click', () => set(field.name, equalBays()));
  button('add').addEventListener('click', () => {
    const now = heights();
    set(field.name, [...now, now[now.length - 1] ?? 50]);
  });
  button('equal').addEventListener('click', () => {
    // Back to equal bays of the same overall size.
    const v = resolved.context.values;
    changes = withValue(withValue(changes, 'levels', v.levels), 'boxHeight', v.boxHeight);
    set(field.name, []);
  });

  let rows: { input: HTMLInputElement; label: HTMLElement }[] = [];
  const summary = document.createElement('p');
  summary.className = 'bays-summary';

  /** A row per bay, or the summary of equal bays. */
  function lay(n: number): void {
    rows = [];
    if (n === 0) {
      list.replaceChildren(summary);
      return;
    }
    list.replaceChildren(
      ...Array.from({ length: n }, (_, i) => {
        const item = document.createElement('div');
        item.className = 'bay';
        const id = `bay-${i}`;
        item.innerHTML = `
          <label class="bay-name" for="${id}"></label>
          <span class="number"><input type="number" id="${id}" inputmode="decimal"><span class="unit">mm</span></span>
          <button type="button" class="bay-remove" aria-label="Remove bay ${i + 1}">×</button>`;
        const input = item.querySelector('input')!;
        input.min = String(field.min);
        input.max = String(field.max);
        input.step = String(field.step);
        const label = item.querySelector<HTMLElement>('.bay-name')!;
        input.addEventListener('input', () => {
          const h = typed(input, field.min, field.max, false);
          setError(item, input, h === undefined ? rangeText(field.min, field.max, 'mm', false) : undefined);
          if (h === undefined) return;
          const next = heights();
          next[i] = h;
          set(field.name, next);
        });
        input.addEventListener('blur', () => {
          setError(item, input, undefined);
          input.value = format(heights()[i] ?? 0);
        });
        item.querySelector('.bay-remove')!.addEventListener('click', () => set(field.name, heights().filter((_, j) => j !== i)));
        rows.push({ input, label });
        return item;
      }),
    );
  }

  return {
    field,
    row,
    update(r) {
      row.hidden = !shows(field, r);
      row.dataset.changed = String(changedIn(field, r));
      const bays = r.context.values.bayHeights;
      if (bays.length !== rows.length || (bays.length === 0 && list.firstChild !== summary)) lay(bays.length);
      if (bays.length === 0) {
        const v = r.context.values;
        const each = (v.boxHeight - (v.levels + 1) * v.plateThickness) / v.levels;
        summary.textContent = `Equal bays: ${v.levels} of ${format(each, 1)} mm.`;
      }
      rows.forEach(({ input, label }, i) => {
        label.textContent = bays.length > 1 && i === 0 ? 'Bay 1, bottom' : bays.length > 1 && i === bays.length - 1 ? `Bay ${i + 1}, top` : `Bay ${i + 1}`;
        if (document.activeElement !== input) input.value = format(bays[i] ?? 0);
      });
      button('each').hidden = bays.length > 0;
      button('add').hidden = bays.length === 0;
      button('equal').hidden = bays.length === 0;
    },
  };
}

function controlFor(field: Field): Control {
  switch (field.kind) {
    case 'number':
      return numberControl(field);
    case 'auto':
      return autoControl(field);
    case 'toggle':
      return toggleControl(field);
    case 'choice':
      return choiceControl(field);
    case 'splits':
      return splitsControl(field);
    case 'bays':
      return baysControl(field);
  }
}

const controls: Control[] = [];
const groupElements = groups.map((group) => {
  const details = document.createElement('details');
  details.className = 'group';
  details.open = true;
  const summary = document.createElement('summary');
  summary.innerHTML = '<span class="group-title"></span><span class="group-changed" aria-hidden="true"></span>';
  summary.querySelector('.group-title')!.textContent = group.title;
  const body = document.createElement('div');
  body.className = 'group-fields';
  const own = group.fields.map(controlFor);
  controls.push(...own);
  body.append(...own.map((c) => c.row));
  details.append(summary, body);
  return { element: details, controls: own };
});
ui.form.replaceChildren(...groupElements.map((g) => g.element));
ui.form.addEventListener('submit', (event) => event.preventDefault());

// ---------------------------------------------------------------------------
// Buttons, and starting up
// ---------------------------------------------------------------------------

ui.reset.addEventListener('click', () => {
  changes = {};
  for (const error of ui.form.querySelectorAll<HTMLElement>('.field-error')) error.hidden = true;
  for (const input of ui.form.querySelectorAll('[aria-invalid]')) input.removeAttribute('aria-invalid');
  update(false);
});

ui.copy.addEventListener('click', async () => {
  writeHash();
  try {
    await navigator.clipboard.writeText(location.href);
    ui.copy.textContent = 'Link copied';
  } catch {
    ui.copy.textContent = 'Copy the address bar';
  }
  setTimeout(() => (ui.copy.textContent = 'Copy link'), 2000);
});

// The parameters as rigframe() takes them, for code or `rigframe export --config`.
ui.saveJson.addEventListener('click', () => {
  const params = libraryParams(resolved.applied);
  const applied = Object.fromEntries(
    groups.flatMap((g) => g.fields).flatMap((f) => (params[f.name] === undefined ? [] : [[f.name, params[f.name]]])),
  );
  save(new Blob([`${JSON.stringify(applied, null, 2)}\n`], { type: 'application/json' }), 'frame.json');
  setStatus('done', 'Saved frame.json.');
});

ui.exploded.addEventListener('change', () => viewer.explode(ui.exploded.checked ? explodeGap() : 0, true));
ui.resetView.addEventListener('click', () => viewer.resetView());
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => viewer.theme());

renderKernel();
renderParts([]);
renderBom([]);
ui.bomEmpty.textContent = 'Checking the parameters…';
update(false);
