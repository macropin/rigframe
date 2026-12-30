/**
 * The web layer: the configurator's form (web/src/schema.ts) and the state and
 * link it keeps (web/src/state.ts), without a browser or a kernel. Every parameter
 * rigframe() takes has one field, which starts at the library's default, but with
 * the panels shown, and within its range; a link round-trips and a hand-edited one
 * is tidied; only what applies to the frame as it stands is built and linked; and the
 * preview's camera follows a frame that outgrows its view (web/src/framing.ts).
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';

import { DesignError, defaults, isoSizes, rigframe, settle, type RigframeParams } from '../src/index.js';
import { MARGIN, refits, type Ball } from '../web/src/framing.js';
import { fields, groups } from '../web/src/schema.js';
import { buildParams, decode, encode, formatNumber, resolve, withValue, type Changes } from '../web/src/state.js';

describe('the form', () => {
  test('has one field for every parameter rigframe() takes', () => {
    const names = fields.map((f) => f.name);
    assert.equal(new Set(names).size, names.length, 'a parameter has two fields');
    // settle() fills in every optional parameter, so its keys are all of them.
    assert.deepEqual([...names].sort(), Object.keys(settle(defaults)).sort());
  });

  test('groups them as docs/parameters.md does', () => {
    // Each `## ` heading, with the parameters its table lists in the first column.
    const docs = new Map<string, string[]>();
    let heading: string | undefined;
    for (const line of readFileSync(new URL('../docs/parameters.md', import.meta.url), 'utf8').split('\n')) {
      if (line.startsWith('## ')) docs.set((heading = line.slice(3).trim()), []);
      else if (heading && line.startsWith('| `')) {
        docs.get(heading)!.push(...[...(line.split('|')[1] ?? '').matchAll(/`(\w+)`/g)].map((m) => m[1]!));
      }
    }
    assert.deepEqual(
      groups.map((g) => g.title),
      [...docs.keys()],
    );
    for (const group of groups) {
      assert.deepEqual(
        [...(docs.get(group.title) ?? [])].sort(),
        group.fields.map((f) => f.name as string).sort(),
        `docs/parameters.md lists the ${group.title} fields`,
      );
    }
  });

  test("takes the library's default in every field, within its range", () => {
    const settled = settle(defaults);
    for (const field of fields) {
      const value = defaults[field.name];
      const at = `${field.name} (${String(value)})`;
      switch (field.kind) {
        case 'number':
          assert.equal(typeof value, 'number', at);
          assert.ok((value as number) >= field.min && (value as number) <= field.max, `${at} is out of range`);
          if (field.unit === '') assert.ok(Number.isInteger(value), `${at} is a count`);
          break;
        case 'auto': {
          assert.equal(value, undefined, `${at} is optional`);
          const auto = settled[field.name] as number;
          assert.ok(auto >= field.min && auto <= field.max, `${field.name}'s auto value ${auto} is out of range`);
          break;
        }
        case 'toggle':
          assert.equal(typeof value, 'boolean', at);
          break;
        case 'choice':
          assert.ok(
            field.options.some((o) => o.value === value),
            `${at} is not an option`,
          );
          break;
        case 'bays':
        case 'splits':
          assert.deepEqual(value, [], at);
          break;
      }
    }
  });

  test('offers every ISO bolt size, and only values the library takes', () => {
    const bolt = fields.find((f) => f.name === 'boltDiameter');
    assert.ok(bolt?.kind === 'choice');
    assert.deepEqual(
      bolt.options.map((o) => o.value),
      [...isoSizes],
    );
    for (const field of fields) {
      if (field.kind !== 'choice' || field.name === 'boltDiameter') continue;
      for (const option of field.options) {
        assert.doesNotThrow(() => rigframe({ [field.name]: option.value }), `${field.name}: ${String(option.value)}`);
      }
    }
  });
});

describe('the state', () => {
  test('the stock frame changes nothing', () => {
    const { applied } = resolve({});
    assert.deepEqual(applied, {});
    assert.deepEqual(buildParams(applied), {});
    assert.equal(encode(applied), '');
  });

  test('the form shows a clearance in full, and drops a float\'s tail', () => {
    assert.equal(formatNumber(0.0125), '0.0125');
    assert.equal(formatNumber(0.1 + 0.2), '0.3');
    assert.equal(formatNumber(12.345, 1), '12.3');
  });

  test('a link round-trips, every kind of field', () => {
    const changes: Changes = {
      boxWidth: 300,
      bayHeights: [80, 62.5],
      plateChamferTop: false,
      postsAlongWidth: 2,
      postFastening: 'through',
      boltDiameter: 6,
      nutPocketDepth: 4.5,
      splitWidths: [1, 2],
      explodeGap: 60,
    };
    const { applied } = resolve(changes);
    assert.deepEqual(applied, changes);
    const text = encode(applied);
    assert.equal(
      text,
      'boxWidth=300&bayHeights=80,62.5&plateChamferTop=false&postsAlongWidth=2&boltDiameter=6&postFastening=through&nutPocketDepth=4.5&splitWidths=1,2&explodeGap=60',
    );
    assert.deepEqual(decode(`#${text}`), changes);
  });

  test('a link edited by hand is tidied', () => {
    const changes = decode(
      '#boxWidth=5000&nope=1&levels=2.6&boltCounterbore=maybe&postFastening=bolted&boxDepth=165&splitWidths=2,1,2&bayHeights=80,x',
    );
    // Out of range brought in, a count rounded, defaults, unknown names and values left out.
    assert.deepEqual(changes, { boxWidth: 1000, levels: 3, splitWidths: [1, 2] });
  });

  test('only the changes that apply are built and linked', () => {
    // Nut options take through fastening.
    assert.deepEqual(resolve({ nutPocket: false, throughBoltInverted: true }).applied, {});
    assert.deepEqual(resolve({ postFastening: 'through', nutPocket: false }).applied, {
      postFastening: 'through',
      nutPocket: false,
    });
    // Insert and barrel options take their fastenings, and an extended Chicago column has no bolt head.
    const own: Changes = { insertHoleDiameter: 6.4, barrelLength: 15, throughBoltInverted: true, boltWasher: true, counterboreDepth: 5 };
    const built = (postFastening: RigframeParams['postFastening'], more: Changes = {}) =>
      Object.keys(resolve({ ...own, ...more, postFastening }).applied).filter((name) => name !== 'postFastening').sort();
    assert.deepEqual(built('insert'), ['boltWasher', 'counterboreDepth', 'insertHoleDiameter']);
    assert.deepEqual(built('chicago'), ['barrelLength', 'boltWasher', 'counterboreDepth', 'throughBoltInverted']);
    assert.deepEqual(built('chicago', { barrelExtension: true }), ['barrelExtension', 'barrelLength']);
    assert.deepEqual(built('through'), ['boltWasher', 'counterboreDepth', 'throughBoltInverted']);
    // The pilot hole is a blind bolt's; both it and an insert have an engagement.
    assert.deepEqual(built('insert', { postHoleDiameter: 4, boltEngagement: 14 }), ['boltEngagement', 'boltWasher', 'counterboreDepth', 'insertHoleDiameter']);
    assert.deepEqual(built('blind', { postHoleDiameter: 4, boltEngagement: 14 }), ['boltEngagement', 'boltWasher', 'counterboreDepth', 'postHoleDiameter']);
    assert.ok(!built('chicago', { boltEngagement: 14 }).includes('boltEngagement'));
    // Panels take seating in the posts.
    assert.deepEqual(resolve({ grooveFront: true, panelFlush: true }).applied, {});
    // A split only at a post that exists.
    assert.deepEqual(resolve({ postsAlongWidth: 2, splitWidths: [1, 3] }).applied, { postsAlongWidth: 2, splitWidths: [1] });
    // A thin style needs intermediate posts, and its depth the thin style.
    assert.deepEqual(resolve({ intermediatePostStyle: 'thin', postThin: 12 }).applied, {});
    assert.deepEqual(resolve({ intermediatePostStyle: 'thin', postThin: 12, postsAlongWidth: 1 }).applied, {
      intermediatePostStyle: 'thin',
      postThin: 12,
      postsAlongWidth: 1,
    });
    // The counterbore clearance only while the counterbore diameter is looked up.
    assert.deepEqual(resolve({ counterboreClearance: 2, counterboreDiameter: 12 }).applied, { counterboreDiameter: 12 });
  });

  test('an empty thin post depth follows the corner, and is not sent', () => {
    const { applied, context } = resolve({ postsAlongWidth: 1, intermediatePostStyle: 'thin', cornerInnerChamfer: 6 });
    assert.equal(fields.find((f) => f.name === 'postThin')?.kind, 'auto');
    assert.equal(context.settled?.postThin, 17);
    assert.ok(!('postThin' in applied));
  });

  test('bay heights set the levels and the height, which are then not sent', () => {
    const { applied, context } = resolve({ bayHeights: [80, 60], postFastening: 'through', levels: 4, boxHeight: 300 });
    assert.deepEqual(applied, { bayHeights: [80, 60], postFastening: 'through' });
    const t = defaults.plateThickness;
    assert.equal(context.values.levels, 2);
    assert.equal(context.values.boxHeight, 80 + 60 + 3 * t);
    assert.equal(rigframe(buildParams(applied)).params.boxHeight, 80 + 60 + 3 * t);
  });

  test('the gap is linked but not built: the preview spreads the parts itself', () => {
    const { applied } = resolve({ explodeGap: 80, boxWidth: 300 });
    assert.equal(encode(applied), 'boxWidth=300&explodeGap=80');
    assert.deepEqual(buildParams(applied), { boxWidth: 300 });
  });

  test('the preview places the panels the list prints, unless they are hidden', () => {
    const walls: Changes = { panelSeatsInPosts: true, grooveFront: true, grooveLeft: true };
    const shown = resolve(walls);
    assert.equal(shown.context.values.showPanels, true, 'the switch starts on');
    assert.deepEqual(buildParams(shown.applied), { ...walls, showPanels: true });
    // As the link has it, on is the default and off the change.
    assert.equal(encode(shown.applied), 'panelSeatsInPosts=true&grooveFront=true&grooveLeft=true');
    assert.deepEqual(decode(`#${encode(shown.applied)}&showPanels=true`), walls);
    const hidden = resolve(withValue(walls, 'showPanels', false));
    assert.equal(buildParams(hidden.applied).showPanels, false);
    assert.deepEqual(decode(`#${encode(hidden.applied)}`), { ...walls, showPanels: false });
    // With no panel there is nothing to place: neither built nor linked.
    for (const changes of [{}, { grooveFront: true }, { panelSeatsInPosts: true }, { showPanels: false }]) {
      assert.ok(!('showPanels' in buildParams(resolve(changes).applied)), JSON.stringify(changes));
    }
  });

  test('what is built fails the same checks rigframe() makes', () => {
    const params: Partial<RigframeParams> = buildParams(resolve({ levels: 2 }).applied);
    assert.throws(() => rigframe(params), (error: unknown) => error instanceof DesignError && /postFastening/.test(error.message));
  });
});

describe('the preview', () => {
  /** The ball round a frame's outer corners. */
  const round = (params: Partial<RigframeParams>): Ball => {
    const { boxWidth: x, boxDepth: y, boxHeight: z } = rigframe(params).params;
    return { center: { x: x / 2, y: y / 2, z: z / 2 }, radius: Math.hypot(x, y, z) / 2 };
  };
  const zoomed = (ball: Ball, by: number): Ball => ({ ...ball, radius: ball.radius * by });
  const stock = round({});
  /** What is in view once the stock frame is fitted. */
  const view = zoomed(stock, MARGIN);

  test('stays put for a frame still in view', () => {
    assert.ok(!refits(view, stock, stock));
    assert.ok(!refits(view, stock, round({ boxWidth: 242 })), 'grown within the margin');
    assert.ok(!refits(view, stock, round({ boxWidth: 220 })), 'a little smaller');
  });

  test('fits a frame that has outgrown the view', () => {
    for (const params of [{ boxWidth: 260 }, { boxWidth: 320 }, { boxDepth: 200 }, { boxHeight: 200 }]) {
      assert.ok(refits(view, stock, round(params)), JSON.stringify(params));
    }
  });

  test('fits a frame of quite another size, up or down, wherever the camera is', () => {
    for (const by of [0.3, 1, 5]) {
      assert.ok(refits(zoomed(view, by), stock, round({ boxWidth: 600 })), `larger, zoomed by ${by}`);
      assert.ok(refits(zoomed(view, by), stock, round({ boxWidth: 100, boxDepth: 100, boxHeight: 60 })), `smaller, zoomed by ${by}`);
    }
  });

  test('leaves the user where they zoomed to', () => {
    const wider = round({ boxWidth: 320 });
    assert.ok(!refits(zoomed(view, 0.3), stock, wider), 'in, to a detail');
    assert.ok(!refits(zoomed(view, 1.5), stock, wider), 'out, with room for it');
  });
});
