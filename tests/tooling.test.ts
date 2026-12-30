/**
 * The tooling layer: the bill of materials counts and the printable-part set follow
 * the configured geometry, and agree with each other. Then the `rigframe` command,
 * end to end, and what the README and the library guide say of the commands and the frames.
 */
import './kernel.js';

import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { getBounds, mirror, rotate, translate, type ValidSolid } from 'brepjs';

import { calibration } from '../models/calibration.brep.js';
import {
  bom,
  boxBetween,
  congruent,
  measurePart,
  printableParts,
  rigframe,
  type RigframeParams,
} from '../src/index.js';
import { frames } from '../scripts/frames.js';
import { shared, size, vol } from './metrics.js';

const SPLIT: Partial<RigframeParams> = { postsAlongWidth: 1, splitWidths: [1] };
const GRID: Partial<RigframeParams> = { postsAlongWidth: 1, postsAlongDepth: 1, splitWidths: [1], splitDepths: [1] };
const WALLS: Partial<RigframeParams> = {
  panelSeatsInPosts: true,
  grooveFront: true,
  grooveBack: true,
  grooveLeft: true,
  grooveRight: true,
};

/** Panels on two adjacent edges alone: the top plate is the bottom one's mirror image. */
const ADJACENT: Partial<RigframeParams> = { panelSeatsInPosts: true, grooveFront: true, grooveLeft: true };
const FRONT: Partial<RigframeParams> = { panelSeatsInPosts: true, grooveFront: true };

/** Quantity per BOM part, summed over its rows. */
function counts(params: Partial<RigframeParams>): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const row of bom(rigframe(params))) totals[row.part] = (totals[row.part] ?? 0) + row.qty;
  return totals;
}

describe('bill of materials', () => {
  const cases: [string, Partial<RigframeParams>, Record<string, number>][] = [
    ['default', {}, { plate: 2, post: 4, bolt: 8 }],
    ['intermediate posts', { postsAlongWidth: 2, postsAlongDepth: 1 }, { post: 10, bolt: 20 }],
    ['panels all edges', WALLS, { panel: 4 }],
    ['through fasteners', { postFastening: 'through' }, { plate: 2, post: 4, rod: 4, nut: 4 }],
    ['joiner fasteners', { postFastening: 'joiner' }, { plate: 2, post: 4, bolt: 8, joiner: 4 }],
    ['inserts', { postFastening: 'insert' }, { plate: 2, post: 4, bolt: 8, insert: 8 }],
    ['chicago', { postFastening: 'chicago' }, { plate: 2, post: 4, bolt: 4, barrel: 4, rod: 0 }],
    ['chicago, extended', { postFastening: 'chicago', barrelExtension: true }, { plate: 2, post: 4, rod: 4, barrel: 8, bolt: 0 }],
    ['chicago levels', { postFastening: 'chicago', levels: 3 }, { plate: 4, post: 12, bolt: 4, barrel: 4 }],
    ['split chicago, extended', { ...SPLIT, postFastening: 'chicago', barrelExtension: true, postThin: 17 }, { rod: 8, barrel: 16 }],
    // A washer under each head, none under a nut or a barrel.
    ['no washers', {}, { washer: 0 }],
    ['washers', { boltWasher: true, plateThickness: 10 }, { bolt: 8, washer: 8 }],
    ['washers, joiner', { boltWasher: true, plateThickness: 10, postFastening: 'joiner', ...SPLIT }, { bolt: 16, washer: 16 }],
    ['washers, through levels', { boltWasher: true, plateThickness: 10, postFastening: 'through', levels: 2 }, { rod: 4, nut: 4, washer: 4 }],
    ['washers, inserts', { boltWasher: true, plateThickness: 10, postFastening: 'insert' }, { bolt: 8, washer: 8 }],
    ['washers, chicago', { boltWasher: true, plateThickness: 10, postFastening: 'chicago' }, { bolt: 4, washer: 4 }],
    ['washers, chicago extended', { boltWasher: true, plateThickness: 10, postFastening: 'chicago', barrelExtension: true }, { washer: 0 }],
    ['two levels', { levels: 2, postFastening: 'through' }, { plate: 3, post: 8, rod: 4, nut: 4 }],
    ['three levels', { levels: 3, postFastening: 'through' }, { plate: 4, post: 12, rod: 4, nut: 4 }],
    ['unequal bays', { bayHeights: [110, 40], postFastening: 'through' }, { plate: 3, post: 8, rod: 4, nut: 4 }],
    // Each plate splits in two and the width post doubles into two columns, joined into
    // one post by default: 6 posts, 8 columns.
    ['plate split', SPLIT, { plate: 4, post: 6, bolt: 16, pin: 0 }],
    // The doubled edge posts join; the 2x2 interior cluster stays four posts.
    ['grid split', GRID, { plate: 8, post: 12 }],
    ['split through', { ...SPLIT, postFastening: 'through' }, { rod: 8, nut: 8 }],
    ['split joiner', { ...SPLIT, postFastening: 'joiner' }, { bolt: 16, joiner: 8 }],
    // Left a pair, each doubled post is two; the columns, bolts and sub-plates stay.
    ['split pairs', { ...SPLIT, splitPostsJoined: false }, { plate: 4, post: 8, bolt: 16 }],
    ['grid split pairs', { ...GRID, splitPostsJoined: false }, { plate: 8, post: 16 }],
    // A pair of pins along the seam in each plate, or one on its line.
    ['dovetail split', { ...SPLIT, splitJoint: 'dovetail' }, { plate: 4, post: 6, bolt: 16, pin: 4 }],
    ['dovetail split, one pin', { ...SPLIT, splitJoint: 'dovetail', dovetailPinOffset: 0 }, { plate: 4, pin: 2 }],
    ['dovetail split levels', { ...SPLIT, splitJoint: 'dovetail', levels: 2, postFastening: 'through' }, { plate: 6, pin: 6 }],
    // A pair in from each plate edge, stopping short of the crossing.
    ['dovetail grid', { ...GRID, splitJoint: 'dovetail' }, { plate: 8, post: 12, pin: 16 }],
    ['the calibration frame', calibration, { plate: 4, post: 6, panel: 1, bolt: 16, pin: 4 }],
    ['dovetail without pins', { ...SPLIT, splitJoint: 'dovetail', dovetailPinD: 0 }, { plate: 4, pin: 0 }],
  ];
  for (const [name, params, expected] of cases) {
    test(name, () => {
      const got = counts(params);
      for (const [part, qty] of Object.entries(expected)) assert.equal(got[part] ?? 0, qty, `${part}`);
      if (!('panel' in expected)) assert.equal(got.panel ?? 0, 0, 'no panels');
    });
  }

  test('a blind bolt is the longest standard screw its bore takes', () => {
    const [row] = bom(rigframe()).filter((r) => r.part === 'bolt');
    // 8 mm plate, a head sunk 5 mm, a post seated 1.5 mm and its 16 mm bore: 17.5 mm under the head.
    assert.match(row!.note, /M5 × 16 .*up to 17\.5 mm/);
  });

  test('a bolt reaches from under its head, whatever its seat', () => {
    const reach = (params: Partial<RigframeParams>) =>
      bom(rigframe({ postRebate: 'none', ...params })).filter((r) => r.part === 'bolt').map((r) => /up to ([\d.]+) mm/.exec(r.note)![1]);
    // Flush, the head is where it was: over its bridging steps, or on a washer.
    assert.deepEqual(reach({ bridgeLayers: 0 }), ['19']);
    assert.deepEqual(reach({ boltWasher: true }), ['19']);
    // A recess of a given depth: the steps raise the head by 0.6, and a washer by its 1 mm.
    assert.deepEqual(reach({ counterboreDepth: 5 }), ['19.6']);
    assert.deepEqual(reach({ counterboreDepth: 5, boltWasher: true }), ['20.6']);
    // On the plate's face: all 8 mm of it, and the washer.
    assert.deepEqual(reach({ boltCounterbore: false }), ['24']);
    assert.deepEqual(reach({ boltCounterbore: false, boltWasher: true }), ['25']);
    // A pocket brings the post's end 1.5 mm nearer the head; ridges leave it on the plate's face.
    assert.deepEqual(reach({ postRebate: 'both' }), ['17.5']);
    assert.deepEqual(reach({ postRebate: 'both', postRebateStyle: 'ridge' }), ['19']);
  });

  test('washers are listed by their size', () => {
    const [row] = bom(rigframe({ boltWasher: true, postRebate: 'none' })).filter((r) => r.part === 'washer');
    assert.match(row!.note, /^M5 plain washer, 10 mm across, 1 mm thick, 1 under each bolt head$/);
  });

  test('a pin runs the plate edge to edge', () => {
    const [row] = bom(rigframe({ ...SPLIT, splitJoint: 'dovetail' })).filter((r) => r.part === 'pin');
    assert.match(row!.note, /^1\.75 mm filament or rod, 165 mm long, in pairs along/);
  });

  test('a through rod spans the stack from its head seat', () => {
    const [row] = bom(rigframe({ postFastening: 'through' })).filter((r) => r.part === 'rod');
    assert.match(row!.note, /at least 165 mm/);
  });

  test('an insert takes the blind bolt', () => {
    const rows = bom(rigframe({ postFastening: 'insert' }));
    const note = (part: string) => rows.find((r) => r.part === part)!.note;
    assert.equal(note('bolt'), bom(rigframe()).find((r) => r.part === 'bolt')!.note);
    assert.match(note('insert'), /^M5 .*9\.5 mm long.*6\.5 mm hole/);
  });

  test("a Chicago column's bolt or rod reaches into each barrel by its diameter, and stops short of the head", () => {
    const note = (params: Partial<RigframeParams>, part: 'bolt' | 'rod') =>
      bom(rigframe({ postFastening: 'chicago', ...params })).find((r) => r.part === part)!.note;
    // From the bolt's seat, 5 in, to the barrel's, 4 in: 161 of the 170, the barrel's last 20 of them.
    assert.match(note({}, 'bolt'), /^M5 × 150 .*146 to less than 161 mm/);
    assert.match(note({ throughBoltInverted: true }, 'bolt'), /146 to less than 161 mm/);
    assert.match(note({ barrelLength: 10 }, 'bolt'), /^M5 × 160 .*156 to less than 161 mm/);
    // On the plates' faces, all 170; with a washer, its 1 mm more.
    assert.match(note({ boltCounterbore: false }, 'bolt'), /155 to less than 170 mm/);
    assert.match(note({ boltCounterbore: false, boltWasher: true }, 'bolt'), /156 to less than 171 mm/);
    // Between the barrels' seats, 162.
    assert.match(note({ barrelExtension: true }, 'rod'), /132 to less than 162 mm/);
    // No screw is made that long.
    assert.match(note({ boxHeight: 330 }, 'bolt'), /no standard length is 306 to less than 321 mm/);
  });
});

const [X, Y, Z] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]] as const;

/** A part turned over, then round, with its bounds back at the origin. */
function turned(shape: ValidSolid, over: number, turn: number): ValidSolid {
  const moved = rotate(rotate(shape, over, { axis: X }), turn, { axis: Z });
  const b = getBounds(moved);
  return translate(moved, [-b.xMin, -b.yMin, -b.zMin]);
}

/** A part turned over, or not, with its bounds back at the origin. */
const turnedOver = (shape: ValidSolid, over: boolean) => turned(shape, over ? 180 : 0, 0);

/** Whether two solids are one and the same, the second moved to the origin as the first is. */
function fills(a: ValidSolid, b: ValidSolid): boolean {
  const there = turned(b, 0, 0);
  const sameSize = size(a).every((v, i) => Math.abs(v - size(there)[i]!) < 1e-3);
  return sameSize && Math.abs(vol(a) - vol(there)) < 0.05 && vol(there) - shared(a, there) < 0.05;
}

describe('printable parts', () => {
  const cases: [string, Partial<RigframeParams>, Record<string, number>][] = [
    ['default', {}, { plate: 2, 'corner-post': 4 }],
    // Ridges stand on both plates alike.
    ['ridges', { postRebateStyle: 'ridge' }, { plate: 2, 'corner-post': 4 }],
    [
      'ridges, through',
      { postRebateStyle: 'ridge', postFastening: 'through', postsAlongWidth: 1 },
      { 'bottom-plate': 1, 'top-plate': 1, 'corner-post': 4, 'thin-post': 2 },
    ],
    ['thin', { postsAlongWidth: 2, intermediatePostStyle: 'thin' }, { plate: 2, 'corner-post': 4, 'thin-post': 4 }],
    // The front corner posts carry the front panel's groove; the back ones don't.
    [
      'a front panel',
      { panelSeatsInPosts: true, grooveFront: true, showPanels: true },
      { plate: 2, 'corner-post-a': 2, 'corner-post-b': 2, panel: 1 },
    ],
    // The top plate takes the nut pockets, so it is its own part.
    ['through', { postFastening: 'through' }, { 'bottom-plate': 1, 'top-plate': 1, 'corner-post': 4 }],
    // Both plates keep the head counterbore: one plate part serves both.
    ['joiner', { postFastening: 'joiner' }, { plate: 2, 'corner-post': 4 }],
    [
      'levels',
      { levels: 2, postFastening: 'through' },
      { 'bottom-plate': 1, 'middle-plate': 1, 'top-plate': 1, 'corner-post': 8 },
    ],
    // The two halves of a centred split are the same part turned round.
    ['split', SPLIT, { plate: 4, 'corner-post': 4, 'joined-post': 2 }],
    // A block post is just a post.
    ['split pairs', { ...SPLIT, intermediatePostStyle: 'block', splitPostsJoined: false }, { plate: 4, 'corner-post': 4, post: 4 }],
    // So are a dovetailed pair's, but the top plate's tabs run in the other order.
    [
      'dovetail split',
      { ...SPLIT, splitJoint: 'dovetail' },
      { 'bottom-plate': 2, 'top-plate': 2, 'corner-post': 4, 'joined-post': 2 },
    ],
    // Mirror images are two parts. The corner posts at the grooves' far ends are mirrored
    // too, but turned end for end each is the other.
    [
      'panels on adjacent edges',
      ADJACENT,
      {
        'bottom-plate': 1,
        'top-plate': 1,
        'corner-post-a': 1,
        'corner-post-b': 2,
        'corner-post-c': 1,
        'panel-a': 1,
        'panel-b': 1,
      },
    ],
    // Each half serves both plates, on opposite sides of the seam.
    [
      'a front panel, split',
      { ...SPLIT, ...FRONT },
      {
        'plate-0': 2,
        'plate-1': 2,
        'corner-post-a': 2,
        'corner-post-b': 2,
        'joined-post-a': 1,
        'joined-post-b': 1,
        panel: 2,
      },
    ],
    [
      'split levels',
      { ...SPLIT, levels: 2, postFastening: 'through' },
      { 'bottom-plate': 2, 'middle-plate': 2, 'top-plate': 2, 'corner-post': 8, 'joined-post': 4 },
    ],
    [
      'split joined',
      { ...SPLIT, intermediatePostStyle: 'thin', splitPostsJoined: true },
      { plate: 4, 'corner-post': 4, 'joined-post': 2 },
    ],
    // An off-centre split: two different sub-plates, and a plain thin post beside the joined one.
    [
      'split joined + plain thin post',
      { postsAlongWidth: 2, splitWidths: [1], intermediatePostStyle: 'thin', splitPostsJoined: true },
      { 'plate-0': 2, 'plate-1': 2, 'corner-post': 4, 'thin-post': 2, 'joined-post': 2 },
    ],
    // Each bay's posts are their own height.
    [
      'unequal bays',
      { bayHeights: [110, 40], postFastening: 'through', panelSeatsInPosts: true, panelGrooveDepth: 3, grooveFront: true },
      {
        'bottom-plate': 1,
        'middle-plate': 1,
        'top-plate': 1,
        'corner-post-a': 2,
        'corner-post-b': 2,
        'corner-post-c': 2,
        'corner-post-d': 2,
        'panel-a': 1,
        'panel-b': 1,
      },
    ],
    [
      'walls and intermediates',
      { ...WALLS, postsAlongWidth: 1, postsAlongDepth: 1, showPanels: true },
      { plate: 2, 'corner-post': 4, 'thin-post': 4, 'panel-a': 4, 'panel-b': 4 },
    ],
    // Front and back panels are one part turned round, as are the sides, lips and all.
    ['locked walls', { ...WALLS, panelLip: true, showPanels: true }, { plate: 2, 'corner-post': 4, 'panel-a': 2, 'panel-b': 2 }],
    [
      'the calibration frame',
      calibration,
      {
        'bottom-plate-0': 1,
        'bottom-plate-1': 1,
        'top-plate-0': 1,
        'top-plate-1': 1,
        'corner-post-a': 2,
        'corner-post-b': 2,
        'joined-post': 2,
        panel: 1,
      },
    ],
  ];
  // A barrel at one end makes the plates two parts; one at both makes them one again.
  cases.push(
    ['inserts', { postFastening: 'insert' }, { plate: 2, 'corner-post': 4 }],
    ['chicago', { postFastening: 'chicago' }, { 'bottom-plate': 1, 'top-plate': 1, 'corner-post': 4 }],
    ['chicago, extended', { postFastening: 'chicago', barrelExtension: true }, { plate: 2, 'corner-post': 4 }],
  );
  for (const [name, params, expected] of cases) {
    test(name, () => {
      const frame = rigframe(params);
      const parts = printableParts(frame);
      assert.deepEqual(Object.fromEntries(parts.map((p) => [p.name, p.count])), expected);
      // The counts printed agree with the bill of materials, kind by kind.
      const totals = counts(params);
      for (const kind of ['plate', 'post', 'panel'] as const) {
        const printed = parts.filter((p) => p.kind === kind).reduce((sum, p) => sum + p.count, 0);
        assert.equal(printed, totals[kind] ?? 0, `${kind}s printed vs the BOM`);
      }
      // Every part stands on the bed.
      for (const p of parts) assert.ok(Math.abs(getBounds(p.shape).zMin) < 1e-6, `${p.name} stands on z = 0`);
    });
  }

  // The solids decide, not the matching under test: each plate is laid on each listed one, either
  // face up and at every quarter turn, and has to fill it.
  for (const [name, params] of [
    ['stock', {}],
    ['panels on adjacent edges', ADJACENT],
    ['a front panel, split', { ...SPLIT, ...FRONT }],
    // Wide tabs, so few to turn.
    ['dovetail split', { ...SPLIT, splitJoint: 'dovetail', dovetailNeckWidth: 30 }],
  ] as const) {
    test(`every plate is a listed one, turned: ${name}`, () => {
      const frame = rigframe(params);
      const listed = printableParts(frame).filter((p) => p.kind === 'plate').map((p) => ({ ...p, found: 0 }));
      for (const role of ['bottom', 'top'] as const) {
        frame.regions.forEach((_, index) => {
          const plate = frame.plate(role, index);
          const fits = listed.filter((p) => [0, 180].some((over) => [0, 90, 180, 270].some((turn) => fills(turned(plate, over, turn), p.shape))));
          assert.equal(fits.length, 1, `${role} plate ${index} is one of the listed plates`);
          fits[0]!.found++;
        });
      }
      for (const p of listed) assert.equal(p.found, p.count, `${p.name}s in the frame`);
    });
  }

  // The first layer's area, over the plate's own footprint less its bolt recess and edge chamfer.
  for (const [name, params, turned] of [
    ['pockets', {}, ['top']],
    ['ridges', { postRebateStyle: 'ridge' }, ['top']],
    ['ridges over the posts of two levels', { postRebateStyle: 'ridge', postRebate: 'top', levels: 2 }, ['middle', 'top']],
    ['ridges under the posts of two levels', { postRebateStyle: 'ridge', postRebate: 'bottom', levels: 2 }, []],
    ['no rebates', { postRebate: 'none' }, []],
  ] as const) {
    test(`a plate prints with what holds the posts facing up: ${name}`, () => {
      const frame = rigframe({ postFastening: 'through', ...params } as Partial<RigframeParams>);
      for (const part of printableParts(frame).filter((p) => p.kind === 'plate')) {
        const role = part.name.replace('-plate', '') as 'bottom' | 'middle' | 'top';
        const built = frame.plate(role);
        const over = (turned as readonly string[]).includes(role);
        assert.ok(fills(part.shape, turnedOver(built, over)), `${part.name} ${over ? 'turned over' : 'as modelled'}`);
        // Its flat outer face is on the bed: no pocket or ridge there.
        const b = getBounds(part.shape);
        const layer = shared(part.shape, boxBetween(b.xMin - 1, b.yMin - 1, 0, b.xMax + 1, b.yMax + 1, 0.1)) / 0.1;
        const { params: p, dims: d } = frame;
        const inset = p.plateEdgeChamfer;
        const footprint = (p.boxWidth - 2 * inset) * (p.boxDepth - 2 * inset);
        const cuts = 4 * (d.columnPlateHoleD ** 2 + p.plateCornerRadius ** 2);
        assert.ok(layer > footprint - cuts, `${part.name} stands on its whole outer face`);
      }
    });
  }

  test('a locked panel prints on its outer face, its lips up', () => {
    for (const part of printableParts(rigframe({ ...WALLS, panelLip: true })).filter((p) => p.kind === 'panel')) {
      const b = getBounds(part.shape);
      // Its whole outline in plan on the bed, not only its lips.
      const layer = boxBetween(b.xMin - 1, b.yMin - 1, 0, b.xMax + 1, b.yMax + 1, 0.1);
      const area = (b.xMax - b.xMin) * (b.yMax - b.yMin);
      assert.ok(Math.abs(shared(part.shape, layer) - area * 0.1) < 1e-6 * area, `${part.name} lies on its outer face`);
    }
  });
});

describe('congruent parts', () => {
  const isOne = (a: ValidSolid, b: ValidSolid) => congruent(measurePart(a), measurePart(b));

  test('a part is itself wherever it is, on any face and at any quarter turn', () => {
    const plate = rigframe(ADJACENT).plate('bottom');
    // Each face of a cube down in turn.
    for (const [axis, angle] of [[X, 0], [X, 90], [X, 180], [X, 270], [Y, 90], [Y, 270]] as const) {
      for (const turn of [0, 90, 180, 270]) {
        const moved = translate(rotate(rotate(plate, angle, { axis }), turn, { axis: Z }), [31, -17, 5]);
        assert.ok(isOne(plate, moved), `${angle} about ${axis}, then ${turn}`);
      }
    }
  });

  test('a mirror image is another part, unless the part is its own', () => {
    const plain = rigframe().plate('bottom');
    const adjacent = rigframe(ADJACENT).plate('bottom');
    for (const normal of [X, Y, Z]) {
      assert.ok(!isOne(adjacent, mirror(adjacent, { normal })), `grooved on adjacent edges, mirrored across ${normal}`);
      assert.ok(isOne(plain, mirror(plain, { normal })), `plain, mirrored across ${normal}`);
    }
  });
});

describe('the rigframe command', () => {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const run = (...args: string[]) =>
    execFileSync(process.execPath, ['--import', './scripts/ts-hooks.mjs', 'src/cli.ts', ...args], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });

  /** As `run`, whatever it exits with. */
  const command = (...args: string[]) =>
    spawnSync(process.execPath, ['--import', './scripts/ts-hooks.mjs', 'src/cli.ts', ...args], { cwd: root, encoding: 'utf8' });

  test('bom prints the rows', () => {
    const out = run('bom', '--set', 'postFastening="through"', '--set', 'levels=2');
    assert.match(out, /3 +plate/);
    assert.match(out, /4 +rod/);
  });

  test('a list is read with or without its brackets', () => {
    const split = (value: string) => run('params', '--set', 'postsAlongWidth=3', '--set', `splitWidths=${value}`);
    assert.deepEqual(JSON.parse(split('1')).splitWidths, [1]);
    assert.deepEqual(JSON.parse(split('1,3')).splitWidths, [1, 3]);
    assert.deepEqual(JSON.parse(split('[1, 3]')).splitWidths, [1, 3]);
    assert.deepEqual(JSON.parse(split('')).splitWidths, []);
    const bays = JSON.parse(run('params', '--set', 'postFastening=through', '--set', 'bayHeights=80,62.5'));
    assert.deepEqual(bays.bayHeights, [80, 62.5]);
    assert.equal(bays.levels, 2);
  });

  test("a list that isn't one is reported, not thrown", () => {
    assert.throws(() => run('params', '--set', 'splitWidths=middle'), (error: { status: number; stderr: string }) => {
      assert.equal(error.status, 1);
      assert.match(error.stderr, /^rigframe: splitWidths must be a list, in square brackets, not "middle"\n$/);
      return true;
    });
  });

  test('a mistake in the command is reported, not thrown', () => {
    const dir = mkdtempSync(join(tmpdir(), 'rigframe-config-'));
    const file = (name: string, text: string) => {
      writeFileSync(join(dir, name), text);
      return join(dir, name);
    };
    const missing = join(dir, 'missing.json');
    try {
      // [the command, its exit status, what it says]
      const cases: readonly (readonly [readonly string[], number, string])[] = [
        [['bom', '--set', 'boxWdith=300'], 1, 'boxWdith is not a parameter: did you mean boxWidth?'],
        [['bom', '--set', 'boxWidth=300mm'], 1, 'boxWidth must be a finite number, not "300mm"'],
        [['bom', '--set', 'boxWidth'], 2, '--set boxWidth: expected key=value'],
        [['bom', 'levels=2'], 2, 'unexpected levels=2: a parameter is set with --set levels=2'],
        [['bom', 'export'], 2, 'unexpected export: one command at a time'],
        [['bon'], 2, 'bon is not a command: see rigframe --help'],
        [['bom', '--sett', 'levels=2'], 2, "Unknown option '--sett'"],
        [['bom', '--config', missing], 2, `--config ${missing}: ENOENT: no such file or directory`],
        [['bom', '--config', file('bad.json', '{bad')], 2, `--config ${join(dir, 'bad.json')}: Expected property name`],
        [['bom', '--config', file('list.json', '[1]')], 2, `--config ${join(dir, 'list.json')}: expected an object of parameters`],
        [['export', '--format', 'stp', '--out', dir], 2, '--format stp: expected step, stl or step,stl'],
        [['export', '--out', join(file('taken', ''), 'out')], 2, `--out ${join(dir, 'taken', 'out')}: ENOTDIR`],
      ];
      for (const [args, status, says] of cases) {
        const { status: got, stdout, stderr } = command(...args);
        assert.ok(stderr.startsWith(`rigframe: ${says}`), `${args.join(' ')}: ${stderr}`);
        assert.equal(stderr.trimEnd().split('\n').length, 1, `${args.join(' ')}: one line, no stack`);
        assert.equal(got, status, args.join(' '));
        assert.equal(stdout, '');
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('help explains every command and option, and no command at all is a mistake', () => {
    const { status, stdout } = command('--help');
    assert.equal(status, 0);
    for (const word of ['bom', 'export', 'calibrate', 'params', '--config', '--set', '--out', '--format', '--help']) {
      assert.match(stdout, new RegExp(`^  .*${word}\\b.* {2,}\\w`, 'm'), word);
    }
    const none = command();
    assert.equal(none.status, 2);
    assert.equal(none.stderr, stdout);
  });

  test('it runs from any path: with a space in it, or through a link by another name', () => {
    const dir = mkdtempSync(join(tmpdir(), 'rigframe a path '));
    try {
      const at = (path: string) => join(dir, path);
      cpSync(join(root, 'src'), at('src'), { recursive: true });
      cpSync(join(root, 'package.json'), at('package.json'));
      symlinkSync(join(root, 'node_modules'), at('node_modules'), 'dir');
      mkdirSync(at('bin'));
      symlinkSync(at('src/cli.ts'), at('bin/frame'));
      for (const path of ['src/cli.ts', 'bin/frame']) {
        const { status, stdout, stderr } = spawnSync(process.execPath, ['--import', './scripts/ts-hooks.mjs', at(path), 'params'], {
          cwd: root,
          encoding: 'utf8',
        });
        assert.equal(status, 0, stderr);
        assert.equal(JSON.parse(stdout || 'null')?.boxWidth, rigframe().params.boxWidth, `${path} says what it was asked`);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('a design error is reported, not thrown', () => {
    assert.throws(() => run('bom', '--set', 'levels=2'), (error: { status: number; stderr: string }) => {
      assert.equal(error.status, 1);
      assert.match(error.stderr, /multiple levels require postFastening "through"/);
      return true;
    });
  });

  test("a config file sets the frame, as the calibration frame's does, and --set overrides it", () => {
    const config = fileURLToPath(new URL('../models/calibration.json', import.meta.url));
    const set = JSON.parse(run('params', '--config', config, '--set', 'baseTolerance=0.3'));
    assert.deepEqual(set, JSON.parse(JSON.stringify(rigframe({ ...calibration, baseTolerance: 0.3 }).params)));
  });

  test('calibrate writes each ladder, and says what its marks stand for', () => {
    const out = mkdtempSync(join(tmpdir(), 'rigframe-calibrate-'));
    try {
      const said = run('calibrate', '--set', 'dovetailClearance=0.05', '--format', 'stl', '--out', out);
      assert.deepEqual(readdirSync(out).sort(), ['ladder-clearance.stl', 'ladder-pin.stl', 'ladder-snap.stl']);
      assert.match(said, /ladder-clearance: dovetailClearance, loosest first\n +1 dot +0\.2\n/);
      assert.match(said, /3 dots +0\.05 +\(as set\)/);
      assert.match(said, /ladder-snap: dovetailSnap/);
      assert.match(said, /ladder-pin: dovetailPinClearance/);
      assert.match(run('calibrate', '--set', 'dovetailClearance=0.2', '--format', 'stl', '--out', out), /5 squares 0\.5 +left off: dovetailSnap/);
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });

  test('export writes each part as STEP and STL, with a manifest', () => {
    const out = mkdtempSync(join(tmpdir(), 'rigframe-export-'));
    try {
      run('export', '--set', 'postFastening=through', '--out', out);
      assert.deepEqual(readdirSync(out).sort(), [
        'bottom-plate.step',
        'bottom-plate.stl',
        'corner-post.step',
        'corner-post.stl',
        'parts.json',
        'top-plate.step',
        'top-plate.stl',
      ]);
      const manifest = JSON.parse(readFileSync(join(out, 'parts.json'), 'utf8'));
      assert.equal(manifest.params.postFastening, 'through');
      assert.deepEqual(
        manifest.parts.map((p: { name: string; count: number }) => [p.name, p.count]),
        [
          ['bottom-plate', 1],
          ['top-plate', 1],
          ['corner-post', 4],
        ],
      );
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });

  test('export clears out the parts of another frame, and nothing else', () => {
    const dir = mkdtempSync(join(tmpdir(), 'rigframe-again-'));
    const out = join(dir, 'export');
    const files = () => readdirSync(out).sort();
    try {
      const panelled = ['--set', 'panelSeatsInPosts=true', '--set', 'grooveFront=true'];
      assert.doesNotMatch(run('export', ...panelled, '--out', out), /removed/);
      assert.ok(files().includes('panel.step'));
      // The user's own: beside the parts, and one outside the folder that a manifest edited by hand names.
      writeFileSync(join(out, 'handle.stl'), '');
      writeFileSync(join(dir, 'handle.stl'), '');
      const manifest = JSON.parse(readFileSync(join(out, 'parts.json'), 'utf8'));
      manifest.parts.push({ name: '../handle' }, null);
      writeFileSync(join(out, 'parts.json'), JSON.stringify(manifest));

      const said = run('export', '--format', 'stl', '--out', out);
      assert.deepEqual(files(), ['corner-post.stl', 'handle.stl', 'parts.json', 'plate.stl']);
      assert.ok(existsSync(join(dir, 'handle.stl')), 'a file outside the folder is left');
      // The plate has the same name in both, so its old STEP is out of date too.
      assert.match(said, /^removed 7 file\(s\) of the frame exported here before: .*\bpanel\.stl\b/m);
      assert.match(said, /plate\.step/);

      // The same frame in the other format joins the first.
      assert.doesNotMatch(run('export', '--format', 'step', '--out', out), /removed/);
      assert.deepEqual(files(), ['corner-post.step', 'corner-post.stl', 'handle.stl', 'parts.json', 'plate.step', 'plate.stl']);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('the docs', () => {
  const root = new URL('..', import.meta.url);
  const read = (path: string) => readFileSync(new URL(path, root), 'utf8');

  for (const doc of ['README.md', 'docs/library.md']) {
    test(`${doc} installs every command it runs with npx`, () => {
      const text = read(doc);
      const packages = /^npm install (.+)$/m.exec(text)![1]!.split(' ').map((name) => name.replace('github:macropin/', ''));
      const provided = packages.flatMap((name) => {
        const { bin } = JSON.parse(read(name === 'rigframe' ? 'package.json' : `node_modules/${name}/package.json`));
        return Object.keys(bin ?? {});
      });
      const run = [...text.matchAll(/^npx (\S+)/gm)].map((m) => m[1]!);
      assert.ok(run.length > 0);
      for (const name of run) assert.ok(provided.includes(name), `npx ${name}: none of ${packages.join(', ')} provides it`);
    });
  }

  test("the README's code beside each picture is the frame the picture shows", () => {
    // Each card: its picture, then the call that builds it.
    const cards = [...read('README.md').matchAll(/media\/hero-(\w+)\.png\)(?:(?!<\/td>)[^])*?```ts\n(rigframe\([^`]*\))\n```/g)];
    const shown = cards.map(([, name, code]) => [name, new Function('rigframe', `return ${code}`)((params = {}) => params)]);
    assert.deepEqual(Object.fromEntries(shown), frames);
    for (const params of Object.values(frames)) rigframe(params);
  });

  test("the README's sample bill of materials is what its command prints", () => {
    const sample = /```bash\nnpx rigframe (bom .+)\n```\n\n```\n([^`]+)```/.exec(read('README.md'));
    assert.ok(sample, 'the command, then its output');
    const said = execFileSync(process.execPath, ['--import', './scripts/ts-hooks.mjs', 'src/cli.ts', ...sample[1]!.split(' ')], {
      cwd: fileURLToPath(root),
      encoding: 'utf8',
    });
    assert.equal(sample[2], said);
  });
});
