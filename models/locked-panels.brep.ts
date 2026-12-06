/**
 * Locked panels, close up: a corner post and the ends of the front and left panels it
 * holds, cut short at the bay, seen from above. Each groove in the post is L-shaped, a
 * lip recess at its floor opening toward the inside of the box, and each panel's lip has
 * dropped into it, so the panel can't pull out of the post along its length.
 */
import { compound, getBounds, type ValidSolid } from 'brepjs';

import { boxBetween, common, rigframe, single, type PlacedPart } from '../src/index.js';

const frame = rigframe({ boxHeight: 60, panelSeatsInPosts: true, grooveFront: true, grooveLeft: true, panelLip: true });
const t = frame.params.plateThickness;
const h = frame.dims.postHeight;
/** How far along each panel the view runs from the corner. */
const REACH = 45;

/** A part cut to the corner, over the bay. */
const clip = (shape: ValidSolid) => single(common(shape, boxBetween(0, 0, t, REACH, REACH, t + h)));

export const parts = (): PlacedPart[] => {
  // The corner post at the origin, and the front and left panels' ends beside it.
  const post = frame.placePosts(frame.tierZ(0)).find((p) => getBounds(p.shape).xMax < REACH && getBounds(p.shape).yMax < REACH)!;
  return [post, ...frame.placePanels(0)].map((p) => ({ ...p, shape: clip(p.shape) }));
};

export const expected = {
  bounds: { xMin: 0, xMax: REACH, yMin: 0, yMax: REACH, zMin: t, zMax: t + h },
  tolerancePct: 0.1,
};

/** From the front right, high above, looking down into the grooves. */
export const view = [0.55, -1, 1.7];

export default () => compound(parts().map((p) => p.shape));
