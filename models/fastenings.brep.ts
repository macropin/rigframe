/**
 * The post fastenings, each a column of a short frame cut in half: from the left, blind
 * bolts, inserts, a pass-through bolt and nut, a Chicago bolt, one with its thread
 * extension, and a joiner. The bolts and rods are grey, and what they thread into red.
 *
 * The plates and posts are the library's own, their corner by the origin, with the
 * hardware's threads cut into them.
 */
import { compound, translate, type ValidSolid } from 'brepjs';

import { boxBetween, common, cutTools, rigframe, single as solid } from '../src/index.js';
import type { PlacedPart, RigframeParams } from '../src/index.js';
import { columnHardware } from './hardware.js';

const SIZE = { boxWidth: 60, boxDepth: 60, boxHeight: 76 } as const;
/** How much of each frame is shown along its front, and how far apart. */
const WIDTH = 24;
const PITCH = 34;

const fastenings: readonly (readonly [name: string, params: Partial<RigframeParams>])[] = [
  ['blind', {}],
  ['insert', { postFastening: 'insert' }],
  ['through', { postFastening: 'through' }],
  ['chicago', { postFastening: 'chicago' }],
  ['chicago-extended', { postFastening: 'chicago', barrelExtension: true }],
  ['joiner', { postFastening: 'joiner' }],
];

type Drawn = Omit<PlacedPart, 'kind'> & { readonly kind: PlacedPart['kind'] | 'mount' | 'cell' };

/** The front left column of a frame, cut in half through its axis and moved `x` along. */
function column(name: string, params: Partial<RigframeParams>, x: number): Drawn[] {
  const frame = rigframe({ ...SIZE, ...params });
  const [cx, cy] = frame.fastenerCenters[0]!;
  const half = boxBetween(0, cy, -1, WIDTH, WIDTH, SIZE.boxHeight + 1);
  const inHalf = (shape: ValidSolid) => translate(solid(common(shape, half)), [x, 0, 0]);
  const hardware = columnHardware(frame).map((part) => ({ ...part, shape: translate(part.shape, [cx, cy, 0]) }));
  const printed = [...frame.placePlates(), frame.placePosts(frame.tierZ(0))[0]!];
  return [
    ...printed.map((part) => ({ ...part, name: `${name}-${part.name}`, shape: inHalf(cutTools(part.shape, hardware.map((h) => h.shape))) })),
    ...hardware.map((part, i): Drawn => ({
      name: `${name}-${part.name}-${i}`,
      kind: part.name === 'bolt' || part.name === 'rod' ? 'cell' : 'mount',
      shape: inHalf(part.shape),
    })),
  ];
}

export const parts = () => fastenings.flatMap(([name, params], i) => column(name, params, i * PITCH));

export const expected = {
  bounds: { xMin: 0, xMax: (fastenings.length - 1) * PITCH + WIDTH, yMin: rigframe(SIZE).fastenerCenters[0]![1], yMax: WIDTH, zMin: 0, zMax: SIZE.boxHeight },
  tolerancePct: 0.1,
};

/** Seen from in front and a little above, on to the cut faces. */
export const view = [0.12, -1.2, 0.22];

export default () => compound(parts().map((part) => part.shape));
