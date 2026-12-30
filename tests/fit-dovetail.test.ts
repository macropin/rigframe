/**
 * The fit layer, dovetailed seams: the halves lock, snap and are pinned. See `fit.test.ts`.
 */
import './kernel.js';

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { cut, cylinder, rotate, translate, unwrap, type Shape3D } from 'brepjs';

import { boxBetween, rigframe, type RigframeParams } from '../src/index.js';
import { EMPTY, empty, near, rod, shared } from './metrics.js';

describe('dovetail seams', () => {
  const DOVE: Partial<RigframeParams> = { postsAlongWidth: 1, splitWidths: [1], splitJoint: 'dovetail', postRebate: 'none' };
  const frame = rigframe(DOVE);
  const p = frame.params;
  const t = p.plateThickness;
  const seam = frame.seams[0]!.at;
  const [a, b] = [frame.plate('bottom', 0), frame.plate('bottom', 1)];
  /** The pins, on the seam as drawn. */
  const pinsOf = (q: typeof p) =>
    [-q.dovetailPinOffset, q.dovetailPinOffset].map((o) => cylinder(q.dovetailPinD / 2, q.boxDepth + 2, { at: [seam + o, -1, t / 2], axis: [0, 1, 0] }));
  // The seam's gap and what follows from it, in a fit loose enough to measure.
  const LOOSE: Partial<RigframeParams> = { ...DOVE, dovetailClearance: 0.05, dovetailPinClearance: 0.2 };
  const loose = rigframe(LOOSE);
  const c = loose.params.dovetailClearance;
  const [la, lb] = [loose.plate('bottom', 0), loose.plate('bottom', 1)];
  const moved = (dx: number, dz = 0) => translate(lb, [dx, 0, dz]);
  // Pulled apart, the flanks close their gap, twice the clearance, at the flank angle.
  const play = (2 * c) / Math.sin((p.dovetailAngle * Math.PI) / 180);
  const touches = (v: number, what: string) => assert.ok(v > EMPTY, `${what}: expected them to meet`);
  const tip = 0.05;

  test('as modelled the halves do not touch', () => {
    empty(shared(a, b), 'a ∩ b');
    empty(shared(la, lb), 'a ∩ b, loose');
  });

  test('line to line, the halves have no play either way', () => {
    const tight = rigframe({ ...DOVE, dovetailClearance: 0 });
    const [low, high] = [tight.plate('bottom', 0), tight.plate('bottom', 1)];
    empty(shared(low, high), 'a ∩ b');
    for (const by of [tip, -tip]) touches(shared(low, translate(high, [by, 0, 0])), `a ∩ b moved ${by}`);
  });

  test('pushed together they close the gap, twice the clearance, before meeting', () => {
    empty(shared(la, moved(-(2 * c - tip))), 'a ∩ b pushed in');
    touches(shared(la, moved(-(2 * c + tip))), 'a ∩ b pushed past the gap');
  });

  test('pulled apart the tabs lock on their flanks', () => {
    const taut = moved(play - tip);
    empty(shared(la, taut), 'a ∩ b pulled taut');
    touches(shared(la, moved(play + tip)), 'a ∩ b pulled past the play');
    // The flanks meet before the pins are pinched.
    for (const pin of pinsOf(loose.params)) {
      const centred = translate(pin, [play / 2, 0, 0]);
      for (const half of [la, taut]) empty(shared(centred, half), 'pin ∩ half pulled taut');
    }
  });

  test('the pins pushed in along the seam clear both halves and hold them down', () => {
    for (const pin of pinsOf(p)) {
      empty(shared(pin, a), 'pin ∩ a');
      empty(shared(pin, b), 'pin ∩ b');
      empty(shared(pin, translate(b, [0, 0, p.dovetailPinClearance - tip])), 'pin ∩ b lifted within the clearance');
      touches(shared(pin, translate(b, [0, 0, p.dovetailPinClearance + tip])), 'pin ∩ b lifted past it');
    }
  });

  test('a pair of pins keeps the seam from folding, where one on its line is a hinge', () => {
    const angle = 8;
    /** The high half folded up about the seam line. */
    const folded = (half: Shape3D) => rotate(half, -angle, { at: [seam, 0, t / 2], axis: [0, 1, 0] });
    const single = rigframe({ ...DOVE, dovetailPinOffset: 0 });
    const [hinge] = pinsOf(single.params);
    for (const half of [single.plate('bottom', 0), folded(single.plate('bottom', 1))]) empty(shared(hinge!, half), 'one pin ∩ the halves, folded');
    // Midway between where the two halves would have it, each of the pair fouls both.
    const rise = p.dovetailPinOffset * Math.sin((angle * Math.PI) / 180);
    const high = folded(b);
    pinsOf(p).forEach((pin, i) => {
      const between = translate(pin, [0, 0, ((i === 0 ? -1 : 1) * rise) / 2]);
      for (const half of [a, high]) touches(shared(between, half), 'a pin of the pair ∩ the halves, folded');
    });
  });

  for (const postFastening of ['blind', 'insert', 'through', 'chicago', 'joiner'] as const) {
    test(`on their joined post, bolts in, the halves take the pins and lock within the bolts' slack: ${postFastening}`, () => {
      const joined = rigframe({ ...DOVE, postRebate: 'both', postFastening, postThin: postFastening === 'chicago' ? 17 : undefined });
      const q = joined.params;
      const halves = [joined.plate('bottom', 0), joined.plate('bottom', 1)];
      const pins = pinsOf(q);
      // The joined posts' columns fix where the bolts stand, whatever the halves do.
      const bolts = joined.fastenerCenters
        .filter(([x]) => Math.abs(x - seam) < q.postSize)
        .map(([x, y]) => rod(x, y, q.boltDiameter, 0, t));
      assert.equal(bolts.length, 4);
      for (const pin of pins) for (const bolt of bolts) empty(shared(pin, bolt), 'pin ∩ bolt');
      const posts = joined.placePosts(joined.tierZ(0)).map((post) => post.shape);
      /** The halves moved `by` apart, about the seam. */
      const apart = (by: number) => halves.map((half, i) => translate(half, [((i === 0 ? -1 : 1) * by) / 2, 0, 0]));
      empty(shared(halves[0]!, halves[1]!), 'the halves');
      for (const half of halves) for (const fixed of [...pins, ...bolts, ...posts]) empty(shared(fixed, half), 'pins, bolts and posts ∩ half');
      // The plate holes let the halves part by the bolt's clearance; the flanks have met by then.
      const [low, high] = apart(q.boltClearance);
      for (const half of [low!, high!]) for (const bolt of bolts) empty(shared(bolt, half), 'bolts ∩ half at the end of their slack');
      touches(shared(low!, high!), "the flanks, before the bolts' slack is gone");
    });
  }

  test('snapped home the ridges hold the halves down, once their faces have closed the gap', () => {
    // A ridge's faces slope at 30° from the wall, so a gap across them is √3 of lift.
    const free = 2 * c * Math.sqrt(3);
    for (const way of [1, -1]) {
      empty(shared(la, moved(0, way * (free - tip))), 'a ∩ b within the gap');
      touches(shared(la, moved(0, way * (free + tip))), 'a ∩ b past it');
    }
  });

  test('pressing home, the ridges spring past the sockets by the snap, the flanks having met', () => {
    const plain = rigframe({ ...LOOSE, dovetailSnap: 0 });
    const low = plain.plate('bottom', 0);
    /** `half` with its ridges, parted by `by` with the ridges beside a plain wall. */
    const beside = (by: number) => translate(plain.plate('bottom', 1), [by, 0, 2]);
    const ridges = unwrap(cut(la, low, { unsafe: true }));
    const taut = play - 0.001;
    touches(shared(ridges, beside(taut)), 'the ridges ∩ the wall, pulled taut');
    empty(shared(low, beside(taut)), 'the tabs without them');
    // Parted by the snap as well, they would clear.
    empty(shared(ridges, beside(play + p.dovetailSnap)), 'the ridges ∩ the wall, sprung');
    touches(shared(ridges, beside(play + p.dovetailSnap - 0.02)), 'the ridges ∩ the wall, not quite sprung');
  });

  test("each pin's hole is a teardrop, point up", () => {
    const r = p.dovetailPinD / 2 + p.dovetailPinClearance;
    // Mid-way along the first tab, the low half's own.
    const y = 28;
    for (const x of [seam - p.dovetailPinOffset, seam + p.dovetailPinOffset]) {
      const probe = (z0: number) => boxBetween(x - tip, y - tip, z0, x + tip, y + tip, z0 + tip);
      empty(shared(a, probe(t / 2 + r + tip)), 'above a round hole, under the point');
      near(shared(a, probe(t / 2 + r * Math.SQRT2 + tip)), (2 * tip) ** 2 * tip);
    }
  });

  test('the seam is chamfered on both faces', () => {
    const edge = seam - p.dovetailClearance;
    const ch = p.dovetailChamfer;
    // Beside a post pair, where the seam runs straight.
    const probe = (x0: number, z0: number) => boxBetween(x0, 9, z0, x0 + tip, 10, z0 + tip);
    empty(shared(a, probe(edge - ch + tip, 0)), 'the chamfer at the bed face');
    empty(shared(a, probe(edge - ch + tip, t - tip)), 'the chamfer at the top face');
    near(shared(a, probe(edge - ch + tip, ch)), tip * tip);
    near(shared(a, probe(edge - ch + tip, t - ch - tip)), tip * tip);
  });

  test('a crossing grid: no two sub-plates touch', () => {
    const grid = rigframe({ ...DOVE, postsAlongDepth: 1, splitDepths: [1] });
    const plates = grid.regions.map((_, i) => grid.plate('bottom', i));
    for (let i = 0; i < plates.length; i++) {
      for (let j = i + 1; j < plates.length; j++) empty(shared(plates[i]!, plates[j]!), `sub-plates ${i} ∩ ${j}`);
    }
  });
});
