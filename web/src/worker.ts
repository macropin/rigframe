// The geometry worker. Loads the OpenCascade kernel and registers it with brepjs
// (the library never does), then builds the frame the page asks for, off the
// page's main thread.
//
// A build reports in stages: whether the parameters pass their checks, with the
// bill of materials (neither needs the kernel, so they come at once, even while
// it loads); then the assembly, tessellated for the preview; then the printable
// parts. A newer build drops an older one between stages.

import {
  exportSTEP,
  exportSTL,
  getBounds,
  measureArea,
  measureVolume,
  mesh,
  meshEdges,
  OcctWasmAdapter,
  registerKernel,
  toBufferGeometryData,
  unwrap,
  type ValidSolid,
} from 'brepjs';
import { OcctKernel } from 'occt-wasm';
import createOcct from 'occt-wasm/dist/occt-wasm.js';
import kernelUrl from 'occt-wasm/dist/occt-wasm.wasm?url';

import {
  bom,
  DesignError,
  partColours,
  printableParts,
  rigframe,
  type PlacedPart,
  type PrintablePart,
  type Rigframe,
} from '../../src/index.js';
import type { FrameParams, PartMesh, PrintableInfo, Request, WorkerMessage } from './protocol.js';

function send(message: WorkerMessage, transfer: Transferable[] = []): void {
  postMessage(message, { transfer });
}

const kernelReady: Promise<boolean> = loadKernel().then(
  (ms) => {
    send({ type: 'ready', ms });
    return true;
  },
  (error: unknown) => {
    send({ type: 'unavailable', message: `The geometry kernel didn't start in this browser: ${describe(error)}` });
    return false;
  },
);

async function loadKernel(): Promise<number> {
  const started = performance.now();
  const wasm = await fetchKernel();
  // The kernel's own chatter (the STEP writer's transfer statistics) is dropped, as
  // scripts/kernel.mjs drops it; what it writes to stderr is kept, as a warning.
  const createModule = (options: Record<string, unknown>) =>
    createOcct({ ...options, print: () => {}, printErr: (line: string) => console.warn(line) });
  const kernel = await OcctKernel.init({ createModule, wasm });
  registerKernel('occt-wasm', OcctWasmAdapter.fromKernel(kernel));
  return performance.now() - started;
}

// ---------------------------------------------------------------------------
// The kernel download
// ---------------------------------------------------------------------------

/** Cache Storage holds the kernel across visits; its URL carries a content hash. */
const CACHE = 'occt-wasm';

async function openCache(): Promise<Cache | undefined> {
  try {
    return await caches.open(CACHE);
  } catch {
    return undefined; // no Cache Storage here: an insecure origin, or storage blocked
  }
}

async function fetchKernel(): Promise<ArrayBuffer> {
  const url = new URL(kernelUrl, location.href).href;
  const cache = await openCache();
  try {
    const hit = await cache?.match(url);
    if (hit) return await hit.arrayBuffer();
  } catch {
    // fall through to the network
  }

  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error(`download failed: HTTP ${response.status}`);

  // Read it in chunks to report progress. Content-Length counts compressed bytes
  // when it is served compressed, so measure against the file's own size.
  const total = __KERNEL_BYTES__;
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  let reported = 0;
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.byteLength;
    if (performance.now() - reported > 100) {
      send({ type: 'loading', loaded, total });
      reported = performance.now();
    }
  }
  send({ type: 'loading', loaded, total });

  const bytes = new Uint8Array(loaded);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  if (cache) {
    try {
      // Drop any earlier kernel, then keep this one.
      for (const key of await cache.keys()) if (key.url !== url) await cache.delete(key);
      await cache.put(url, new Response(bytes.slice(), { headers: { 'Content-Type': 'application/wasm' } }));
    } catch {
      // Not cached: the next visit downloads it again.
    }
  }
  return bytes.buffer;
}

// ---------------------------------------------------------------------------
// Builds
// ---------------------------------------------------------------------------

/** The newest build asked for: an older one stops at its next stage. */
let latest = 0;

/** The printable parts of the frame last built, so a download needn't build them again. */
let built: { key: string; parts: PrintablePart[] } | undefined;

onmessage = (event: MessageEvent<Request>) => {
  const request = event.data;
  if (request.type === 'build') {
    latest = request.id;
    void build(request.id, request.params);
  } else {
    void exportPart(request.id, request.params, request.part, request.format);
  }
};

/** Lets any messages waiting be handled: a newer build, a download. */
const pause = () => new Promise<void>((resume) => setTimeout(resume, 0));

/** The exploded view's gap, measured at: any will do, as parts rise in proportion to it. */
const REFERENCE_GAP = 100;

async function build(id: number, params: FrameParams): Promise<void> {
  const stale = () => id !== latest;

  let frame: Rigframe;
  try {
    frame = rigframe(params);
  } catch (error) {
    send(failure(id, error));
    return;
  }
  const { boxWidth, boxDepth, boxHeight } = frame.params;
  send({ type: 'frame', id, size: [boxWidth, boxDepth, boxHeight], bom: bom(frame) });

  if (!(await kernelReady)) {
    send({ type: 'failed', id, message: 'The geometry kernel is not available in this browser.' });
    return;
  }
  await pause();
  if (stale()) return;

  // Timed from here, once the kernel is ready: the geometry alone.
  const started = performance.now();
  try {
    // The preview spreads the parts itself, so a change of gap needs no rebuild:
    // assembly(gap) moves each part straight up in proportion to the gap, so one
    // reference gap gives each part its multiple.
    const placed = frame.assembly(0);
    const raised = frame.assembly(REFERENCE_GAP);
    const lifts = placed.map((part, i) => (getBounds(raised[i]!.shape).zMin - getBounds(part.shape).zMin) / REFERENCE_GAP);

    const meshes: PartMesh[] = [];
    let since = performance.now();
    for (const [i, part] of placed.entries()) {
      meshes.push(tessellate(part, lifts[i] ?? 0));
      if (performance.now() - since > 50) {
        await pause();
        if (stale()) return;
        since = performance.now();
      }
    }
    const buffers = new Set(meshes.flatMap((m) => [m.position.buffer, m.normal.buffer, m.index.buffer, m.lines.buffer]));
    send({ type: 'assembly', id, parts: meshes, ms: performance.now() - started }, [...buffers] as ArrayBuffer[]);

    await pause();
    if (stale()) return;
    const parts = printableParts(frame);
    built = { key: JSON.stringify(params), parts };
    send({ type: 'parts', id, parts: describeParts(parts, placed), ms: performance.now() - started });
  } catch (error) {
    if (!stale()) send(failure(id, error));
  }
}

/** A part's faces and edges, as scripts/render.mjs tessellates them for its previews. */
function tessellate(part: PlacedPart, lift: number): PartMesh {
  const faces = toBufferGeometryData(mesh(part.shape, { tolerance: 0.05, angularTolerance: 0.15, cache: false }));
  // Already pairs of points, one pair per segment, as LineSegments draws them.
  const edges = meshEdges(part.shape, { tolerance: 0.05, cache: false });
  return {
    name: part.name,
    kind: part.kind,
    colour: partColours[part.kind],
    position: faces.position,
    normal: faces.normal,
    index: faces.index,
    lines: edges.lines,
    lift,
  };
}

/** Volume, area and sorted extents: alike for a part wherever it is placed and however turned. */
interface Signature {
  readonly volume: number;
  readonly area: number;
  readonly extents: readonly number[];
}

function signatureOf(shape: ValidSolid): Signature {
  const b = getBounds(shape);
  return {
    volume: unwrap(measureVolume(shape)),
    area: unwrap(measureArea(shape)),
    extents: [b.xMax - b.xMin, b.yMax - b.yMin, b.zMax - b.zMin].sort((x, y) => x - y),
  };
}

/** How far apart two signatures are, relatively: about 0 for the same part. */
function distance(a: Signature, b: Signature): number {
  const rel = (x: number, y: number) => Math.abs(x - y) / Math.max(1, Math.abs(x), Math.abs(y));
  return Math.max(rel(a.volume, b.volume), rel(a.area, b.area), ...a.extents.map((e, i) => rel(e, b.extents[i] ?? 0)));
}

/** The parts list, each printable part with the assembly's parts it is printed for. */
function describeParts(parts: readonly PrintablePart[], placed: readonly PlacedPart[]): PrintableInfo[] {
  const signatures = parts.map((part) => signatureOf(part.shape));
  const owners = new Map<string, string[]>(parts.map((part) => [part.name, []]));
  for (const p of placed) {
    const own = signatureOf(p.shape);
    let best: { name: string; d: number } | undefined;
    parts.forEach((part, i) => {
      if (part.kind !== p.kind) return;
      const d = distance(own, signatures[i]!);
      if (d < 1e-4 && (!best || d < best.d)) best = { name: part.name, d };
    });
    if (best) owners.get(best.name)!.push(p.name);
  }
  return parts.map((part) => {
    const b = getBounds(part.shape);
    return {
      name: part.name,
      kind: part.kind,
      colour: partColours[part.kind],
      count: part.count,
      size: [b.xMax - b.xMin, b.yMax - b.yMin, b.zMax - b.zMin],
      placed: owners.get(part.name) ?? [],
    };
  });
}

// ---------------------------------------------------------------------------
// Downloads
// ---------------------------------------------------------------------------

async function exportPart(id: number, params: FrameParams, name: string, format: 'stl' | 'step'): Promise<void> {
  try {
    if (!(await kernelReady)) throw new Error('the geometry kernel is not available in this browser');
    const key = JSON.stringify(params);
    if (built?.key !== key) built = { key, parts: printableParts(rigframe(params)) };
    const part = built.parts.find((p) => p.name === name);
    if (!part) throw new Error(`the frame has no part named ${name}`);
    const blob = unwrap(format === 'stl' ? exportSTL(part.shape, { binary: true }) : exportSTEP(part.shape));
    const file = await blob.arrayBuffer();
    send({ type: 'exported', id, file }, [file]);
  } catch (error) {
    send({ type: 'export-failed', id, message: describe(error) });
  }
}

// ---------------------------------------------------------------------------

/** A check the parameters fail, or a kernel that couldn't build them. */
function failure(id: number, error: unknown): WorkerMessage {
  if (error instanceof DesignError) return { type: 'invalid', id, message: error.message };
  return {
    type: 'failed',
    id,
    message: `The geometry kernel couldn't build this frame. Try nudging one of the values. (${describe(error)})`,
  };
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
