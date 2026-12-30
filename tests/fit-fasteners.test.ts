/**
 * The fit layer, whole columns: each fastening's hardware goes in, seats and catches. See `fit.test.ts`.
 */
import './kernel.js';

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { getBounds, translate, type Shape3D } from 'brepjs';

import { columnHardware, type Fitting } from '../models/hardware.js';
import { boxBetween, heatSetInsert, rigframe, type Rigframe, type RigframeParams } from '../src/index.js';
import { circle, EMPTY, empty, near, rod, shared } from './metrics.js';

const tip = 0.02;
/** A post deep enough for a barrel's head. */
const THIN: Partial<RigframeParams> = { postsAlongWidth: 1, postThin: 17 };
const CHICAGO: Partial<RigframeParams> = { postFastening: 'chicago' };
const EXTENDED: Partial<RigframeParams> = { ...CHICAGO, barrelExtension: true };

/** The hardware of a frame's columns, in place. */
const hardwareAt = (frame: Rigframe, [x, y]: readonly [number, number]): Fitting[] =>
  columnHardware(frame).map((part) => ({ ...part, shape: translate(part.shape, [x, y, 0]) }));

/** The volume shared with any part of the frame. */
const meets = (frame: Rigframe, shape: Shape3D, kind?: 'plate' | 'post') =>
  frame
    .assembly(0)
    .filter((part) => kind === undefined || part.kind === kind)
    .reduce((sum, part) => sum + shared(part.shape, shape), 0);

describe('the hardware in its columns', () => {
  for (const [name, params, expected] of [
    ['blind', {}, { bolt: 2 }],
    ['blind, washers', { boltWasher: true, postRebateStyle: 'ridge' }, { bolt: 2, washer: 2 }],
    ['insert', { postFastening: 'insert' }, { bolt: 2, insert: 2 }],
    ['insert, thin posts', { postFastening: 'insert', postsAlongWidth: 1, postRebate: 'both' }, { bolt: 2, insert: 2 }],
    ['insert, M3', { postFastening: 'insert', boltDiameter: 3 }, { bolt: 2, insert: 2 }],
    ['through', { postFastening: 'through' }, { bolt: 1, nut: 1 }],
    ['through, inverted', { postFastening: 'through', throughBoltInverted: true }, { bolt: 1, nut: 1 }],
    ['chicago', CHICAGO, { bolt: 1, barrel: 1 }],
    ['chicago, inverted', { ...CHICAGO, throughBoltInverted: true }, { bolt: 1, barrel: 1 }],
    ['chicago, ridges', { ...CHICAGO, postRebateStyle: 'ridge' }, { bolt: 1, barrel: 1 }],
    ['chicago, proud heads', { ...CHICAGO, boltCounterbore: false }, { bolt: 1, barrel: 1 }],
    ['chicago, thin posts', { ...CHICAGO, ...THIN }, { bolt: 1, barrel: 1 }],
    ['chicago, two levels', { ...CHICAGO, levels: 2 }, { bolt: 1, barrel: 1 }],
    ['chicago, M8', { ...CHICAGO, boltDiameter: 8, plateThickness: 12, postSize: 26, plateCornerRadius: 14 }, { bolt: 1, barrel: 1 }],
    ['chicago, extended', EXTENDED, { rod: 1, barrel: 2 }],
    ['chicago, extended, thin posts split', { ...EXTENDED, ...THIN, splitWidths: [1] }, { rod: 1, barrel: 2 }],
    ['chicago, extended, unequal bays', { ...EXTENDED, bayHeights: [90, 40] }, { rod: 1, barrel: 2 }],
    ['joiner', { postFastening: 'joiner' }, { bolt: 2, joiner: 1 }],
  ] as [string, Partial<RigframeParams>, Record<string, number>][]) {
    test(`clears the plates and posts, every head resting on its seat: ${name}`, () => {
      const frame = rigframe(params);
      const H = frame.params.boxHeight;
      const counts: Record<string, number> = {};
      for (const { name: part } of columnHardware(frame)) counts[part] = (counts[part] ?? 0) + 1;
      assert.deepEqual(counts, expected);
      // A joiner turns with its post, so only the first corner's is as drawn.
      for (const at of frame.fastenerCenters.slice(0, frame.flags.joinerMode ? 1 : 2)) {
        for (const { name: part, shape } of hardwareAt(frame, at)) {
          // An insert melts into its post, and a blind bolt cuts its thread there: they clear the plates.
          const bites = part === 'insert' || (part === 'bolt' && frame.params.postFastening === 'blind');
          empty(meets(frame, shape, bites ? 'plate' : undefined), `${part} ∩ frame`);
          if (bites) assert.ok(meets(frame, shape, 'post') > EMPTY, `the ${part} bites its post`);
          const b = getBounds(shape);
          if (frame.params.boltCounterbore) assert.ok(b.zMin > -EMPTY && b.zMax < H + EMPTY, `the ${part} is inside the frame's height`);
          if (part === 'rod' || part === 'joiner' || part === 'washer') continue;
          // Bolts, nuts and barrels bear on a plate inwards; an insert, drawn out by its bolt, outwards.
          const down = (b.zMin + b.zMax) / 2 < H / 2 === (part !== 'insert');
          const length = b.zMax - b.zMin;
          // A tied column's bolt is over half its height, so its head says which way it goes.
          const headDown = part === 'bolt' && length > H / 2 ? b.zMin < H - b.zMax : down;
          const pressed = translate(shape, [0, 0, headDown ? tip : -tip]);
          // The washer, where there is one, is what bears on the plate.
          if (!(part === 'bolt' && frame.params.boltWasher)) assert.ok(meets(frame, pressed, 'plate') > EMPTY, `the ${part} rests on a plate`);
        }
      }
    });
  }
});

describe('threaded inserts', () => {
  const frame = rigframe({ postFastening: 'insert' });
  const { params: p, dims: d } = frame;
  const at = frame.fastenerCenters[0]!;
  const post = frame.placePosts(frame.tierZ(0))[0]!.shape;
  const b = getBounds(post);

  test("each post end has one straight hole, the insert's, as deep as the engagement", () => {
    assert.equal(d.postBoreD, p.insertHoleDiameter);
    for (const z0 of [b.zMin, b.zMax - p.boltEngagement]) empty(shared(post, rod(...at, p.insertHoleDiameter - tip, z0, p.boltEngagement)), 'post in the hole');
    // Past its floor the post is solid.
    near(shared(post, rod(...at, 4, b.zMin + p.boltEngagement, 1)), circle(4));
  });

  test('the post grips the insert all round, and leaves it room below', () => {
    const { diameter, length } = heatSetInsert(p.boltDiameter);
    near(shared(post, rod(...at, diameter, b.zMin, length)), (circle(diameter) - circle(p.insertHoleDiameter)) * length, 1e-5);
    assert.ok(p.boltEngagement >= length + 1);
  });

  test('its plates are the blind ones', () => {
    const blind = rigframe();
    for (const role of ['bottom', 'top'] as const) assert.deepEqual(frame.plateSpec(role), blind.plateSpec(role));
  });
});

describe('Chicago bolts', () => {
  /** The clear bore through every part a column passes, by the widest rod that goes. */
  const admits = (frame: Rigframe, diameter: number, z0: number, z1: number) =>
    meets(frame, rod(...frame.fastenerCenters[0]!, diameter, z0, z1 - z0)) < EMPTY;

  test('the barrel passes its own plate and the post, the bolt alone the other plate', () => {
    for (const throughBoltInverted of [false, true]) {
      const frame = rigframe({ ...CHICAGO, throughBoltInverted });
      const { params: p, dims: d } = frame;
      const [H, t] = [p.boxHeight, p.plateThickness];
      const [low, high]: [number, number][] = [[0, t], [H - t, H]];
      const [barrelEnd, boltEnd] = throughBoltInverted ? [low!, high!] : [high!, low!];
      assert.ok(admits(frame, d.barrelHoleD - tip, ...barrelEnd), 'the barrel in its plate');
      assert.ok(admits(frame, d.postBoreD - tip, t, H - t), 'and down the post');
      assert.ok(admits(frame, d.boltHoleD - tip, ...boltEnd), 'the bolt in the other plate');
      assert.ok(!admits(frame, p.barrelDiameter, ...boltEnd), 'which no barrel passes');
    }
  });

  test('extended, a barrel or a screw-on extension passes end to end', () => {
    const frame = rigframe(EXTENDED);
    assert.ok(admits(frame, frame.params.barrelDiameter, 0, frame.params.boxHeight));
  });

  test('between levels a middle plate passes only the bolt or the rod', () => {
    const frame = rigframe({ ...EXTENDED, levels: 2 });
    const { params: p, dims: d } = frame;
    const z = frame.tierZ(1);
    assert.ok(admits(frame, d.boltHoleD - tip, z - p.plateThickness, z));
    assert.ok(!admits(frame, p.barrelDiameter, z - p.plateThickness, z));
  });

  test("a barrel's bore is its diameter and barrelClearance each side; its plate hole takes boltClearance", () => {
    const { params: p, dims: d } = rigframe({ ...CHICAGO, barrelClearance: 0.3 });
    near(d.postBoreD, p.barrelDiameter + 0.6);
    near(d.barrelHoleD, p.barrelDiameter + p.boltClearance);
  });

  test('either half may be turned over: the extended plates are one part', () => {
    const frame = rigframe({ ...EXTENDED, postRebate: 'none' });
    const [x, y] = [frame.params.boxWidth, frame.params.boxDepth];
    // Both have the barrel's hole and counterbore at their outer faces.
    for (const z of [1, frame.params.boxHeight - 1]) {
      const slice = boxBetween(0, 0, z - 0.1, x, y, z + 0.1);
      near(meets(frame, slice, 'plate') / 0.2, meets(frame, boxBetween(0, 0, 0.9, x, y, 1.1), 'plate') / 0.2, 1e-5);
    }
  });
});
