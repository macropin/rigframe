/**
 * The bolt-on mounts: the POSITIVE parts that bolt onto a library part, where
 * ./radios.ts brings the negatives cut from one.
 *
 * Every builder here is a separately printed part, and every dimension comes from
 * the pattern it bolts to — the cutouts in ./radios.ts, or the tray and cradle the
 * caller passes in — so a mount and its pattern cannot drift apart. Nothing here is
 * placed: ./go-box.ts places them.
 *
 * Units: millimetres, each part in its own frame, as it prints unless said.
 */
import { cylinder, edgeFinder, fillet, getBounds, rotate, translate, unwrap, type Shape3D, type ValidSolid } from 'brepjs';
import {
  boxBetween,
  check,
  cutTools,
  fuseSolids,
  hexagonOutline,
  Outline,
  prism,
  type Point,
  type Rect,
  type Vec2,
} from 'brepjs-rigframe';

import { EPS, roundConvex, roundedRect, type RadioParams, type Radios } from './radios.js';

export interface MountParams {
  /** A retainer ring's band, along a straight side. */
  readonly retainerWidth: number;
  /** A ring's depth, printed flat. Every ring here takes its own. */
  readonly retainerThickness: number;
  /** Least material a bore may leave either side of it. */
  readonly retainerWallMin: number;
  /**
   * A ring's outer corner radius, on its own rather than following the opening's.
   * Capped at the opening's corner plus the band, where the band is uniform.
   */
  readonly retainerOuterRound: number;
  /**
   * A bore driven in through a ring's short side takes an M2 socket cap screw (ISO
   * 4762: 3.8 across, 2.0 tall), its head recessed into the outer face: +0.5 across
   * for play, +0.2 down so it sinks below the face.
   */
  readonly retainerSideBoltD: number;
  readonly retainerSideCboreD: number;
  readonly retainerSideCboreDepth: number;
  /**
   * ⚠ The wall a side recess may leave above and below it, under retainerWallMin on
   * purpose: a side screw only bears laterally on the head, so it carries no load.
   */
  readonly retainerSideWallMin: number;
  /** A bore driven in through a ring's long face takes an M3, its head recessed the same way: +0.5 across, +0.2 down. */
  readonly retainerFaceCboreD: number;
  readonly retainerFaceCboreDepth: number;
  /**
   * A lug: a round boss standing off a ring's inner face, the trap a radio's own front
   * cradle uses, measured off one — the shank 0.5 fatter and standing 0.5 further
   * proud than measured, its free end rounded over by `retainerLugRound`.
   */
  readonly retainerLugD: number;
  readonly retainerLugH: number;
  readonly retainerLugRound: number;
  /** Fit clearance round a ring's outline where a plate is pocketed to take it, per side. */
  readonly retainerRebateClearance: number;
  /** The RT95's ring: deep, carrying two lugs on one long face and two M3 bores through the other. */
  readonly rt95RetainerThickness: number;
  readonly rt95LugX: number;
  readonly rt95FaceHoleX: number;
  /** How deep the deck's underside is pocketed to the RT95's ring: enough to key it. */
  readonly rt95RebateDepth: number;
  /** The G90's ring: four M2 bores through its short sides, and a block standing off each. */
  readonly g90RetainerThickness: number;
  readonly g90SideHoleY: number;
  readonly g90RebateDepth: number;
  /**
   * ⚠ The block on each short inner face of the G90's ring — the flat the head lands
   * against: along the side, through the ring's thickness from the plate face, and
   * how far it stands into the window. Measured off the radio in hand, as is the
   * offset of both towards the +y long side.
   */
  readonly g90SideBlockLen: number;
  readonly g90SideBlockThickness: number;
  readonly g90SideBlockH: number;
  readonly g90SideBlockOffset: number;
  /** The battery strap's band, everywhere; the material beyond its outermost bore; the wall a bore leaves. */
  readonly strapT: number;
  readonly strapEnd: number;
  readonly strapWallMin: number;
  /** The adapter plate a radio body bolts down to: slab, and a standoff at each of the radio's holes. */
  readonly adapterT: number;
  readonly adapterBossD: number;
  readonly adapterBossH: number;
  /**
   * ⚠ Least material a bore may leave beside it in a part standing on a cradle: under
   * retainerWallMin, as all the tray leaves. A bore there only locates the part.
   */
  readonly mountWallMin: number;
  /**
   * The RT95's U-bracket, its section off a measured part: the slab, and the crown
   * round the pivot. The measured upstands cover 40 of the body; the go box cuts its
   * own to the cradle rows it stands between.
   */
  readonly rt95MountFloor: number;
  /** The pivot's axis off the slab's underside. Default: the set hanging 18 above the slab's top face. */
  readonly rt95MountPivotZ?: number | undefined;
  readonly rt95MountCrown: number;
  /** ⚠ The radio's own M5 side screw: its clearance hole, and its head's recess (ISO 4762: 8.5 across, 5.0 tall, +0.5 and +0.2). */
  readonly rt95MountPivotD: number;
  readonly rt95MountPivotCboreD: number;
  readonly rt95MountPivotCboreDepth: number;
}

export const mountDefaults: MountParams = {
  retainerWidth: 8,
  retainerThickness: 4,
  retainerWallMin: 1.2,
  retainerOuterRound: 4,
  retainerSideBoltD: 2.4,
  retainerSideCboreD: 4.3,
  retainerSideCboreDepth: 2.2,
  retainerSideWallMin: 0.8,
  retainerFaceCboreD: 6,
  retainerFaceCboreDepth: 3.2,
  retainerLugD: 6,
  retainerLugH: 3.5,
  retainerLugRound: 1,
  retainerRebateClearance: 0.2,
  rt95RetainerThickness: 10,
  rt95LugX: 47.5,
  rt95FaceHoleX: 44,
  rt95RebateDepth: 1.5,
  g90RetainerThickness: 6,
  g90SideHoleY: 17.5,
  g90RebateDepth: 3,
  g90SideBlockLen: 27,
  g90SideBlockThickness: 10.25,
  g90SideBlockH: 2,
  g90SideBlockOffset: 1,
  strapT: 3,
  strapEnd: 3,
  strapWallMin: 1.2,
  adapterT: 4,
  adapterBossD: 10,
  adapterBossH: 5,
  mountWallMin: 0.8,
  rt95MountFloor: 8,
  rt95MountCrown: 10,
  rt95MountPivotD: 5.4,
  rt95MountPivotCboreD: 9,
  rt95MountPivotCboreDepth: 5.2,
};

const cos30 = Math.cos(Math.PI / 6);

// ---------------------------------------------------------------------------
// The face retainer
// ---------------------------------------------------------------------------

/**
 * A retainer ring: the band that clamps a head (or the SB50) into its deck window,
 * on the deck's underside, pulled up against it by the ear screws. Its opening is
 * the window; its band is `w` wide along every straight side. Printed flat, z = 0..t;
 * z = t is the face that lands on the plate.
 */
export interface RetainerSpec {
  /** The window it rings: the fit to the face. */
  readonly win: Vec2;
  /** The ear positions: the pattern the deck is bored on. */
  readonly holes: readonly Vec2[];
  readonly holeD: number;
  readonly w: number;
  readonly t: number;
  /** The opening's corner radius, and the band's outer one. */
  readonly r: number;
  readonly outerR: number;
  readonly wallMin: number;
  /** y offsets of bores driven in through each short side at half the depth, a recess in the outer face. */
  readonly sideHoles?: readonly number[];
  readonly sideD?: number;
  readonly sideCboreD?: number;
  readonly sideCboreDepth?: number;
  readonly sideWallMin?: number;
  /** x offsets of bores driven in through the +y long side at half the depth, a recess in the outer face. */
  readonly faceHoles?: readonly number[];
  readonly faceCboreD?: number;
  readonly faceCboreDepth?: number;
  /**
   * Bores right through the ring along x, each [y, z]: across both short sides and
   * the window, a head counterbore in the -x face and a nut pocket in the +x one. A
   * counterbore as deep as the band runs right through it, so the head lands on the
   * body held in the ring.
   */
  readonly throughHoles?: readonly Vec2[];
  readonly throughD?: number;
  readonly throughCboreD?: number;
  readonly throughCboreDepth?: number;
  readonly throughNutAf?: number;
  readonly throughNutDepth?: number;
  /**
   * A relief bored up each ear from the free end (z = 0), `earReliefDepth` of the way to
   * the deck face, with a hex nut pocket at its end: the screw then spans only the ring
   * left above it. The pocket is turned so a flat faces the band's outer edge.
   */
  readonly earReliefD?: number;
  readonly earReliefDepth?: number;
  readonly earNutAf?: number;
  readonly earNutDepth?: number;
  /** x offsets of lugs standing off the -y long inner face at half the depth. */
  readonly lugs?: readonly number[];
  readonly lugD?: number;
  readonly lugH?: number;
  readonly lugRound?: number;
  /**
   * A block standing off each short inner face: `sideBlockLen` along it, `sideBlockH`
   * into the window, `sideBlockT` deep from the plate face (z = t), centred
   * `sideBlockOffset` off the centreline towards +y.
   */
  readonly sideBlockLen?: number;
  readonly sideBlockT?: number;
  readonly sideBlockH?: number;
  readonly sideBlockOffset?: number;
  /** The opening as an outline, for a face that is not a rectangle; `win` is its bounding box. */
  readonly profile?: readonly Point[] | undefined;
}

/** A lug standing up from the origin along +z, its free end rounded over. */
function lug(d: number, h: number, round: number): ValidSolid {
  const shank = cylinder(d / 2, h);
  if (round <= 0) return shank;
  const top = edgeFinder()
    .when((e) => {
      const b = getBounds(e);
      return Math.abs(b.zMin - h) < 1e-6 && Math.abs(b.zMax - h) < 1e-6;
    })
    .findAll(shank);
  return unwrap(fillet(shank, top, round));
}

/** A hex nut pocket `af` across the flats, `depth` deep from z = z0, a corner along +x turned by `turn`°. */
function nutPocket(af: number, z0: number, depth: number, turn = 0): ValidSolid {
  return prism(hexagonOutline(af).rotate(turn).drawing(), z0, depth);
}

export function faceRetainer(s: RetainerSpec): ValidSolid {
  const { win, w, t, r } = s;
  const sideHoles = s.sideHoles ?? [];
  const faceHoles = s.faceHoles ?? [];
  const throughHoles = s.throughHoles ?? [];
  const sideD = s.sideD ?? 0;
  const sideCboreD = s.sideCboreD ?? 0;
  const sideCboreDepth = s.sideCboreDepth ?? 0;
  const faceCboreD = s.faceCboreD ?? 0;
  const faceCboreDepth = s.faceCboreDepth ?? 0;
  const throughD = s.throughD ?? s.holeD;
  const throughCboreD = s.throughCboreD ?? 0;
  const throughCboreDepth = s.throughCboreDepth ?? 0;
  const throughNutAf = s.throughNutAf ?? 0;
  const throughNutDepth = s.throughNutDepth ?? 0;
  const reliefD = s.earReliefD ?? 0;
  const reliefDepth = s.earReliefDepth ?? 0;
  const earNutAf = s.earNutAf ?? 0;
  const earNutDepth = s.earNutDepth ?? 0;
  const blockLen = s.sideBlockLen ?? 0;
  const blockOffset = s.sideBlockOffset ?? 0;

  // Past r + w the outer arc's centre falls inboard of the opening's and the corner is the
  // band's thinnest part; a negative radius is not a corner at all.
  check(
    s.outerR >= 0 && s.outerR <= r + w,
    "a face retainer's outer corner is cut on a radius that does not fit its band: larger than the opening's corner plus the band width, so the band pinches at a corner, or negative (hold retainerOuterRound between 0 and that sum)",
  );
  // A bore through a side runs at half the depth, so the ring has to leave material above and
  // below it and its head recess, and the recess has to stop short of the window.
  check(
    faceHoles.length === 0 ||
      (t - s.holeD >= 2 * s.wallMin && t - faceCboreD >= 2 * s.wallMin && faceCboreDepth < w),
    'a face retainer is too thin for the bores driven in through its long side, or for the head recesses they carry: too little material above and below one, or a recess cut deeper than the band is wide (deepen the ring, or thin retainerFaceCboreD / retainerFaceCboreDepth)',
  );
  check(
    sideHoles.length === 0 ||
      (t - sideD >= 2 * s.wallMin && t - sideCboreD >= 2 * (s.sideWallMin ?? s.wallMin) && sideCboreDepth < w),
    'a face retainer is too thin for the bores driven in through its short sides, or for the head recesses they carry: too little material above and below one, or a recess cut deeper than the band is wide (deepen the ring, or thin retainerSideCboreD / retainerSideCboreDepth)',
  );
  // A through hole sits at its own height, so each is checked on its widest cut: a nut pocket
  // across its corners, which point up the ring.
  const throughW = Math.max(throughD, throughCboreD, throughNutAf / cos30);
  check(
    throughHoles.every(([, z]) => Math.min(z, t - z) - throughW / 2 >= s.wallMin),
    'a face retainer is too thin for a through hole at that height: it leaves too little material above or below it, or above or below one of its recesses (move the hole, deepen the ring, or thin the through counterbore / nut pocket)',
  );
  check(
    throughCboreDepth <= w && throughNutDepth < w,
    "a face retainer's through hole carries a recess that does not fit the band: the head counterbore is cut deeper than the band is wide (at exactly the band's width it goes right through, which is allowed), or the nut pocket opens into the window and leaves its nut nothing to bear on (reduce the recess depth, or widen the band)",
  );
  check(
    reliefDepth === 0 ||
      (reliefDepth < t && earNutDepth <= reliefDepth && Math.max(reliefD, earNutAf / cos30) <= w),
    "a face retainer's ear relief does not fit the ring: it is deeper than the ring is thick, its nut pocket is deeper than the relief itself, or one of the two is wider than the band (reduce the relief depth / nut depth, or thin the relief / nut pocket)",
  );
  // A block stands against the straight part of its short side, clear of the corner arcs and of
  // any side bore's mouth, each taken where the offset puts it.
  check(
    blockLen === 0 ||
      (!s.profile &&
        Math.abs(blockOffset) + blockLen / 2 <= win[1] / 2 - r &&
        sideHoles.every((hy) => Math.abs(hy - blockOffset) - Math.max(sideD, sideCboreD) / 2 >= blockLen / 2)),
    "a face retainer's side block does not fit its short side: it runs off the straight face into the window's corner arc, it stands over a side bore's mouth, or the opening it is placed off is a traced outline rather than the rectangle (shorten g90SideBlockLen, move it with g90SideBlockOffset, or move the bores)",
  );

  const band = prism(roundedRect(win[0] + 2 * w, win[1] + 2 * w, s.outerR), 0, t);
  const opening = s.profile ? roundConvex(s.profile, r).drawing() : roundedRect(win[0], win[1], r);
  const cuts: Shape3D[] = [prism(opening, -EPS, t + 2 * EPS)];
  for (const [x, y] of s.holes) cuts.push(cylinder(s.holeD / 2, t + 2 * EPS, { at: [x, y, -EPS] }));
  if (reliefDepth > 0) {
    for (const [x, y] of s.holes) {
      cuts.push(cylinder(reliefD / 2, reliefDepth - earNutDepth + EPS, { at: [x, y, -EPS] }));
      // Turned 30° off the hexagon's corner-on-x, so a flat faces the band's outer edge.
      cuts.push(translate(nutPocket(earNutAf, reliefDepth - earNutDepth - EPS, earNutDepth + EPS, 30), [x, y, 0]));
    }
  }
  // Side bores run from the window's face out to the ring's outer one; the recess is measured
  // back in from there.
  for (const sx of [-1, 1]) {
    for (const hy of sideHoles) {
      cuts.push(cylinder(sideD / 2, w + 2 * EPS, { at: [sx * (win[0] / 2 - EPS), hy, t / 2], axis: [sx, 0, 0] }));
      cuts.push(
        cylinder(sideCboreD / 2, sideCboreDepth + EPS, {
          at: [sx * (win[0] / 2 + w - sideCboreDepth), hy, t / 2],
          axis: [sx, 0, 0],
        }),
      );
    }
  }
  // A long-face bore starts on the window's centre line: with a traced opening the inner face
  // is not at win[1] / 2, and what the bore crosses on the way is void either way.
  for (const hx of faceHoles) {
    cuts.push(cylinder(s.holeD / 2, win[1] / 2 + w + EPS, { at: [hx, 0, t / 2], axis: [0, 1, 0] }));
    if (faceCboreDepth > 0) {
      cuts.push(
        cylinder(faceCboreD / 2, faceCboreDepth + EPS, { at: [hx, win[1] / 2 + w - faceCboreDepth, t / 2], axis: [0, 1, 0] }),
      );
    }
  }
  // A through hole runs outer face to outer face; its two recesses are measured in from the
  // faces it breaks out of. A counterbore the band's whole width breaks the window face.
  const x0 = -(win[0] / 2 + w + EPS);
  const cboreH = throughCboreDepth + EPS + (throughCboreDepth >= w ? EPS : 0);
  for (const [y, z] of throughHoles) {
    cuts.push(cylinder(throughD / 2, win[0] + 2 * (w + EPS), { at: [x0, y, z], axis: [1, 0, 0] }));
    if (throughCboreDepth > 0) cuts.push(cylinder(throughCboreD / 2, cboreH, { at: [x0, y, z], axis: [1, 0, 0] }));
    if (throughNutDepth > 0) {
      // Built along z, a corner on x; turned so it runs in along -x with a corner up the ring.
      const pocket = rotate(nutPocket(throughNutAf, 0, throughNutDepth + EPS), -90, { axis: [0, 1, 0], at: [0, 0, 0] });
      cuts.push(translate(pocket, [win[0] / 2 + w + EPS, y, z]));
    }
  }
  const parts: Shape3D[] = [cutTools(band, cuts)];
  // The lugs stand in the window, each buried EPS into the band.
  for (const lx of s.lugs ?? []) {
    const boss = rotate(lug(s.lugD ?? 0, (s.lugH ?? 0) + EPS, s.lugRound ?? 0), -90, { axis: [1, 0, 0], at: [0, 0, 0] });
    parts.push(translate(boss, [lx, -(win[1] / 2 + EPS), t / 2]));
  }
  // The side blocks hang from the plate face, so one deeper than the ring reaches past its free end.
  if (blockLen > 0) {
    const h = s.sideBlockH ?? 0;
    const z0 = t - (s.sideBlockT ?? 0);
    const y0 = blockOffset - blockLen / 2;
    const y1 = blockOffset + blockLen / 2;
    parts.push(boxBetween(win[0] / 2 - h, y0, z0, win[0] / 2 + EPS, y1, t));
    parts.push(boxBetween(-win[0] / 2 - EPS, y0, z0, -win[0] / 2 + h, y1, t));
  }
  return fuseSolids(parts);
}

/** What every ring here shares, from the parameters; a ring overrides what it changes. */
export function retainerBase(p: MountParams & RadioParams) {
  return {
    holeD: p.radioBoltD,
    w: p.retainerWidth,
    t: p.retainerThickness,
    r: p.radioWinRound,
    outerR: p.retainerOuterRound,
    wallMin: p.retainerWallMin,
    sideD: p.retainerSideBoltD,
    sideCboreD: p.retainerSideCboreD,
    sideCboreDepth: p.retainerSideCboreDepth,
    sideWallMin: p.retainerSideWallMin,
    faceCboreD: p.retainerFaceCboreD,
    faceCboreDepth: p.retainerFaceCboreDepth,
    lugD: p.retainerLugD,
    lugH: p.retainerLugH,
    lugRound: p.retainerLugRound,
  };
}

/**
 * The RT95's ring: deep, holding its head the way the head's own front cradle does —
 * two lugs on the -y long inner face, two M3 bores through the other facing them —
 * its opening the head's traced outline.
 */
export const rt95Retainer = (p: MountParams & RadioParams, r: Radios): ValidSolid =>
  faceRetainer({
    ...retainerBase(p),
    win: r.rt95Win,
    holes: r.rt95Holes,
    t: p.rt95RetainerThickness,
    lugs: [-p.rt95LugX, p.rt95LugX],
    faceHoles: [-p.rt95FaceHoleX, p.rt95FaceHoleX],
    profile: r.rt95WinProfile,
  });

/** The G90's ring: four M2 bores through its short sides, and a block standing off each. */
export const g90Retainer = (p: MountParams & RadioParams, r: Radios): ValidSolid =>
  faceRetainer({
    ...retainerBase(p),
    win: r.g90Win,
    holes: r.g90Holes,
    t: p.g90RetainerThickness,
    sideHoles: [-p.g90SideHoleY, p.g90SideHoleY],
    sideBlockLen: p.g90SideBlockLen,
    sideBlockT: p.g90SideBlockThickness,
    sideBlockH: p.g90SideBlockH,
    sideBlockOffset: p.g90SideBlockOffset,
  });

/**
 * The rings' own placement checks, against the windows they ring, and what they
 * derive: the ear's radius from the window corner's centre, the band the RT95's face
 * bores cross, and the widest cut a side screw makes.
 */
export function mountChecks(p: MountParams & RadioParams, r: Radios) {
  const wr = p.radioWinRound;
  // An ear sits on the diagonal from the window's rounded corner, so its band is measured
  // radially from that corner's centre, between arcs of wr and wr + w.
  const retainerEarR = Math.SQRT2 * (p.radioEarMargin + wr);
  check(
    retainerEarR - wr - p.radioBoltD / 2 >= p.retainerWallMin &&
      wr + p.retainerWidth - retainerEarR - p.radioBoltD / 2 >= p.retainerWallMin,
    "a face retainer's ear hole leaves too little material in the band: widen retainerWidth, or move the ear ring (radioEarMargin) to sit further inside it",
  );
  check(
    p.rt95LugX + p.retainerLugD / 2 <= r.rt95Win[0] / 2 - wr && p.retainerLugD <= p.rt95RetainerThickness,
    "an RT95 lug does not fit its long face: it runs off the straight face into the window's corner arc, or it is fatter than the ring is thick (move it with rt95LugX, or deepen rt95RetainerThickness)",
  );
  // The bores face the humped side, where the opening follows the trace: the shoulder is what
  // is straight there, between the hump's ramp and the corner arc.
  check(
    p.rt95FaceHoleX - p.radioBoltD / 2 >= r.rt95WinShoulder[0] && p.rt95FaceHoleX + p.radioBoltD / 2 <= r.rt95Win[0] / 2 - wr,
    "an RT95 face bore runs off its long side's shoulder: into the hump's ramp at one end, or into the window's corner arc at the other (move it with rt95FaceHoleX)",
  );
  const retainerSideD = Math.max(p.retainerSideBoltD, p.retainerSideCboreD);
  check(
    p.g90SideHoleY + retainerSideD / 2 <= r.g90Win[1] / 2 - wr &&
      Math.max(...r.g90Holes.map((h) => h[1])) - p.g90SideHoleY >= (p.radioBoltD + retainerSideD) / 2,
    'a G90 side bore does not fit its short side: it runs off the straight face into the corner arc, or into an ear hole (move it with g90SideHoleY)',
  );
  return {
    retainerEarR,
    // The band an RT95 face bore crosses: the ring's outer edge down to the window's shoulder.
    rt95FaceBand: r.rt95Win[1] / 2 + p.retainerWidth - r.rt95WinShoulder[1],
    retainerSideD,
  };
}

/** A ring's footprint under the deck, [x0, y0, x1, y1], for a window centred at `at`: the window grown by the band. */
export const retainerRect = (at: Vec2, win: Vec2, w: number): Rect => [
  at[0] - win[0] / 2 - w,
  at[1] - win[1] / 2 - w,
  at[0] + win[0] / 2 + w,
  at[1] + win[1] / 2 + w,
];

/**
 * The pocket a ring drops into where the plate it pulls against is rebated to take
 * it: the ring's outer outline grown by `clr`, `h` deep, mouth at z = 0.
 */
export function retainerPocket(win: Vec2, h: number, w: number, outerR: number, clr: number): Shape3D {
  return prism(roundedRect(win[0] + 2 * (w + clr), win[1] + 2 * (w + clr), outerR + clr), -EPS, h + EPS);
}

// ---------------------------------------------------------------------------
// The battery strap
// ---------------------------------------------------------------------------

/**
 * The strap over the cell: a foot flat on each rib, a leg up each end of the cell
 * and a spine across its top, one hat section `t` thick extruded across its width.
 * Centred on the tray, the feet on z = 0, running along y. Print it on its side.
 *   len = the clear span between the legs; h = feet's underside to the cell's top
 *   face; rowOffset = centre to each bolt row; gap = between a row's two bores.
 */
export function batteryStrap(
  len: number,
  h: number,
  rowOffset: number,
  gap: number,
  w: number,
  t: number,
  holeD: number,
  m: MountParams,
): ValidSolid {
  const end = rowOffset + holeD / 2 + m.strapEnd;
  check(
    w / 2 - gap / 2 - holeD / 2 >= m.strapWallMin,
    'a battery strap is too narrow for the bolt row it lands on: its bores leave too little material at the foot\'s edge (widen batteryStrapW)',
  );
  check(
    rowOffset - holeD / 2 - m.strapWallMin >= len / 2 + t,
    "a battery strap's bolt row is not clear of its leg: the bore runs into the band standing up the end of the cell (thin strapT, or move the tie-downs out with batteryRibBoltGap)",
  );
  const section = Outline.polygon([
    [-end, 0],
    [-len / 2, 0],
    [-len / 2, h],
    [len / 2, h],
    [len / 2, 0],
    [end, 0],
    [end, t],
    [len / 2 + t, t],
    [len / 2 + t, h + t],
    [-(len / 2 + t), h + t],
    [-(len / 2 + t), t],
    [-end, t],
  ]);
  const hat = alongY(prism(section.drawing(), -w / 2, w));
  const holes = [-1, 1].flatMap((sx) =>
    [-1, 1].map((sy) => cylinder(holeD / 2, t + 2 * EPS, { at: [(sx * gap) / 2, sy * rowOffset, -EPS] })),
  );
  return cutTools(hat, holes);
}

/** A section drawn in (y, z) and extruded along z, turned so the extrusion runs along x. */
const alongY = (shape: ValidSolid): ValidSolid =>
  rotate(rotate(shape, 90, { axis: [1, 0, 0], at: [0, 0, 0] }), 90, { axis: [0, 0, 1], at: [0, 0, 0] });

// ---------------------------------------------------------------------------
// The adapter plate
// ---------------------------------------------------------------------------

/** A radio's four holes, `pattern` centre to centre [across, along], its centre at `at`. */
export const adapterPlateHoles = (pattern: Vec2, at: Vec2 = [0, 0]): Vec2[] =>
  [-1, 1].flatMap((sx) => [-1, 1].map((sy): Vec2 => [at[0] + (sx * pattern[0]) / 2, at[1] + (sy * pattern[1]) / 2]));

/**
 * The flat plate a radio body bolts straight down to: a slab bolted to every given
 * row of a cradle's two columns, a standoff at each of the radio's four holes, and
 * hollowed between them to a brim. In the cradle's frame: centred, z = 0 on the
 * plate it stands on. It prints flat, standoffs up.
 *   base / len = the slab across / along the box; boltSpan = between the cradle's
 *   columns; rows = the row offsets it takes; pattern / at = the radio's own holes
 *   and where their centre sits; headD / headDepth = the cradle bolt's head, which
 *   stands proud of the slab.
 */
export function adapterPlate(
  base: number,
  len: number,
  boltSpan: number,
  rows: readonly number[],
  pattern: Vec2,
  at: Vec2,
  holeD: number,
  headD: number,
  headDepth: number,
  m: MountParams,
): ValidSolid {
  const t = m.adapterT;
  const bossD = m.adapterBossD;
  const endRow = Math.max(...rows.map(Math.abs));
  const hollow: Vec2 = [pattern[0] / 2 - bossD / 2, pattern[1] / 2 - bossD / 2];
  const holes = adapterPlateHoles(pattern, at);
  const bossToHead = Math.min(
    ...rows.flatMap((y) => [-1, 1].flatMap((sx) => holes.map((h) => Math.hypot((sx * boltSpan) / 2 - h[0], y - h[1])))),
  );
  check(
    base / 2 - boltSpan / 2 - holeD / 2 >= m.mountWallMin,
    "an adapter plate's cradle bore leaves too little slab outboard of it (widen the slab, or move the cradle's columns)",
  );
  check(
    len / 2 >= endRow + holeD / 2 + m.strapEnd,
    "an adapter plate's cradle bore runs off the end of its slab (lengthen the slab, or move its bolt rows in)",
  );
  check(
    Math.abs(at[0]) + pattern[0] / 2 + bossD / 2 <= base / 2 && Math.abs(at[1]) + pattern[1] / 2 + bossD / 2 <= len / 2,
    "a radio's bolt pattern runs off the adapter plate it stands on: a standoff hangs over an edge (close up the pattern, bring its offset back towards the plate's centre, or grow the slab)",
  );
  check(
    bossToHead >= (bossD + headD) / 2,
    "a radio's standoff fouls the cradle bolt head beside it (close up the pattern, narrow adapterBossD, or move the cradle's rows)",
  );
  check((bossD - holeD) / 2 >= m.mountWallMin, "an adapter plate's standoff is too tight round its through hole (grow adapterBossD)");
  check(
    m.adapterBossH >= headDepth,
    "an adapter plate's standoffs are shorter than the cradle bolt heads beside them, so the radio lands on a head rather than on the standoffs (raise adapterBossH)",
  );
  check(
    hollow[0] >= bossD / 2 && hollow[1] >= bossD / 2,
    "an adapter plate's standoffs are too close together to hollow between: the corner rounds meet (open out the pattern, or narrow adapterBossD)",
  );
  // Each standoff is buried EPS in the slab, so the union has no coincident face.
  const body = fuseSolids([
    boxBetween(-base / 2, -len / 2, 0, base / 2, len / 2, t),
    ...holes.map(([x, y]) => cylinder(bossD / 2, m.adapterBossH + EPS, { at: [x, y, t - EPS] })),
  ]);
  return cutTools(body, [
    ...rows.flatMap((y) => [-1, 1].map((sx) => cylinder(holeD / 2, t + 2 * EPS, { at: [(sx * boltSpan) / 2, y, -EPS] }))),
    ...holes.map(([x, y]) => cylinder(holeD / 2, t + m.adapterBossH + 2 * EPS, { at: [x, y, -EPS] })),
    prism(roundedRect(2 * hollow[0], 2 * hollow[1], bossD / 2).translate(at[0], at[1]), -EPS, t + 2 * EPS),
  ]);
}

// ---------------------------------------------------------------------------
// The RT95 mount
// ---------------------------------------------------------------------------

/**
 * The U-bracket that holds the RT95's body by the screws in its own sides: a slab,
 * an upstand at each end with its crown rolled round the pivot bore, and a foot
 * fore and aft of the upstands carrying the cradle's bolt rows. In the cradle's
 * frame: centred on the body, y = 0 midway between the rows, z = 0 on the plate.
 * Print it flat; the upstands' sides run in as tangents, so nothing overhangs.
 *   span = clear span between the upstands; base = the slab across the box;
 *   rowOffset = centre to each bolt row; depth = how much of the body the upstands cover.
 */
export function rt95Mount(
  span: number,
  base: number,
  boltSpan: number,
  rowOffset: number,
  depth: number,
  holeD: number,
  headD: number,
  m: MountParams,
): ValidSolid {
  const floor = m.rt95MountFloor;
  const pivotZ = m.rt95MountPivotZ ?? floor + 18;
  const crown = m.rt95MountCrown;
  const upstand = (base - span) / 2;
  const pivotCut = Math.max(m.rt95MountPivotD, m.rt95MountPivotCboreD);
  const end = rowOffset + holeD / 2 + m.strapEnd;
  check(
    upstand >= m.mountWallMin && crown - pivotCut / 2 >= m.mountWallMin,
    "an RT95 mount's upstand is too thin to carry the pivot bore, or its crown too tight round the widest cut the pivot makes (widen the slab, narrow the span, or grow rt95MountCrown)",
  );
  check(
    upstand - m.rt95MountPivotCboreDepth >= m.mountWallMin,
    "an RT95 mount's pivot recess leaves too little upstand behind it for the screw head to bear on (shallow rt95MountPivotCboreDepth, or widen the slab)",
  );
  check(
    depth >= 2 * crown,
    "an RT95 mount's upstands are shallower than their crowns are wide, so their sides flare out into an overhang (deepen the upstands, or tighten rt95MountCrown)",
  );
  check(
    pivotZ - pivotCut / 2 >= floor + m.mountWallMin,
    "an RT95 mount's pivot bore runs into the slab below it (raise rt95MountPivotZ, or thin the slab)",
  );
  check(
    base / 2 - boltSpan / 2 - holeD / 2 >= m.mountWallMin,
    "an RT95 mount's bolt column does not fit its slab: the bore leaves too little material outboard of it (widen the slab, or move the cradle's columns)",
  );
  check(
    rowOffset - headD / 2 >= depth / 2,
    "an RT95 mount's bolt head fouls the upstand standing over its row (move its bolt rows apart, or shallow the upstands)",
  );
  // The upstand's section in (y, z): the hull of its seat on the slab's underside and the crown
  // round the pivot — two tangents from the seat's corners and the arc over the top.
  const d = Math.hypot(depth / 2, pivotZ);
  const a = Math.atan2(-pivotZ, depth / 2) + Math.acos(crown / d);
  const tangent: Point = [crown * Math.cos(a), pivotZ + crown * Math.sin(a)];
  const section = new Outline([-depth / 2, 0])
    .lineTo([depth / 2, 0])
    .lineTo(tangent)
    .arcTo([0, pivotZ], [-tangent[0], tangent[1]], 'ccw')
    .close();
  const upstands = [-1, 1].map((sx) => translate(alongY(prism(section.drawing(), -upstand / 2, upstand)), [(sx * (base - upstand)) / 2, 0, 0]));
  const body = fuseSolids([boxBetween(-base / 2, -end, 0, base / 2, end, floor), ...upstands]);
  return cutTools(body, [
    // One bore the whole width, so the two upstands are on one axis by construction.
    cylinder(m.rt95MountPivotD / 2, base + 2 * EPS, { at: [-(base / 2 + EPS), 0, pivotZ], axis: [1, 0, 0] }),
    ...[-1, 1].map((sx) =>
      cylinder(m.rt95MountPivotCboreD / 2, m.rt95MountPivotCboreDepth + EPS, {
        at: [sx * (base / 2 + EPS), 0, pivotZ],
        axis: [-sx, 0, 0],
      }),
    ),
    ...[-1, 1].flatMap((sx) =>
      [-1, 1].map((sy) => cylinder(holeD / 2, floor + 2 * EPS, { at: [(sx * boltSpan) / 2, sy * rowOffset, -EPS] })),
    ),
  ]);
}
