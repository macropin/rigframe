/**
 * The fit layer, whole frames: no part overlaps another. See `fit.test.ts`.
 */
import './kernel.js';

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { getBounds, rotate, translate } from 'brepjs';

import { calibration } from '../models/calibration.brep.js';
import { boxBetween, plate, rigframe, type Rigframe, type RigframeParams } from '../src/index.js';
import { circle, EMPTY, empty, near, nearAll, shared, vol } from './metrics.js';

describe('the calibration frame', () => {
  const frame = rigframe(calibration);

  test('it is the stock frame but for its size, a dovetailed split and a panel', () => {
    const stock = rigframe().params;
    const changed = Object.entries(frame.params).flatMap(([name, value]) =>
      JSON.stringify(value) === JSON.stringify(stock[name as keyof typeof stock]) ? [] : [name],
    );
    const size = ['boxWidth', 'boxDepth', 'boxHeight'];
    const split = ['postsAlongWidth', 'splitWidths', 'splitJoint'];
    const panel = ['panelSeatsInPosts', 'grooveRight', 'showPanels'];
    assert.deepEqual(changed.sort(), [...size, ...split, ...panel].sort());
    for (const name of size as ('boxWidth' | 'boxDepth' | 'boxHeight')[]) assert.ok(frame.params[name] < stock[name] / 2, `${name} is less than half the stock frame's`);
  });

  test('it has every fit: rebates, a panel in its grooves, and tabs that lock, snap and are pinned', () => {
    assert.ok(frame.rebateEngagement() > 0, 'posts sunk in the plates');
    assert.equal(frame.wallRects.length, 1);
    const [low, high] = [frame.plate('bottom', 0), frame.plate('bottom', 1)];
    assert.ok(shared(low, translate(high, [1, 0, 0])) > EMPTY, 'the tabs hold the halves together');
    assert.ok(shared(low, translate(high, [0, 0, 1])) > EMPTY, 'the ridges hold them down');
    assert.ok(frame.params.dovetailPinD > 0 && frame.params.dovetailPinOffset > 0, 'a pair of pins');
  });

  test('it takes a thicker plate and the other fastenings', () => {
    for (const change of [{ plateThickness: 12 }, { postFastening: 'insert' }, { postFastening: 'through' }, { postFastening: 'joiner' }] as const) {
      assert.doesNotThrow(() => rigframe({ ...calibration, ...change }), JSON.stringify(change));
    }
  });

  test('no two of its parts overlap', () => {
    const parts = frame.assembly(0);
    parts.forEach((a, i) => {
      for (const b of parts.slice(i + 1)) empty(shared(a.shape, b.shape), `${a.name} ∩ ${b.name}`);
    });
  });
});

describe('the frame', () => {
  const SPLIT: Partial<RigframeParams> = { postsAlongWidth: 1, splitWidths: [1] };

  for (const [label, params] of [
    ['through', { postFastening: 'through' }],
    ['through, inverted', { postFastening: 'through', throughBoltInverted: true }],
    ['joiner', { postFastening: 'joiner' }],
    ['through, three levels', { postFastening: 'through', levels: 3 }],
    ['through, corner outset', { postFastening: 'through', cornerPostOutset: 3 }],
    ['through, split', { postFastening: 'through', ...SPLIT }],
    ['joiner, split', { postFastening: 'joiner', ...SPLIT }],
    ['through, split and joined', { postFastening: 'through', ...SPLIT, splitPostsJoined: true }],
    ['through, thin posts', { postFastening: 'through', postsAlongWidth: 2, intermediatePostStyle: 'thin' }],
    [
      'through, thin posts and panels',
      {
        postFastening: 'through',
        postsAlongWidth: 2,
        intermediatePostStyle: 'thin',
        plateThickness: 10,
        panelSeatsInPosts: true,
        grooveFront: true,
        panelLip: true,
        showPanels: true,
      },
    ],
    ['through, grid split', { postFastening: 'through', postsAlongWidth: 1, postsAlongDepth: 1, splitWidths: [1], splitDepths: [1] }],
    ['through, dovetail split', { postFastening: 'through', ...SPLIT, splitJoint: 'dovetail' }],
    ['through, unequal bays', { postFastening: 'through', bayHeights: [110, 40] }],
    ['chicago', { postFastening: 'chicago' }],
    ['chicago, inverted, three levels', { postFastening: 'chicago', throughBoltInverted: true, levels: 3 }],
    ['chicago, extended, split', { postFastening: 'chicago', barrelExtension: true, ...SPLIT, postThin: 17 }],
  ] as const) {
    test(`one rod per column clears every plate and post: ${label}`, () => {
      empty(rigframe(params as Partial<RigframeParams>).rodClearance(), 'frame ∩ rods');
    });
  }

  for (const [label, params] of [
    ['stock', {}],
    ['rebated both ends', { postRebate: 'both' }],
    ['rebated, thin posts', { postRebate: 'both', postsAlongWidth: 2, postsAlongDepth: 1, intermediatePostStyle: 'thin' }],
    ['rebated, thin posts, walled', { postRebate: 'both', postsAlongWidth: 1, intermediatePostStyle: 'thin', panelSeatsInPosts: true, grooveFront: true }],
    ['rebated, corners only', { postRebate: 'both', postRebatePosts: 'corners', postsAlongWidth: 2 }],
    ['rebated, two levels', { postRebate: 'both', levels: 2, postFastening: 'through' }],
    ['rebated, split and joined', { postRebate: 'both', ...SPLIT, splitPostsJoined: true }],
    ['rebated, dovetail split', { postRebate: 'both', ...SPLIT, splitJoint: 'dovetail' }],
    ['rebated, walled', { postRebate: 'both', postsAlongWidth: 1, panelSeatsInPosts: true, grooveFront: true, grooveLeft: true }],
    ['rebated, inserts', { postRebate: 'both', postFastening: 'insert' }],
    ['rebated, chicago, two levels', { postRebate: 'both', levels: 2, postFastening: 'chicago' }],
    ['rebated, unequal bays', { postRebate: 'both', postFastening: 'through', bayHeights: [110, 40] }],
  ] as const) {
    test(`no post fouls a plate: ${label}`, () => {
      empty(rigframe(params as Partial<RigframeParams>).postSeating(), 'posts ∩ plates');
    });
  }

  // Each rebated end seats its own section post_rebate_depth into a plate.
  const pilot = circle(4.2);
  const cornerArea = 20 * 20 - (10 * 10) / 2 - 12 * 12 * (1 - Math.PI / 4) - pilot;

  test('without rebates the posts only butt the plates', () => {
    empty(rigframe({ postRebate: 'none' }).rebateEngagement(), 'posts inside the plates');
  });

  test('rebated ends fill their pockets: four corners, both ends, by default', () => {
    near(rigframe().rebateEngagement(), 8 * cornerArea * 1.5);
  });

  // A joined pair is two posts wide and as deep as one: 15 for thin, 20 for block.
  for (const [style, depth] of [['thin', 15], ['block', 20]] as const) {
    test(`rebated ends fill their pockets: corners and joined ${style} pairs`, () => {
      const joinedArea = 2 * 20 * depth - 2 * pilot;
      const frame = rigframe({ postRebate: 'both', ...SPLIT, splitPostsJoined: true, intermediatePostStyle: style });
      near(frame.rebateEngagement(), (8 * cornerArea + 4 * joinedArea) * 1.5);
    });
  }

  test('rebated ends fill their pockets: the minimal example', () => {
    // Its mid-span posts take the default thin style: 20 wide, 15 deep.
    const frame = rigframe({ boxWidth: 320, boxDepth: 240, boxHeight: 200, postsAlongWidth: 1, postRebate: 'both' });
    near(frame.rebateEngagement(), (4 * cornerArea + 2 * (20 * 15 - pilot)) * 2 * 1.5);
    empty(frame.postSeating(), 'posts ∩ plates');
  });

  test('a corners-only rebate leaves the intermediates flat-ended', () => {
    const frame = rigframe({ postRebate: 'both', postRebatePosts: 'corners', postsAlongWidth: 2 });
    near(frame.rebateEngagement(), 8 * cornerArea * 1.5);
  });
});

// ---------------------------------------------------------------------------
// Ridges beside the posts
// ---------------------------------------------------------------------------

describe('ridges beside the posts (postRebateStyle ridge)', () => {
  const RIDGE: Partial<RigframeParams> = { postRebateStyle: 'ridge' };
  const WALLS: Partial<RigframeParams> = {
    panelSeatsInPosts: true, grooveFront: true, grooveBack: true, grooveLeft: true, grooveRight: true, showPanels: true,
  };
  const EDGES: Partial<RigframeParams> = { postsAlongWidth: 1, postsAlongDepth: 1 };
  const SPLIT: Partial<RigframeParams> = { postsAlongWidth: 1, splitWidths: [1] };
  /** A wedge 1.5 high: its 0.8 crest, and the 45° slope beside it. */
  const SECTION = 0.8 * 1.5 + (1.5 * 1.5) / 2;
  /** What stands on the bottom plate's inner face. */
  const above = (frame: Rigframe) => boxBetween(-1, -1, 8, 241, 166, 8 + frame.params.postRebateRidgeHeight + 1);

  test('two to a corner post, along its side faces, clear of the edge chamfer; the plate is whole under it', () => {
    const frame = rigframe(RIDGE);
    // From the 1.5 edge chamfer to the inner chamfer, 10 in, 0.2 off the post's face at 20.
    assert.equal(frame.ridges.length, 8);
    nearAll(frame.ridges[0]!.rect, [20.2, 1.5, 22.5, 10]);
    nearAll(frame.ridges[1]!.rect, [1.5, 20.2, 10, 22.5]);
    const bottom = frame.plate('bottom');
    near(shared(bottom, above(frame)), 8 * SECTION * 8.5);
    near(vol(bottom), vol(rigframe({ postRebate: 'none' }).plate('bottom')) + 8 * SECTION * 8.5);
    near(getBounds(frame.plate('top')).zMin, -1.5);
    near(getBounds(frame.plate('top')).zMax, 8);
  });

  test('each is upright toward its post and falls away from it at 45°, on either plate, whichever way it faces', () => {
    const frame = rigframe({ ...RIDGE, ...EDGES });
    const tip = 0.05;
    for (const { rect: [x0, y0, x1, y1], falls: [fx, fy] } of frame.ridges) {
      const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2];
      /** Whether there is plate `out` from the ridge's upright face and `up` from the plate's. */
      const solid = (role: 'bottom' | 'top', out: number, up: number) => {
        const x = fx === 0 ? cx : (fx > 0 ? x0 : x1) + fx * out;
        const y = fy === 0 ? cy : (fy > 0 ? y0 : y1) + fy * out;
        const z = role === 'bottom' ? 8 + up : -up;
        return shared(frame.plate(role), boxBetween(x - tip, y - tip, z - tip, x + tip, y + tip, z + tip)) > EMPTY;
      };
      for (const role of ['bottom', 'top'] as const) {
        assert.ok(solid(role, 0.1, 1.4) && !solid(role, -0.1, 0.1), `upright at its post, on the ${role} plate`);
        // Along the slope, from the crest down to the foot: just inside it, and just outside.
        for (const up of [0.3, 0.75, 1.2]) {
          assert.ok(solid(role, 0.8 + (1.5 - up) - 0.2, up), `inside the slope ${up} up, on the ${role} plate`);
          assert.ok(!solid(role, 0.8 + (1.5 - up) + 0.2, up), `outside the slope ${up} up, on the ${role} plate`);
        }
      }
    }
  });

  test('two to a thin post, its inner face left clear', () => {
    const frame = rigframe({ ...RIDGE, postsAlongWidth: 1 });
    const own = frame.ridges.slice(8, 10).map((r) => r.rect);
    nearAll(own[0]!, [107.5, 1.5, 109.8, 15]);
    nearAll(own[1]!, [130.2, 1.5, 132.5, 15]);
  });

  test('the ends asked for, at the posts asked for', () => {
    const base = rigframe({ ...RIDGE, postRebate: 'bottom', postRebatePosts: 'corners', ...EDGES });
    assert.equal(base.ridges.length, 8, 'the corners only');
    near(getBounds(base.plate('bottom')).zMax, 9.5);
    near(getBounds(base.plate('top')).zMin, 0);
    const tip = rigframe({ ...RIDGE, postRebate: 'top' });
    near(getBounds(tip.plate('bottom')).zMax, 8);
    near(getBounds(tip.plate('top')).zMin, -1.5);
  });

  for (const [label, params] of [
    ['stock', {}],
    ['thin posts', EDGES],
    ['block posts', { ...EDGES, intermediatePostStyle: 'block' }],
    ['joiner', { ...EDGES, postFastening: 'joiner' }],
    ['two levels', { ...EDGES, levels: 2, postFastening: 'through', postRebate: 'bottom' }],
    ['split and joined', SPLIT],
    ['split pairs', { ...SPLIT, splitPostsJoined: false }],
    ['a dovetailed grid', { ...EDGES, splitWidths: [1], splitDepths: [1], splitJoint: 'dovetail' }],
  ] as const) {
    test(`no post fouls a plate or its ridges, and none sinks into one: ${label}`, () => {
      const frame = rigframe({ ...RIDGE, ...params } as Partial<RigframeParams>);
      empty(frame.postSeating(), 'posts ∩ plates');
      empty(frame.rebateEngagement(), 'posts inside the plates');
    });
  }

  for (const [label, params] of [
    ['panels', {}],
    ['flush panels', { panelFlush: true }],
    ['locked panels', { panelLip: true }],
  ] as const) {
    test(`every ridge stands inboard of the ${label}`, () => {
      const frame = rigframe({ ...RIDGE, ...EDGES, ...WALLS, ...params });
      nearAll(frame.ridges[0]!.rect, [20.2, 5, 22.5, 10]);
      const others = [...frame.placePlates(0), ...frame.placePosts(frame.tierZ(0))];
      for (const panel of frame.placePanels(0)) {
        for (const part of others) empty(shared(panel.shape, part.shape), `${panel.name} ∩ ${part.name}`);
      }
    });
  }

  test('a post turned on its bolt meets its ridges, either way; without them it is free', () => {
    for (const style of ['ridge', undefined] as const) {
      const frame = rigframe({ ...EDGES, ...(style ? RIDGE : { postRebate: 'none' }) });
      const plate = frame.plate('bottom');
      frame.placePosts(8).forEach((post, i) => {
        const [x, y] = frame.fastenerCenters[i]!;
        for (const angle of [-4, 4]) {
          const v = shared(rotate(post.shape, angle, { at: [x, y, 0], axis: [0, 0, 1] }), plate);
          if (style) assert.ok(v > EMPTY, `${post.name} turned ${angle}° meets a ridge`);
          else empty(v, `${post.name} turned ${angle}°`);
        }
      });
    }
  });

  test('a split pair left unjoined has a ridge at its far sides only, and a crossing none', () => {
    const pair = rigframe({ ...RIDGE, ...SPLIT, splitPostsJoined: false });
    assert.equal(pair.ridges.length, 8 + 4);
    const grid = rigframe({ ...RIDGE, ...EDGES, splitWidths: [1], splitDepths: [1] });
    assert.equal(grid.ridges.length, 8 + 8);
  });

  test('on another footprint the ridges stand where the frame does', () => {
    const frame = rigframe(RIDGE);
    const deck = plate(frame.plateSpec('top', 0, { width: 280, depth: 200 }));
    const b = getBounds(deck);
    near(b.zMin, -1.5);
    const placed = translate(deck, [-20, -17.5, 162]);
    for (const post of frame.placePosts(8)) empty(shared(post.shape, placed), `${post.name} ∩ deck`);
    near(shared(deck, boxBetween(0, 0, -4, 280, 200, 0)), 8 * SECTION * 8.5);
  });
});
