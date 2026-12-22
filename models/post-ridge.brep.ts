/**
 * Ridges in place of rebate pockets: a bottom plate with its posts cut off short, so the
 * wedge-shaped ridges along each post's side faces show, none on its inner face.
 */
import { compound } from 'brepjs';

import { boxBetween, common, rigframe, single as solid } from '../src/index.js';

const frame = rigframe({ postRebateStyle: 'ridge', postsAlongWidth: 1 });
const p = frame.params;
const STUB = 12;

export const parts = () => {
  const z = frame.tierZ(0);
  const low = boxBetween(-1, -1, z, p.boxWidth + 1, p.boxDepth + 1, z + STUB);
  return [
    ...frame.placePlates().filter((part) => part.name === 'plate-0-bottom'),
    ...frame.placePosts(z).map((post) => ({ ...post, shape: solid(common(post.shape, low)) })),
  ];
};

export const expected = {
  bounds: { xMin: 0, xMax: p.boxWidth, yMin: 0, yMax: p.boxDepth, zMin: 0, zMax: p.plateThickness + STUB },
  tolerancePct: 0.1,
};

export default () => compound(parts().map((part) => part.shape));
