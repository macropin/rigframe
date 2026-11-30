// Messages between the page and the geometry worker.

import type { BomRow } from '../../src/bom.js';
import type { RigframeParams } from '../../src/config.js';
import type { PartKind } from '../../src/frame.js';

export type FrameParams = Partial<RigframeParams>;

/** Build a frame: validate it, then its preview, then its printable parts. */
export interface BuildRequest {
  type: 'build';
  id: number;
  params: FrameParams;
}

/** One printable part of a frame, as an STL or STEP file. */
export interface ExportRequest {
  type: 'export';
  id: number;
  params: FrameParams;
  part: string;
  format: 'stl' | 'step';
}

export type Request = BuildRequest | ExportRequest;

/** A part placed in the assembly, tessellated as scripts/render.mjs does: what the preview draws. */
export interface PartMesh {
  /** Its place in the assembly: `plate-0-bottom`, `post-0-3`, `panel-0-1`. */
  name: string;
  kind: PartKind;
  /** `partColours[kind]`. */
  colour: string;
  position: Float32Array;
  normal: Float32Array;
  index: Uint32Array;
  /** The edges, as pairs of points. */
  lines: Float32Array;
  /** How far it rises in the exploded view, in multiples of `explodeGap`. */
  lift: number;
}

/** A distinct printed part: what the parts list shows. */
export interface PrintableInfo {
  name: string;
  kind: PartKind;
  colour: string;
  count: number;
  /** Its bounds in its print orientation, X × Y × Z. */
  size: [number, number, number];
  /** The assembly's parts it is printed for, by `PartMesh.name`. */
  placed: string[];
}

export type WorkerMessage =
  /** Kernel download progress, in bytes of the uncompressed file. */
  | { type: 'loading'; loaded: number; total: number }
  | { type: 'ready'; ms: number }
  /** The kernel can't load or run here. */
  | { type: 'unavailable'; message: string }
  /** The parameters fail a check: a `DesignError`, before anything is built. */
  | { type: 'invalid'; id: number; message: string }
  /** The parameters pass: the frame's size and bill of materials, which need no kernel. */
  | { type: 'frame'; id: number; size: [number, number, number]; bom: BomRow[] }
  | { type: 'assembly'; id: number; parts: PartMesh[]; ms: number }
  | { type: 'parts'; id: number; parts: PrintableInfo[]; ms: number }
  /** The kernel couldn't build the frame. */
  | { type: 'failed'; id: number; message: string }
  | { type: 'exported'; id: number; file: ArrayBuffer }
  | { type: 'export-failed'; id: number; message: string };
