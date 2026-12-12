/**
 * Rigframe's parameters: every dimension and option a frame is built from, their
 * defaults, and the values derived from them.
 *
 * A frame is two horizontal plates (more with `levels`) held apart by bolted
 * vertical posts, with optional wall panels seated in grooves. Every feature is
 * optional and defaults to off, so the defaults build a bare four-post frame.
 *
 * Coordinate system (millimetres):
 *   - Origin at the bottom outer corner; the box occupies x in [0, boxWidth],
 *     y in [0, boxDepth], z in [0, boxHeight].
 *   - Bottom plate: z in [0, plateThickness]. Top plate:
 *     z in [boxHeight - plateThickness, boxHeight]. Posts span the gap.
 *
 * A dimension looked up from the ISO tables is optional: leave it unset to take
 * the figure for `boltDiameter`. A clearance that derives from `baseTolerance` is
 * optional the same way.
 */
import { isoNut, isoScrew } from './iso.js';
import type { DovetailSpec } from './dovetail.js';
import type { LayoutSpec, PanelSpec } from './layout.js';
import { check } from './params.js';

/** How each post column is fastened to the plates. */
export type PostFastening = 'blind' | 'through' | 'joiner';
/** The corner posts' style; `auto` follows the intermediate posts. */
export type CornerPostStyle = 'auto' | 'rounded' | 'thin';
/** The intermediate posts' style. */
export type IntermediatePostStyle = 'block' | 'thin';
/** Which post ends seat in a rebate in the plate they meet. */
export type PostRebate = 'none' | 'bottom' | 'top' | 'both';
/** Which posts are rebated. */
export type PostRebatePosts = 'all' | 'corners';
/** How sub-plates meet at a seam. */
export type SplitJoint = 'butt' | 'dovetail';

export interface RigframeParams {
  // --- Overall size --------------------------------------------------------
  /** External width (X). */
  readonly boxWidth: number;
  /** External depth (Y). */
  readonly boxDepth: number;
  /** External height (Z), outer face to outer face. */
  readonly boxHeight: number;

  // --- Levels --------------------------------------------------------------
  /**
   * Stacked bays. N gives N+1 plates and N tiers of posts, dividing `boxHeight`
   * into N equal bays, tied by one rod per column; more than one needs
   * `postFastening: 'through'`.
   */
  readonly levels: number;
  /**
   * Unequal bays: each bay's clear height between its plates, bottom up. Sets
   * `levels` and `boxHeight` to match; given as well, they must agree. Empty: `levels`
   * equal bays.
   */
  readonly bayHeights: readonly number[];

  // --- Plates --------------------------------------------------------------
  readonly plateThickness: number;
  /** Rounded corner radius, in plan. */
  readonly plateCornerRadius: number;
  /** Chamfer on the outermost top and bottom edges (0 = none). */
  readonly plateEdgeChamfer: number;
  /** Chamfer the upper outer edge (z = t) of every plate. */
  readonly plateChamferTop: boolean;
  /** Chamfer the lower outer edge (z = 0) of every plate. */
  readonly plateChamferBottom: boolean;
  /**
   * Chamfer the edge where a post stands on the plate too. Off, the edge is left
   * square under each post's foot, so the post seats on the full face out to its edge.
   */
  readonly plateChamferAtPosts: boolean;

  // --- Corner posts --------------------------------------------------------
  /** Post cross-section: the side of its square footprint. */
  readonly postSize: number;
  /** Chamfer across the inner corner of a rounded corner post. */
  readonly cornerInnerChamfer: number;
  /**
   * `rounded`: the outer corner rounded to follow the plate. `thin`: an L of two
   * `postThin` legs in the plane of the thin intermediates. `auto`: thin whenever
   * thin intermediate posts exist, rounded otherwise.
   */
  readonly cornerPostStyle: CornerPostStyle;
  /** Thin corner style: chamfer on every corner of the L. */
  readonly cornerThinChamfer: number;
  /**
   * Move each corner fastening column diagonally outboard by this much on each
   * axis. The post footprints stay put; the bore and its plate hole move together.
   * Rounded corner posts only.
   */
  readonly cornerPostOutset: number;

  // --- Intermediate posts --------------------------------------------------
  /** Extra posts evenly spaced along each width edge (front and back). */
  readonly postsAlongWidth: number;
  /** Extra posts evenly spaced along each depth edge (left and right). */
  readonly postsAlongDepth: number;
  /** `block`: a square block flush with the plate edge. `thin`: a narrowed blade. */
  readonly intermediatePostStyle: IntermediatePostStyle;
  /** Thin style: the blade's thickness, facing out. Also the thin corner's leg thickness. */
  readonly postThin: number;
  /** Thin style: seat the blade flush with the plate edge instead of centred on its footprint. */
  readonly intermediatePostsFlush: boolean;
  /** Thin style: height of the flared foot at each end. */
  readonly footHeight: number;
  /** Thin style: how far the foot flares per side, on the blade's narrow faces. */
  readonly footFlare: number;

  // --- Fit -----------------------------------------------------------------
  /** Master fit clearance per side. Every clearance below that is left unset takes it. */
  readonly baseTolerance: number;

  // --- Post rebates --------------------------------------------------------
  /**
   * Seat post ends in a shallow pocket cut to the post's outline in the plate
   * face. A rebated end grows the post by a spigot of the same depth, so
   * `boxHeight` and the clear height between plates are unchanged.
   */
  readonly postRebate: PostRebate;
  /** Rebate depth into the plate face. */
  readonly postRebateDepth: number;
  /** Fit clearance around the post outline, per side. Default `baseTolerance`. */
  readonly postRebateClearance?: number | undefined;
  /** `corners`: only the posts built to the corner profile are rebated. */
  readonly postRebatePosts: PostRebatePosts;

  // --- Fasteners -----------------------------------------------------------
  /** Bolt nominal diameter (5 = M5). Fastener dimensions left unset are looked up for it. */
  readonly boltDiameter: number;
  /** Clearance added to the plate holes, across the diameter. */
  readonly boltClearance: number;
  /** Pilot hole bored into blind post ends. Default: the tapping drill for the size. */
  readonly postHoleDiameter?: number | undefined;
  /** How deep a blind bolt engages each post end. */
  readonly boltEngagement: number;
  /** Counterbore the plate outer face for the bolt head. */
  readonly boltCounterbore: boolean;
  /** Counterbore diameter. Default: the ISO 4762 head plus `counterboreClearance`. */
  readonly counterboreDiameter?: number | undefined;
  /** Clearance round the head, across the diameter, when the counterbore is looked up. */
  readonly counterboreClearance: number;
  /** Counterbore depth. Default: the ISO 4762 head height, so the head seats flush. */
  readonly counterboreDepth?: number | undefined;

  // --- Pass-through and joiner fasteners -----------------------------------
  /**
   * `blind`: a short bolt through each plate into a blind hole in each post end.
   * `through`: one rod per column, head in one plate and nut in the other.
   * `joiner`: two cap bolts per column meeting a hex joiner (coupling nut) captured
   * in a hex cut through the post.
   */
  readonly postFastening: PostFastening;
  /** Through mode: clearance on the post through hole, per side. Default `baseTolerance`. */
  readonly tieRodClearance?: number | undefined;
  /** Through mode: recess a hex nut pocket in the captured-nut plate. */
  readonly nutPocket: boolean;
  /** Through mode: nut across the flats. Default: the ISO 4032 nut. */
  readonly nutAcrossFlats?: number | undefined;
  /** Through mode: nut pocket depth. Default: the ISO 4032 nut thickness. */
  readonly nutPocketDepth?: number | undefined;
  /** Through mode: the bolt drops in from above — head in the top plate, nut in the bottom. */
  readonly throughBoltInverted: boolean;
  /** Joiner mode: joiner across the flats. Default: the ISO 4032 nut for the size. */
  readonly joinerAcrossFlats?: number | undefined;
  /** Joiner mode: clearance on the hex cut, per side. Default `baseTolerance`. */
  readonly joinerClearance?: number | undefined;

  // --- 3D printing ---------------------------------------------------------
  /**
   * Gradual bridging of the recess on a plate's underside: that many print layers
   * of the recess are stepped back before its roof (a slot, a square, then a
   * doubling n-gon) so a slicer bridges up to the hole. 0 = off.
   */
  readonly bridgeLayers: number;
  /** Height of each bridging step: at least the layer height you print at. */
  readonly bridgeLayerHeight: number;

  // --- Panels --------------------------------------------------------------
  /** A wall panel on each edge. Needs `panelSeatsInPosts`. */
  readonly grooveFront: boolean;
  readonly grooveBack: boolean;
  readonly grooveLeft: boolean;
  readonly grooveRight: boolean;
  /** Place the panels in the selected edges. */
  readonly showPanels: boolean;
  /** Wall panels seat in full grooves in the posts as well as the plates. */
  readonly panelSeatsInPosts: boolean;
  /** Groove width, across the edge: the panel slides into this. */
  readonly panelGrooveWidth: number;
  /** Groove depth into the plate face and the post side faces. */
  readonly panelGrooveDepth: number;
  /** Fit clearance between panel and groove, per side. Default `baseTolerance`. */
  readonly panelGrooveClearance?: number | undefined;
  /** Post and plate material left outboard of a wall panel. */
  readonly panelCover: number;
  /** Thicken each panel so its outer face sits flush with the plate edge. */
  readonly panelFlush: boolean;
  /**
   * Lock each panel into its posts: every post groove is L-shaped, a recess at its
   * floor opening off it toward the inside of the box, and each panel carries a lip
   * down each end, standing off its inner face, that drops into the recess. Slid
   * down into place, a panel can't pull out of its grooves along its length.
   */
  readonly panelLip: boolean;
  /**
   * The lip recess, square: how far along the groove from its floor, and how far off
   * it toward the inside. The rest of the groove's depth is the shoulder that catches
   * the lip. Default half `panelGrooveDepth`.
   */
  readonly panelLipSize?: number | undefined;

  // --- Plate splits --------------------------------------------------------
  /**
   * Split every plate into sub-plates at these intermediate posts (1-based, along
   * the width edges, cutting across X). Each split doubles its post's column,
   * one under each sub-plate (see `splitPostsJoined`).
   */
  readonly splitWidths: readonly number[];
  /** As `splitWidths`, at the depth-edge posts, cutting across Y. */
  readonly splitDepths: readonly number[];
  /**
   * Join each doubled pair into one post spanning both columns, which ties the sub-plates
   * together across a butt seam. Off: a touching pair, one post under each sub-plate.
   */
  readonly splitPostsJoined: boolean;
  /**
   * How sub-plates meet. `butt`: square, edge to edge. `dovetail`: between the post
   * pairs, a strip of rounded dovetail tabs through the full thickness, alternating
   * sub-plate to sub-plate, that drop together from above; a pin along the seam
   * locks them vertically.
   */
  readonly splitJoint: SplitJoint;
  /** Dovetail: how far the tabs interlock across the seam. */
  readonly dovetailDepth: number;
  /** Dovetail: a tab's width at its root, the narrowest; widened to fill the seam's run. */
  readonly dovetailNeckWidth: number;
  /** Dovetail: the flank angle from the pull direction, in degrees. */
  readonly dovetailAngle: number;
  /** Dovetail: the radius every corner of the tabs is rounded to, before the clearance. */
  readonly dovetailCornerRadius: number;
  /** Dovetail: fit clearance per side, along the whole seam and round the pin. Default `baseTolerance`. */
  readonly dovetailClearance?: number | undefined;
  /** Dovetail: 45° chamfer on the seam's edges on both faces: on the bed face against the first layers' spread, on the top a lead-in (0 = none). */
  readonly dovetailChamfer: number;
  /** Dovetail: the pin's diameter, in a teardrop hole along the seam at mid-thickness (0 = no pin). */
  readonly dovetailPinD: number;

  // --- Display -------------------------------------------------------------
  /** Vertical gap between parts in the exploded view. */
  readonly explodeGap: number;
}

/** The stock frame: a bare four-post box with M5 blind bolts. */
export const defaults: RigframeParams = {
  boxWidth: 240,
  boxDepth: 165,
  boxHeight: 170,
  levels: 1,
  bayHeights: [],
  plateThickness: 8,
  plateCornerRadius: 12,
  plateEdgeChamfer: 1.5,
  plateChamferTop: true,
  plateChamferBottom: true,
  plateChamferAtPosts: true,
  postSize: 20,
  cornerInnerChamfer: 10,
  cornerPostStyle: 'auto',
  cornerThinChamfer: 1.5,
  cornerPostOutset: 0,
  postsAlongWidth: 0,
  postsAlongDepth: 0,
  intermediatePostStyle: 'block',
  postThin: 8,
  intermediatePostsFlush: false,
  footHeight: 22,
  footFlare: 8,
  baseTolerance: 0.2,
  postRebate: 'none',
  postRebateDepth: 1.5,
  postRebatePosts: 'all',
  boltDiameter: 5,
  boltClearance: 0.3,
  boltEngagement: 16,
  boltCounterbore: true,
  counterboreClearance: 1,
  postFastening: 'blind',
  nutPocket: true,
  throughBoltInverted: false,
  bridgeLayers: 0,
  bridgeLayerHeight: 0.3,
  grooveFront: false,
  grooveBack: false,
  grooveLeft: false,
  grooveRight: false,
  showPanels: false,
  panelSeatsInPosts: false,
  panelGrooveWidth: 3,
  panelGrooveDepth: 4,
  panelCover: 2,
  panelFlush: false,
  panelLip: false,
  splitWidths: [],
  splitDepths: [],
  splitPostsJoined: true,
  splitJoint: 'butt',
  dovetailDepth: 8,
  dovetailNeckWidth: 10,
  dovetailAngle: 20,
  dovetailCornerRadius: 2,
  dovetailChamfer: 0.5,
  dovetailPinD: 1.75,
  explodeGap: 45,
};

/** The parameters with every optional field settled to the value the geometry reads. */
export type SettledParams = {
  readonly [K in keyof RigframeParams]-?: Exclude<RigframeParams[K], undefined>;
};

/** Values derived from the parameters, read by the geometry and the checks. */
export interface Dims {
  /** Each bay's clear height between its two plates, bottom up. */
  readonly bayHeights: readonly number[];
  /** Clear height of a bay: the bottom one's, where they differ. The stock posts span it. */
  readonly postHeight: number;
  /** Plate through hole: the bolt plus `boltClearance`. */
  readonly boltHoleD: number;
  /** Rod through hole in a through-bored post. */
  readonly tieRodHoleD: number;
  /** Nut pocket across the flats: the nut plus `boltClearance`. */
  readonly nutPocketAf: number;
  /** Joiner hex cut across the flats: the joiner plus its clearance each side. */
  readonly joinerHexAf: number;
  /**
   * What each post is bored with: the blind pilot hole, the through hole, or the
   * joiner hex cut's across-flats.
   */
  readonly postBoreD: number;
  /** Outer round of a rounded corner post: the plate corner radius (posts sit flush). */
  readonly cornerRound: number;
  /** A flush thin intermediate's column, in from the plate edge. */
  readonly flushInset: number;
  /** The widest cut a flush intermediate column makes in a plate. */
  readonly flushEdgeHoleD: number;
  /** A corner column, in from each outer edge. */
  readonly cornerColumnInset: number;
  /** The widest cut a corner column makes in a plate. */
  readonly cornerPlateHoleD: number;
}

/** Feature switches derived from the parameters. */
export interface Flags {
  readonly throughMode: boolean;
  readonly joinerMode: boolean;
  /** The post is cut end to end: a through hole or the joiner hex cut. */
  readonly boredThrough: boolean;
  /** Thin intermediate posts actually exist. */
  readonly thinIntermediates: boolean;
  /** The resolved corner style is thin. */
  readonly thinCorners: boolean;
  readonly flushIntermediates: boolean;
  /** Post bases sink into the plate below them. */
  readonly rebateBase: boolean;
  /** Post tops sink into the plate above them. */
  readonly rebateTip: boolean;
  readonly hasRebate: boolean;
  /** Split pairs are actually joined: there is a split to join. */
  readonly joinedSplitPosts: boolean;
  /** Any edge carries a wall panel. */
  readonly hasGroove: boolean;
  readonly hasSplits: boolean;
  /** The seams are dovetailed: there is a split, and `splitJoint` is `dovetail`. */
  readonly dovetailSeams: boolean;
}

/**
 * With `bayHeights`, the `levels` and `boxHeight` they make. A `levels` or
 * `boxHeight` given as well must agree with them.
 */
export function withBays(params: Partial<RigframeParams>): Partial<RigframeParams> {
  const bays = params.bayHeights ?? [];
  if (bays.length === 0) return params;
  const t = params.plateThickness ?? defaults.plateThickness;
  const levels = bays.length;
  const boxHeight = bays.reduce((sum, h) => sum + h, 0) + (levels + 1) * t;
  check(
    params.levels === undefined || params.levels === levels,
    `levels (${params.levels}) must match bayHeights, which has ${levels} bays`,
  );
  check(
    params.boxHeight === undefined || Math.abs(params.boxHeight - boxHeight) < 1e-6,
    `boxHeight (${params.boxHeight}) must match bayHeights: their sum plus ${levels + 1} plates is ${boxHeight}`,
  );
  return { ...params, levels, boxHeight };
}

/** Fills in every optional parameter: clearances from `baseTolerance`, fastener sizes from the ISO tables. */
export function settle(params: RigframeParams): SettledParams {
  const p = params;
  // Look the tables up only when a dimension is left unset, so a size the tables
  // don't carry still builds with every dimension given.
  const screw =
    p.postHoleDiameter === undefined || p.counterboreDiameter === undefined || p.counterboreDepth === undefined
      ? isoScrew(p.boltDiameter)
      : undefined;
  const nut =
    p.nutAcrossFlats === undefined || p.nutPocketDepth === undefined || p.joinerAcrossFlats === undefined
      ? isoNut(p.boltDiameter)
      : undefined;
  return {
    ...p,
    postRebateClearance: p.postRebateClearance ?? p.baseTolerance,
    postHoleDiameter: p.postHoleDiameter ?? p.boltDiameter - screw!.pitch,
    counterboreDiameter: p.counterboreDiameter ?? screw!.headDiameter + p.counterboreClearance,
    counterboreDepth: p.counterboreDepth ?? screw!.headHeight,
    tieRodClearance: p.tieRodClearance ?? p.baseTolerance,
    nutAcrossFlats: p.nutAcrossFlats ?? nut!.acrossFlats,
    nutPocketDepth: p.nutPocketDepth ?? nut!.thickness,
    // A coupling nut matches the plain nut for its thread across the flats.
    joinerAcrossFlats: p.joinerAcrossFlats ?? nut!.acrossFlats,
    joinerClearance: p.joinerClearance ?? p.baseTolerance,
    panelGrooveClearance: p.panelGrooveClearance ?? p.baseTolerance,
    panelLipSize: p.panelLipSize ?? p.panelGrooveDepth / 2,
    dovetailClearance: p.dovetailClearance ?? p.baseTolerance,
  };
}

/** The switches the geometry reads, from settled parameters. */
export function flagsOf(p: SettledParams): Flags {
  const throughMode = p.postFastening === 'through';
  const joinerMode = p.postFastening === 'joiner';
  const thinIntermediates =
    p.intermediatePostStyle === 'thin' && (p.postsAlongWidth > 0 || p.postsAlongDepth > 0);
  const rebateBase = p.postRebate === 'bottom' || p.postRebate === 'both';
  const rebateTip = p.postRebate === 'top' || p.postRebate === 'both';
  const hasSplits = p.splitWidths.length > 0 || p.splitDepths.length > 0;
  return {
    throughMode,
    joinerMode,
    boredThrough: throughMode || joinerMode,
    thinIntermediates,
    thinCorners: p.cornerPostStyle === 'thin' || (p.cornerPostStyle === 'auto' && thinIntermediates),
    flushIntermediates: p.intermediatePostsFlush && thinIntermediates,
    rebateBase,
    rebateTip,
    hasRebate: rebateBase || rebateTip,
    joinedSplitPosts: p.splitPostsJoined && hasSplits,
    hasGroove: p.grooveFront || p.grooveBack || p.grooveLeft || p.grooveRight,
    hasSplits,
    dovetailSeams: hasSplits && p.splitJoint === 'dovetail',
  };
}

/** The derived dimensions, from settled parameters and their switches. */
export function dimsOf(p: SettledParams, f: Flags): Dims {
  const boltHoleD = p.boltDiameter + p.boltClearance;
  const tieRodHoleD = p.boltDiameter + 2 * p.tieRodClearance;
  // Added once, across the flats, as the plate hole takes it across its bore.
  const nutPocketAf = p.nutAcrossFlats + p.boltClearance;
  const joinerHexAf = p.joinerAcrossFlats + 2 * p.joinerClearance;
  const equal = (p.boxHeight - (p.levels + 1) * p.plateThickness) / p.levels;
  const bayHeights =
    p.bayHeights.length > 0 ? [...p.bayHeights] : Array.from({ length: Math.max(0, Math.floor(p.levels)) }, () => equal);
  return {
    bayHeights,
    postHeight: bayHeights[0] ?? equal,
    boltHoleD,
    tieRodHoleD,
    nutPocketAf,
    joinerHexAf,
    postBoreD: f.joinerMode ? joinerHexAf : f.throughMode ? tieRodHoleD : p.postHoleDiameter,
    cornerRound: p.plateCornerRadius,
    flushInset: p.postThin / 2,
    flushEdgeHoleD: p.boltCounterbore ? p.counterboreDiameter : boltHoleD,
    cornerColumnInset: p.postSize / 2 - p.cornerPostOutset,
    cornerPlateHoleD: Math.max(
      boltHoleD,
      p.boltCounterbore ? p.counterboreDiameter : 0,
      f.throughMode && p.nutPocket ? nutPocketAf / Math.cos(Math.PI / 6) : 0,
    ),
  };
}

/** The frame's post layout, as every layout function takes it. */
export function layoutSpecOf(p: SettledParams, f: Flags, d: Dims): LayoutSpec {
  return {
    width: p.boxWidth,
    depth: p.boxDepth,
    postSize: p.postSize,
    inset: 0,
    postsAlongWidth: p.postsAlongWidth,
    postsAlongDepth: p.postsAlongDepth,
    splitWidths: p.splitWidths,
    splitDepths: p.splitDepths,
    flush: f.flushIntermediates,
    flushInset: d.flushInset,
    cornerOutset: p.cornerPostOutset,
    joined: f.joinedSplitPosts,
  };
}

/** The frame's wall panels, as the panel layout functions take them. */
/** The dovetail joint's sizes, as the seam geometry takes them. */
export function dovetailSpecOf(p: SettledParams): DovetailSpec {
  return {
    depth: p.dovetailDepth,
    neckWidth: p.dovetailNeckWidth,
    angle: p.dovetailAngle,
    cornerRadius: p.dovetailCornerRadius,
    clearance: p.dovetailClearance,
    pinD: p.dovetailPinD,
  };
}

export function panelSpecOf(p: SettledParams): PanelSpec {
  return {
    cover: p.panelCover,
    grooveWidth: p.panelGrooveWidth,
    grooveDepth: p.panelGrooveDepth,
    front: p.grooveFront,
    back: p.grooveBack,
    left: p.grooveLeft,
    right: p.grooveRight,
  };
}
