/**
 * The stock plate, as it prints: rounded corners, the edge chamfer on both
 * faces, and a counterbored M5 hole at each corner column. The same part serves
 * as the top plate, turned over.
 */
import { chamferedSlabVolume, rigframe } from '../src/index.js';
import { single } from './scene.js';

const frame = rigframe();
const p = frame.params;
const d = frame.dims;

const circle = (dia: number) => (Math.PI * dia * dia) / 4;
// The slab, less a through hole and a counterbore at each column.
const volume =
  chamferedSlabVolume({
    width: p.boxWidth,
    depth: p.boxDepth,
    thickness: p.plateThickness,
    cornerRadius: p.plateCornerRadius,
    edgeChamfer: p.plateEdgeChamfer,
  }) -
  frame.fastenerCenters.length *
    (circle(d.boltHoleD) * p.plateThickness + (circle(p.counterboreDiameter) - circle(d.boltHoleD)) * p.counterboreDepth);

export const expected = {
  bounds: { xMin: 0, xMax: p.boxWidth, yMin: 0, yMax: p.boxDepth, zMin: 0, zMax: p.plateThickness },
  volume,
  tolerancePct: 0.01,
};

export const parts = single('plate', 'plate', () => frame.plate('bottom'));
export default () => frame.plate('bottom');
