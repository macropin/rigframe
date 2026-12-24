/**
 * The layout, unit by unit: post counts, containment and spacing, split pairs and
 * clusters, the sub-plate grid, the seams and their dovetail joint, joined
 * placements, and the panel runs. Pure arithmetic, so no kernel.
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import {
  dovetailFlare,
  dovetailPlay,
  dovetailTabs,
  headFlat,
  junctionRadius,
  lipBoxes,
  minPostGap,
  pinChannels,
  pinExtent,
  pinOffsets,
  placementBores,
  plateRegions,
  postCenters,
  postLayout,
  postPlacements,
  seams,
  snapHeight,
  snapRuns,
  splitXCoords,
  splitYCoords,
  subPlateOutline,
  tabRun,
  wallLipRects,
  wallPanelBodyRects,
  wallPanelRects,
  type DovetailSpec,
  type LayoutSpec,
  pinHoleD,
  widestPinOffset,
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

describe('dovetail seams', () => {
  const split: LayoutSpec = { width: 240, depth: 165, postSize: 20, postsAlongWidth: 1, splitWidths: [1] };
  const grid: LayoutSpec = { ...split, postsAlongDepth: 1, splitDepths: [1] };
  // The stock joint.
  const dt: DovetailSpec = { depth: 16, neckWidth: 4, angle: 20, cornerRadius: 2, clearance: 0.0125, pinD: 1.75, pinClearance: 0.1, pinOffset: 3.4, snap: 0.25 };
  const near = (a: number, b: number, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} ≈ ${b}`);
  const rad = (deg: number) => (deg * Math.PI) / 180;

  test('a seam runs edge to edge, clear of the doubled pair at each end', () => {
    assert.deepEqual(seams(split), [
      { axis: 'x', at: 120, segments: [{ from: 0, to: 165, clear: [20, 145], fromEdge: true, toEdge: true }] },
    ]);
  });

  test('crossing seams cut each other into segments, clear of the cluster', () => {
    const [x, y] = seams(grid);
    assert.deepEqual(x, {
      axis: 'x',
      at: 120,
      segments: [
        { from: 0, to: 82.5, clear: [20, 62.5], fromEdge: true, toEdge: false },
        { from: 82.5, to: 165, clear: [102.5, 145], fromEdge: false, toEdge: true },
      ],
    });
    assert.deepEqual(y, {
      axis: 'y',
      at: 82.5,
      segments: [
        { from: 0, to: 120, clear: [20, 100], fromEdge: true, toEdge: false },
        { from: 120, to: 240, clear: [140, 220], fromEdge: false, toEdge: true },
      ],
    });
  });

  test('the tabs: an even count, at least the neck wide at the root, filling the run', () => {
    const segment = seams(split)[0]!.segments[0]!;
    const [u0, u1] = tabRun(segment, dt);
    const flare = dovetailFlare(dt);
    near(flare, (dt.depth / 2) * Math.tan(rad(dt.angle)));
    // No head reaches under a post: the run is in from the clear run by the flare and the clearance.
    near(u0, 20 + flare + dt.clearance);
    near(u1, 145 - flare - dt.clearance);
    const tabs = dovetailTabs(segment, dt);
    assert.equal(tabs.count, 12);
    near(tabs.start, u0);
    near(tabs.count * tabs.width, u1 - u0);
    assert.ok(tabs.width - 2 * flare >= dt.neckWidth, 'the root is at least the neck wide');
    assert.ok(u1 - u0 < (tabs.count + 2) * (dt.neckWidth + 2 * flare), 'no room for another pair');
    // A run too short for a pair takes none.
    assert.equal(dovetailTabs({ ...segment, clear: [20, 40] }, dt).count, 0);
  });

  test('the corner where the strip meets the straight seam shares its half flank with a head corner', () => {
    const shallow = { ...dt, depth: 8 };
    const halfFlank = shallow.depth / 2 / Math.cos(rad(dt.angle));
    const tangent = (r: number) => r * Math.tan((Math.PI / 2 + rad(dt.angle)) / 2);
    const rj = junctionRadius(shallow);
    assert.ok(rj < dt.cornerRadius && rj > dt.clearance);
    near(tangent(dt.cornerRadius) + tangent(rj), halfFlank);
    // With room to spare, it takes the corner radius.
    near(junctionRadius(dt), dt.cornerRadius);
  });

  test("a head's two corners leave a flat between them, until their radius takes it all", () => {
    const head = 10 + 2 * dovetailFlare(dt);
    const tangent = (r: number) => r * Math.tan((Math.PI / 2 + rad(dt.angle)) / 2);
    near(headFlat(dt, 10), head - 2 * tangent(dt.cornerRadius));
    const largest = head / 2 / tangent(1);
    assert.ok(headFlat({ ...dt, cornerRadius: largest * 0.99 }, 10) > 0);
    assert.ok(headFlat({ ...dt, cornerRadius: largest * 1.01 }, 10) < 0);
  });

  test('the sub-plates are the seam cut back by the clearance: put back, they tile the plate', () => {
    const [x0, y0, x1, y1] = [-1, -1, 241, 166];
    for (const spec of [split, grid]) {
      const all = seams(spec);
      const outlines = plateRegions(spec).map((r) => subPlateOutline(r, all, dt, 1));
      const nominal = outlines.reduce((sum, o) => sum + o.offset(dt.clearance).area(), 0);
      near(nominal, (x1 - x0) * (y1 - y0), 1e-6);
      for (const o of outlines) assert.ok(o.signedArea() > 0, 'counterclockwise');
    }
  });

  test('the two halves of a centred split are one part, turned round', () => {
    const all = seams(split);
    const [a, b] = plateRegions(split).map((r) => subPlateOutline(r, all, dt, 1));
    near(a!.area(), b!.area(), 1e-6);
    const turned = a!.rotate(180, [120, 82.5]).bounds();
    const bb = b!.bounds();
    for (const k of ['xMin', 'xMax', 'yMin', 'yMax'] as const) near(turned[k], bb[k], 1e-9);
    // Each reaches across the seam by half the tab depth, less the clearance.
    near(a!.bounds().xMax, 120 + dt.depth / 2 - dt.clearance);
    near(bb.xMin, 120 - dt.depth / 2 + dt.clearance);
  });

  test('a pair of pin channels runs edge to edge either side of the seam line, the same in both halves', () => {
    const all = seams(split);
    const channels = plateRegions(split).map((r) => pinChannels(r, all, dt, 1));
    for (const half of channels) {
      assert.deepEqual(half, [120 - dt.pinOffset, 120 + dt.pinOffset].map((at) => ({ axis: 'x', at, from: -1, to: 166 })));
    }
    // One, on the line, without an offset.
    assert.deepEqual(pinOffsets({ ...dt, pinOffset: 0 }), [0]);
    assert.deepEqual(pinChannels(plateRegions(split)[0]!, all, { ...dt, pinD: 0 }, 1), []);
  });

  test('a pair of pins lies as far apart as the bolts and the straight flanks allow', () => {
    const r = pinHoleD(dt) / 2;
    // A wall clear of the cut round each bolt.
    near(widestPinOffset(dt, 10, 9.5) + r + 0.8, 10 - 9.5 / 2);
    // With the bolts far off, a wall clear of the flanks' corners: a sharper corner leaves more room.
    const far = widestPinOffset(dt, 50, 9.5);
    const turn = (Math.PI / 2 + rad(dt.angle)) / 2;
    near(far + r + 0.8, dt.depth / 2 - dt.cornerRadius * Math.tan(turn) * Math.cos(rad(dt.angle)));
    assert.equal(widestPinOffset(dt, 60, 9.5), far);
    assert.ok(widestPinOffset({ ...dt, cornerRadius: 1 }, 50, 9.5) > far);
    // One pin on the line where a pair has no room, and none without a pin.
    assert.equal(widestPinOffset(dt, 7, 9.5), 0);
    assert.equal(widestPinOffset({ ...dt, pinD: 0 }, 10, 9.5), 0);
  });

  test('a snap ridge stands taller than the gap and the play, by the snap', () => {
    near(dovetailPlay(dt) * Math.sin(rad(dt.angle)), 2 * dt.clearance);
    near(snapHeight(dt), 2 * dt.clearance + dovetailPlay(dt) + dt.snap);
    // A line-to-line fit leaves only the snap; without one there is no ridge.
    near(snapHeight({ ...dt, clearance: 0 }), dt.snap);
    assert.equal(snapHeight({ ...dt, snap: 0 }), 0);
    assert.deepEqual(snapRuns(plateRegions(split)[0]!, seams(split), { ...dt, snap: 0 }), []);
  });

  test("every tab's end has a ridge, facing a groove in its neighbour", () => {
    const all = seams(split);
    const [low, high] = plateRegions(split).map((r) => snapRuns(r, all, dt));
    const { count } = dovetailTabs(all[0]!.segments[0]!, dt);
    for (const half of [low!, high!]) {
      assert.equal(half.length, count);
      assert.equal(half.filter((run) => run.kind === 'ridge').length, count / 2);
    }
    low!.forEach((run, i) => {
      const mate = high![i]!;
      assert.notEqual(run.kind, mate.kind);
      assert.equal(run.toward, mate.toward);
      const [ridge, groove] = run.kind === 'ridge' ? [run, mate] : [mate, run];
      // Across the gap, pointing into the neighbour, and clear of the groove's ends.
      near((groove.at - ridge.at) * ridge.toward, 2 * dt.clearance);
      near(ridge.from - groove.from, snapHeight(dt));
      near(groove.to - ridge.to, snapHeight(dt));
    });
  });

  test('a pin runs in from the plate edge and stops short of a crossing; none between two', () => {
    const [x] = seams(grid);
    assert.deepEqual(pinExtent(x!.segments[0]!), [0, 62.5]);
    assert.deepEqual(pinExtent(x!.segments[1]!), [102.5, 165]);
    const nine: LayoutSpec = { width: 400, depth: 400, postSize: 20, postsAlongWidth: 2, postsAlongDepth: 2, splitWidths: [1, 2], splitDepths: [1, 2] };
    const middle = seams(nine)[0]!.segments[1]!;
    assert.equal(middle.fromEdge || middle.toEdge, false);
    assert.equal(pinExtent(middle), undefined);
    // The middle sub-plate's seams are all between crossings: it takes no pin.
    assert.deepEqual(pinChannels(plateRegions(nine)[4]!, seams(nine), dt, 1), []);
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
