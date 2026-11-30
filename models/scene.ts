/**
 * Shared by the models: a frame's parts in place, as the brep CLI and the preview
 * renderer take them.
 *
 * A model module default-exports a zero-arg function returning its shape and
 * exports the `expected` block `brep verify --check` asserts. A model that also
 * exports `parts` is rendered by kind — plates, then posts, then panels — so the
 * preview can colour each (scripts/render.mjs).
 */
import { compound, type Compound, type ValidSolid } from 'brepjs';

import { rigframe, type PartKind, type PlacedPart, type Rigframe, type RigframeParams } from '../src/index.js';

export interface Expected {
  readonly bounds: {
    readonly xMin: number;
    readonly xMax: number;
    readonly yMin: number;
    readonly yMax: number;
    readonly zMin: number;
    readonly zMax: number;
  };
  readonly volume?: number;
  readonly tolerancePct: number;
}

export interface Scene {
  readonly frame: Rigframe;
  readonly parts: () => PlacedPart[];
  readonly expected: Expected;
  readonly model: () => Compound;
}

/** A frame's assembly, its plates spread `gap` apart (0: assembled). */
export function frameScene(params: Partial<RigframeParams>, gap = 0): Scene {
  const frame = rigframe(params);
  const { boxWidth: w, boxDepth: d, boxHeight: h, levels } = frame.params;
  const parts = () => frame.assembly(gap);
  return {
    frame,
    parts,
    expected: {
      bounds: { xMin: 0, xMax: w, yMin: 0, yMax: d, zMin: 0, zMax: h + 2 * levels * gap },
      tolerancePct: 0.1,
    },
    model: () => compound(parts().map((p) => p.shape)),
  };
}

/** A single part, for the renderer to colour as its kind. */
export function single(name: string, kind: PartKind, build: () => ValidSolid): () => PlacedPart[] {
  return () => [{ name, kind, shape: build() }];
}
