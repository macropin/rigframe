/**
 * The go box's own cases, the OpenSCAD model's `go box:` cases in tests/run.py:
 *
 *   - every placement check passes as built, and catches the change it is there for,
 *     with its own message;
 *   - each printed part is its closed form, exactly;
 *   - the parts fit where they go: rods through every column and tie-down, posts into
 *     their rebates, mounts on their cradles, the lid over the deck;
 *   - the bill of materials counts and measures what is modelled.
 */
import '../../tests/kernel.js';

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { compound, cut, cylinder, getSolids, translate, unwrap, type Shape3D } from 'brepjs';
import { boxBetween, common, DesignError, type RigframeParams } from 'brepjs-rigframe';

import { shared, size, vol } from '../../tests/metrics.js';
import { design, goBox, type GoBox, type GoBoxParams } from './go-box.js';
import { faceWindow } from './radios.js';
import { volumes } from './volumes.js';

const EMPTY = 1e-6;
const near = (a: number, b: number, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${a} ≈ ${b}`);
const nearAll = (a: readonly number[], b: readonly number[]) => a.forEach((v, i) => near(v, b[i]!));
const empty = (v: number, what: string) => assert.ok(v < EMPTY, `${what}: ${v} mm³, expected none`);
const all = (shapes: readonly Shape3D[]) => compound([...shapes]);
const circle = (d: number) => (Math.PI * d * d) / 4;

const g = goBox.params;
const p = goBox.frame.params;
const t = p.plateThickness;
const H = p.boxHeight;
/** The nominal M3 shank: what has to pass a clearance hole is the screw, not the hole. */
const M3_SHANK = 3;

// ---------------------------------------------------------------------------
// Placement checks
// ---------------------------------------------------------------------------

/** A part to build as well, for a check that lives in the part's own builder. */
type Part = (b: GoBox) => unknown;
const lidTop: Part = (b) => b.lidTopPlate(0);

/** [what is caught, the overrides, the part it is caught in, its message]. */
const caught: [string, Partial<GoBoxParams>, Part | undefined, RegExp, Partial<RigframeParams>?][] = [
  // The vent blocks: as wide as the head's own cut, behind the heads, ahead of the back posts.
  ['a vent block reaching the battery under the deck', { radioHeadOffset: 100 }, undefined, /a vent block does not fit/],
  ['a vent block reaching a back corner post', { ventY: [92, 219] }, undefined, /a vent block does not fit/],
  // The SB50 at the back of the right-hand deck band.
  ['an SB50 pattern reaching the plate edge', { sb50At: [365, 190] }, undefined, /the SB50 does not fit/],
  ['an SB50 pattern reaching the back corner post', { sb50At: [347, 200] }, undefined, /the SB50 does not fit/],
  ['an SB50 retainer reaching the back corner post', { sb50At: [347, 190] }, undefined, /the SB50 does not fit/],
  ['an SB50 pattern reaching the RT95 head', { sb50At: [347, 60] }, undefined, /the SB50 does not fit/],
  ['an SB50 bolt pulled in towards its window', { sb50BoltOffset: 2 }, undefined, /SB50 retainer's band leaves too little/],
  ['an SB50 rebate meeting its bolt counterbores', { sb50RebateDepth: 5 }, undefined, /SB50 retainer's rebate and its bolt counterbores/],
  ['an SB50 band too narrow for its ear holes', { sb50RetainerWidth: 8 }, undefined, /SB50 retainer's band leaves too little/],
  // The heads, at both ends of their travel and fore and aft.
  ['a radio head crossing the split seam', { rt95At: [240, 49] }, undefined, /crosses the split seam/],
  ['a head reaching the mid-span blades under the deck', { radioHeadFrontY: 10 }, undefined, /flush mid-span post blades/],
  ['a head reaching the vent blocks behind it', { radioHeadFrontY: 36 }, undefined, /a vent block does not fit/],
  // Ahead of the corner posts' rear face the post bounds a head, behind it the deck's edge: this
  // front line puts the front ear row's counterbore ahead of that face.
  ['a head reaching a front corner post', { radioHeadFrontY: 28, radioHeadOffset: 102 }, undefined, /runs off the clear deck/],
  ['a head running off the deck edge', { radioHeadOffset: 125 }, undefined, /runs off the clear deck/],
  ['a head window reaching the battery tray', { radioHeadOffset: 90 }, undefined, /reaches the battery tray outline/],
  ['a deck window opened out into the G90 ear counterbores', { g90DeckClearance: 3 }, undefined, /ear counterbores break into the face window/],
  ['an SO-239 walking into the switch hole', { radioHeadOffset: 120 }, undefined, /an SO-239 recess does not fit/],
  ['an ear counterbore breaking into the face window', { radioEarMargin: 1 }, undefined, /RT95 ear counterbore breaks into the traced face window/],
  ['an ear counterbore breaking into the traced RT95 window', { radioCboreD: 9 }, undefined, /RT95 ear counterbore breaks into the traced face window/],
  // The G90's notches and mic wedge: on the straight of their side, over the ring's band.
  ['a rear notch running into the window corner arc', { g90RearNotchLen: 100 }, undefined, /rear notch runs off the straight part/],
  ['a rear notch reaching past the band under it', { g90RearNotchDepth: 6 }, undefined, /rear notch reaches past the retainer band/],
  ['a corner notch running into the window corner arc', { g90CornerNotchFromCorner: 2 }, undefined, /corner notches run off the straight part/],
  ['a corner notch reaching past the band under it', { g90CornerNotchDepth: 8 }, undefined, /corner notch reaches past the retainer band/],
  ['a short-side notch running into the window corner arc', { g90ShortNotchFromTop: 1 }, undefined, /short-side notch runs off the straight part/],
  ['a short-side notch reaching past the band under it', { g90ShortNotchDepth: 8 }, undefined, /short-side notch reaches past the retainer band/],
  ['a short-side notch running into the mic wedge', { g90ShortNotchFromTop: 30 }, undefined, /runs into the mic wedge/],
  ['a mic wedge running into the window corner arc', { g90MicWedgeFromFront: 2 }, undefined, /mic wedge runs off the straight part/],
  ['a mic wedge breaking out past the retainer band', { g90MicWedgeDepth: 14 }, undefined, /mic wedge cuts through the deck past the retainer band/],
  // The battery, its tray, its lip and its strap.
  ['a battery taller than the space between the plates', { batteryHeight: 110 }, undefined, /battery is taller than the space/],
  ['a deck lip too short to reach the battery', { batteryTopLipH: 2 }, undefined, /battery lip does not reach past/],
  ['a battery tray floor deeper than the plate', { batteryFloor: 9 }, undefined, /tray floor must be a rebate/],
  ['a battery tray with no floor left under it', { batteryFloor: 0 }, undefined, /tray floor must be a rebate/],
  ['a battery tray wall stopping short of the plate face', { batteryTrayH: 6 }, undefined, /tray wall stops short/],
  ['battery lip corners meeting in the middle', { batteryLipWrap: 40 }, undefined, /corner sections meet in the middle/],
  ['a battery lip corner shorter than the wall', { batteryLipWrap: 1 }, undefined, /shorter than the wall is thick/],
  ['rib arms too narrow for their tie-downs', { batteryRibW: 6 }, undefined, /rib arms are too narrow/],
  ['a rib tie-down pulled into the battery tray', { batteryRibBoltGap: 2 }, undefined, /do not sit on their rib arms/],
  ['a battery leaving no rib to bolt through', { batterySize: [220, 65] }, undefined, /do not sit on their rib arms/],
  ['a strap too narrow for its bolt row', { batteryStrapW: 14 }, (b) => b.batteryStrap(), /strap is too narrow for the bolt row/],
  ['a strap bolt row running into its own leg', { strapT: 8 }, (b) => b.batteryStrap(), /bolt row is not clear of its leg/],
  ["a strap too wide for the tray wall's break", { batteryStrapW: 50 }, undefined, /too wide for the break/],
  ['a strap standing into the deck', { batteryHeight: 101 }, undefined, /strap stands into the deck/],
  // The cradles.
  ['a cradle span reaching the plate edge', { cradleBoltSpan: 160 }, undefined, /cradle bolt span is too wide/],
  ['a cradle whose outboard rail misses the brim', { cradleBoltSpan: 80 }, undefined, /misses the perimeter brim/],
  ['an inset that extends the inboard rail into a slab', { cradleInset: 20, cradleBoltSpan: 110 }, undefined, /extended further than its own width/],
  ['cradle rails running into the corner posts', { cradleLen: 200 }, undefined, /run into the corner posts/],
  ['a cradle bolt pitch overhanging the rail ends', { cradleBoltPitch: 90 }, undefined, /end bolts hang off the ends/],
  // The lid: its head ducts inside the heads' own cut, its rear columns, its storage opening.
  ['a lid face cutout grown past its head cut', { lidFaceClearance: 3.8 }, undefined, /lid face duct reaches past/],
  ['a lid face duct wall grown past it', { lidFaceBorder: 4 }, undefined, /lid face duct reaches past/],
  ['a negative lid face clearance', { lidFaceClearance: -1 }, undefined, /lid face duct reaches past/],
  ['a negative lid face border', { lidFaceBorder: -1 }, undefined, /lid face duct reaches past/],
  ['a lid switch cutout pushed off its own switch hole', { lidSwitchCut: [1, 1] }, undefined, /pushed off its own switch hole/],
  ["a lid switch cutout reaching the bulkhead's duct", { lidSwitchCut: [25, 40] }, undefined, /switch or bulkhead cutout does not fit/],
  ["a lid bulkhead cutout reaching the switch's duct", { lidSo239CutD: 28 }, undefined, /switch or bulkhead cutout does not fit/],
  ["a head offset walking its bulkhead duct into the switch's", { radioHeadOffset: 108 }, undefined, /switch or bulkhead cutout does not fit/],
  ['a lid storage margin that closes the opening up', { lidStorageMargin: 50 }, undefined, /storage opening does not fit/],
  ['a lid storage margin that starves the cord bar', { lidStorageMargin: 32 }, undefined, /nut pocket meets a cord hole/],
  ['a lid storage margin of nothing', { lidStorageMargin: 0 }, undefined, /storage opening does not fit/],
  ['a lid storage corner bigger than the opening', { lidStorageRound: 39 }, undefined, /storage opening does not fit/],
  ["cord holes crowded into the bar's nut pockets", { lidStorageCordN: 7 }, undefined, /nut pocket meets a cord hole/],
  ['a bar section too slight for its nut pocket', { lidStorageBarSize: 6 }, undefined, /nut pocket does not fit its section/],
  ["a cord hole wider than the bar's section", { lidStorageCordD: 9 }, undefined, /lid storage bar/],
  ['a storage bar too wide for its rail', { lidStorageBarSize: 26 }, undefined, /lid storage bar/],
  ['a lid bay with no post body left between the spigots', { lidHeight: 19 }, undefined, /shorter than the spigots/],
  ["flared feet too tall for the lid's blades", {}, undefined, /shorter than their two flared feet/, { footHeight: 15 }],
  // The rings.
  ["a side block running into the G90 window's corner arc", { g90SideBlockLen: 60 }, (b) => b.g90Retainer(), /side block does not fit/],
  ['a side block standing over a G90 side bore', { g90SideBlockLen: 40 }, (b) => b.g90Retainer(), /side block does not fit/],
  ['a side block offset onto a G90 side bore', { g90SideBlockOffset: 3 }, (b) => b.g90Retainer(), /side block does not fit/],
  ['an offset side block run long onto a G90 side bore', { g90SideBlockLen: 30 }, (b) => b.g90Retainer(), /side block does not fit/],
  ['a retainer too thin for its side bores', { g90RetainerThickness: 5 }, (b) => b.g90Retainer(), /through its short sides/],
  ['a side head recess deeper than the band', { retainerSideCboreDepth: 9 }, (b) => b.g90Retainer(), /through its short sides/],
  ['a G90 rebate meeting the ear counterbores', { g90RebateDepth: 5 }, undefined, /rebate and an ear counterbore would meet/],
  ['an RT95 rebate meeting the ear counterbores', { rt95RebateDepth: 5 }, undefined, /rebate and an ear counterbore would meet/],
  ['a retainer corner pinching the band', { retainerOuterRound: 12 }, (b) => b.g90Retainer(), /outer corner is cut on a radius/],
  ['a retainer corner cut on a negative radius', { retainerOuterRound: -1 }, (b) => b.g90Retainer(), /outer corner is cut on a radius/],
  ['a retainer band too narrow for its ear holes', { retainerWidth: 6 }, undefined, /ear hole leaves too little material/],
  ["a retainer reaching its vent block's holes", { retainerWidth: 10 }, undefined, /reaches its vent block's holes/],
  ["a G90 side bore running into the corner arc", { g90SideHoleY: 21 }, undefined, /G90 side bore does not fit/],
  ['a G90 side bore running into an ear hole', { g90SideHoleY: 24 }, undefined, /G90 side bore does not fit/],
  ["an RT95 lug running into the window's corner arc", { rt95LugX: 57 }, undefined, /RT95 lug does not fit/],
  ['an RT95 lug fatter than its ring', { retainerLugD: 13 }, undefined, /RT95 lug does not fit/],
  ["an RT95 face bore running into the window's corner arc", { rt95FaceHoleX: 58 }, undefined, /RT95 face bore runs off/],
  ["an RT95 face bore running into the hump's ramp", { rt95FaceHoleX: 38 }, undefined, /RT95 face bore runs off/],
  ['an RT95 face recess too wide for its ring', { retainerFaceCboreD: 11 }, (b) => b.rt95Retainer(), /through its long side/],
  ['an RT95 face recess deeper than the band', { retainerFaceCboreDepth: 9 }, (b) => b.rt95Retainer(), /through its long side/],
  // The SB50's ring: its through holes, its ear reliefs.
  ["an SB50 through hole running off its ring's deck face", { sb50ThroughGap: 32 }, (b) => b.sb50Retainer(), /through hole at that height/],
  ["an SB50 nut pocket running out through its ring's free end", { sb50ThroughFromFreeEnd: 4 }, (b) => b.sb50Retainer(), /through hole at that height/],
  ['an SB50 head recess cut deeper than its band', { sb50ThroughCboreDepth: 10 }, (b) => b.sb50Retainer(), /recess that does not fit the band/],
  ['an SB50 nut pocket breaking into the window', { sb50ThroughNutDepth: 10 }, (b) => b.sb50Retainer(), /recess that does not fit the band/],
  ['an SB50 ear relief breaking into the window', { sb50BoltOffset: 4 }, undefined, /SB50 ear relief does not fit/],
  ["an SB50 ear relief wrapping the band's corner", { sb50EarReliefD: 8 }, undefined, /SB50 ear relief does not fit/],
  ['an SB50 ear relief running out through the deck face', { sb50EarNutFromDeck: 0 }, (b) => b.sb50Retainer(), /ear relief does not fit the ring/],
  ['an SB50 ear nut pocket deeper than its relief', { sb50EarNutDepth: 40 }, (b) => b.sb50Retainer(), /ear relief does not fit the ring/],
  ['an SB50 through hole running into an ear hole', { sb50ThroughHoles: [[13, 10], [13, 20]] }, undefined, /SB50 through hole does not fit/],
  ["an SB50 through hole running into the window's corner arc", { sb50ThroughHoles: [[18, 10], [18, 20]] }, undefined, /SB50 through hole does not fit/],
  // The G90's mount.
  ["an adapter plate bore running off the slab's edge", { g90MountBase: 133 }, (b) => b.g90Mount(), /leaves too little slab outboard/],
  ['an adapter plate bore running off the end of its slab', { cradleBoltPitch: 86 }, (b) => b.g90Mount(), /runs off the end of its slab/],
  ['a G90 mount wider than its cradle gives it', { g90MountBase: 143 }, undefined, /G90's mount is wider than its cradle/],
  ['a radio bolt pattern running off its adapter plate', { g90RadioPattern: [96, 180] }, (b) => b.g90Mount(), /runs off the adapter plate/],
  ['a radio bolt pattern offset off its adapter plate', { g90RadioOffset: [7, -17] }, (b) => b.g90Mount(), /runs off the adapter plate/],
  ['a standoff fouling the cradle bolt head beside it', { adapterBossD: 24, g90MountLen: 200 }, (b) => b.g90Mount(), /fouls the cradle bolt head/],
  ['a standoff too tight round its through hole', { adapterBossD: 4 }, (b) => b.g90Mount(), /too tight round its through hole/],
  ['standoffs shorter than the bolt heads beside them', { adapterBossH: 2 }, (b) => b.g90Mount(), /shorter than the cradle bolt heads/],
  ['standoffs too close together to hollow between', { g90RadioPattern: [19, 138] }, (b) => b.g90Mount(), /too close together to hollow/],
  ['a radio bolt landing on a cradle rail', { g90RadioPattern: [125, 138] }, undefined, /radio bolt lands on a cradle rail/],
  ['a radio bolt offset onto a cradle rail', { g90RadioOffset: [8, -5.5] }, undefined, /radio bolt lands on a cradle rail/],
  // The RT95's mount.
  ['an RT95 mount upstand too thin to carry the pivot', { rt95BodyFit: 8.5 }, (b) => b.rt95Mount(), /upstand is too thin/],
  ['an RT95 mount pivot bored into its own slab', { rt95MountPivotZ: 9 }, (b) => b.rt95Mount(), /pivot bore runs into the slab/],
  ['an RT95 mount pivot recess leaving no upstand behind it', { rt95MountPivotCboreDepth: 9 }, (b) => b.rt95Mount(), /pivot recess leaves too little upstand/],
  ['an RT95 mount pivot recess breaking out of its crown', { rt95MountPivotCboreD: 19 }, (b) => b.rt95Mount(), /crown too tight/],
  ['a narrower RT95 mount slab under its pivot recess', { rt95MountBase: 133 }, (b) => b.rt95Mount(), /pivot recess leaves too little upstand/],
  ['an RT95 mount bolt head fouling the upstand over its row', { rt95MountDepth: 60 }, (b) => b.rt95Mount(), /bolt head fouls the upstand/],
  ['an RT95 mount upstand flaring out over its slab', { rt95MountDepth: 15 }, (b) => b.rt95Mount(), /shallower than their crowns are wide/],
  ['an RT95 mount slab wider than its cradle gives it', { rt95MountBase: 143 }, undefined, /RT95 mount's slab is wider than its cradle/],
  ['an RT95 mount standing into the deck', { rt95MountPivotZ: 100 }, undefined, /upstands stand into the deck/],
];

/** The other side of the bounds above: the furthest each can go and still build. */
const fits: [string, Partial<GoBoxParams>, Part | undefined, Partial<RigframeParams>?][] = [
  ['the go box as built', {}, undefined],
  ['the widest lid face cutout that still fits', { lidFaceClearance: 3.7 }, lidTop],
  ['the widest lid switch cutout that still fits', { lidSwitchCut: [23, 40] }, lidTop],
  ['the widest lid bulkhead cutout that still fits', { lidSo239CutD: 26 }, lidTop],
  ['the widest lid storage margin that still leaves an opening', { lidStorageMargin: 30 }, lidTop],
  ['the largest lid storage corner that still fits', { lidStorageRound: 38 }, lidTop],
  ["the most cord holes the bar's nut pockets leave room for", { lidStorageCordN: 6 }, (b) => b.lidStorageBar()],
  ["the furthest head offset the lid's rear columns allow", { radioHeadOffset: 106 }, lidTop],
  ['a lid bay one spigot deeper than the shortest', { lidHeight: 20 }, (b) => b.lidBottomPlate(0)],
  ["feet that do fit the lid's blades", {}, (b) => b.lidJoinedPost(), { footHeight: 14 }],
  ["a retainer cut on the uniform band's corner", { retainerOuterRound: 9.5 }, (b) => b.g90Retainer()],
];

describe('go box: placement checks', () => {
  for (const [what, overrides, part, message, frame] of caught) {
    test(`${what} is caught`, () => {
      assert.throws(
        () => {
          const b = design(overrides, frame);
          part?.(b);
        },
        (e: unknown) => e instanceof DesignError && message.test(e.message),
      );
    });
  }
  for (const [what, overrides, part, frame] of fits) {
    test(`${what} builds`, () => {
      const b = design(overrides, frame);
      const shape = part?.(b) as Shape3D | undefined;
      if (shape) assert.equal(getSolids(shape).length, 1);
    });
  }
});

// ---------------------------------------------------------------------------
// The printed parts, in closed form
// ---------------------------------------------------------------------------

describe('go box: the printed parts', () => {
  const v = volumes(goBox);
  const r = goBox.radios;
  const ring = (win: readonly [number, number], w: number): [number, number] => [win[0] + 2 * w, win[1] + 2 * w];
  const strapEnd = goBox.batteryStrapRowOffset + g.radioBoltD / 2 + g.strapEnd;
  const rt95End = goBox.rt95MountRowOffset + g.radioBoltD / 2 + g.strapEnd;
  const cases: [string, () => Shape3D, readonly number[], number][] = [
    ["the RT95's ring rings its traced window", () => goBox.rt95Retainer(), [...ring(r.rt95Win, g.retainerWidth), g.rt95RetainerThickness], v.rt95Retainer],
    ["the G90's ring rings its window, its blocks hanging past its free end", () => goBox.g90Retainer(), [...ring(r.g90Win, g.retainerWidth), g.g90SideBlockThickness], v.g90Retainer],
    ["the SB50's ring rings its window, bored across and relieved", () => goBox.sb50Retainer(), [...ring(goBox.sb50Win, g.sb50RetainerWidth), g.sb50RetainerThickness], v.sb50Retainer],
    ['the battery strap spans the cell between its rib tie-downs', () => goBox.batteryStrap(), [goBox.batteryStrapW, 2 * strapEnd, goBox.batteryStrapH + g.strapT], v.batteryStrap],
    ['the G90 mount spans its cradle between the two columns', () => goBox.g90Mount(), [goBox.g90MountBase, goBox.g90MountLen, g.adapterT + g.adapterBossH], v.g90Mount],
    ['the RT95 mount spans its cradle between the two columns', () => goBox.rt95Mount(), [goBox.rt95MountBase, 2 * rt95End, goBox.rt95MountPivotZ + g.rt95MountCrown], v.rt95Mount],
    ['the RT95 face coupon carries its traced window, its ears and its pocket', () => goBox.rt95FaceCoupon(), [...goBox.rt95FaceCouponSize, t], v.rt95FaceCoupon],
    ['the G90 face coupon carries its window, its ears, the wedge, the notches and its pocket', () => goBox.g90FaceCoupon(), [...goBox.g90FaceCouponSize, t], v.g90FaceCoupon],
    ['the SB50 face coupon carries its window, its bolts and its pocket', () => goBox.sb50FaceCoupon(), [...goBox.sb50FaceCouponSize, t], v.sb50FaceCoupon],
    ['a cord bar carries its bolts, their nuts and its cord holes', () => goBox.lidStorageBar(), [g.lidStorageBarSize, goBox.lidStorageBarLen, g.lidStorageBarSize], v.lidStorageBar],
  ];
  for (const [what, build, box, volume] of cases) {
    test(what, () => {
      const shape = build();
      assert.equal(getSolids(shape).length, 1);
      nearAll(size(shape), box);
      near(vol(shape), volume);
    });
  }
});

// ---------------------------------------------------------------------------
// The frame: every column bored through, every post keyed into both plates
// ---------------------------------------------------------------------------

describe('go box: the frame', () => {
  const plates = () => [...goBox.frame.regions.map((_, i) => goBox.bottomPlate(i)), ...goBox.frame.regions.map((_, i) => translate(goBox.deck(i), [0, 0, H - t]))];
  test('one rod per column passes clean through the floor, the posts and the deck', () => {
    const rods = goBox.frame.fastenerCenters.map(([x, y]) => cylinder(p.boltDiameter / 2, H + 2, { at: [x, y, -1] }));
    const posts = goBox.frame.placePosts(t).map((pl) => pl.shape);
    empty(shared(all([...plates(), ...posts]), all(rods)), 'frame ∩ rods');
  });

  // What is left of the posts inside the two plates' bands, the plates taken back out: the twelve
  // spigots, each its post's own section, only if every pocket lands under its post. The floor end
  // takes the finished floor, so a rib filling a pocket back in shows; the deck end its slab.
  const s = p.postSize;
  const cornerArea =
    s * s - p.cornerInnerChamfer ** 2 / 2 - (1 - Math.PI / 4) * p.plateCornerRadius ** 2 - circle(goBox.frame.dims.postBoreD);
  const bladeArea = 2 * s * p.postThin - 2 * circle(goBox.frame.dims.postBoreD);
  const spigots = 2 * (4 * cornerArea + 2 * bladeArea) * p.postRebateDepth;
  const band = (z: number) => boxBetween(-0.01, -0.01, z, p.boxWidth + 0.01, p.boxDepth + 0.01, z + t);
  /** The posts inside the two plates' bands, those plates taken back out. */
  const inBands = (posts: readonly Shape3D[], top: number, floor: Shape3D[], over: Shape3D[]) =>
    unwrap(cut(common(all(posts), all([band(0), band(top)])), all([...floor, ...over]), { unsafe: true }));
  test("every post seats in both plates' rebates", () => {
    const ends = inBands(
      goBox.frame.placePosts(t).map((pl) => pl.shape),
      H - t,
      goBox.frame.regions.map((_, i) => goBox.bottomPlate(i)),
      goBox.frame.regions.map((_, i) => translate(goBox.deckSlab(i), [0, 0, H - t])),
    );
    nearAll(size(ends), [p.boxWidth, p.boxDepth, H - 2 * t + 2 * p.postRebateDepth]);
    near(vol(ends), spigots);
  });
  test("every lid post seats in both lid plates' rebates", () => {
    const top = g.lidHeight - t;
    const ends = inBands(
      goBox.frame.placePosts(t, goBox.lidPostHeight).map((pl) => pl.shape),
      top,
      goBox.frame.regions.map((_, i) => goBox.lidBottomPlate(i)),
      goBox.frame.regions.map((_, i) => translate(goBox.lidTopPlate(i), [0, 0, top])),
    );
    nearAll(size(ends), [p.boxWidth, p.boxDepth, g.lidHeight - 2 * t + 2 * p.postRebateDepth]);
    near(vol(ends), spigots);
  });
});

// ---------------------------------------------------------------------------
// The mounts on the floor, and the SB50's ring under the deck
// ---------------------------------------------------------------------------

describe('go box: the mounts where they go', () => {
  const floor = () => all(goBox.floorPlates().map((part) => part.shape));
  /** A rod down every hole of a cradle, through the plate and the part on it. */
  const cradleRods = (side: number, h: number) =>
    all(goBox.cradleColumns(side).flatMap((x) => goBox.cradleRows.map((y) => cylinder(M3_SHANK / 2, h + 2, { at: [x, y, -1] }))));

  test('the G90 mount clears the floor it bolts to', () => {
    empty(shared(goBox.placeG90Mount(), floor()), 'mount ∩ floor');
  });
  test("every G90 mount cradle hole lines up with the plate's", () => {
    empty(shared(all([goBox.placeG90Mount(), floor()]), cradleRods(-1, t + g.adapterT)), 'mount and floor ∩ rods');
  });
  test('every G90 radio bolt has room for its nut under the plate', () => {
    const nuts = goBox.g90RadioBolts().map(([x, y]) => cylinder(goBox.tieDownNutAf / Math.cos(Math.PI / 6) / 2, t + 2, { at: [x, y, -1] }));
    empty(shared(floor(), all(nuts)), 'floor ∩ nuts');
  });
  test('the RT95 mount clears the floor it bolts to', () => {
    empty(shared(goBox.placeRt95Mount(), floor()), 'mount ∩ floor');
  });
  // The whole rail is rodded: the four rows left over are free only if the slab stops short of them.
  test("every RT95 mount hole lines up with its cradle's", () => {
    empty(shared(all([goBox.placeRt95Mount(), floor()]), cradleRods(1, t + g.rt95MountFloor)), 'mount and floor ∩ rods');
  });
  // The M5 cap screws the pivot's recesses are cut for, at maximum material (ISO 4762: 8.5 across,
  // 5.0 tall), each head flush with its upstand's face.
  test('both RT95 pivot screws seat in their recesses', () => {
    const [cx, cy] = goBox.rt95MountAt;
    const z = t + goBox.rt95MountPivotZ;
    const screws = [-1, 1].flatMap((sx) => {
      const face = cx + (sx * goBox.rt95MountBase) / 2;
      return [
        cylinder(8.5 / 2, 5, { at: [face, cy, z], axis: [-sx, 0, 0] }),
        cylinder(5 / 2, goBox.rt95MountBase / 2, { at: [face, cy, z], axis: [-sx, 0, 0] }),
      ];
    });
    empty(shared(goBox.placeRt95Mount(), all(screws)), 'mount ∩ screws');
  });
  test('the SB50 ring clears the posts under the deck', () => {
    empty(shared(goBox.placeSb50Retainer(), all(goBox.frame.placePosts(t).map((pl) => pl.shape))), 'ring ∩ posts');
  });
});

// ---------------------------------------------------------------------------
// The lid frame
// ---------------------------------------------------------------------------

describe('go box: the lid frame', () => {
  const top = g.lidHeight - t;
  const lidTops = () => all(goBox.frame.regions.map((_, i) => translate(goBox.lidTopPlate(i), [0, 0, top])));
  const lidRest = () =>
    all([
      ...goBox.frame.placePosts(t, goBox.lidPostHeight).map((pl) => pl.shape),
      ...goBox.frame.regions.map((_, i) => goBox.lidBottomPlate(i)),
    ]);
  const bars = () => all(goBox.placeLidStorageBars().map((bar) => translate(bar, [0, 0, top])));

  // A prism up each of the deck's own windows, and up the switch's and the bulkheads' bores:
  // the lid plate as fitted meets none of them. Turned over the wrong way, or translated rather
  // than turned, the cuts land in the wrong place or the RT95's hump on the wrong edge.
  test('both heads, the switch and both bulkheads pass the lid plate', () => {
    const fitted = goBox.turnOver(lidTops(), H + g.lidHeight);
    const columns = [
      ...[goBox.heads.rt95, goBox.heads.g90].map((h) => translate(faceWindow(h.deckWin, g.lidHeight, g.radioWinRound, h.profile), [...h.at, H])),
      cylinder(g.switchHoleD / 2, g.lidHeight, { at: [...g.switchHoleAt, H] }),
      ...goBox.so239At.map(([x, y]) => cylinder(g.so239BoreD / 2, g.lidHeight, { at: [x, y, H] })),
    ];
    empty(shared(fitted, all(columns)), 'lid plate ∩ columns');
  });
  // A duct adds material across the bay, so it has to clear the posts and the far plate.
  test("the lid's ducts cross the bay clear of the posts and the far plate", () => {
    const ducts = all(goBox.lidFaceDucts().map((duct) => translate(duct, [0, 0, top])));
    empty(shared(ducts, lidRest()), 'ducts ∩ posts and far plate');
  });
  test('both cord bars clear the rest of the lid frame', () => {
    empty(shared(bars(), all([lidRest(), lidTops()])), 'bars ∩ lid frame');
  });
  test('every cord bar bolt passes through the bar and the plate', () => {
    const rods = goBox.lidStorageBarAt.flatMap(([x, y]) =>
      [-1, 1].map((sy) =>
        goBox.turnOver(cylinder(M3_SHANK / 2, t + g.lidStorageBarSize + 2, { at: [x, y + sy * goBox.lidStorageBarBoltRow, -1] }), g.lidHeight),
      ),
    );
    empty(shared(all([bars(), lidTops()]), all(rods)), 'bars and plate ∩ rods');
  });
  // The bars are sunk as far as they go before the pocket buries their cord holes.
  test('the plate closes over no cord hole', () => {
    const reach = 4 * g.lidStorageBarSize;
    const rods = goBox.lidStorageBarAt.flatMap(([x, y]) =>
      goBox.lidStorageCordRows.map((cy) =>
        goBox.turnOver(
          cylinder(g.lidStorageCordD / 2, reach, {
            at: [x - reach / 2, y + cy, g.lidStorageBarSize / 2 - goBox.lidStorageBarRebateDepth],
            axis: [1, 0, 0],
          }),
          0,
        ),
      ),
    );
    empty(shared(all(goBox.frame.regions.map((_, i) => goBox.lidTopPlate(i))), all(rods)), 'plate ∩ cord rods');
  });
});

// ---------------------------------------------------------------------------
// The bill of materials
// ---------------------------------------------------------------------------

describe('go box: the bill of materials', () => {
  const rows = (b: GoBox) => new Map(b.bom().map((row) => [row.part, row]));
  const qty = (b: GoBox, part: string) => rows(b).get(part)?.qty;
  const length = (b: GoBox, part: string) => rows(b).get(part)?.length;

  test('it counts every part and fastener the layout and the mounts call for', () => {
    const counts = {
      'top-plate': 2,
      'bottom-plate': 2,
      post: 4,
      'joined-post': 2,
      'lid-top-plate': 2,
      'lid-bottom-plate': 2,
      'lid-post': 4,
      'lid-joined-post': 2,
      'column-bolt': 8,
      'column-nut': 8,
      'lid-column-bolt': 8,
      'lid-column-nut': 8,
      'g90-mount-bolt': 12,
      'rt95-mount-bolt': 4,
      'strap-bolt': 4,
      'tie-down-nut': 20,
      'rt95-ear-bolt': 4,
      'g90-ear-bolt': 4,
      'ear-nut': 8,
      'sb50-through-bolt': 2,
      so239: 2,
    };
    for (const [part, n] of Object.entries(counts)) assert.equal(qty(goBox, part), n, part);
  });
  // The lengths are the ones the OpenSCAD model's README derives by hand: M5 × 110 over the
  // stack, M3 × 14 up the SB50 relief, M4 × 25 across its ring.
  test('it works out every screw length from the geometry', () => {
    const lengths = {
      'column-bolt': 109.5,
      'lid-column-bolt': 40.5,
      'g90-mount-bolt': 12,
      'rt95-mount-bolt': 16,
      'strap-bolt': 11,
      'g90-radio-bolt': 11.4,
      'rt95-pivot-screw': 3.8,
      'rt95-ear-bolt': 15.7,
      'g90-ear-bolt': 10.2,
      'rt95-face-screw': 8.32262,
      'g90-side-screw': 6.4,
      'sb50-ear-bolt': 13.7,
      'sb50-through-bolt': 24.9,
    };
    for (const [part, mm] of Object.entries(lengths)) near(length(goBox, part)!, mm, 1e-5);
    for (const row of goBox.bom()) {
      if (/bolt|screw/.test(row.part)) assert.ok(row.length !== undefined && row.length > 0, `${row.part} carries a length`);
    }
    assert.match(rows(goBox).get('column-bolt')!.note, /M5 × 110/);
    assert.match(rows(goBox).get('lid-column-bolt')!.note, /M5 × 45/);
    assert.match(rows(goBox).get('sb50-ear-bolt')!.note, /M3 × 14/);
    assert.match(rows(goBox).get('sb50-through-bolt')!.note, /M4 × 25/);
  });
  test('every count follows the cradles: two fewer rows, four fewer tie-downs', () => {
    const b = design({ cradleRowsN: 4 });
    assert.deepEqual(
      ['g90-mount-bolt', 'rt95-mount-bolt', 'strap-bolt', 'tie-down-nut'].map((part) => qty(b, part)),
      [8, 4, 4, 16],
    );
  });
  test('a thicker mount slab lengthens its own screws and no others', () => {
    const b = design({ adapterT: 6 });
    near(length(b, 'g90-mount-bolt')!, 14);
    near(length(b, 'rt95-mount-bolt')!, 16);
    near(length(b, 'strap-bolt')!, 11);
  });
  test("a deeper RT95 ring lengthens the RT95's ear screws only", () => {
    const b = design({ rt95RetainerThickness: 14 });
    near(length(b, 'rt95-ear-bolt')!, 19.7);
    near(length(b, 'g90-ear-bolt')!, 10.2);
  });
});
