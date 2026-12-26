/**
 * The fit layer, the calibration ladders: each rung is the fit it is marked as. See `fit.test.ts`.
 */
import './kernel.js';

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { cylinder, getBounds, translate } from 'brepjs';

import { boxBetween, DesignError, ladderParts, ladders, rigframe } from '../src/index.js';
import { circle, EMPTY, empty, near, shared } from './metrics.js';

describe('calibration ladders', () => {
  const all = ladders();
  const [clearance, , pin] = all;
  const p = rigframe().params;
  const t = p.plateThickness;
  const tip = 0.02;
  const touches = (v: number, what: string) => assert.ok(v > EMPTY, `${what}: expected them to meet`);
  const slack = (c: number) => (2 * c) / Math.sin((p.dovetailAngle * Math.PI) / 180);

  test('one for each fit, each running from loose to tight past the default', () => {
    assert.deepEqual(all.map((l) => [l.name, l.parameter]), [
      ['clearance', 'dovetailClearance'],
      ['snap', 'dovetailSnap'],
      ['pin', 'dovetailPinClearance'],
    ]);
    assert.equal(new Set(all.map((l) => l.mark)).size, all.length, 'two ladders are marked alike');
    for (const l of all) {
      const values = l.rungs.map((r) => r.value);
      const tighter = l.parameter === 'dovetailSnap' ? 1 : -1;
      values.slice(1).forEach((v, i) => assert.ok((v - values[i]!) * tighter > 0, `${l.name}: rung ${i + 2} is no tighter`));
      assert.deepEqual(l.rungs.map((r) => r.marks), values.map((_, i) => i + 1));
      const at = values.indexOf(p[l.parameter]);
      assert.ok(at > 0 && at < values.length - 1, `${l.name}: the default has no rung either side`);
    }
  });

  test('every pair goes together, and lies clear of the rest on the bed', () => {
    for (const l of all) {
      for (const { halves, marks } of l.rungs) empty(shared(halves[0], halves[1]), `${l.name} rung ${marks}`);
      const laid = ladderParts(l);
      assert.equal(laid.length, 2 * l.rungs.length);
      const bounds = laid.map((part) => getBounds(part.shape));
      bounds.forEach((b, i) => {
        near(b.zMin, 0);
        near(b.zMax, t);
        assert.ok(b.xMin > -EMPTY && b.yMin > -EMPTY && b.xMax < 180 && b.yMax < 180, `${laid[i]!.name} is off a 180 mm bed`);
        for (const other of bounds.slice(i + 1)) {
          const apart = Math.max(other.xMin - b.xMax, b.xMin - other.xMax, other.yMin - b.yMax, b.yMin - other.yMax);
          assert.ok(apart > 4, `${laid[i]!.name} is ${apart} mm from the next`);
        }
      });
    }
  });

  test('each carries its marks, cut in the top face', () => {
    const area = { dot: circle(2.5), square: 2.5 * 2.5, bar: 2.5 * 1.2 };
    for (const l of all) {
      for (const { halves, marks } of l.rungs) {
        for (const half of halves) {
          const b = getBounds(half);
          // Past the seam's sockets, the piece is whole but for its marks.
          const low = half === halves[0];
          const strip = boxBetween(low ? b.xMin : b.xMax - 7, b.yMin, t - 0.5, low ? b.xMin + 7 : b.xMax, b.yMax, t);
          near(shared(half, strip), 0.5 * (7 * (b.yMax - b.yMin) - marks * area[l.mark]), 1e-4);
        }
      }
    }
  });

  test('a clearance rung has the play of its clearance, and nothing else to feel', () => {
    for (const { value, halves } of clearance!.rungs) {
      const parted = (by: number) => shared(halves[0], translate(halves[1], [by, 0, 0]));
      if (slack(value) > tip) empty(parted(slack(value) - tip), `${value}: pulled taut`);
      touches(parted(slack(value) + tip), `${value}: pulled past its play`);
      // No ridges: a half lifts straight out, where a snapped one is caught part way.
      empty(shared(halves[0], translate(halves[1], [0, 0, t / 4])), `${value}: lifted`);
    }
  });

  test('a snap rung has its ridges, at the clearance set', () => {
    for (const c of [p.dovetailClearance, 0.05]) {
      const { rungs } = ladders({ dovetailClearance: c })[1]!;
      for (const { value, seam, halves } of rungs) {
        near(getBounds(halves[0]).xMax, seam + p.dovetailDepth / 2 - c + 2 * c + slack(c) + value);
        touches(shared(halves[0], translate(halves[1], [0, 0, t / 4])), `${value}: lifted`);
      }
    }
  });

  test('a pin rung takes pins of its clearance and no fatter, clear of the bolts it would have', () => {
    for (const { value, seam, halves } of pin!.rungs) {
      const offset = rigframe({ postsAlongWidth: 1, splitWidths: [1], splitJoint: 'dovetail', dovetailPinClearance: value }).params.dovetailPinOffset;
      const length = getBounds(halves[0]).yMax;
      for (const x of [seam - offset, seam + offset]) {
        const rodOf = (d: number) => cylinder(d / 2, length + 2, { at: [x, -1, t / 2], axis: [0, 1, 0] });
        for (const half of halves) {
          empty(shared(rodOf(p.dovetailPinD + 2 * value - tip), half), `${value}: pin ∩ half`);
          touches(shared(rodOf(p.dovetailPinD + 2 * value + tip), half), `${value}: a fatter pin ∩ half`);
        }
      }
    }
  });

  test('a rung the plate has no room for is left off, and the rest keep their marks', () => {
    for (const l of all) assert.deepEqual(l.omitted, []);
    // Every rung of the clearance ladder can be taken on to the next.
    for (const { value } of clearance!.rungs) {
      const l = ladders({ dovetailClearance: value })[1]!;
      assert.ok(l.rungs.length >= 4, `${value}: ${l.rungs.length} rungs`);
      assert.deepEqual([...l.rungs, ...l.omitted].map((r) => r.marks), [1, 2, 3, 4, 5]);
    }
    const [, tall] = ladders({ dovetailClearance: 0.2 });
    assert.deepEqual(tall!.omitted.map((r) => [r.marks, r.value]), [[5, 0.5]]);
    assert.match(tall!.omitted[0]!.reason, /^dovetailSnap: the ridge .* is too thick for the plate/);
    assert.equal(ladderParts(tall!).length, 2 * tall!.rungs.length);
  });

  test("they are the frame's own: its plate, its tabs and its pins", () => {
    const thick = ladders({ plateThickness: 10, dovetailDepth: 20 });
    for (const half of thick[0]!.rungs[0]!.halves) near(getBounds(half).zMax, 10);
    near(getBounds(thick[0]!.rungs.at(-1)!.halves[0]).xMax - thick[0]!.rungs.at(-1)!.seam, 10);
    // What is given as undefined is left unset, on the rungs as in the frame.
    assert.deepEqual(ladders({ dovetailPinD: 0, plateThickness: undefined }).map((l) => l.name), ['clearance', 'snap']);
    // A frame that can't be built has none, nor one that no rung can be built for.
    assert.throws(() => ladders({ dovetailAngle: 60, postsAlongWidth: 1, splitWidths: [1], splitJoint: 'dovetail' }), DesignError);
    assert.throws(() => ladders({ dovetailAngle: 60 }), /dovetailAngle must be over 0/);
  });
});
