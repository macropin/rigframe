/**
 * The stock plate, as it prints: rounded corners, the edge chamfer on both
 * faces, a counterbored M5 hole at each corner column, its roof bridged, and a rebate for
 * each corner post in the other face. The same
 * part serves as the top plate, turned over.
 */
import { chamferedSlabVolume, cornerPostProfile, rigframe } from '../src/index.js';
import { single } from './scene.js';

const frame = rigframe();
const p = frame.params;
const d = frame.dims;

const circle = (dia: number) => (Math.PI * dia * dia) / 4;
// The bridging steps: a slot the hole's width clipped by the counterbore, then a square on the hole.
const [r, h] = [p.counterboreDiameter / 2, d.boltHoleD / 2];
const steps = 2 * (h * Math.sqrt(r * r - h * h) + r * r * Math.asin(h / r)) + d.boltHoleD ** 2;
// Each corner post's rebate: its section, grown by the clearance on its inner sides and cut off at
// the plate edge, less the hole it stands over. It is as deep as the edge chamfer, so it takes
// what that left along the edge it opens on.
const [s, c, ch] = [p.postSize, p.postRebateClearance, p.plateEdgeChamfer];
const pocket = cornerPostProfile(s + c, p.cornerInnerChamfer + (2 - Math.SQRT2) * c, p.plateCornerRadius).area();
const chamfered = ((ch * ch) / 2) * (2 * (s + c - p.plateCornerRadius) + (Math.PI / 2) * (p.plateCornerRadius - ch / 3));
const rebates = 4 * ((pocket - circle(d.boltHoleD)) * p.postRebateDepth - chamfered);
// The slab, less a through hole, a bridged counterbore and a rebate at each column.
const volume =
  chamferedSlabVolume({
    width: p.boxWidth,
    depth: p.boxDepth,
    thickness: p.plateThickness,
    cornerRadius: p.plateCornerRadius,
    edgeChamfer: p.plateEdgeChamfer,
  }) -
  frame.fastenerCenters.length *
    (circle(d.boltHoleD) * p.plateThickness +
      (circle(p.counterboreDiameter) - circle(d.boltHoleD)) * d.headSeatDepth +
      (steps - p.bridgeLayers * circle(d.boltHoleD)) * p.bridgeLayerHeight) -
  rebates;

export const expected = {
  bounds: { xMin: 0, xMax: p.boxWidth, yMin: 0, yMax: p.boxDepth, zMin: 0, zMax: p.plateThickness },
  volume,
  tolerancePct: 0.01,
};

export const parts = single('plate', 'plate', () => frame.plate('bottom'));
export default () => frame.plate('bottom');
