/**
 * The radio heads' fit cases, the OpenSCAD model's tests/radio_head.scad: each head's
 * cuts in a coupon of the deck, against the screws, the ring and the head they take.
 * Every case builds the real geometry from the go box's own builders.
 */
import '../../tests/kernel.js';

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { compound, cut, cylinder, translate, unwrap, type Shape3D } from 'brepjs';
import { boxBetween, common, cutTools, isoScrew, Outline, platePocket, prism, type Point, type Vec2 } from 'brepjs-rigframe';

import { outside, shared, size, vol } from '../../tests/metrics.js';
import { goBox } from './go-box.js';
import {
  faceCornerNotches,
  faceEdgeNotch,
  faceShortSideNotches,
  faceWedgeRebate,
  faceWindow,
  radioFrontPanel,
} from './radios.js';
import { lugVolume, volumes } from './volumes.js';

const EMPTY = 1e-6;
const near = (a: number, b: number, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${a} ≈ ${b}`);
const nearAll = (a: readonly number[], b: readonly number[]) => a.forEach((v, i) => near(v, b[i]!));
const empty = (v: number, what: string) => assert.ok(v < EMPTY, `${what}: ${v} mm³, expected none`);
const circle = (d: number) => (Math.PI * d * d) / 4;
const rrect = (w: number, h: number, r: number) => w * h - (4 - Math.PI) * r * r;
const minus = (a: Shape3D, b: Shape3D) => unwrap(cut(a, b, { unsafe: true }));
const all = (shapes: readonly Shape3D[]) => compound([...shapes]);

const g = goBox.params;
const r = goBox.radios;
const { plateThickness: t, bridgeLayers: layers, bridgeLayerHeight: layerH } = goBox.frame.params;
const wr = g.radioWinRound;
const { rt95, g90 } = goBox.heads;
/** A slab round one head, clearing its widest cut. */
const COUPON: Vec2 = [165, 80];
const slab = (h = t) => boxBetween(-COUPON[0] / 2, -COUPON[1] / 2, 0, COUPON[0] / 2, COUPON[1] / 2, h);
/** The ISO 4762 heads the recesses are cut for, and the nominal shanks. */
const m3 = isoScrew(3);
const m2 = isoScrew(2);
const M3_SHANK = 3;
const M2_SHANK = 2;
/** The bearing washer under a counterbore's floor. */
const SEAT_H = 0.5;

/** A head's window and counterbored ears, as the deck cuts them. */
const frontPanel = (win: Vec2, holes: readonly Vec2[], profile?: readonly Point[]) =>
  radioFrontPanel({
    win,
    holes,
    holeD: g.radioBoltD,
    t,
    r: wr,
    cboreD: g.radioCboreD,
    cboreDepth: r.radioCboreDepth,
    profile,
    layers,
    layerH,
  });

/** The RT95's coupon with its window the rectangle: the ear counterbores, against their cap screws. */
const coupon = () => cutTools(slab(), frontPanel(r.rt95Win, r.rt95Holes));

/** A screw per ear as driven: its head on the counterbore's seat, its shank through and out the underside. */
const screws = (holes: readonly Vec2[]) =>
  all(
    holes.flatMap(([x, y]) => [
      cylinder(M3_SHANK / 2, t, { at: [x, y, 0] }),
      cylinder(m3.headDiameter / 2, m3.headHeight, { at: [x, y, t - g.radioCboreSeat] }),
    ]),
  );

/** The plate under each counterbore: a washer just below the floor its bridging steps are cut back from. */
const seats = (holes: readonly Vec2[]) =>
  all(
    holes.map(([x, y]) =>
      cutTools(cylinder(g.radioCboreD / 2, SEAT_H, { at: [x, y, t - r.radioCboreDepth - SEAT_H] }), [
        cylinder(g.radioBoltD / 2, 3 * SEAT_H, { at: [x, y, t - r.radioCboreDepth - 2 * SEAT_H] }),
      ]),
    ),
  );

/** The G90's coupon as the deck cuts it: its deck window, ears, ring pocket, and the notches and wedge asked for. */
function g90Coupon({ wedge = false, notch = true, corners = true, shorts = true } = {}) {
  const w = r.g90DeckWin;
  return cutTools(slab(), [
    ...frontPanel(w, g90.holes),
    goBox.headPocket(g90),
    ...(wedge ? [faceWedgeRebate(w, r.g90MicWedgeY, g.g90MicWedgeW, g.g90MicWedgeDepth, t)] : []),
    ...(notch ? [faceEdgeNotch(w, r.g90RearNotchX, g.g90RearNotchLen, g.g90RearNotchDepth, t)] : []),
    ...(corners ? faceCornerNotches(w, g.g90CornerNotchFromCorner, g.g90CornerNotchLen, g.g90CornerNotchDepth, t) : []),
    ...(shorts ? faceShortSideNotches(w, r.g90ShortNotchY, g.g90ShortNotchLen, g.g90ShortNotchDepth, t) : []),
  ]);
}
/** The RT95's coupon with its ring's pocket, its window the rectangle. */
const rt95Coupon = () => cutTools(slab(), [...frontPanel(r.rt95Win, rt95.holes), goBox.headPocket(rt95)]);

/** Each ring as its ear screws pull it: its top face on its pocket's floor, the rest below the coupon. */
const g90Ring = () => translate(goBox.g90Retainer(), [0, 0, g.g90RebateDepth - g.g90RetainerThickness]);
const rt95Ring = () => translate(goBox.rt95Retainer(), [0, 0, g.rt95RebateDepth - g.rt95RetainerThickness]);
/** A column of case under a cut, run down through the G90 ring's depth: the band has to stand under all of it. */
const column = (x0: number, y0: number, x1: number, y1: number) =>
  boxBetween(x0, y0, g.g90RebateDepth - g.g90RetainerThickness, x1, y1, g.g90RebateDepth);

describe('radio head: the ear counterbores', () => {
  test('the coupon is the slab less the window, four ear holes and their bridged counterbores', () => {
    const c = coupon();
    nearAll(size(c), [COUPON[0], COUPON[1], t]);
    const v = volumes(goBox);
    near(vol(c), COUPON[0] * COUPON[1] * t - rrect(r.rt95Win[0], r.rt95Win[1], wr) * t - 4 * circle(g.radioBoltD) * t - 4 * v.earCounterbore);
  });

  test('an M3 cap screw seats clear of all plate material', () => {
    empty(shared(coupon(), screws(r.rt95Holes)), 'coupon ∩ screws');
  });

  test('the counterbore sinks the cap head below the deck', () => {
    empty(shared(screws(r.rt95Holes), boxBetween(-COUPON[0] / 2, -COUPON[1] / 2, t, COUPON[0] / 2, COUPON[1] / 2, t + m3.headHeight)), 'heads above the deck');
  });

  test('every counterbore leaves an unbroken ring of plate under it', () => {
    empty(outside(seats(r.rt95Holes), coupon()), 'seats outside the coupon');
  });

  // The deck prints face down, so the ear counterbores are bridged: they are the library's own
  // pocket, bridged into the same z = t face, as the deck's column counterbores are.
  const library = () =>
    cutTools(slab(), [
      faceWindow(r.rt95Win, t, wr),
      ...r.rt95Holes.flatMap(([x, y]) =>
        platePocket({
          thickness: t,
          holeD: g.radioBoltD,
          recess: { kind: 'counterbore', diameter: g.radioCboreD, depth: r.radioCboreDepth },
          face: 'top',
          bridgeLayers: layers,
          bridgeLayerHeight: layerH,
        }).map((tool) => translate(tool, [x, y, 0])),
      ),
    ]);
  test("the counterbore is the library's bridged pocket", () => {
    empty(outside(coupon(), library()), 'coupon outside the library coupon');
    empty(outside(library(), coupon()), 'library coupon outside the coupon');
  });
});

describe("radio head: the rings' pockets", () => {
  test("the G90's ring drops into its rebate", () => {
    empty(shared(g90Coupon(), g90Ring()), 'coupon ∩ ring');
  });
  test("the G90's rebate leaves every cap head its seat", () => {
    empty(outside(seats(g90.holes), g90Coupon()), 'seats outside the coupon');
  });
  test("the RT95's ring drops into its rebate", () => {
    empty(shared(rt95Coupon(), rt95Ring()), 'coupon ∩ ring');
  });
  test("the RT95's rebate leaves every cap head its seat", () => {
    empty(outside(seats(rt95.holes), rt95Coupon()), 'seats outside the coupon');
  });
});

describe("radio face: the G90's deck window", () => {
  const window = (win: Vec2) => common(faceWindow(win, t, wr), slab());
  test('the deck window is nowhere tighter than its ring', () => {
    empty(outside(window(r.g90Win), window(r.g90DeckWin)), 'ring window outside the deck window');
  });
  test("the deck window opens its clearance onto the ring's band", () => {
    const gap = minus(window(r.g90DeckWin), window(r.g90Win));
    nearAll(size(gap), [r.g90DeckWin[0], r.g90DeckWin[1], t]);
    near(vol(gap), (rrect(r.g90DeckWin[0], r.g90DeckWin[1], wr) - rrect(r.g90Win[0], r.g90Win[1], wr)) * t);
  });

  // Each notch is a square prism standing on the pocket's floor, and the ring's band — which is
  // not notched — stands under the whole of it, so none opens into the case.
  const overPocket = t - g.g90RebateDepth;
  const w = r.g90DeckWin;
  test('the rear notch is a square prism down to the pocket floor', () => {
    const notch = minus(g90Coupon({ notch: false }), g90Coupon());
    nearAll(size(notch), [g.g90RearNotchLen, g.g90RearNotchDepth, overPocket]);
    near(vol(notch), g.g90RearNotchLen * g.g90RearNotchDepth * overPocket);
  });
  test("the ring's band stands under the whole of that notch", () => {
    const x = r.g90RearNotchX;
    empty(outside(column(x - g.g90RearNotchLen / 2, w[1] / 2, x + g.g90RearNotchLen / 2, w[1] / 2 + g.g90RearNotchDepth), g90Ring()), 'notch column');
  });
  test('the corner notches are four square prisms to that floor', () => {
    const notches = minus(g90Coupon({ corners: false }), g90Coupon());
    nearAll(size(notches), [w[0] - 2 * g.g90CornerNotchFromCorner + g.g90CornerNotchLen, w[1] + 2 * g.g90CornerNotchDepth, overPocket]);
    near(vol(notches), 4 * g.g90CornerNotchLen * g.g90CornerNotchDepth * overPocket);
  });
  test("the ring's band stands under all four of them", () => {
    const columns = [-1, 1].flatMap((sy) =>
      [-1, 1].map((sx) => {
        const x = sx * (w[0] / 2 - g.g90CornerNotchFromCorner);
        const [y0, y1] = sy > 0 ? [w[1] / 2, w[1] / 2 + g.g90CornerNotchDepth] : [-w[1] / 2 - g.g90CornerNotchDepth, -w[1] / 2];
        return column(x - g.g90CornerNotchLen / 2, y0, x + g.g90CornerNotchLen / 2, y1);
      }),
    );
    empty(outside(all(columns), g90Ring()), 'corner notch columns');
  });
  test('the short-side notches are two square prisms to that floor', () => {
    const notches = minus(g90Coupon({ shorts: false }), g90Coupon());
    nearAll(size(notches), [w[0] + 2 * g.g90ShortNotchDepth, g.g90ShortNotchLen, overPocket]);
    near(vol(notches), 2 * g.g90ShortNotchLen * g.g90ShortNotchDepth * overPocket);
  });
  test("the ring's band stands under both of those", () => {
    const y = r.g90ShortNotchY;
    const columns = [-1, 1].map((sx) => {
      const [x0, x1] = sx > 0 ? [w[0] / 2, w[0] / 2 + g.g90ShortNotchDepth] : [-w[0] / 2 - g.g90ShortNotchDepth, -w[0] / 2];
      return column(x0, y - g.g90ShortNotchLen / 2, x1, y + g.g90ShortNotchLen / 2);
    });
    empty(outside(all(columns), g90Ring()), 'short notch columns');
  });

  // The mic wedge: a 45° ramp at the window's inner short side, cut deeper than the plate, so what
  // is left to it over the pocket is a trapezoid.
  test('the mic wedge is a 45° ramp at its window side', () => {
    const wedge = minus(g90Coupon(), g90Coupon({ wedge: true }));
    nearAll(size(wedge), [g.g90MicWedgeDepth, g.g90MicWedgeW, overPocket]);
    near(vol(wedge), volumes(goBox).micWedge);
  });
  test("the ring's band stands under what the wedge breaks through", () => {
    const breakout = g.g90MicWedgeDepth - t + g.g90RebateDepth;
    const y = r.g90MicWedgeY;
    empty(outside(column(w[0] / 2, y - g.g90MicWedgeW / 2, w[0] / 2 + breakout, y + g.g90MicWedgeW / 2), g90Ring()), 'wedge column');
  });
});

describe("radio side: the G90's ring", () => {
  const rt = g.g90RetainerThickness;
  const win = r.g90Win;
  /** The four M2 screws, as driven: shank in through a short side, head on its recess floor. */
  const sideScrews = () =>
    all(
      [-1, 1].flatMap((sx) =>
        [-g.g90SideHoleY, g.g90SideHoleY].flatMap((hy) => [
          cylinder(M2_SHANK / 2, g.retainerWidth, { at: [(sx * win[0]) / 2, hy, rt / 2], axis: [sx, 0, 0] }),
          cylinder(m2.headDiameter / 2, m2.headHeight, {
            at: [sx * (win[0] / 2 + g.retainerWidth - g.retainerSideCboreDepth), hy, rt / 2],
            axis: [sx, 0, 0],
          }),
        ]),
      ),
    );
  test('every M2 seats in its recess clearing the ring', () => {
    empty(shared(goBox.g90Retainer(), sideScrews()), 'ring ∩ screws');
  });
  test("the recess sinks each M2 head below the ring's face", () => {
    const beyond = [-1, 1].map((sx) =>
      sx > 0
        ? boxBetween(win[0] / 2 + g.retainerWidth, -win[1], -20, win[0] / 2 + g.retainerWidth + 20, win[1], rt + 20)
        : boxBetween(-win[0] / 2 - g.retainerWidth - 20, -win[1], -20, -win[0] / 2 - g.retainerWidth, win[1], rt + 20),
    );
    empty(shared(sideScrews(), all(beyond)), 'screws beyond the short faces');
  });
});

describe("radio face: the RT95's traced window", () => {
  const head = () => prism(Outline.polygon(r.rt95FaceProfile).drawing(), -5, t + 10);
  test('the traced window passes the head', () => {
    const traced = cutTools(slab(), frontPanel(r.rt95Win, r.rt95Holes, r.rt95WinProfile));
    empty(shared(traced, head()), 'coupon ∩ head');
  });
  // The face grown by its fit, here rather than the production outline, so the two sides of the
  // check are not one value twice over.
  test('the traced window stands off the face by its fit and no more', () => {
    const grown = prism(Outline.polygon(r.rt95FaceProfile).offset(r.radioFaceOffset).drawing(), -5, t + 10);
    empty(outside(faceWindow(r.rt95Win, t, wr, r.rt95WinProfile), grown), 'window outside the grown face');
  });

  // The ring's opening is the same outline: checked on the plain part of its band, under the lugs
  // and the bores at half its depth, which stand into the window on purpose.
  const rt = g.rt95RetainerThickness;
  const plain = rt / 2 - Math.max(g.retainerLugD, g.radioBoltD) / 2;
  const box = (z0: number, z1: number) => boxBetween(-COUPON[0] / 2, -COUPON[1] / 2, z0, COUPON[0] / 2, COUPON[1] / 2, z1);
  test("the ring's opening passes the head", () => {
    empty(shared(common(goBox.rt95Retainer(), box(-5, plain)), head()), 'band ∩ head');
  });
  test("the ring's opening follows the hump, not the rectangle", () => {
    const shoulders = common(minus(faceWindow(r.rt95Win, rt, wr), faceWindow(r.rt95Win, rt, wr, r.rt95WinProfile)), box(0, plain));
    assert.ok(vol(shoulders) > 1, 'the traced window leaves plate beside the hump');
    empty(outside(shoulders, goBox.rt95Retainer()), 'shoulders outside the ring');
  });
  // What is left of the ring inside the head's section is the two lugs: their reach less the fit
  // the window is cut with over the face.
  test("both lugs stand into the head's section", () => {
    const lugs = common(goBox.rt95Retainer(), head());
    nearAll(size(lugs), [2 * g.rt95LugX + g.retainerLugD, g.retainerLugH - r.radioFaceOffset, g.retainerLugD]);
    near(vol(lugs), 2 * (lugVolume(g.retainerLugD, g.retainerLugH, g.retainerLugRound) - r.radioFaceOffset * circle(g.retainerLugD)));
  });

  // The two M3s through the humped long face, each the length the bill of materials asks for: the
  // band from the ring's edge to the window's shoulder, less its recess, plus the fit.
  const length = goBox.mounts.rt95FaceBand - g.retainerFaceCboreDepth + r.radioFaceOffset;
  const faceScrews = () =>
    all(
      [-1, 1].flatMap((sx) => {
        const y0 = r.rt95WinShoulder[1] - r.radioFaceOffset;
        return [
          cylinder(M3_SHANK / 2, length, { at: [sx * g.rt95FaceHoleX, y0, rt / 2], axis: [0, 1, 0] }),
          cylinder(m3.headDiameter / 2, m3.headHeight, { at: [sx * g.rt95FaceHoleX, y0 + length, rt / 2], axis: [0, 1, 0] }),
        ];
      }),
    );
  test('both face screws seat in their recesses clearing the ring', () => {
    empty(shared(goBox.rt95Retainer(), faceScrews()), 'ring ∩ screws');
  });
  test("the recess sinks each face screw's head below the ring's face", () => {
    const beyond = boxBetween(-r.rt95Win[0], r.rt95Win[1] / 2 + g.retainerWidth, -20, r.rt95Win[0], r.rt95Win[1] / 2 + g.retainerWidth + 20, rt + 20);
    empty(shared(faceScrews(), beyond), 'screws beyond the long face');
  });
});
