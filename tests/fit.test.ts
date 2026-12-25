/**
 * The fit layer: mating features mate. Each case builds the real production
 * geometry and checks an intersection or difference against what it should be —
 * empty, or an exact volume worked out from the parameters.
 */
import './kernel.js';

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { cut, cylinder, drawCircle, drawRectangle, getBounds, isValid, mirror, rotate, translate, unwrap, type Shape3D } from 'brepjs';

import { calibration } from '../models/calibration.brep.js';
import {
  boxBetween,
  chamferedSlab,
  chamferedSlabVolume,
  cornerPostProfile,
  defaults,
  DesignError,
  fuseSolids,
  hexagonOutline,
  isoNut,
  isoScrew,
  ladderParts,
  ladders,
  Outline,
  plate,
  platePocket,
  postPocket,
  prism,
  rigframe,
  roundHole,
  supportStep,
  type BoreSpec,
  type Rigframe,
  type RigframeParams,
} from '../src/index.js';
import { outside, shared, size, vol } from './metrics.js';

const EMPTY = 1e-6;
const near = (a: number, b: number, tol = 1e-6) =>
  assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${a} ≈ ${b}`);
const nearAll = (a: readonly number[], b: readonly number[], tol = 1e-6) => a.forEach((v, i) => near(v, b[i]!, tol));
const empty = (v: number, what: string) => assert.ok(v < EMPTY, `${what}: ${v} mm³, expected none`);

const circle = (d: number) => (Math.PI * d * d) / 4;
const hexArea = (af: number) => (Math.sqrt(3) / 2) * af * af;
/** A cut's overshoot past the face it breaks out of. */
const EPS = 0.01;

/** The stock plate's footprint in plan: 240 x 165 with R12 corners. */
const plateOutline = () => drawRectangle(240, 165, 12).translate(120, 82.5);

const rod = (x: number, y: number, d: number, z0: number, h: number): Shape3D => cylinder(d / 2, h, { at: [x, y, z0] });

/** `base` less each tool in turn. */
function cutWith(base: Shape3D, tools: readonly Shape3D[]): Shape3D {
  let shape = base;
  for (const tool of tools) shape = unwrap(cut(shape, tool, { unsafe: true }));
  return shape;
}

const mirrorZ = (shape: Shape3D) => mirror(shape, { normal: [0, 0, 1], at: [0, 0, 0] });

// ---------------------------------------------------------------------------
// Wall panels
// ---------------------------------------------------------------------------

describe('wall panels', () => {
  // A front wall panel between the corner posts.
  const panelParams: Partial<RigframeParams> = {
    postSize: 22,
    panelSeatsInPosts: true,
    grooveFront: true,
    panelGrooveWidth: 3,
    panelGrooveDepth: 4,
    panelGrooveClearance: 0.2,
    panelCover: 2,
    showPanels: true,
  };
  const clr = 0.2;
  // Corner posts at x = 11 and 229: the tongue runs 229 - 11 + 4 - (11 + 11 - 4) = 204.
  const run = 204 - 2 * clr;
  const thick = 3 - 2 * clr;
  const height = 170 - 2 * 8 + 2 * 4 - 2 * clr;

  test('a panel is sized from its groove and the clearance', () => {
    const frame = rigframe(panelParams);
    const [bay] = frame.bayPanels();
    const panel = frame.panelPart(bay!);
    nearAll(size(panel), [run, thick, height]);
    near(vol(panel), run * thick * height);
  });

  test('a panel seats with clearance and does not bottom out', () => {
    const frame = rigframe(panelParams);
    const [panel] = frame.placePanels(0);
    for (const part of [...frame.placePlates(0), ...frame.placePosts(frame.tierZ(0))]) {
      empty(shared(panel!.shape, part.shape), `panel ∩ ${part.name}`);
    }
    // It reaches into each plate's groove the groove depth less the clearance.
    const b = getBounds(panel!.shape);
    near(b.zMin, 8 - 4 + clr);
    near(b.zMax, 170 - 8 + 4 - clr);
  });

  test('a flush panel: its body sized from the cover and groove, between the plates, outer face flush', () => {
    const frame = rigframe({ ...panelParams, panelFlush: true });
    const [bay] = frame.bayPanels();
    const body = bay!.body!;
    // Post inner face to inner face, 22 to 218, less the clearance at each end.
    nearAll(body.size, [196 - 2 * clr, 2 + 3 - clr, 170 - 2 * 8 - 2 * clr]);
    const [panel] = frame.placePanels(0);
    for (const part of [...frame.placePlates(0), ...frame.placePosts(frame.tierZ(0))]) {
      empty(shared(panel!.shape, part.shape), `flush panel ∩ ${part.name}`);
    }
    near(getBounds(panel!.shape).yMin, 0);
  });

  describe('locked panels (panelLip)', () => {
    const lipParams: Partial<RigframeParams> = { ...panelParams, panelLip: true };
    // The recess: half the groove depth along it from its floor, and off it toward the inside.
    const L = 2;
    const lipH = 170 - 2 * 8 - 2 * clr;
    /** The corner post at the origin, where it stands. */
    const cornerPost = (frame: ReturnType<typeof rigframe>) =>
      frame.placePosts(frame.tierZ(0)).find((post) => getBounds(post.shape).xMax < 30 && getBounds(post.shape).yMax < 30)!;

    test('a lip down each end, its recess less the clearance', () => {
      const [bay] = rigframe(lipParams).bayPanels();
      const panel = rigframe(lipParams).panelPart(bay!);
      nearAll(size(panel), [run, thick + L, height]);
      near(vol(panel), run * thick * height + 2 * (L - 2 * clr) * L * lipH);
    });

    test('seats with clearance, each lip in its recess, clear of the posts and plates', () => {
      const frame = rigframe(lipParams);
      const [panel] = frame.placePanels(0);
      for (const part of [...frame.placePlates(0), ...frame.placePosts(frame.tierZ(0))]) {
        empty(shared(panel!.shape, part.shape), `locked panel ∩ ${part.name}`);
      }
    });

    test('every post groove is L-shaped: the recess at its floor, the shoulder in front of it', () => {
      const post = cornerPost(rigframe(lipParams)).shape;
      // The groove [18, 2, 22, 5] in the post at [0, 22]: its recess [18, 5, 20, 7] and the
      // shoulder [20, 5, 22, 7] between the recess and the post's face.
      empty(shared(post, boxBetween(18, 5, 20, 20, 7, 150)), 'the post in its lip recess');
      near(shared(post, boxBetween(20, 5, 20, 22, 7, 150)), 2 * 2 * 130);
    });

    test('the shoulder catches the lip: pulled along its length, the panel meets it; a plain one slides free', () => {
      for (const lip of [true, false]) {
        const frame = rigframe({ ...panelParams, panelLip: lip });
        const [panel] = frame.placePanels(0);
        const post = cornerPost(frame).shape;
        const pulled = (dx: number) => shared(translate(panel!.shape, [dx, 0, 0]), post);
        // Inside the lip's clearance, then past it but well short of leaving the groove.
        empty(pulled(clr / 2), 'the panel pulled inside its clearance');
        if (lip) assert.ok(pulled(1) > EMPTY, 'the lip pulled past the shoulder');
        else empty(pulled(1), 'a plain panel pulled along its groove');
      }
    });
  });

  test('unequal bays: the panels of each bay seat in that bay', () => {
    const frame = rigframe({ ...panelParams, postFastening: 'through', bayHeights: [110, 40], panelGrooveDepth: 3 });
    const panels = frame.placePanels(0);
    assert.equal(panels.length, 2, 'one front panel per bay');
    const others = [...frame.placePlates(0), ...frame.placePosts(frame.tierZ(0), 110, 0), ...frame.placePosts(frame.tierZ(1), 40, 1)];
    for (const panel of panels) {
      for (const part of others) empty(shared(panel.shape, part.shape), `${panel.name} ∩ ${part.name}`);
    }
    const [low, high] = panels.map((panel) => getBounds(panel.shape));
    near(low!.zMax - low!.zMin, 110 + 2 * 3 - 2 * clr);
    near(high!.zMax - high!.zMin, 40 + 2 * 3 - 2 * clr);
    near(high!.zMin, 8 + 110 + 8 - 3 + clr);
  });

  test('wall grooves are cut through every post they meet', () => {
    const frame = rigframe({ ...panelParams, postsAlongWidth: 1, intermediatePostStyle: 'block', postRebate: 'none' });
    const placements = frame.placements;
    const panels = frame.placePanels(0);
    assert.equal(panels.length, 2, 'the intermediate divides the front wall');
    // The intermediate post loses a groove each side of the front face.
    const mid = placements.findIndex((p) => p.kind === 'edge' && p.y < 82.5);
    const grooved = frame.placedPost(placements[mid]!);
    const s = 22;
    const pilot = circle(frame.params.postHoleDiameter) * 2 * frame.params.boltEngagement;
    near(vol(grooved), s * s * frame.dims.postHeight - pilot - 2 * 4 * 3 * frame.dims.postHeight);
  });

  describe('in thin posts', () => {
    const thinParams: Partial<RigframeParams> = {
      ...panelParams,
      postsAlongWidth: 1,
      postsAlongDepth: 1,
      intermediatePostStyle: 'thin',
      grooveBack: true,
      grooveLeft: true,
      grooveRight: true,
    };

    for (const lip of [false, true]) {
      test(`every panel seats clear of the thin posts and the plates${lip ? ', locked' : ''}`, () => {
        const frame = rigframe({ ...thinParams, panelLip: lip });
        const others = [...frame.placePlates(0), ...frame.placePosts(frame.tierZ(0))];
        for (const panel of frame.placePanels(0)) {
          for (const part of others) empty(shared(panel.shape, part.shape), `${panel.name} ∩ ${part.name}`);
        }
      });
    }

    test('a thin post stands flush with the edge, its column in its middle, a groove cut each side', () => {
      const frame = rigframe({ ...thinParams, postRebate: 'none' });
      const pl = frame.placements.find((p) => p.kind === 'edge' && p.y < 82.5)!;
      const t = frame.params.postThin;
      const h = frame.dims.postHeight;
      near(pl.y, t / 2);
      const grooved = frame.placedPost(pl);
      const b = getBounds(grooved);
      nearAll([b.yMin, b.yMax], [0, t]);
      const pilot = circle(frame.params.postHoleDiameter) * 2 * frame.params.boltEngagement;
      near(vol(grooved), 22 * t * h - pilot - 2 * 4 * 3 * h);
    });
  });
});

// ---------------------------------------------------------------------------
// Corner posts
// ---------------------------------------------------------------------------

describe('corner posts', () => {
  const s = 22;
  const c = 8;
  const r = 12;
  const h = 154;

  test('the rounded profile: the square less the round and the chamfer', () => {
    const post = prism(cornerPostProfile(s, c, r).drawing(), 0, h);
    nearAll(size(post), [s, s, h]);
    near(vol(post), (s * s - r * r * (1 - Math.PI / 4) - (c * c) / 2) * h);
  });

  test('every corner post follows its plate corner', () => {
    const frame = rigframe({ postSize: s, cornerInnerChamfer: c });
    const footprint = prism(plateOutline(), 0, 170);
    for (const post of frame.placePosts(frame.tierZ(0))) {
      empty(outside(post.shape, footprint), `${post.name} outside the plate footprint`);
    }
  });

  for (const outset of [0, 3]) {
    test(`the corner column: a rod clears the post, outset ${outset}`, () => {
      const frame = rigframe({ postSize: s, cornerInnerChamfer: c, postFastening: 'through', cornerPostOutset: outset });
      const [x, y] = frame.fastenerCenters[0]!;
      const post = frame.placedPost(frame.placements[0]!);
      empty(shared(post, rod(x, y, 5, -1, h + 2)), 'post ∩ rod');
    });
  }

  test('an outset corner column keeps its counterbore inside the rounded plate corner', () => {
    const frame = rigframe({ postSize: s, cornerInnerChamfer: c, cornerPostOutset: 3 });
    const [x, y] = frame.fastenerCenters[0]!;
    const cbore = translate(roundHole(frame.params.counterboreDiameter, 0, 8), [x, y, 0]);
    empty(outside(cbore, prism(plateOutline(), 0, 8)), 'counterbore outside the plate');
  });

});

// ---------------------------------------------------------------------------
// Thin posts
// ---------------------------------------------------------------------------

describe('thin posts', () => {
  // A corner post's chamfer face is postSize - cornerInnerChamfer/2 in from each edge at its
  // middle. Left unset, postThin takes that depth, so a thin post reaches in as far as the
  // corners and no further.
  const room = (params: Partial<RigframeParams>) => {
    const frame = rigframe({ postsAlongWidth: 1, postsAlongDepth: 1, ...params });
    const z0 = frame.tierZ(0);
    const payload = (i: number) => boxBetween(i, i, z0, 240 - i, 165 - i, z0 + frame.dims.postHeight);
    const posts = frame.placePosts(z0).map((post, i) => ({ ...post, at: frame.placements[i]!.kind }));
    return { frame, payload, posts };
  };

  test('left unset, postThin follows the corner: a payload that far in touches the corner and thin posts at once', () => {
    for (const corner of [{}, { cornerInnerChamfer: 6 }, { postSize: 24, cornerInnerChamfer: 8 }]) {
      const label = JSON.stringify(corner);
      const { frame, payload, posts } = room({ intermediatePostStyle: 'thin', ...corner });
      const { postSize: s, cornerInnerChamfer: c, postThin: t } = frame.params;
      assert.equal(t, s - c / 2, `${label}: postThin`);
      for (const post of posts) empty(shared(post.shape, payload(t)), `${label}: ${post.name} ∩ payload`);
      for (const at of ['corner', 'edge'] as const) {
        const meets = posts.some((post) => post.at === at && shared(post.shape, payload(t - 0.5)) > EMPTY);
        assert.ok(meets, `${label}: a payload any bigger meets a ${at} post`);
      }
    }
  });

  test('thin is the default style', () => {
    const { frame } = room({});
    assert.equal(frame.params.intermediatePostStyle, 'thin');
    assert.ok(frame.flags.thinIntermediates);
  });

  test('a postThin given is kept', () => {
    assert.equal(room({ intermediatePostStyle: 'thin', postThin: 17 }).frame.params.postThin, 17);
  });

  test('block intermediates reach postSize in, past the corners', () => {
    const { payload, posts } = room({ intermediatePostStyle: 'block' });
    for (const post of posts) empty(shared(post.shape, payload(20)), `${post.name} ∩ payload`);
    const meets = (at: string) => posts.some((post) => post.at === at && shared(post.shape, payload(19.5)) > EMPTY);
    assert.ok(meets('edge'), 'a payload any bigger meets a block post');
    assert.ok(!meets('corner'), 'but not a corner post');
  });

  test("a thin column's widest plate cut stays inside the plate edge and clear of its chamfer", () => {
    for (const postFastening of ['blind', 'through', 'joiner'] as const) {
      const frame = rigframe({ postsAlongWidth: 1, intermediatePostStyle: 'thin', postFastening });
      const pl = frame.placements.find((p) => p.kind === 'edge' && p.y < 82.5)!;
      const cut = translate(roundHole(frame.dims.columnPlateHoleD, 0, 8), [pl.x, pl.y, 0]);
      empty(outside(cut, prism(plateOutline(), 0, 8)), `${postFastening}: cut outside the plate`);
      const band = boxBetween(0, 0, 0, 240, frame.params.plateEdgeChamfer, 8);
      empty(shared(cut, band), `${postFastening}: cut ∩ the edge chamfer`);
    }
  });
});

// ---------------------------------------------------------------------------
// Through and joiner fasteners
// ---------------------------------------------------------------------------

describe('pass-through and joiner fasteners', () => {
  const h = 154;
  const s = 22;
  const centre = (shape: Shape3D) => translate(shape, [s / 2, s / 2, 0]);
  const block = boxBetween(0, 0, 0, s, s, h);
  const throughBore: BoreSpec = { diameter: 5 + 2 * 0.4, depth: 16, through: true, hex: false };
  const joinerBore: BoreSpec = { diameter: 8 + 2 * 0.2, depth: 16, through: true, hex: true };
  const cutPost = (bore: BoreSpec) => {
    const tools = postPocket(h, bore).map(centre);
    return { post: cutWith(block, tools), void: fuseSolids(tools) };
  };
  const joiner = (af: number) => centre(prism(hexagonOutline(af).drawing(), 0, h));

  test('a rod passes through, clearing all post material', () => {
    const { post, void: hole } = cutPost(throughBore);
    const theRod = centre(roundHole(5, 0, h));
    empty(shared(post, theRod), 'post ∩ rod');
    empty(outside(theRod, hole), 'rod outside the through hole');
  });

  for (const [label, af] of [
    ['M5', 8],
    ['M6', 10],
  ] as const) {
    test(`the joiner hex cut admits the joiner, and a cap bolt reaches it, ${label}`, () => {
      const bolt = label === 'M5' ? 5 : 6;
      const { post, void: hex } = cutPost({ ...joinerBore, diameter: af + 2 * 0.2 });
      empty(shared(post, joiner(af)), 'post ∩ joiner');
      empty(outside(joiner(af), hex), 'joiner outside the hex cut');
      empty(shared(post, centre(roundHole(bolt, 0, h))), 'post ∩ cap bolt');
    });
  }

  const pocketCases = [
    { label: 'M5', bolt: 5, nutAf: 8, nutT: 4.7, cboreD: 9.5, cboreDepth: 5, headD: 8.5, headH: 5 },
    { label: 'M6', bolt: 6, nutAf: 10, nutT: 5.2, cboreD: 11, cboreDepth: 6, headD: 10, headH: 6 },
  ];
  const t = 8;
  for (const k of pocketCases) {
    const holeD = k.bolt + 0.3;
    test(`the nut pocket is the nut plus the bolt clearance across the flats, and admits it, ${k.label}`, () => {
      const af = k.nutAf + 0.3;
      const pocket = fuseSolids(
        platePocket({ thickness: t, holeD, recess: { kind: 'nut', acrossFlats: af, depth: k.nutT }, face: 'top' }),
      );
      nearAll(size(pocket), [(2 * af) / Math.sqrt(3), af, t + 2 * EPS]);
      near(vol(pocket), hexArea(af) * (k.nutT + EPS) + circle(holeD) * (t + EPS - k.nutT));
      const nut = translate(prism(hexagonOutline(k.nutAf).drawing(), 0, k.nutT), [0, 0, t - k.nutT]);
      empty(outside(nut, pocket), 'nut outside its pocket');
    });

    test(`the head counterbore is the head plus its clearance, and buries it, ${k.label}`, () => {
      const pocket = fuseSolids(
        platePocket({ thickness: t, holeD, recess: { kind: 'counterbore', diameter: k.cboreD, depth: k.cboreDepth } }),
      );
      nearAll(size(pocket), [k.cboreD, k.cboreD, t + 2 * EPS]);
      near(vol(pocket), circle(k.cboreD) * (k.cboreDepth + EPS) + circle(holeD) * (t + EPS - k.cboreDepth));
      const head = roundHole(k.headD, 0, k.headH);
      empty(outside(head, pocket), 'head outside its counterbore');
    });
  }

  test('the ISO lookups: M5 and M6 give the docs/features.md table', () => {
    for (const [bolt, pilot, cboreD, cboreDepth, washerD, washerT, nutAf, nutDepth] of [
      [5, 4.2, 9.5, 5, 10, 1, 8, 4.7],
      [6, 5, 11, 6, 12, 1.6, 10, 5.2],
    ] as const) {
      const p = rigframe({ boltDiameter: bolt, bridgeLayers: 0 }).params;
      nearAll(
        [p.postHoleDiameter, p.counterboreDiameter, p.counterboreDepth, p.washerDiameter, p.washerThickness, p.nutAcrossFlats, p.nutPocketDepth, p.joinerAcrossFlats],
        [pilot, cboreD, cboreDepth, washerD, washerT, nutAf, nutDepth, nutAf],
      );
    }
  });

  test('a looked-up recess is deepened by its washer and its bridging steps; a given one is as given', () => {
    const steps = defaults.bridgeLayers * defaults.bridgeLayerHeight;
    const depths = (params: Partial<RigframeParams>) => {
      const p = rigframe({ plateThickness: 10, ...params }).params;
      return [p.counterboreDepth, p.nutPocketDepth];
    };
    nearAll(depths({}), [5 + steps, 4.7]);
    nearAll(depths({ boltWasher: true }), [5 + 1 + steps, 4.7]);
    nearAll(depths({ boltWasher: true, washerThickness: 2 }), [5 + 2 + steps, 4.7]);
    nearAll(depths({ postFastening: 'through', throughBoltInverted: true, postRebate: 'none' }), [5, 4.7 + steps]);
    // The top plate printed turned over, its recess faces the bed too.
    nearAll(depths({ postFastening: 'through', throughBoltInverted: true }), [5 + steps, 4.7 + steps]);
    nearAll(depths({ postFastening: 'through' }), [5 + steps, 4.7 + steps]);
    nearAll(depths({ boltWasher: true, counterboreDepth: 4 }), [4, 4.7]);
    near(rigframe({ boltWasher: true, plateThickness: 10 }).params.counterboreDiameter, 11);
  });
});

// ---------------------------------------------------------------------------
// Gradual bridging
// ---------------------------------------------------------------------------

describe('bridging', () => {
  // A 30 x 30 coupon of 8 mm plate, one M5 column counterbored on its underside,
  // two support layers.
  const t = 8;
  const holeD = 5.3;
  const cboreD = 9.5;
  const depth = 4.5;
  const layerH = 0.3;
  const coupon = (layers: number, face: 'bottom' | 'top' = 'bottom') => {
    const slab = boxBetween(-15, -15, 0, 15, 15, t);
    const tools = platePocket({
      thickness: t,
      holeD,
      recess: { kind: 'counterbore', diameter: cboreD, depth },
      face,
      bridgeLayers: layers,
      bridgeLayerHeight: layerH,
    });
    return { slab: cutWith(slab, tools), tools };
  };

  /** The plan area of support step i: the slot clipped by the recess, then regular polygons on the hole. */
  function stepArea(i: number, layers: number) {
    const r = cboreD / 2;
    const w = holeD / 2 + (layers - i) * EPS;
    if (i === 0) return 2 * (w * Math.sqrt(r * r - w * w) + r * r * Math.asin(w / r));
    const n = 2 ** (i + 1);
    return n * w * w * Math.tan(Math.PI / n);
  }

  test('a bridged counterbore: a slot layer, then a square layer, then the hole', () => {
    const layers = 2;
    const { slab } = coupon(layers);
    const seat = depth - layers * layerH;
    let removed = (circle(cboreD) - circle(holeD)) * seat;
    for (let i = 0; i < layers; i++) removed += (stepArea(i, layers) - circle(holeD)) * layerH;
    nearAll(size(slab), [30, 30, t]);
    near(vol(slab), 30 * 30 * t - circle(holeD) * t - removed);
  });

  test('the bolt still passes the support', () => {
    empty(shared(coupon(2).slab, roundHole(5, -1, t + 2)), 'coupon ∩ bolt');
  });

  for (const layers of [2, 4]) {
    test(`${layers} steps shrink onto the hole: each holds the next, and the last holds the hole`, () => {
      const recess = drawCircle(cboreD / 2);
      const steps = Array.from({ length: layers }, (_, i) =>
        prism(supportStep(i, layers, cboreD, holeD).intersect(recess), 0, 1),
      );
      for (let i = 0; i + 1 < layers; i++) empty(outside(steps[i + 1]!, steps[i]!), `step ${i + 1} outside step ${i}`);
      empty(outside(roundHole(holeD, 0, 1), steps[layers - 1]!), 'hole outside the last step');
    });
  }

  test('a bridged recess on the top face is the bottom one turned over', () => {
    const down = fuseSolids(coupon(2, 'bottom').tools);
    const up = fuseSolids(coupon(2, 'top').tools);
    const turned = translate(mirrorZ(down), [0, 0, t]);
    empty(outside(up, turned), 'up-facing recess beyond the turned one');
    empty(outside(turned, up), 'turned recess beyond the up-facing one');
  });

  // The first step's slot, just past the seat: open along X out to the recess's wall, and
  // closed along Y but for the hole.
  const isBridged = (frame: Rigframe, role: 'bottom' | 'top', seat: number) => {
    const [x, y] = frame.fastenerCenters[0]!;
    const z = role === 'bottom' ? seat + 0.1 : t - seat - 0.2;
    const at = (dx: number, dy: number) =>
      shared(frame.plate(role), boxBetween(x + dx - 0.1, y + dy - 0.1, z, x + dx + 0.1, y + dy + 0.1, z + 0.1)) < EMPTY;
    assert.ok(!at(0, 3.5), `the ${role} plate is solid past the seat`);
    return at(3.5, 0);
  };

  test('a pass-through frame bridges only the plate whose recess faces the bed', () => {
    const upright = rigframe({ postFastening: 'through', postRebate: 'none' });
    assert.ok(isBridged(upright, 'bottom', upright.dims.headSeatDepth), 'the head below is bridged');
    assert.ok(!isBridged(upright, 'top', upright.dims.nutSeatDepth), 'the nut above is not');
    const inverted = rigframe({ postFastening: 'through', throughBoltInverted: true, postRebate: 'none' });
    assert.ok(isBridged(inverted, 'bottom', inverted.dims.nutSeatDepth), 'the nut below is bridged');
    assert.ok(!isBridged(inverted, 'top', inverted.dims.headSeatDepth), 'the head above is not');
  });

  for (const postRebateStyle of ['pocket', 'ridge'] as const) {
    test(`a pass-through top plate that holds the posts prints turned over, so it is bridged too: ${postRebateStyle}`, () => {
      const upright = rigframe({ postFastening: 'through', postRebateStyle });
      assert.ok(isBridged(upright, 'bottom', upright.dims.headSeatDepth), 'the head below');
      assert.ok(isBridged(upright, 'top', upright.dims.nutSeatDepth), 'the nut above');
      const inverted = rigframe({ postFastening: 'through', throughBoltInverted: true, postRebateStyle });
      assert.ok(isBridged(inverted, 'bottom', inverted.dims.nutSeatDepth), 'the nut below');
      assert.ok(isBridged(inverted, 'top', inverted.dims.headSeatDepth), 'the head above');
    });
  }

  for (const postFastening of ['blind', 'joiner'] as const) {
    test(`a ${postFastening} frame bridges both plates: the top one is the bottom one turned over`, () => {
      const frame = rigframe({ postFastening });
      assert.ok(isBridged(frame, 'bottom', frame.dims.headSeatDepth));
      const turned = translate(mirrorZ(frame.plate('bottom')), [0, 0, t]);
      empty(outside(frame.plate('top'), turned), 'the top plate beyond the bottom one turned over');
      empty(outside(turned, frame.plate('top')), 'the bottom plate turned over beyond the top one');
    });
  }
});

// ---------------------------------------------------------------------------
// Head and nut seats
// ---------------------------------------------------------------------------

describe('head and nut seats', () => {
  const tip = 0.02;
  /** The bolt head at a plate's first column and any washer under it, or the nut, the outer face flush with the plate's, sunk by `sink`. */
  const seated = (frame: Rigframe, role: 'bottom' | 'top', what: 'head' | 'nut', sink: number) => {
    const { params: p } = frame;
    const [x, y] = frame.fastenerCenters[0]!;
    const { headDiameter, headHeight } = isoScrew(p.boltDiameter);
    const solids =
      what === 'nut'
        ? [translate(prism(hexagonOutline(p.nutAcrossFlats).drawing(), 0, isoNut(p.boltDiameter).thickness), [x, y, 0])]
        : [
            rod(x, y, headDiameter, 0, headHeight),
            ...(p.boltWasher ? [rod(x, y, p.washerDiameter, headHeight, p.washerThickness)] : []),
          ];
    return fuseSolids(
      solids.map((s) =>
        role === 'bottom' ? translate(s, [0, 0, sink]) : translate(mirrorZ(s), [0, 0, p.plateThickness - sink]),
      ),
    );
  };
  const cases: [string, Partial<RigframeParams>, 'head' | 'nut', 'head' | 'nut'][] = [
    ['blind', {}, 'head', 'head'],
    ['blind, unbridged', { bridgeLayers: 0 }, 'head', 'head'],
    ['blind, four steps', { bridgeLayers: 4, plateThickness: 10 }, 'head', 'head'],
    ['through', { postFastening: 'through' }, 'head', 'nut'],
    ['through, inverted', { postFastening: 'through', throughBoltInverted: true }, 'nut', 'head'],
    ['joiner, M6', { postFastening: 'joiner', boltDiameter: 6, postRebateStyle: 'ridge' }, 'head', 'head'],
    ['blind, washers', { boltWasher: true, postRebateStyle: 'ridge' }, 'head', 'head'],
    ['blind, M6 washers', { boltWasher: true, boltDiameter: 6, plateThickness: 10 }, 'head', 'head'],
    ['through, washers', { boltWasher: true, postRebateStyle: 'ridge', postFastening: 'through' }, 'head', 'nut'],
    ['through, inverted, washers', { boltWasher: true, postRebateStyle: 'ridge', postFastening: 'through', throughBoltInverted: true }, 'nut', 'head'],
  ];
  for (const [name, params, bottom, top] of cases) {
    test(`flush with the plate and resting on its seat: ${name}`, () => {
      const frame = rigframe(params);
      for (const [role, what] of [['bottom', bottom], ['top', top]] as const) {
        const part = frame.plate(role);
        empty(shared(part, seated(frame, role, what, -tip)), `the ${role} plate ∩ its ${what}, flush`);
        assert.ok(shared(part, seated(frame, role, what, tip)) > EMPTY, `the ${role} plate's ${what} rests on its seat`);
      }
    });
  }

  /** What the plate lacks of a wall `wall` thick round its first column's nut pocket, over the depths the pocket and a panel groove share. */
  const openWall = (part: Shape3D, [x, y]: readonly [number, number], role: 'bottom' | 'top', frame: Rigframe, wall: number) => {
    const { params: p, dims: d } = frame;
    // From the outer face: past the groove's floor, down to the nut's seat.
    const [from, to] = [p.plateThickness - p.panelGrooveDepth, d.nutSeatDepth];
    const hex = (af: number, a: number, b: number) =>
      translate(prism(hexagonOutline(af).drawing(), role === 'bottom' ? a : p.plateThickness - b, b - a), [x, y, 0]);
    const ring = cutWith(hex(d.nutPocketAf + 2 * wall, from, to), [hex(d.nutPocketAf + 0.01, from - 1, to + 1)]);
    return vol(ring) - shared(part, ring);
  };

  const panelled: Partial<RigframeParams> = {
    panelSeatsInPosts: true, grooveFront: true, grooveBack: true, grooveLeft: true, grooveRight: true,
    postsAlongWidth: 1, postsAlongDepth: 1, postFastening: 'through',
  };
  for (const [name, params, role] of [
    ['thin posts', {}, 'top'],
    ['thin posts, inverted', { throughBoltInverted: true }, 'bottom'],
    ['block posts', { intermediatePostStyle: 'block' }, 'top'],
    ['locked panels', { panelLip: true }, 'top'],
  ] as const) {
    test(`the nut pockets stand clear of the panel grooves in a pass-through plate: ${name}`, () => {
      const frame = rigframe({ ...panelled, ...params });
      const { params: p, dims: d } = frame;
      assert.ok(d.nutSeatDepth + p.panelGrooveDepth > p.plateThickness, 'each goes past the other in depth');
      const part = frame.plate(role);
      for (const at of frame.fastenerCenters) empty(openWall(part, at, role, frame, 1.5), `the wall round the pocket at ${at}`);
    });
  }

  test('a groove the checks refuse does break into the nut pocket', () => {
    const params: Partial<RigframeParams> = {
      ...panelled, postsAlongWidth: 0, postsAlongDepth: 0, panelCover: 3, panelGrooveWidth: 5, panelGrooveDepth: 7,
    };
    assert.throws(() => rigframe(params), /nut pocket and panel groove would overlap/);
    // The same grooves in a blind frame's plate, given the pocket.
    const { nutPocketAf } = rigframe({ postFastening: 'through' }).dims;
    const frame = rigframe({ ...params, postFastening: 'blind' });
    const recess = { kind: 'nut', acrossFlats: nutPocketAf, depth: frame.params.nutPocketDepth } as const;
    const part = plate({ ...frame.plateSpec('top'), recess, bridgeLayers: 0 });
    assert.ok(openWall(part, frame.fastenerCenters[0]!, 'top', frame, 0.02) > EMPTY, 'the pocket opens into the groove');
  });

  test('a washer bears on more of the plate than the head does', () => {
    /** The seat's area under what bears on it: what sinking it further in would cut. */
    const bearing = (params: Partial<RigframeParams>) => {
      const frame = rigframe({ postRebate: 'none', ...params });
      return shared(frame.plate('bottom'), seated(frame, 'bottom', 'head', tip)) / tip;
    };
    assert.ok(bearing({ boltWasher: true }) > 1.6 * bearing({}));
  });
});

// ---------------------------------------------------------------------------
// Plate edge chamfer
// ---------------------------------------------------------------------------

describe('plate edge chamfer', () => {
  // A probe the chamfer's own size in the edge, on the straight front run, whose
  // inner corner lies on the 45° facet — empty when that face is chamfered, the
  // whole probe when the edge is square.
  const ch = 1.5;
  const half = ch / 2;
  const run = 240 - 4 * 12;
  const probe = (z: number) => boxBetween((240 - run) / 2, 0, z, (240 + run) / 2, half, z + half);
  const full = run * half * half;

  for (const [top, bottom] of [
    [true, true],
    [false, true],
    [true, false],
    [false, false],
  ] as const) {
    test(`top ${top ? 'chamfered' : 'square'}, bottom ${bottom ? 'chamfered' : 'square'}`, () => {
      const slab = chamferedSlab({
        width: 240,
        depth: 165,
        thickness: 8,
        cornerRadius: 12,
        edgeChamfer: ch,
        chamferTop: top,
        chamferBottom: bottom,
      });
      near(shared(slab, probe(8 - half)), top ? 0 : full, 1e-6);
      near(shared(slab, probe(0)), bottom ? 0 : full, 1e-6);
    });
  }

  test('left square under an outline, on the face chosen only', () => {
    // A foot over the front edge, across x 100..140.
    const spec = {
      width: 240,
      depth: 165,
      thickness: 8,
      cornerRadius: 12,
      edgeChamfer: ch,
      squareUnder: { outlines: [Outline.rect(100, -5, 140, 20)], top: true, bottom: false },
    };
    const slab = chamferedSlab(spec);
    const under = (x0: number, x1: number, z: number) => boxBetween(x0, 0, z, x1, half, z + half);
    near(shared(slab, under(100, 140, 8 - half)), 40 * half * half, 1e-6);
    empty(shared(slab, under(100, 140, 0)), 'the chamfer under the foot on the other face');
    empty(shared(slab, under(60, 100, 8 - half)), 'the chamfer beside the foot');
    // What it puts back: the chamfer's c²/2 along the 40 mm of edge it covers.
    near(vol(slab) - chamferedSlabVolume(spec), ((ch * ch) / 2) * 40, 1e-9);
  });

  describe('left square under the posts (plateChamferAtPosts off)', () => {
    // A corner post's foot puts back the chamfer along its two sides and round the plate's
    // corner, its centroid sweeping r - c/3 there (Pappus); an edge post's along its side.
    const [s, r] = [20, 12];
    const corner = ((ch * ch) / 2) * (2 * (s - r) + (Math.PI / 2) * (r - ch / 3));
    const edge = ((ch * ch) / 2) * s;
    const params: Partial<RigframeParams> = {
      levels: 2,
      postFastening: 'through',
      postsAlongWidth: 1,
      postsAlongDepth: 1,
      postRebate: 'none',
    };
    for (const [role, faces] of [
      ['bottom', 1],
      ['middle', 2],
      ['top', 1],
    ] as const) {
      test(`the ${role} plate: square under every post, on the ${faces === 2 ? 'faces' : 'face'} they meet`, () => {
        const on = rigframe(params).plate(role);
        const off = rigframe({ ...params, plateChamferAtPosts: false }).plate(role);
        near(vol(off) - vol(on), faces * (4 * corner + 4 * edge), 1e-9);
      });
    }

    test('square where the corner post stands, chamfered on the outer face and between the posts', () => {
      const plate = rigframe({ plateChamferAtPosts: false, postRebate: 'none' }).plate('bottom');
      // Along the front edge, the corner post's straight run past the plate's round.
      const along = (x0: number, x1: number, z: number) => boxBetween(x0, 0, z, x1, half, z + half);
      near(shared(plate, along(r, s, 8 - half)), (s - r) * half * half, 1e-6);
      empty(shared(plate, along(r, s, 0)), 'the outer face under the post');
      empty(shared(plate, along(s, 240 - s, 8 - half)), 'the edge between the posts');
    });
  });
});

// ---------------------------------------------------------------------------
// The thinnest web
// ---------------------------------------------------------------------------

describe('the thinnest web (minWeb)', () => {
  const PANEL: Partial<RigframeParams> = { grooveFront: true, panelSeatsInPosts: true, postRebate: 'none' };
  const THIN: Partial<RigframeParams> = { ...PANEL, postsAlongWidth: 1 };
  const slack = 0.02;

  /** minWeb allows a web this thick in the frame, and no thicker. */
  const thinnest = (params: Partial<RigframeParams>, web: number) => {
    assert.doesNotThrow(() => rigframe({ ...params, minWeb: web - slack }));
    assert.throws(() => rigframe({ ...params, minWeb: web + slack }), /minWeb/);
  };
  /** The height of material over a point of a part. */
  const standing = (part: Shape3D, x: number, y: number) =>
    shared(part, boxBetween(x - slack, y - slack, -1, x + slack, y + slack, 400)) / (2 * slack) ** 2;
  /** Solid all round a hole of radius `r` out to `web`, and cut into just past it, over z0 .. z0 + 0.1. */
  const solidRound = (part: Shape3D, [x, y]: readonly [number, number], r: number, web: number, z0: number) => {
    const ring = (out: number) => cutWith(rod(x, y, 2 * (r + out), z0, 0.1), [rod(x, y, 2 * r + 1e-3, z0 - 1, 3)]);
    const missing = (out: number) => vol(ring(out)) - shared(part, ring(out));
    empty(missing(web - slack), 'cut out of the web');
    assert.ok(missing(web + slack) > EMPTY, 'nothing cut just past the web');
  };

  test('the plate under a bolt head, over a rebate', () => {
    const params: Partial<RigframeParams> = { postRebate: 'both' };
    const frame = rigframe(params);
    const [x, y] = frame.fastenerCenters[0]!;
    // Over the last bridging step, a square on the hole: in its corner, just clear of the hole.
    const at = frame.dims.boltHoleD / 2 - 0.1;
    near(standing(frame.plate('bottom'), x + at, y + at), 0.9);
    near(standing(frame.plate('top'), x + at, y + at), 0.9);
    thinnest(params, 0.9);
    // Unbridged, midway across the head's seat.
    const plain = rigframe({ ...params, bridgeLayers: 0 });
    near(standing(plain.plate('bottom'), x + (plain.dims.boltHoleD + plain.params.counterboreDiameter) / 4, y), 1.5);
    thinnest({ ...params, bridgeLayers: 0 }, 1.5);
  });

  test('the plate under a panel groove', () => {
    const params: Partial<RigframeParams> = { ...PANEL, boltCounterbore: false, panelGrooveDepth: 6.5 };
    near(standing(rigframe(params).plate('bottom'), 120, 3.5), 1.5);
    thinnest(params, 1.5);
  });

  test('a middle plate between its grooves and between a groove and a rebate', () => {
    const through: Partial<RigframeParams> = { ...PANEL, levels: 2, postFastening: 'through', boltCounterbore: false, nutPocket: false };
    const grooves: Partial<RigframeParams> = { ...through, plateThickness: 10, panelCover: 3 };
    near(standing(rigframe(grooves).plate('middle'), 120, 4.5), 2);
    thinnest(grooves, 2);
    const rebated: Partial<RigframeParams> = { ...through, panelGrooveDepth: 2, postRebate: 'top', postRebateDepth: 5 };
    // Where the groove runs into the corner post's footprint.
    near(standing(rigframe(rebated).plate('middle'), 19, 3.5), 1);
    thinnest(rebated, 1);
  });

  test("a thin post's column beside a panel groove in the plate", () => {
    const frame = rigframe(THIN);
    const column = frame.fastenerCenters[4]!;
    const { counterboreDiameter, counterboreDepth, plateThickness, panelGrooveDepth } = frame.params;
    // At the depth the counterbore and the groove share.
    const z = (plateThickness - panelGrooveDepth + counterboreDepth) / 2 - 0.05;
    solidRound(frame.plate('bottom'), column, counterboreDiameter / 2, 1.75, z);
    thinnest(THIN, 1.75);
  });

  test("a corner post's bore and its inner chamfer", () => {
    const params: Partial<RigframeParams> = { cornerInnerChamfer: 13, boltCounterbore: false };
    const frame = rigframe(params);
    const web = 7 / Math.SQRT2 - frame.dims.postBoreD / 2;
    solidRound(frame.post(), [10, 10], frame.dims.postBoreD / 2, web, 5);
    thinnest(params, web);
  });

  test("a thin post's joiner cut and a lip recess", () => {
    const params: Partial<RigframeParams> = { ...THIN, panelLip: true, postFastening: 'joiner' };
    const frame = rigframe(params);
    // The hex counts at its corners: solid from the circle round them out to the recess.
    const r = frame.dims.joinerHexAf / Math.sqrt(3);
    const web = Math.hypot(6, 0.5) - r;
    solidRound(frame.placedPost(frame.placements[4]!), frame.fastenerCenters[4]!, r, web, 50);
    thinnest(params, web);
  });
});

// ---------------------------------------------------------------------------
// Dovetailed seams
// ---------------------------------------------------------------------------

describe('dovetail seams', () => {
  const DOVE: Partial<RigframeParams> = { postsAlongWidth: 1, splitWidths: [1], splitJoint: 'dovetail', postRebate: 'none' };
  const frame = rigframe(DOVE);
  const p = frame.params;
  const t = p.plateThickness;
  const seam = frame.seams[0]!.at;
  const [a, b] = [frame.plate('bottom', 0), frame.plate('bottom', 1)];
  /** The pins, on the seam as drawn. */
  const pinsOf = (q: typeof p) =>
    [-q.dovetailPinOffset, q.dovetailPinOffset].map((o) => cylinder(q.dovetailPinD / 2, q.boxDepth + 2, { at: [seam + o, -1, t / 2], axis: [0, 1, 0] }));
  // The seam's gap and what follows from it, in a fit loose enough to measure.
  const LOOSE: Partial<RigframeParams> = { ...DOVE, dovetailClearance: 0.05, dovetailPinClearance: 0.2 };
  const loose = rigframe(LOOSE);
  const c = loose.params.dovetailClearance;
  const [la, lb] = [loose.plate('bottom', 0), loose.plate('bottom', 1)];
  const moved = (dx: number, dz = 0) => translate(lb, [dx, 0, dz]);
  // Pulled apart, the flanks close their gap, twice the clearance, at the flank angle.
  const play = (2 * c) / Math.sin((p.dovetailAngle * Math.PI) / 180);
  const touches = (v: number, what: string) => assert.ok(v > EMPTY, `${what}: expected them to meet`);
  const tip = 0.05;

  test('as modelled the halves do not touch', () => {
    empty(shared(a, b), 'a ∩ b');
    empty(shared(la, lb), 'a ∩ b, loose');
  });

  test('line to line, the halves have no play either way', () => {
    const tight = rigframe({ ...DOVE, dovetailClearance: 0 });
    const [low, high] = [tight.plate('bottom', 0), tight.plate('bottom', 1)];
    empty(shared(low, high), 'a ∩ b');
    for (const by of [tip, -tip]) touches(shared(low, translate(high, [by, 0, 0])), `a ∩ b moved ${by}`);
  });

  test('pushed together they close the gap, twice the clearance, before meeting', () => {
    empty(shared(la, moved(-(2 * c - tip))), 'a ∩ b pushed in');
    touches(shared(la, moved(-(2 * c + tip))), 'a ∩ b pushed past the gap');
  });

  test('pulled apart the tabs lock on their flanks', () => {
    const taut = moved(play - tip);
    empty(shared(la, taut), 'a ∩ b pulled taut');
    touches(shared(la, moved(play + tip)), 'a ∩ b pulled past the play');
    // The flanks meet before the pins are pinched.
    for (const pin of pinsOf(loose.params)) {
      const centred = translate(pin, [play / 2, 0, 0]);
      for (const half of [la, taut]) empty(shared(centred, half), 'pin ∩ half pulled taut');
    }
  });

  test('the pins pushed in along the seam clear both halves and hold them down', () => {
    for (const pin of pinsOf(p)) {
      empty(shared(pin, a), 'pin ∩ a');
      empty(shared(pin, b), 'pin ∩ b');
      empty(shared(pin, translate(b, [0, 0, p.dovetailPinClearance - tip])), 'pin ∩ b lifted within the clearance');
      touches(shared(pin, translate(b, [0, 0, p.dovetailPinClearance + tip])), 'pin ∩ b lifted past it');
    }
  });

  test('a pair of pins keeps the seam from folding, where one on its line is a hinge', () => {
    const angle = 8;
    /** The high half folded up about the seam line. */
    const folded = (half: Shape3D) => rotate(half, -angle, { at: [seam, 0, t / 2], axis: [0, 1, 0] });
    const single = rigframe({ ...DOVE, dovetailPinOffset: 0 });
    const [hinge] = pinsOf(single.params);
    for (const half of [single.plate('bottom', 0), folded(single.plate('bottom', 1))]) empty(shared(hinge!, half), 'one pin ∩ the halves, folded');
    // Midway between where the two halves would have it, each of the pair fouls both.
    const rise = p.dovetailPinOffset * Math.sin((angle * Math.PI) / 180);
    const high = folded(b);
    pinsOf(p).forEach((pin, i) => {
      const between = translate(pin, [0, 0, ((i === 0 ? -1 : 1) * rise) / 2]);
      for (const half of [a, high]) touches(shared(between, half), 'a pin of the pair ∩ the halves, folded');
    });
  });

  for (const postFastening of ['blind', 'through', 'joiner'] as const) {
    test(`on their joined post, bolts in, the halves take the pins and lock within the bolts' slack: ${postFastening}`, () => {
      const joined = rigframe({ ...DOVE, postRebate: 'both', postFastening });
      const q = joined.params;
      const halves = [joined.plate('bottom', 0), joined.plate('bottom', 1)];
      const pins = pinsOf(q);
      // The joined posts' columns fix where the bolts stand, whatever the halves do.
      const bolts = joined.fastenerCenters
        .filter(([x]) => Math.abs(x - seam) < q.postSize)
        .map(([x, y]) => rod(x, y, q.boltDiameter, 0, t));
      assert.equal(bolts.length, 4);
      for (const pin of pins) for (const bolt of bolts) empty(shared(pin, bolt), 'pin ∩ bolt');
      const posts = joined.placePosts(joined.tierZ(0)).map((post) => post.shape);
      /** The halves moved `by` apart, about the seam. */
      const apart = (by: number) => halves.map((half, i) => translate(half, [((i === 0 ? -1 : 1) * by) / 2, 0, 0]));
      empty(shared(halves[0]!, halves[1]!), 'the halves');
      for (const half of halves) for (const fixed of [...pins, ...bolts, ...posts]) empty(shared(fixed, half), 'pins, bolts and posts ∩ half');
      // The plate holes let the halves part by the bolt's clearance; the flanks have met by then.
      const [low, high] = apart(q.boltClearance);
      for (const half of [low!, high!]) for (const bolt of bolts) empty(shared(bolt, half), 'bolts ∩ half at the end of their slack');
      touches(shared(low!, high!), "the flanks, before the bolts' slack is gone");
    });
  }

  test('snapped home the ridges hold the halves down, once their faces have closed the gap', () => {
    // A ridge's faces slope at 30° from the wall, so a gap across them is √3 of lift.
    const free = 2 * c * Math.sqrt(3);
    for (const way of [1, -1]) {
      empty(shared(la, moved(0, way * (free - tip))), 'a ∩ b within the gap');
      touches(shared(la, moved(0, way * (free + tip))), 'a ∩ b past it');
    }
  });

  test('pressing home, the ridges spring past the sockets by the snap, the flanks having met', () => {
    const plain = rigframe({ ...LOOSE, dovetailSnap: 0 });
    const low = plain.plate('bottom', 0);
    /** `half` with its ridges, parted by `by` with the ridges beside a plain wall. */
    const beside = (by: number) => translate(plain.plate('bottom', 1), [by, 0, 2]);
    const ridges = unwrap(cut(la, low, { unsafe: true }));
    const taut = play - 0.001;
    touches(shared(ridges, beside(taut)), 'the ridges ∩ the wall, pulled taut');
    empty(shared(low, beside(taut)), 'the tabs without them');
    // Parted by the snap as well, they would clear.
    empty(shared(ridges, beside(play + p.dovetailSnap)), 'the ridges ∩ the wall, sprung');
    touches(shared(ridges, beside(play + p.dovetailSnap - 0.02)), 'the ridges ∩ the wall, not quite sprung');
  });

  test("each pin's hole is a teardrop, point up", () => {
    const r = p.dovetailPinD / 2 + p.dovetailPinClearance;
    // Mid-way along the first tab, the low half's own.
    const y = 28;
    for (const x of [seam - p.dovetailPinOffset, seam + p.dovetailPinOffset]) {
      const probe = (z0: number) => boxBetween(x - tip, y - tip, z0, x + tip, y + tip, z0 + tip);
      empty(shared(a, probe(t / 2 + r + tip)), 'above a round hole, under the point');
      near(shared(a, probe(t / 2 + r * Math.SQRT2 + tip)), (2 * tip) ** 2 * tip);
    }
  });

  test('the seam is chamfered on both faces', () => {
    const edge = seam - p.dovetailClearance;
    const ch = p.dovetailChamfer;
    // Beside a post pair, where the seam runs straight.
    const probe = (x0: number, z0: number) => boxBetween(x0, 9, z0, x0 + tip, 10, z0 + tip);
    empty(shared(a, probe(edge - ch + tip, 0)), 'the chamfer at the bed face');
    empty(shared(a, probe(edge - ch + tip, t - tip)), 'the chamfer at the top face');
    near(shared(a, probe(edge - ch + tip, ch)), tip * tip);
    near(shared(a, probe(edge - ch + tip, t - ch - tip)), tip * tip);
  });

  test('a crossing grid: no two sub-plates touch', () => {
    const grid = rigframe({ ...DOVE, postsAlongDepth: 1, splitDepths: [1] });
    const plates = grid.regions.map((_, i) => grid.plate('bottom', i));
    for (let i = 0; i < plates.length; i++) {
      for (let j = i + 1; j < plates.length; j++) empty(shared(plates[i]!, plates[j]!), `sub-plates ${i} ∩ ${j}`);
    }
  });
});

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
    assert.deepEqual(ladders({ dovetailPinD: 0 }).map((l) => l.name), ['clearance', 'snap']);
    // A frame that can't be built has none, nor one that no rung can be built for.
    assert.throws(() => ladders({ dovetailAngle: 60, postsAlongWidth: 1, splitWidths: [1], splitJoint: 'dovetail' }), DesignError);
    assert.throws(() => ladders({ dovetailAngle: 60 }), /dovetailAngle must be over 0/);
  });
});

// ---------------------------------------------------------------------------
// The whole frame
// ---------------------------------------------------------------------------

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
    for (const change of [{ plateThickness: 12 }, { postFastening: 'through' }, { postFastening: 'joiner' }] as const) {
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

// ---------------------------------------------------------------------------
// A plate of another footprint
// ---------------------------------------------------------------------------

describe('a plate on another footprint', () => {
  // The custom-deck example's frame: an oversized deck over a split, dovetailed,
  // joined, inverted pass-through frame with every post end rebated.
  const frame = rigframe({
    boxWidth: 355,
    boxDepth: 242,
    boxHeight: 114,
    plateCornerRadius: 20,
    postSize: 27,
    cornerInnerChamfer: 20,
    cornerPostOutset: 2,
    postsAlongWidth: 1,
    intermediatePostStyle: 'thin',
    postThin: 15,
    splitWidths: [1],
    splitJoint: 'dovetail',
    splitPostsJoined: true,
    postFastening: 'through',
    throughBoltInverted: true,
    postRebate: 'both',
  });
  const deck = { width: 384, depth: 267, cornerRadius: 30 };
  const [ox, oy] = [(deck.width - 355) / 2, (deck.depth - 242) / 2];
  const t = frame.params.plateThickness;
  const decks = frame.regions.map((_, i) =>
    translate(plate(frame.plateSpec('top', i, deck)), [-ox, -oy, frame.params.boxHeight - t]),
  );
  const posts = frame.placePosts(frame.tierZ(0));

  const p = frame.params;
  const seam = frame.regions[0]![2];

  test('its sub-plates interlock at the frame seam and cover the deck', () => {
    const [a, b] = decks.map((d) => getBounds(d));
    // Each half's tabs reach across the seam line by half their depth, less the clearance, and their ridges.
    const tabs = p.dovetailDepth / 2 - p.dovetailClearance + frame.dims.snapHeight;
    near(a!.xMax, seam + tabs);
    near(b!.xMin, seam - tabs);
    near(a!.xMin, -ox);
    near(b!.xMax, deck.width - ox);
  });

  test('the plates under it, placed, are valid solids', () => {
    // Its posts leave the pins room out to the tabs' corners.
    for (const part of frame.placePlates(0)) assert.ok(isValid(part.shape), part.name);
  });

  test("its halves clear each other, the bolts and pins the deck's depth long", () => {
    const [a, b] = [decks[0]!, decks[1]!];
    empty(shared(a, b), 'deck halves');
    const pins = [-1, 1].map((side) =>
      cylinder(p.dovetailPinD / 2, deck.depth + 2, { at: [seam + side * p.dovetailPinOffset, -oy - 1, p.boxHeight - t / 2], axis: [0, 1, 0] }),
    );
    assert.ok(p.dovetailPinOffset > 0);
    const bolts = frame.fastenerCenters.filter(([x]) => Math.abs(x - seam) < p.postSize).map(([x, y]) => rod(x, y, p.boltDiameter, 0, 120));
    assert.equal(bolts.length, 4);
    for (const half of [a, b]) for (const fixed of [...pins, ...bolts]) empty(shared(fixed, half), 'pins and bolts ∩ deck');
    for (const pin of pins) for (const bolt of bolts) empty(shared(pin, bolt), 'pin ∩ bolt');
  });

  test('every post seats in it', () => {
    for (const post of posts) for (const d of decks) empty(shared(post.shape, d), `${post.name} ∩ deck`);
  });

  test('one rod per column clears it', () => {
    for (const [x, y] of frame.fastenerCenters) {
      for (const d of decks) empty(shared(d, rod(x, y, 5, 0, 120)), `deck ∩ rod at [${x}, ${y}]`);
    }
  });

  test('every post top fills its rebate in it', () => {
    const band = boxBetween(-ox, -oy, frame.params.boxHeight - t, deck.width - ox, deck.depth - oy, frame.params.boxHeight);
    const pilot = circle(frame.dims.postBoreD);
    const expectedArea = frame
      .postFootprints()
      .reduce((sum, fp, i) => sum + fp.outline.area() - pilot * (frame.placements[i]!.spanX * frame.placements[i]!.spanY), 0);
    const engaged = posts.reduce((sum, post) => sum + shared(post.shape, band), 0);
    near(engaged, expectedArea * frame.params.postRebateDepth, 1e-5);
  });
});
