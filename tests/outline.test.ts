/**
 * Outlines and the post profiles: exact areas, bounds, rigid moves and the
 * mitred offset a rebate pocket is cut to. Pure arithmetic, so no kernel.
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { cornerPostProfile, Outline, placeProfile, thinCornerProfile } from '../src/index.js';

const near = (a: number, b: number, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} ≈ ${b}`);

describe('outline', () => {
  test('a rectangle', () => {
    const r = Outline.rect(1, 2, 11, 7);
    near(r.signedArea(), 50);
    assert.deepEqual(r.bounds(), { xMin: 1, xMax: 11, yMin: 2, yMax: 7 });
  });

  test('a mitred offset keeps the corners sharp', () => {
    const r = Outline.rect(0, 0, 10, 4).offset(0.5);
    near(r.area(), 11 * 5);
    assert.deepEqual(r.bounds(), { xMin: -0.5, xMax: 10.5, yMin: -0.5, yMax: 4.5 });
  });

  test('a clockwise outline grows outward too', () => {
    const cw = Outline.polygon([
      [0, 0],
      [0, 4],
      [10, 4],
      [10, 0],
    ]);
    assert.ok(cw.signedArea() < 0);
    near(cw.offset(0.5).area(), 11 * 5);
  });

  test('a rotation about a point', () => {
    const r = Outline.rect(0, 0, 2, 1).rotate(90, [0, 0]);
    const b = r.bounds();
    near(b.xMin, -1);
    near(b.xMax, 0);
    near(b.yMin, 0);
    near(b.yMax, 2);
  });
});

describe('post profiles', () => {
  // The corner_post.scad fixture's post.
  const s = 22;
  const c = 8;
  const r = 12;

  test('rounded: the square less the rounded corner and the inner chamfer', () => {
    const p = cornerPostProfile(s, c, r);
    near(p.area(), s * s - r * r * (1 - Math.PI / 4) - (c * c) / 2);
    assert.deepEqual(p.bounds(), { xMin: 0, xMax: s, yMin: 0, yMax: s });
  });

  test('rounded, grown: lines move out, the arc grows about its own centre', () => {
    const g = 0.2;
    const p = cornerPostProfile(s, c, r).offset(g);
    // The square grows to s + 2g each way; the round, still tangent, to radius r + g;
    // the chamfer's line moves out by g, g√2 along each axis, while the corner it cuts
    // moves out 2g: its legs grow by g(2 - √2).
    const side = s + 2 * g;
    const round = (r + g) ** 2 * (1 - Math.PI / 4);
    const leg = c + g * (2 - Math.SQRT2);
    near(p.area(), side * side - round - (leg * leg) / 2, 1e-9);
    const b = p.bounds();
    near(b.xMin, -g);
    near(b.xMax, s + g);
  });

  test('a rounded corner as big as the post is a quarter disc and a square', () => {
    const p = cornerPostProfile(20, 0, 20);
    near(p.area(), (Math.PI * 400) / 4);
  });

  test('thin L: two inset legs less their overlap, five convex chamfers and one re-entrant', () => {
    const t = 8;
    const ch = 1.5;
    const off = (s - t) / 2;
    const p = thinCornerProfile(s, t, ch);
    near(p.area(), 2 * (s - off) * t - t * t - 2 * ch * ch);
    assert.deepEqual(p.bounds(), { xMin: off, xMax: s, yMin: off, yMax: s });
  });

  test('placed: turned about the footprint centre, then moved', () => {
    // A corner post at the far corner of a 240 x 165 box turns 180°: its round
    // follows the plate's far corner.
    const p = placeProfile(cornerPostProfile(20, 10, 12), 20, 230, 155, 180);
    const b = p.bounds();
    near(b.xMin, 220);
    near(b.xMax, 240);
    near(b.yMin, 145);
    near(b.yMax, 165);
  });
});
