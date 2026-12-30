/**
 * Rigframe's parameters: every dimension and option a frame is built from, their
 * defaults, and the values derived from them.
 *
 * A frame is two horizontal plates (more with `levels`) held apart by bolted
 * vertical posts, with optional wall panels seated in grooves. Every feature is
 * optional, and the defaults build a bare four-post frame, its posts rebated into
 * the plates.
 *
 * Coordinate system (millimetres):
 *   - Origin at the bottom outer corner; the box occupies x in [0, boxWidth],
 *     y in [0, boxDepth], z in [0, boxHeight].
 *   - Bottom plate: z in [0, plateThickness]. Top plate:
 *     z in [boxHeight - plateThickness, boxHeight]. Posts span the gap.
 *
 * A dimension looked up from the ISO tables, or from the tables of inserts and Chicago
 * bolts, is optional: leave it unset to take the figure for `boltDiameter`. A clearance
 * that derives from `baseTolerance` is optional the same way.
 */
import { barrelSizes, chicagoBarrel, heatSetInsert, insertSizes } from './hardware.js';
import { isoNut, isoScrew, isoSizes, isoWasher } from './iso.js';
import { snapHeight, widestPinOffset, type DovetailSpec } from './dovetail.js';
import type { LayoutSpec, PanelSpec } from './layout.js';
import { check, DesignError } from './params.js';
import type { RidgeSpec } from './ridges.js';

/** How each post column is fastened to the plates. */
export type PostFastening = 'blind' | 'insert' | 'through' | 'chicago' | 'joiner';
/** The intermediate posts' style. */
export type IntermediatePostStyle = 'block' | 'thin';
/** Which post ends are rebated: held by the plate they meet. */
export type PostRebate = 'none' | 'bottom' | 'top' | 'both';
/** How a plate holds a rebated post end. */
export type PostRebateStyle = 'pocket' | 'ridge';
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
   * `postFastening: 'through'` or `'chicago'`.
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
   * Move each corner fastening column diagonally outboard by this much on each
   * axis. The post footprints stay put; the bore and its plate hole move together.
   */
  readonly cornerPostOutset: number;

  // --- Intermediate posts --------------------------------------------------
  /** Extra posts evenly spaced along each width edge (front and back). */
  readonly postsAlongWidth: number;
  /** Extra posts evenly spaced along each depth edge (left and right). */
  readonly postsAlongDepth: number;
  /**
   * `thin` (the default): a block only `postThin` deep, flush with the plate edge,
   * its column moved out to its middle, so it reaches less far into the box.
   * `block`: a square block flush with the plate edge, stiffer across the wall.
   */
  readonly intermediatePostStyle: IntermediatePostStyle;
  /**
   * Thin style: how far the post reaches into the box from the plate edge. Default
   * `postSize - cornerInnerChamfer / 2`, where a corner post's chamfer face is at
   * its middle, so a thin post reaches in as far as the corners and no further.
   */
  readonly postThin?: number | undefined;

  // --- Fit -----------------------------------------------------------------
  /** Master fit clearance per side. Every clearance below that is left unset takes it. */
  readonly baseTolerance: number;

  // --- Post rebates --------------------------------------------------------
  /** Which post ends the plates hold, so the bolt isn't left to locate them alone. */
  readonly postRebate: PostRebate;
  /**
   * `pocket` (the default): a rebated end seats in a shallow pocket cut to the post's
   * outline in the plate face. It grows the post by a spigot of the same depth, so
   * `boxHeight` and the clear height between plates are unchanged.
   * `ridge`: a thin ridge stands on the plate along each side of the post, not its
   * inner face, and stops it turning. It is a wedge, upright toward the post and sloped
   * at 45° away from it. The post is flat-ended and the plate keeps its
   * full thickness.
   */
  readonly postRebateStyle: PostRebateStyle;
  /** Pocket style: depth into the plate face. */
  readonly postRebateDepth: number;
  /** Ridge style: height above the plate face. */
  readonly postRebateRidgeHeight: number;
  /** Ridge style: thickness at the crest, out from the post. The foot is wider by the height. */
  readonly postRebateRidgeWidth: number;
  /** Fit clearance between the post and its pocket or ridges, per side. Default `baseTolerance`. */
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
  /** How deep each post end is bored for a blind bolt, or for an insert and the bolt's end past it. */
  readonly boltEngagement: number;
  /** Counterbore the plate outer face for the bolt head. */
  readonly boltCounterbore: boolean;
  /** Counterbore diameter. Default: the ISO 4762 head, or the washer under it, plus `counterboreClearance`. */
  readonly counterboreDiameter?: number | undefined;
  /** Clearance round the head or its washer, across the diameter, when the counterbore is looked up. */
  readonly counterboreClearance: number;
  /**
   * Counterbore depth, to its roof. Default: the ISO 4762 head height, plus the washer and
   * the bridging steps where it has them, so the head seats flush.
   */
  readonly counterboreDepth?: number | undefined;
  /**
   * Seat a plain washer under each bolt head, to spread its clamp over more of the plate:
   * the counterbore is widened and deepened to take it.
   */
  readonly boltWasher: boolean;
  /** Washer outside diameter. Default: the ISO 7089 washer. */
  readonly washerDiameter?: number | undefined;
  /** Washer thickness. Default: the ISO 7089 washer's. */
  readonly washerThickness?: number | undefined;

  // --- Post fastening ------------------------------------------------------
  /**
   * `blind`: a short bolt through each plate into a blind hole in each post end.
   * `insert`: the same, into a threaded insert heat-set in each post end.
   * `through`: one rod per column, head in one plate and nut in the other.
   * `chicago`: one Chicago bolt per column, its barrel in one plate and its bolt in the
   * other, or with `barrelExtension` a barrel in each and a threaded rod between them.
   * `joiner`: two cap bolts per column meeting a hex joiner (coupling nut) captured
   * in a hex cut through the post.
   */
  readonly postFastening: PostFastening;
  /** Insert mode: the hole in each post end. Default: a common heat-set insert's. */
  readonly insertHoleDiameter?: number | undefined;
  /** Insert mode: the insert's length. Default: a common heat-set insert's. */
  readonly insertLength?: number | undefined;
  /** Through mode: clearance on the post through hole, per side. Default `baseTolerance`. */
  readonly tieRodClearance?: number | undefined;
  /** Through mode: recess a hex nut pocket in the captured-nut plate. */
  readonly nutPocket: boolean;
  /** Through mode: nut across the flats. Default: the ISO 4032 nut. */
  readonly nutAcrossFlats?: number | undefined;
  /**
   * Through mode: nut pocket depth, to its roof. Default: the ISO 4032 nut thickness, plus
   * the bridging steps where it has them, so the nut seats flush.
   */
  readonly nutPocketDepth?: number | undefined;
  /** Through and Chicago modes: the bolt drops in from above — head in the top plate, nut or barrel in the bottom. */
  readonly throughBoltInverted: boolean;
  /**
   * Chicago mode: a barrel in both plates, joined by a length of threaded rod, for a column
   * no bolt is the length for. Off: one barrel, and a bolt that reaches it.
   */
  readonly barrelExtension: boolean;
  /** Chicago mode: the barrel's outside diameter. Default: a common barrel's. */
  readonly barrelDiameter?: number | undefined;
  /** Chicago mode: the barrel's length under its head. */
  readonly barrelLength: number;
  /** Chicago mode: the barrel's head, flat underneath. `counterboreClearance` is added round it. Default: a common barrel's. */
  readonly barrelHeadDiameter?: number | undefined;
  /** Chicago mode: the head's height, which its counterbore takes. Default: a common barrel's. */
  readonly barrelHeadHeight?: number | undefined;
  /** Chicago mode: clearance between the barrel and the post's bore, per side. Default `baseTolerance`. */
  readonly barrelClearance?: number | undefined;
  /** Joiner mode: joiner across the flats. Default: the ISO 4032 nut for the size. */
  readonly joinerAcrossFlats?: number | undefined;
  /** Joiner mode: clearance on the hex cut, per side. Default `baseTolerance`. */
  readonly joinerClearance?: number | undefined;

  // --- 3D printing ---------------------------------------------------------
  /**
   * Gradual bridging of each recess that prints facing the bed: that many print layers
   * of the recess are stepped back before its roof (a slot, a square, then a
   * doubling n-gon) so a slicer bridges up to the hole. 0 = off.
   */
  readonly bridgeLayers: number;
  /** Height of each bridging step: at least the layer height you print at. */
  readonly bridgeLayerHeight: number;
  /**
   * The thinnest web allowed: the material left between two cuts, or a cut and a face,
   * in the plates and posts. A frame with a thinner one is refused. 0 = any.
   */
  readonly minWeb: number;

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
   * sub-plate to sub-plate, that press together from above; a pair of pins
   * along the seam locks them vertically.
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
  /**
   * Dovetail: fit clearance per side, along the whole seam. A close fit, so the flanks meet within
   * the slack of the seam posts' bolts (0 = line to line). This, `dovetailSnap` and
   * `dovetailPinClearance` are to be calibrated to the printer: see docs/calibration.md.
   */
  readonly dovetailClearance: number;
  /** Dovetail: 45° chamfer on the seam's edges on both faces: on the bed face against the first layers' spread, on the top a lead-in (0 = none). */
  readonly dovetailChamfer: number;
  /** Dovetail: the pins' diameter, each in a teardrop hole along the seam at mid-thickness (0 = no pins). */
  readonly dovetailPinD: number;
  /** Dovetail: clearance round each pin, per side. Default half of `baseTolerance`. */
  readonly dovetailPinClearance?: number | undefined;
  /**
   * Dovetail: how far the pair of pins lies either side of the seam line, to keep the seam from
   * folding (0 = one pin, on the line). Default as far as the seam posts' bolts and the tabs'
   * rounded corners leave room for, or 0 where a pair doesn't fit.
   */
  readonly dovetailPinOffset?: number | undefined;
  /**
   * Dovetail: a ridge along each tab's end snaps into a groove in its socket as the halves
   * press together. How far the ridge must spring past the socket's wall, once the tabs have
   * locked; the ridge is as much taller as the clearance needs (0 = no ridges).
   */
  readonly dovetailSnap: number;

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
  cornerPostOutset: 0,
  postsAlongWidth: 0,
  postsAlongDepth: 0,
  intermediatePostStyle: 'thin',
  baseTolerance: 0.2,
  postRebate: 'both',
  postRebateStyle: 'pocket',
  postRebateDepth: 1.5,
  postRebateRidgeHeight: 1.5,
  postRebateRidgeWidth: 0.8,
  postRebatePosts: 'all',
  boltDiameter: 5,
  boltClearance: 0.3,
  boltEngagement: 16,
  boltCounterbore: true,
  counterboreClearance: 1,
  boltWasher: false,
  postFastening: 'blind',
  nutPocket: true,
  throughBoltInverted: false,
  barrelExtension: false,
  barrelLength: 20,
  bridgeLayers: 2,
  bridgeLayerHeight: 0.3,
  minWeb: 0,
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
  dovetailDepth: 16,
  dovetailNeckWidth: 4,
  dovetailAngle: 20,
  dovetailCornerRadius: 2,
  dovetailChamfer: 0.5,
  dovetailClearance: 0.0125,
  dovetailPinD: 1.75,
  dovetailSnap: 0.4,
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
  /** The bolt head's seat, or its washer's, in from the plate's outer face: the counterbore less its bridging steps. */
  readonly headSeatDepth: number;
  /** The nut's seat, in from the plate's outer face: the nut pocket less its bridging steps. */
  readonly nutSeatDepth: number;
  /** Joiner hex cut across the flats: the joiner plus its clearance each side. */
  readonly joinerHexAf: number;
  /** The hole in a plate that a Chicago bolt's barrel passes: the barrel plus `boltClearance`. */
  readonly barrelHoleD: number;
  /** The counterbore a barrel's head sinks in, and its depth to the roof, past any bridging steps. */
  readonly barrelRecessD: number;
  readonly barrelRecessDepth: number;
  /** The barrel head's seat, in from the plate's outer face; 0 without a counterbore. */
  readonly barrelSeatDepth: number;
  /** The widest counterbore for a head, the bolt's or a barrel's; 0 without. */
  readonly headRecessD: number;
  /**
   * What each post is bored with: the blind pilot hole, the insert's hole, the through
   * hole, the barrel's bore, or the joiner hex cut's across-flats.
   */
  readonly postBoreD: number;
  /** Outer round of a rounded corner post: the plate corner radius (posts sit flush). */
  readonly cornerRound: number;
  /** A thin intermediate's column, in from the plate edge: the middle of the post. */
  readonly flushInset: number;
  /** A corner column, in from each outer edge. */
  readonly cornerColumnInset: number;
  /** The widest cut a column makes in a plate: the bolt's or barrel's hole, a counterbore, or the nut pocket across its corners. */
  readonly columnPlateHoleD: number;
  /** How far a dovetail tab's snap ridge stands off its end, and the groove goes into its socket; 0 without. */
  readonly snapHeight: number;
}

/** Feature switches derived from the parameters. */
export interface Flags {
  readonly insertMode: boolean;
  readonly throughMode: boolean;
  readonly chicagoMode: boolean;
  readonly joinerMode: boolean;
  /** The post is cut end to end: a through hole, the barrel's bore or the joiner hex cut. */
  readonly boredThrough: boolean;
  /** One fastening per column ties the whole stack, plate to plate: the through and Chicago modes. */
  readonly tied: boolean;
  /** A Chicago column has a barrel at both ends, and no bolt head. */
  readonly barrelAtBothEnds: boolean;
  /** Counterbores are cut for bolt heads. */
  readonly counterbored: boolean;
  /** Thin intermediate posts actually exist. */
  readonly thinIntermediates: boolean;
  /** Post bases sink into the plate below them. */
  readonly rebateBase: boolean;
  /** Post tops sink into the plate above them. */
  readonly rebateTip: boolean;
  /** Post ends sink into the plates: `postRebateStyle` is `pocket`. */
  readonly hasRebate: boolean;
  /** Ridges stand on the plate below the posts. */
  readonly ridgeBase: boolean;
  /** Ridges hang from the plate above the posts. */
  readonly ridgeTip: boolean;
  readonly hasRidge: boolean;
  /** The head counterbores print facing the bed, so they are bridged. */
  readonly headBridged: boolean;
  /** The nut pockets print facing the bed, so they are bridged. */
  readonly nutBridged: boolean;
  /** The barrel heads' counterbores print facing the bed, so they are bridged. */
  readonly barrelBridged: boolean;
  /** Split pairs are actually joined: there is a split to join. */
  readonly joinedSplitPosts: boolean;
  /** Any edge carries a wall panel. */
  readonly hasGroove: boolean;
  readonly hasSplits: boolean;
  /** The seams are dovetailed: there is a split, and `splitJoint` is `dovetail`. */
  readonly dovetailSeams: boolean;
}

/** The parameters that take a list. */
export const listParams: readonly string[] = Object.entries(defaults).flatMap(([name, value]) => (Array.isArray(value) ? [name] : []));

type OptionalParam = {
  [K in keyof RigframeParams]-?: undefined extends RigframeParams[K] ? K : never;
}[keyof RigframeParams];

/** The parameters `defaults` leaves out: looked up or derived when unset, each a number. */
const optionalParams: Record<OptionalParam, 'number'> = {
  postThin: 'number',
  postRebateClearance: 'number',
  postHoleDiameter: 'number',
  counterboreDiameter: 'number',
  counterboreDepth: 'number',
  washerDiameter: 'number',
  washerThickness: 'number',
  insertHoleDiameter: 'number',
  insertLength: 'number',
  tieRodClearance: 'number',
  nutAcrossFlats: 'number',
  nutPocketDepth: 'number',
  barrelDiameter: 'number',
  barrelHeadDiameter: 'number',
  barrelHeadHeight: 'number',
  barrelClearance: 'number',
  joinerAcrossFlats: 'number',
  joinerClearance: 'number',
  panelGrooveClearance: 'number',
  panelLipSize: 'number',
  dovetailPinClearance: 'number',
  dovetailPinOffset: 'number',
};

/** What each parameter takes, by its name. */
const paramTypes: ReadonlyMap<string, string> = new Map([
  ...Object.entries(defaults).map(([name, value]) => [name, Array.isArray(value) ? 'list' : typeof value] as const),
  ...Object.entries(optionalParams),
]);

/**
 * The parameters given, those given as undefined left unset. Refuses a name no parameter has
 * and a value of the wrong type, as a config file or a script might give. The parameters that
 * take one of a few words are left to `validate()`, which lists them.
 */
export function givenParams(params: Partial<RigframeParams>): Partial<RigframeParams> {
  const given = Object.entries(params).filter(([, value]) => value !== undefined);
  for (const [name, value] of given) {
    const type = paramTypes.get(name);
    if (type === undefined) {
      const meant = nearestParam(name);
      throw new DesignError(`${name} is not a parameter${meant ? `: did you mean ${meant}?` : ''}`);
    }
    if (type === 'number') check(Number.isFinite(value), `${name} must be a finite number, not ${shown(value)}`);
    if (type === 'boolean') check(typeof value === 'boolean', `${name} must be true or false, not ${shown(value)}`);
    if (type === 'list') {
      check(Array.isArray(value), `${name} must be a list, in square brackets, not ${shown(value)}`);
      check((value as unknown[]).every(Number.isFinite), `${name} must be a list of numbers, not ${shown(value)}`);
    }
  }
  return Object.fromEntries(given) as Partial<RigframeParams>;
}

/** A value as a message shows it. */
function shown(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(shown).join(',')}]`;
  return typeof value === 'string' || typeof value === 'object' ? JSON.stringify(value) : String(value);
}

/** The parameter a misspelt name is likeliest to be: the nearest, at most two letters out in any case. */
function nearestParam(name: string): string | undefined {
  const apart = [...paramTypes.keys()].map((param) => ({ param, by: lettersApart(name.toLowerCase(), param.toLowerCase()) }));
  const nearest = apart.reduce((a, b) => (b.by < a.by ? b : a));
  return nearest.by <= 2 ? nearest.param : undefined;
}

/** How many letters have to be added, dropped or changed to turn one word into another. */
function lettersApart(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 0; i < a.length; i++) {
    const next = [i + 1];
    for (let j = 0; j < b.length; j++) {
      next.push(Math.min(next[j]! + 1, row[j + 1]! + 1, row[j]! + (a[i] === b[j] ? 0 : 1)));
    }
    row = next;
  }
  return row[b.length]!;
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

/** The post ends rebated, in either style. */
function rebatedEnds(p: Pick<RigframeParams, 'postRebate'>) {
  return {
    base: p.postRebate === 'bottom' || p.postRebate === 'both',
    tip: p.postRebate === 'top' || p.postRebate === 'both',
  };
}

/**
 * Whether a plate prints turned over, z = thickness down. One does when its underside
 * alone holds post ends: as modelled, their pockets would face the bed, or their ridges
 * stand on it. A middle plate with pockets in both faces prints as modelled.
 */
export function printsTurned(p: Pick<RigframeParams, 'postRebate'>, role: 'bottom' | 'middle' | 'top'): boolean {
  const { base, tip } = rebatedEnds(p);
  return tip && (role === 'top' || (role === 'middle' && !base));
}

/** One fastening per column, from the bottom plate to the top. */
const isTied = (p: Pick<RigframeParams, 'postFastening'>) => p.postFastening === 'through' || p.postFastening === 'chicago';

/** A Chicago column with its thread extension: a barrel in both plates, a bolt head in neither. */
const isExtended = (p: Pick<RigframeParams, 'postFastening' | 'barrelExtension'>) => p.postFastening === 'chicago' && p.barrelExtension;

/**
 * Which recesses print facing the bed, their roofs over air. A plate prints as modelled
 * unless `printsTurned`, so its underside's do: the head counterbore, or an inverted
 * column's nut pocket or barrel counterbore; and turned over, a tied column's top plate's own.
 * Where a column is the same at both ends, the top plate is the bottom plate turned over,
 * usually one part printed one way, so its counterbores do too.
 */
export function recessesOnBed(p: RigframeParams): { readonly head: boolean; readonly nut: boolean; readonly barrel: boolean } {
  const turned = printsTurned(p, 'top');
  const extended = isExtended(p);
  const inverted = p.throughBoltInverted;
  return {
    head: p.boltCounterbore && !extended && (!(isTied(p) && inverted) || turned),
    nut: p.postFastening === 'through' && p.nutPocket && (inverted || turned),
    barrel: p.postFastening === 'chicago' && p.boltCounterbore && (extended || inverted || turned),
  };
}

/**
 * Fills in every optional parameter: clearances from `baseTolerance`, fastener sizes
 * from the tables, a thin post's depth from the corner post.
 */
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
  // Without a washer to seat, a size the tables don't carry needs no washer given.
  const washer =
    (p.washerDiameter === undefined || p.washerThickness === undefined) &&
    (p.boltWasher || isoSizes.includes(p.boltDiameter))
      ? isoWasher(p.boltDiameter)
      : undefined;
  // Nor does a frame without inserts, or without Chicago bolts, need theirs.
  const insert =
    (p.insertHoleDiameter === undefined || p.insertLength === undefined) &&
    (p.postFastening === 'insert' || insertSizes.includes(p.boltDiameter))
      ? heatSetInsert(p.boltDiameter)
      : undefined;
  const barrel =
    (p.barrelDiameter === undefined || p.barrelHeadDiameter === undefined || p.barrelHeadHeight === undefined) &&
    (p.postFastening === 'chicago' || barrelSizes.includes(p.boltDiameter))
      ? chicagoBarrel(p.boltDiameter)
      : undefined;
  const washerDiameter = p.washerDiameter ?? washer?.diameter ?? 0;
  const washerThickness = p.washerThickness ?? washer?.thickness ?? 0;
  // A looked-up recess is deepened by what its bridging steps take, so what it holds seats flush.
  const steps = p.bridgeLayers * p.bridgeLayerHeight;
  const onBed = recessesOnBed(p);
  const settled = {
    ...p,
    postRebateClearance: p.postRebateClearance ?? p.baseTolerance,
    postHoleDiameter: p.postHoleDiameter ?? p.boltDiameter - screw!.pitch,
    counterboreDiameter:
      p.counterboreDiameter ??
      Math.max(screw!.headDiameter, p.boltWasher ? washerDiameter : 0) + p.counterboreClearance,
    counterboreDepth:
      p.counterboreDepth ?? screw!.headHeight + (p.boltWasher ? washerThickness : 0) + (onBed.head ? steps : 0),
    washerDiameter,
    washerThickness,
    insertHoleDiameter: p.insertHoleDiameter ?? insert?.holeDiameter ?? 0,
    insertLength: p.insertLength ?? insert?.length ?? 0,
    tieRodClearance: p.tieRodClearance ?? p.baseTolerance,
    nutAcrossFlats: p.nutAcrossFlats ?? nut!.acrossFlats,
    nutPocketDepth: p.nutPocketDepth ?? nut!.thickness + (onBed.nut ? steps : 0),
    barrelDiameter: p.barrelDiameter ?? barrel?.diameter ?? 0,
    barrelHeadDiameter: p.barrelHeadDiameter ?? barrel?.headDiameter ?? 0,
    barrelHeadHeight: p.barrelHeadHeight ?? barrel?.headHeight ?? 0,
    barrelClearance: p.barrelClearance ?? p.baseTolerance,
    // A coupling nut matches the plain nut for its thread across the flats.
    joinerAcrossFlats: p.joinerAcrossFlats ?? nut!.acrossFlats,
    joinerClearance: p.joinerClearance ?? p.baseTolerance,
    panelGrooveClearance: p.panelGrooveClearance ?? p.baseTolerance,
    panelLipSize: p.panelLipSize ?? p.panelGrooveDepth / 2,
    postThin: p.postThin ?? p.postSize - p.cornerInnerChamfer / 2,
    dovetailPinClearance: p.dovetailPinClearance ?? p.baseTolerance / 2,
    dovetailPinOffset: p.dovetailPinOffset ?? 0,
  };
  if (p.dovetailPinOffset !== undefined) return settled;
  return { ...settled, dovetailPinOffset: widestPinOffset(dovetailSpecOf(settled), p.postSize / 2, columnPlateHoleD(settled)) };
}

/** The counterbore a barrel's head sinks in. */
const barrelRecessD = (p: SettledParams) => p.barrelHeadDiameter + p.counterboreClearance;

/** The widest counterbore for a head: the bolt's, unless a barrel at both ends leaves it none, or a barrel's. */
function headRecessD(p: SettledParams): number {
  if (!p.boltCounterbore) return 0;
  return Math.max(isExtended(p) ? 0 : p.counterboreDiameter, p.postFastening === 'chicago' ? barrelRecessD(p) : 0);
}

/** The widest cut a column makes in a plate: the bolt's or barrel's hole, a counterbore, or the nut pocket across its corners. */
function columnPlateHoleD(p: SettledParams): number {
  return Math.max(
    (p.postFastening === 'chicago' ? Math.max(p.boltDiameter, p.barrelDiameter) : p.boltDiameter) + p.boltClearance,
    headRecessD(p),
    p.postFastening === 'through' && p.nutPocket ? (p.nutAcrossFlats + p.boltClearance) / Math.cos(Math.PI / 6) : 0,
  );
}

/** The switches the geometry reads, from settled parameters. */
export function flagsOf(p: SettledParams): Flags {
  const throughMode = p.postFastening === 'through';
  const chicagoMode = p.postFastening === 'chicago';
  const joinerMode = p.postFastening === 'joiner';
  const thinIntermediates =
    p.intermediatePostStyle === 'thin' && (p.postsAlongWidth > 0 || p.postsAlongDepth > 0);
  const { base, tip } = rebatedEnds(p);
  const ridged = p.postRebateStyle === 'ridge';
  const rebateBase = base && !ridged;
  const rebateTip = tip && !ridged;
  const hasSplits = p.splitWidths.length > 0 || p.splitDepths.length > 0;
  const onBed = recessesOnBed(p);
  return {
    insertMode: p.postFastening === 'insert',
    throughMode,
    chicagoMode,
    joinerMode,
    boredThrough: throughMode || chicagoMode || joinerMode,
    tied: isTied(p),
    barrelAtBothEnds: isExtended(p),
    counterbored: p.boltCounterbore && !isExtended(p),
    thinIntermediates,
    rebateBase,
    rebateTip,
    hasRebate: rebateBase || rebateTip,
    ridgeBase: base && ridged,
    ridgeTip: tip && ridged,
    hasRidge: (base || tip) && ridged,
    headBridged: onBed.head && p.bridgeLayers > 0,
    nutBridged: onBed.nut && p.bridgeLayers > 0,
    barrelBridged: onBed.barrel && p.bridgeLayers > 0,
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
  const barrelBoreD = p.barrelDiameter + 2 * p.barrelClearance;
  const steps = p.bridgeLayers * p.bridgeLayerHeight;
  const equal = (p.boxHeight - (p.levels + 1) * p.plateThickness) / p.levels;
  const bayHeights =
    p.bayHeights.length > 0 ? [...p.bayHeights] : Array.from({ length: Math.max(0, Math.floor(p.levels)) }, () => equal);
  return {
    bayHeights,
    postHeight: bayHeights[0] ?? equal,
    boltHoleD,
    tieRodHoleD,
    nutPocketAf,
    headSeatDepth: p.counterboreDepth - (f.headBridged ? steps : 0),
    nutSeatDepth: p.nutPocketDepth - (f.nutBridged ? steps : 0),
    joinerHexAf,
    barrelHoleD: p.barrelDiameter + p.boltClearance,
    barrelRecessD: barrelRecessD(p),
    barrelRecessDepth: p.barrelHeadHeight + (f.barrelBridged ? steps : 0),
    barrelSeatDepth: p.boltCounterbore ? p.barrelHeadHeight : 0,
    headRecessD: headRecessD(p),
    postBoreD: f.joinerMode
      ? joinerHexAf
      : f.throughMode
        ? tieRodHoleD
        : f.chicagoMode
          ? barrelBoreD
          : f.insertMode
            ? p.insertHoleDiameter
            : p.postHoleDiameter,
    cornerRound: p.plateCornerRadius,
    flushInset: p.postThin / 2,
    cornerColumnInset: p.postSize / 2 - p.cornerPostOutset,
    columnPlateHoleD: columnPlateHoleD(p),
    snapHeight: f.dovetailSeams ? snapHeight(dovetailSpecOf(p)) : 0,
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
    flush: f.thinIntermediates,
    flushInset: d.flushInset,
    cornerOutset: p.cornerPostOutset,
    joined: f.joinedSplitPosts,
  };
}

/** The dovetail joint's sizes, as the seam geometry takes them. */
export function dovetailSpecOf(p: SettledParams): DovetailSpec {
  return {
    depth: p.dovetailDepth,
    neckWidth: p.dovetailNeckWidth,
    angle: p.dovetailAngle,
    cornerRadius: p.dovetailCornerRadius,
    clearance: p.dovetailClearance,
    pinD: p.dovetailPinD,
    pinClearance: p.dovetailPinClearance,
    pinOffset: p.dovetailPinOffset,
    snap: p.dovetailSnap,
  };
}

/** The ridges beside the posts, as the ridge layout takes them. */
export function ridgeSpecOf(p: SettledParams, f: Flags): RidgeSpec {
  // In from the edge past its chamfer, and past the panel where there is one.
  const chamfer = p.plateChamferTop || p.plateChamferBottom ? p.plateEdgeChamfer : 0;
  const start = (panelled: boolean) => Math.max(chamfer, panelled ? p.panelCover + p.panelGrooveWidth : 0);
  return {
    clearance: p.postRebateClearance,
    width: p.postRebateRidgeWidth + p.postRebateRidgeHeight,
    start: {
      front: start(p.grooveFront),
      back: start(p.grooveBack),
      left: start(p.grooveLeft),
      right: start(p.grooveRight),
    },
    cornerReach: p.postSize - p.cornerInnerChamfer,
    edgeReach: f.thinIntermediates ? p.postThin : p.postSize,
    cornersOnly: p.postRebatePosts === 'corners',
  };
}

/** The frame's wall panels, as the panel layout functions take them. */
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
