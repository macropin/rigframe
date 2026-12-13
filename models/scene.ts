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

import { boxBetween, rigframe, type PartKind, type PlacedPart, type Rigframe, type RigframeParams } from '../src/index.js';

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

/**
 * The room inside a box: panelled on every edge, its lid off, holding the largest
 * payload (drawn as what it holds) that clears its posts by a millimetre.
 */
export function roomScene(params: Partial<RigframeParams>) {
  const scene = frameScene({
    boxHeight: 70,
    postsAlongWidth: 1,
    postsAlongDepth: 1,
    showPanels: true,
    panelSeatsInPosts: true,
    grooveFront: true,
    grooveBack: true,
    grooveLeft: true,
    grooveRight: true,
    ...params,
  });
  const { frame } = scene;
  const { boxWidth: w, boxDepth: d, postSize: s, postThin, cornerInnerChamfer, panelGrooveDepth } = frame.params;
  const z0 = frame.tierZ(0);
  // The corner's chamfer face is postSize - cornerInnerChamfer/2 in at its middle; an
  // intermediate reaches its own depth in.
  const inset = Math.max(s - cornerInnerChamfer / 2, frame.flags.thinIntermediates ? postThin : s) + 1;
  const parts = () => [
    ...scene.parts().filter((p) => !p.name.includes('top')),
    { name: 'payload', kind: 'cell' as const, shape: boxBetween(inset, inset, z0, w - inset, d - inset, z0 + 40) },
  ];
  // The panels rise into the lid's groove, less their clearance.
  const zMax = z0 + frame.dims.postHeight + panelGrooveDepth - frame.params.panelGrooveClearance;
  return {
    parts,
    expected: { ...scene.expected, bounds: { ...scene.expected.bounds, zMax } },
    model: () => compound(parts().map((p) => p.shape)),
  };
}

/** From the front, high above, looking down into a box. */
export const intoTheBox = [0.03, -0.3, 1];
