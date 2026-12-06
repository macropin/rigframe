/**
 * The layout, unit by unit: post counts, containment and spacing, split pairs and
 * clusters, the sub-plate grid, joined placements, and the panel runs. Pure
 * arithmetic, so no kernel.
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  lipBoxes,
  minPostGap,
  placementBores,
  plateRegions,
  postCenters,
  postLayout,
  postPlacements,
  splitXCoords,
  splitYCoords,
  wallLipRects,
  wallPanelBodyRects,
  wallPanelRects,
  type LayoutSpec,
} from '../src/index.js';

const BASE = { width: 240, depth: 165, inset: 6, postSize: 22 } as const;

/** A layout's invariants: count, inside the footprint, no overlap. */
function checkLayout(spec: LayoutSpec) {
  const centers = postCenters(spec);
  const nW = spec.postsAlongWidth ?? 0;
  const nD = spec.postsAlongDepth ?? 0;
  const sW = (spec.splitWidths ?? []).length;
  const sD = (spec.splitDepths ?? []).length;
  assert.equal(centers.length, 4 + 2 * nW + 2 * nD + 2 * sW + 2 * sD + 4 * sW * sD, 'post count');
  const h = spec.postSize / 2;
  const inset = spec.inset ?? 0;
  for (const [x, y] of centers) {
    assert.ok(x >= inset + h - 1e-6 && x <= spec.width - inset - h + 1e-6, `x = ${x} inside the footprint`);
    assert.ok(y >= inset + h - 1e-6 && y <= spec.depth - inset - h + 1e-6, `y = ${y} inside the footprint`);
  }
  assert.ok(minPostGap(centers) >= spec.postSize - 1e-6, 'no two posts overlap');
  if (sW + sD > 0) assert.ok(Math.abs(minPostGap(centers) - spec.postSize) < 1e-6, 'a split pair touches flush');
}

describe('post layout', () => {
  test('corners only', () => checkLayout(BASE));
  test('1 post per width edge', () => checkLayout({ ...BASE, postsAlongWidth: 1 }));
  test('2 width + 1 depth', () => checkLayout({ ...BASE, postsAlongWidth: 2, postsAlongDepth: 1 }));
  test('overlap detected at high count', () =>
    assert.throws(() => checkLayout({ ...BASE, postsAlongWidth: 20 }), /no two posts overlap/));
  test('a width split doubles the seam post', () => checkLayout({ ...BASE, postsAlongWidth: 1, splitWidths: [1] }));
  test('a grid split adds an interior cluster', () =>
    checkLayout({ ...BASE, postsAlongWidth: 1, postsAlongDepth: 1, splitWidths: [1], splitDepths: [1] }));

  test('corners first, flagged; edge posts face out on their own axis', () => {
    const layout = postLayout({ width: 240, depth: 165, postSize: 20, postsAlongWidth: 1, postsAlongDepth: 1 });
    assert.deepEqual(
      layout.map((p) => [p.kind, p.thinX, p.thinY]),
      [
        ['corner', false, false],
        ['corner', false, false],
        ['corner', false, false],
        ['corner', false, false],
        ['edge', false, true],
        ['edge', false, true],
        ['edge', true, false],
        ['edge', true, false],
      ],
    );
    assert.deepEqual([layout[4]!.x, layout[4]!.y], [120, 10]);
    assert.deepEqual([layout[6]!.x, layout[6]!.y], [10, 82.5]);
  });

  test('flush intermediates move out to the flush inset; corners stay', () => {
    const layout = postLayout({ width: 240, depth: 165, postSize: 20, postsAlongWidth: 1, flush: true, flushInset: 7 });
    assert.deepEqual([layout[0]!.x, layout[0]!.y], [10, 10]);
    assert.deepEqual([layout[4]!.y, layout[5]!.y], [7, 158]);
  });

  test('the corner outset moves only the four corner columns, diagonally outboard', () => {
    const spec = { width: 240, depth: 165, postSize: 20, postsAlongWidth: 1, cornerOutset: 2 };
    const c = postCenters(spec);
    assert.deepEqual(c.slice(0, 4), [
      [8, 8],
      [232, 8],
      [8, 157],
      [232, 157],
    ]);
    assert.deepEqual(c[4], [120, 10]);
  });
});

describe('plate splits', () => {
  const grid: LayoutSpec = {
    width: 240,
    depth: 165,
    postSize: 22,
    postsAlongWidth: 1,
    postsAlongDepth: 1,
    splitWidths: [1],
    splitDepths: [1],
  };

  test('the seams lie at the split posts', () => {
    assert.deepEqual(splitXCoords(grid), [120]);
    assert.deepEqual(splitYCoords(grid), [82.5]);
  });

  test('the sub-plates tile the footprint: no overlap and no gap', () => {
    const regions = plateRegions(grid);
    assert.equal(regions.length, 4);
    const area = regions.reduce((sum, r) => sum + (r[2] - r[0]) * (r[3] - r[1]), 0);
    assert.ok(Math.abs(area - 240 * 165) < 1e-9, 'they cover the footprint');
    for (let i = 0; i < regions.length; i++) {
      for (let j = i + 1; j < regions.length; j++) {
        const [a, b] = [regions[i]!, regions[j]!];
        const ox = Math.min(a[2], b[2]) - Math.max(a[0], b[0]);
        const oy = Math.min(a[3], b[3]) - Math.max(a[1], b[1]);
        assert.ok(ox <= 1e-9 || oy <= 1e-9, `regions ${i} and ${j} are disjoint`);
      }
    }
  });

  test('a grid crossing gets a contiguous 2x2 cluster', () => {
    const cluster = postLayout(grid).filter((p) => p.kind === 'cluster');
    assert.equal(cluster.length, 4);
    const h = 11;
    assert.deepEqual(
      cluster.map((p) => [p.x, p.y]),
      [
        [120 - h, 82.5 - h],
        [120 + h, 82.5 - h],
        [120 - h, 82.5 + h],
        [120 + h, 82.5 + h],
      ],
    );
  });

  test('joined: each doubled edge pair becomes one part spanning both columns', () => {
    const spec: LayoutSpec = { width: 240, depth: 165, postSize: 20, postsAlongWidth: 1, splitWidths: [1], joined: true };
    const placements = postPlacements(spec);
    assert.equal(placements.length, 6, 'four corners and two joined pairs');
    const joined = placements.filter((p) => p.spanX === 2);
    assert.deepEqual(
      joined.map((p) => [p.x, p.y]),
      [
        [120, 10],
        [120, 155],
      ],
    );
    assert.deepEqual(placementBores(joined[0]!, 20), [
      [-10, 0],
      [10, 0],
    ]);
    // The columns themselves don't move.
    assert.equal(postCenters(spec).length, 8);
  });

  test('joining leaves a grid cluster as four posts', () => {
    const placements = postPlacements({ ...grid, joined: true });
    assert.equal(placements.filter((p) => p.kind === 'cluster').length, 4);
    assert.ok(placements.filter((p) => p.kind === 'cluster').every((p) => p.spanX === 1 && p.spanY === 1));
  });
});

describe('wall panels', () => {
  const panel = { cover: 2, grooveWidth: 3, grooveDepth: 4, front: true, back: false, left: false, right: false };
  const spec: LayoutSpec = { width: 240, depth: 165, postSize: 22 };

  test('a front tongue reaches the groove depth into each corner post', () => {
    // Posts at x = 11 and 229, half size 11: 11 + 11 - 4 = 18 to 229 - 11 + 4 = 222.
    assert.deepEqual(wallPanelRects(spec, panel), [[18, 2, 222, 5]]);
  });

  test('an intermediate post divides the run; a split seam carries none', () => {
    const one = wallPanelRects({ ...spec, postsAlongWidth: 1 }, panel);
    assert.equal(one.length, 2);
    const split = wallPanelRects({ ...spec, postsAlongWidth: 1, splitWidths: [1] }, panel);
    assert.equal(split.length, 2, 'the seam gap between the doubled pair has no panel');
    assert.ok(split[0]![2] < 120 && split[1]![0] > 120);
  });

  test('a flush body spans post face to post face, from the edge', () => {
    assert.deepEqual(wallPanelBodyRects(spec, panel), [[22, 0, 218, 5]]);
  });

  test('a lip recess at each end of every groove, at its floor, opening toward the inside', () => {
    const grooves = wallPanelRects(spec, { ...panel, back: true, left: true, right: true });
    assert.deepEqual(wallLipRects(grooves, 2, 240, 165), [
      // Front, the groove [18, 2, 222, 5]: its floors at 18 and 222, the inside beyond y = 5.
      [18, 5, 20, 7],
      [220, 5, 222, 7],
      // Back, [18, 160, 222, 163]; left, [2, 18, 5, 147]; right, [235, 18, 238, 147].
      [18, 158, 20, 160],
      [220, 158, 222, 160],
      [5, 18, 7, 20],
      [5, 145, 7, 147],
      [233, 18, 235, 20],
      [233, 145, 235, 147],
    ]);
  });

  test("a lip is its recess less the clearance, off the panel's inner face, between the plates", () => {
    const near = (a: readonly number[], b: readonly number[]) =>
      a.forEach((v, i) => assert.ok(Math.abs(v - b[i]!) < 1e-9, `${a} ≈ ${b}`));
    const grooves = wallPanelRects(spec, { ...panel, back: true });
    const [front, , back] = lipBoxes(wallLipRects(grooves, 2, 240, 165), grooves, {
      clearance: 0.2,
      plateThickness: 8,
      bayHeight: 170,
    });
    // Along, 18.2 to 19.8; across, from the tongue's inner face at 4.8 to 6.8, 0.2 short of
    // the recess's far wall; up, 8.2 to 161.8.
    near(front!.centre, [19, 5.8, 85]);
    near(front!.size, [1.6, 2, 153.6]);
    // At the back the inside is toward -y: from 160.2 down to 158.2.
    near(back!.centre, [19, 159.2, 85]);
    near(back!.size, [1.6, 2, 153.6]);
  });
});
