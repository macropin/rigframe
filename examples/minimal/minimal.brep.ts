/**
 * The smallest use of Rigframe as a library: override a few parameters and take
 * the stock assembly.
 *
 * A bigger box than the defaults, with an extra post mid-span on the front and back
 * edges, and every post end keyed into its plate: `postRebate: 'both'` seats each
 * end in a shallow pocket cut to that post's own outline, and grows the post a
 * spigot to fill it, so the box is still exactly `boxHeight` tall.
 *
 *   npx brep verify examples/minimal/minimal.brep.ts --check
 */
import { rigframe } from 'brepjs-rigframe';

const frame = rigframe({
  boxWidth: 320,
  boxDepth: 240,
  boxHeight: 200,
  postsAlongWidth: 1,
  postRebate: 'both',
});

const { boxWidth, boxDepth, boxHeight, levels, explodeGap } = frame.params;

export const expected = {
  bounds: { xMin: 0, xMax: boxWidth, yMin: 0, yMax: boxDepth, zMin: 0, zMax: boxHeight + 2 * levels * explodeGap },
  tolerancePct: 0.1,
};

/** Its parts in place, for the preview renderer to colour. */
export const parts = () => frame.assembly(explodeGap);

export default () => frame.assemblyShape(explodeGap);
