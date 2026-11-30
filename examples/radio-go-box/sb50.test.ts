/**
 * The SB50's fit cases, the OpenSCAD model's tests/sb50.scad: the retainer ring
 * against the deck it is rebated into, on a coupon of the deck round the SB50 — its
 * own cuts from the go box's builder, the ring where its ear screws pull it.
 */
import '../../tests/kernel.js';

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { compound, cylinder, translate, type Shape3D } from 'brepjs';
import { boxBetween, cutTools, platePocket } from 'brepjs-rigframe';

import { outside, shared } from '../../tests/metrics.js';
import { goBox } from './go-box.js';
import { retainerPocket } from './mounts.js';
import { faceWindow } from './radios.js';

const EMPTY = 1e-6;
const empty = (v: number, what: string) => assert.ok(v < EMPTY, `${what}: ${v} mm³, expected none`);

const g = goBox.params;
const p = goBox.frame.params;
const t = p.plateThickness;
const z = p.boxHeight - t;
const [ax, ay] = goBox.sb50At;
/** How far the coupon reaches past the ring's pocket, so its own edge never lands in a cut. */
const MARGIN = 10;
const SEAT_H = 0.5;
const cboreDepth = goBox.radios.radioCboreDepth;

/** The deck round the SB50, in the assembled box's frame, cut with the deck's own cuts or the library's. */
function coupon(cuts: readonly Shape3D[]) {
  const [x0, y0, x1, y1] = goBox.sb50PocketRect;
  const slab = boxBetween(x0 - MARGIN, y0 - MARGIN, 0, x1 + MARGIN, y1 + MARGIN, t);
  return translate(cutTools(slab, cuts.map((tool) => translate(tool, [ax, ay, 0]))), [0, 0, z]);
}
const deckCoupon = () => coupon(goBox.sb50FaceCut());
/** The same stack with the bolt holes the library's own pocket, bridged to the deck's layers. */
const libraryCoupon = () =>
  coupon([
    faceWindow(goBox.sb50Win, t, g.sb50Round),
    ...goBox.sb50BoltHoles.flatMap(([x, y]) =>
      platePocket({
        thickness: t,
        holeD: g.radioBoltD,
        recess: { kind: 'counterbore', diameter: g.radioCboreD, depth: cboreDepth },
        face: 'top',
        bridgeLayers: p.bridgeLayers,
        bridgeLayerHeight: p.bridgeLayerHeight,
      }).map((tool) => translate(tool, [x, y, 0])),
    ),
    retainerPocket(goBox.sb50Win, g.sb50RebateDepth, g.sb50RetainerWidth, g.retainerOuterRound, g.retainerRebateClearance),
  ]);

describe('the SB50 against the deck', () => {
  test('the ring seats in the pocket rebated for it', () => {
    empty(shared(deckCoupon(), goBox.placeSb50Retainer()), 'coupon ∩ ring');
  });

  test('the pocket leaves every cap head its seat', () => {
    const seats = goBox.sb50BoltHoles.map(([x, y]) =>
      cutTools(cylinder(g.radioCboreD / 2, SEAT_H, { at: [ax + x, ay + y, z + t - cboreDepth - SEAT_H] }), [
        cylinder(g.radioBoltD / 2, 3 * SEAT_H, { at: [ax + x, ay + y, z + t - cboreDepth - 2 * SEAT_H] }),
      ]),
    );
    empty(outside(compound(seats), deckCoupon()), 'seats outside the coupon');
  });

  test("its ear counterbores are the library's bridged pocket", () => {
    empty(outside(deckCoupon(), libraryCoupon()), 'deck coupon outside the library coupon');
    empty(outside(libraryCoupon(), deckCoupon()), 'library coupon outside the deck coupon');
  });
});
