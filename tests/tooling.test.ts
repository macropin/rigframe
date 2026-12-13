/**
 * The tooling layer: the bill of materials counts and the printable-part set follow
 * the configured geometry, and agree with each other. Then the `rigframe` command,
 * end to end.
 */
import './kernel.js';

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { getBounds } from 'brepjs';

import { bom, boxBetween, printableParts, rigframe, type RigframeParams } from '../src/index.js';
import { shared } from './metrics.js';

const SPLIT: Partial<RigframeParams> = { postsAlongWidth: 1, splitWidths: [1] };
const GRID: Partial<RigframeParams> = { postsAlongWidth: 1, postsAlongDepth: 1, splitWidths: [1], splitDepths: [1] };
const WALLS: Partial<RigframeParams> = {
  panelSeatsInPosts: true,
  grooveFront: true,
  grooveBack: true,
  grooveLeft: true,
  grooveRight: true,
};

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
    // A pin along the seam in each plate.
    ['dovetail split', { ...SPLIT, splitJoint: 'dovetail' }, { plate: 4, post: 6, bolt: 16, pin: 2 }],
    ['dovetail split levels', { ...SPLIT, splitJoint: 'dovetail', levels: 2, postFastening: 'through' }, { plate: 6, pin: 3 }],
    // One in from each plate edge, stopping short of the crossing.
    ['dovetail grid', { ...GRID, splitJoint: 'dovetail' }, { plate: 8, post: 12, pin: 8 }],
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
    // 8 mm plate, 5 mm counterbore and a 16 mm bore: 19 mm under the head.
    assert.match(row!.note, /M5 × 16 .*up to 19 mm/);
  });

  test('a pin runs the plate edge to edge', () => {
    const [row] = bom(rigframe({ ...SPLIT, splitJoint: 'dovetail' })).filter((r) => r.part === 'pin');
    assert.match(row!.note, /^1\.75 mm filament or rod, 165 mm long/);
  });

  test('a through rod spans the stack from its head seat', () => {
    const [row] = bom(rigframe({ postFastening: 'through' })).filter((r) => r.part === 'rod');
    assert.match(row!.note, /at least 165 mm/);
  });
});

describe('printable parts', () => {
  const cases: [string, Partial<RigframeParams>, Record<string, number>][] = [
    ['default', {}, { plate: 2, 'corner-post': 4 }],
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
    // So are a dovetailed pair's, and the top and bottom plates stay one part.
    ['dovetail split', { ...SPLIT, splitJoint: 'dovetail' }, { plate: 4, 'corner-post': 4, 'joined-post': 2 }],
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
  ];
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

describe('the rigframe command', () => {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const run = (...args: string[]) =>
    execFileSync(process.execPath, ['--import', './scripts/ts-hooks.mjs', 'src/cli.ts', ...args], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });

  test('bom prints the rows', () => {
    const out = run('bom', '--set', 'postFastening="through"', '--set', 'levels=2');
    assert.match(out, /3 +plate/);
    assert.match(out, /4 +rod/);
  });

  test('a design error is reported, not thrown', () => {
    assert.throws(() => run('bom', '--set', 'levels=2'), (error: { status: number; stderr: string }) => {
      assert.equal(error.status, 1);
      assert.match(error.stderr, /multiple levels require postFastening "through"/);
      return true;
    });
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
});
