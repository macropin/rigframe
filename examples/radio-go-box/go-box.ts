/**
 * The radio go box: a Rigframe frame that drops into a large Tactix touch case and
 * carries two transceivers — a Retevis RT95 and a Xiegu G90 — face up in its deck.
 *
 * The case is a truncated pyramid, wider at its rim than at its floor, so the two
 * plates are different sizes: the frame and its bottom plate match the floor, the
 * deck matches the rim, and the deck overhangs the posts on every side. Both radio
 * heads show through windows at the front of the deck, each held in by a retainer
 * ring pulled up under it; their bodies stand on mounts bolted to two cradles in the
 * hollowed bottom plate, either side of a battery tray. A vent block behind each head,
 * an SB50 battery connector, two coax bulkheads and a switch complete the deck.
 *
 * Both plates are wider than a print bed, so each splits at the mid-span post, which
 * is joined back into one part spanning the seam. A second frame of the same layout
 * stands in the case lid (everything named `lid…`), turned over onto the deck.
 *
 * `design(overrides)` builds the whole box from its parameters and checks every
 * placement first, as the OpenSCAD model's asserts do: a cutout that would break into
 * the frame, or a part that would not fit, throws a `DesignError` naming the parameter
 * to change. Nothing is built until a part is asked for, and each part once.
 *
 * Units: millimetres, in the frame's coordinates: the floor footprint from the origin,
 * z = 0 on the case floor. Each plate is built in its own frame, z = 0..plateThickness.
 */
import {
  compound,
  cylinder,
  cut,
  getBounds,
  isEmpty,
  rotate,
  translate,
  unwrap,
  type Shape3D,
  type ValidSolid,
} from 'brepjs';
import {
  boxBetween,
  check,
  common,
  cutTools,
  fuseSolids,
  isoNut,
  plate,
  platePocket,
  prism,
  rigframe,
  splitXCoords,
  type BomRow,
  type Point,
  type Rect,
  type RigframeParams,
  type Vec2,
} from 'brepjs-rigframe';

import {
  adapterPlate,
  adapterPlateHoles,
  batteryStrap,
  faceRetainer,
  g90Retainer,
  mountChecks,
  mountDefaults,
  retainerBase,
  retainerPocket,
  retainerRect,
  rt95Mount,
  rt95Retainer,
  type MountParams,
} from './mounts.js';
import {
  coaxBulkhead,
  EPS,
  faceCornerNotches,
  faceEdgeNotch,
  faceShortSideNotches,
  faceWedgeRebate,
  faceWindow,
  radioDefaults,
  radioFrontPanel,
  radios,
  roundedRect,
  ventGrid,
  type RadioParams,
} from './radios.js';

const cos30 = Math.cos(Math.PI / 6);

// ---------------------------------------------------------------------------
// The frame
// ---------------------------------------------------------------------------

/**
 * The frame, sized to the case floor so it stands on the bottom; its height is the
 * case's bottom section, which puts the deck at the parting line.
 */
export const frameParams: Partial<RigframeParams> = {
  boxWidth: 355,
  boxDepth: 242,
  boxHeight: 114,
  // The case's own corner filet at the floor.
  plateCornerRadius: 20,
  // Chamfer the underside edges only: the posts stand flush with the bottom plate's edge, and the
  // deck's top face meets the case rim at its full thickness.
  plateChamferTop: false,
  // ⚠ 27 rather than the 30 the corner boss would like: the G90's rear connectors run at the back
  // posts' inner chamfer, and a millimetre off the post moves that facet two along the box.
  postSize: 27,
  // A big inner chamfer scoops the bulk out of the rounded corner posts.
  cornerInnerChamfer: 20,
  // Pinned: 'auto' would turn the corners thin with the intermediates.
  cornerPostStyle: 'rounded',
  // The balance point between the nut pocket against the plate corner and the counterbore seat
  // against the chamfer facet; it stays the balance as postSize moves.
  cornerPostOutset: 2,
  // A mid-span post front and back: a footless blade flush with the edge.
  postsAlongWidth: 1,
  intermediatePostStyle: 'thin',
  postThin: 15,
  footFlare: 0,
  footHeight: 0,
  intermediatePostsFlush: true,
  // One M5 per column, end to end, dropped in from the deck: its head counterbored in the deck,
  // its nut captive under the floor, where a spanner cannot reach.
  postFastening: 'through',
  throughBoltInverted: true,
  // Every post end keyed into its plate, so the deck cannot pivot on the columns while they are
  // done up, and the frame stands square before a bolt is turned.
  postRebate: 'both',
  postRebatePosts: 'all',
  postRebateDepth: 1.5,
  // The deck prints face down and the floor as modelled, so each one's recess faces down: bridge
  // both, and deepen each by what its steps take, so the head and nut seat where the M5 × 110
  // was chosen for.
  bridgeLayers: 2,
  counterboreDepth: 5.1, // 4.5 + 0.6
  nutPocketDepth: 4.6, // 4.0 + 0.6
  // Split at the mid-span post, the doubled blades joined back into one post across the seam.
  splitWidths: [1],
  splitPostsJoined: true,
};

// ---------------------------------------------------------------------------
// The build's own parameters
// ---------------------------------------------------------------------------

export interface GoBoxParams extends RadioParams, MountParams {
  /** The deck: the case opening, and its corner filet. */
  readonly topPlateWidth: number;
  readonly topPlateDepth: number;
  readonly topPlateCornerRadius: number;
  /** The bottom plate hollowed to a perimeter brim this wide; it carries every post footprint. */
  readonly bottomPlateBrim: number;

  /** ⚠ The measured cell (DC House 12 V 10 Ah LiFePO4): footprint, length × width, and height. */
  readonly batterySize: Vec2;
  readonly batteryHeight: number;
  /** Run the cell's length along the box depth, which leaves the width for the radio bodies. */
  readonly batteryAlongDepth: boolean;
  /** Fit clearance, added to each tray dimension. */
  readonly batteryClearance: number;
  /** The tray wall, and the deck's lip on the same outline. */
  readonly batteryLipWall: number;
  /** Plate left under the cell: the floor is rebated into the slab. Default `batteryLipWall`. */
  readonly batteryFloor?: number | undefined;
  /** Top of the tray wall, off the plate's underside. Default: flush with the plate's top face. */
  readonly batteryTrayH?: number | undefined;
  /** The tray's corner radius, inner and outer face alike. */
  readonly batteryLipRound: number;
  /** The tray floor hollowed to a ring this wide, from the tray's outer edge. */
  readonly batteryTrayBrim: number;
  /** Where the tray stands. Default: centred on the plate. */
  readonly batteryAt?: Vec2 | undefined;
  /** The ribs tying the tray to the brim, fore and aft, each a pair butted along the seam. */
  readonly batteryRibW: number;
  /** They stop this far inside the plate edge. */
  readonly batteryRibEnd: number;
  /** The tray wall and the deck lip are four corner sections, each wrapping this far along both sides. */
  readonly batteryLipWrap: number;
  /** A rib's tie-down, this far out from the tray's outer face. */
  readonly batteryRibBoltGap: number;
  /** The deck's lip, hanging off its underside. Default: a plate thickness plus the floor's rebate. */
  readonly batteryTopLipH?: number | undefined;
  /** The strap over the cell. Default: the rib pair's own width. */
  readonly batteryStrapW?: number | undefined;

  /** A cradle: two rails, each a ledge in the plate carrying a column of M3 tie-downs. */
  readonly cradleRailW: number;
  /** The mounting pattern: across between a cradle's two columns, and its middle out to an end row. */
  readonly cradleBoltSpan: number;
  readonly cradleBoltPitch: number;
  /** Holes up each rail, the outermost pair on the pattern, the rest evenly between. */
  readonly cradleRowsN: number;
  readonly cradleLen: number;
  /** The inboard column, out from the battery tray's outer face: it sets the whole cradle. */
  readonly cradleInset: number;

  /** Both heads' front ear row, and each head's x out from the box centreline. */
  readonly radioHeadFrontY: number;
  readonly radioHeadOffset: number;
  /** Each head's centre. Default: from the front row and the offset. */
  readonly rt95At?: Vec2 | undefined;
  readonly g90At?: Vec2 | undefined;

  /** The band the vent blocks share, behind the heads, and their grid. */
  readonly ventY: Vec2;
  readonly ventHoleD: number;
  readonly ventPitch: number;

  /** A panel-mount switch's through hole, in the back-left deck pocket. */
  readonly switchHoleD: number;
  readonly switchHoleAt: Vec2;

  /** A bulkhead SO-239 per radio: the keyed double-D bore, its shoulder's recess, and a vent-free circle round it. */
  readonly so239BoreD: number;
  readonly so239FlatW: number;
  readonly so239RecessD: number;
  readonly so239RecessDepth: number;
  readonly so239VentMaskD: number;

  /** ⚠ The Anderson SB50's front face (wide × tall), measured; it is turned 90° in the deck. */
  readonly sb50Face: Vec2;
  /** Fit clearance on each face dimension: it is fed up through the window, so it has to pass. */
  readonly sb50ExtraClearance: number;
  readonly sb50Round: number;
  /** Its four M3 bolts: out from the window edge in x, and either side of the centreline in y. */
  readonly sb50BoltOffset: number;
  readonly sb50BoltRow: number;
  /** Its retainer ring: the band, deep enough to wrap the housing, pocketed into the deck. */
  readonly sb50RetainerWidth: number;
  readonly sb50RetainerThickness: number;
  readonly sb50RebateDepth: number;
  /** Each ear relieved from the ring's free end, stopping this short of the deck face. */
  readonly sb50EarReliefD: number;
  readonly sb50EarNutFromDeck: number;
  /** The nut pocket at the relief's end. Default: an M3 nut's thickness. */
  readonly sb50EarNutDepth?: number | undefined;
  /** Its two M4 through holes, across the ring: the head's counterbore and the pair's placing. */
  readonly sb50ThroughD: number;
  readonly sb50ThroughCboreD: number;
  /** Default: the band's width — right through it, so the head lands on the connector. */
  readonly sb50ThroughCboreDepth?: number | undefined;
  /** The nut pocket in the outboard face. Default: an M4 nut's thickness, so it seats flush. */
  readonly sb50ThroughNutDepth?: number | undefined;
  /** The SB50's own 0.75″ retaining pattern. */
  readonly sb50ThroughGap: number;
  /** The lower hole, up from the ring's free end. ⚠ Deepening the ring moves the pair off the housing's holes. */
  readonly sb50ThroughFromFreeEnd: number;
  /** The through holes as [y, z]. Default: the pair, from the two above. */
  readonly sb50ThroughHoles?: readonly Vec2[] | undefined;
  /** Its centre. Default: hard against the deck's right edge, as far back as the corner post allows. */
  readonly sb50At?: Vec2 | undefined;

  /** The G90's mount: the slab across and along its cradle. Default: all the cradle gives it. */
  readonly g90MountBase?: number | undefined;
  readonly g90MountLen?: number | undefined;
  /** ⚠ The G90's own bolt pattern, [across, along] — not published; measure your set. */
  readonly g90RadioPattern: Vec2;
  /** ⚠ Where that pattern sits on the mount: carried forward off the back posts for the set's rear connectors. */
  readonly g90RadioOffset: Vec2;
  /** The RT95's mount grips the body by its side screws, so no fit: the span is the body itself. */
  readonly rt95BodyFit: number;
  readonly rt95MountBase?: number | undefined;
  /** How much of the body the upstands cover. Default: as deep as the cradle rows leave them. */
  readonly rt95MountDepth?: number | undefined;

  /** Slab left outside a face coupon's widest cut. */
  readonly faceCouponMargin: number;

  /** The lid's depth, rim to inner face: the second frame's height. */
  readonly lidHeight: number;
  /** How far the lid plate's head window opens past the deck's, per side, and the wall of the duct round it. */
  readonly lidFaceClearance: number;
  readonly lidFaceBorder: number;
  /** The switch's column in the lid, a size chosen for the switch and its boot. */
  readonly lidSwitchCut: Vec2;
  /** Each bulkhead's round column, clear of the PL-259 that screws onto it. */
  readonly lidSo239CutD: number;
  /** The storage opening in the lid plate's middle band: its corner, and the plate left round it. */
  readonly lidStorageRound: number;
  readonly lidStorageMargin: number;
  /** The cord bar at each narrow end of it: its square section, set by the nut pocket it carries. */
  readonly lidStorageBarSize: number;
  /** Its cord holes: 4 mm elastic plus a loose fit, so a cut end threads by hand. */
  readonly lidStorageCordD: number;
  readonly lidStorageCordN: number;
}

export const defaults: GoBoxParams = {
  ...radioDefaults,
  ...mountDefaults,
  topPlateWidth: 384,
  topPlateDepth: 267,
  topPlateCornerRadius: 30,
  bottomPlateBrim: 20,
  batterySize: [150, 65],
  batteryHeight: 94,
  batteryAlongDepth: true,
  batteryClearance: 0.2,
  batteryLipWall: 3,
  batteryLipRound: 1.5,
  batteryTrayBrim: 12,
  batteryRibW: 12,
  batteryRibEnd: 10,
  batteryLipWrap: 12,
  batteryRibBoltGap: 6,
  cradleRailW: 12,
  cradleBoltSpan: 130,
  cradleBoltPitch: 80,
  cradleRowsN: 6,
  cradleLen: 180,
  cradleInset: 3.2,
  radioHeadFrontY: 35,
  radioHeadOffset: 105,
  ventY: [92, 210],
  ventHoleD: 4,
  ventPitch: 9,
  switchHoleD: 12,
  switchHoleAt: [45, 234],
  so239BoreD: 16,
  so239FlatW: 15,
  so239RecessD: 22,
  so239RecessDepth: 5,
  so239VentMaskD: 25,
  sb50Face: [35.1, 15.9],
  sb50ExtraClearance: 1.0,
  sb50Round: 2,
  sb50BoltOffset: 6,
  sb50BoltRow: 14,
  sb50RetainerWidth: 9,
  sb50RetainerThickness: 41.5,
  sb50RebateDepth: 1.5,
  sb50EarReliefD: 7,
  sb50EarNutFromDeck: 8,
  sb50ThroughD: 4.4,
  sb50ThroughCboreD: 7.5,
  sb50ThroughGap: 19.05,
  sb50ThroughFromFreeEnd: 6,
  g90RadioPattern: [96, 138],
  g90RadioOffset: [3, -10],
  rt95BodyFit: 0,
  faceCouponMargin: 8,
  lidHeight: 45,
  lidFaceClearance: 3,
  lidFaceBorder: 2,
  lidSwitchCut: [20, 40],
  lidSo239CutD: 23,
  lidStorageRound: 10,
  lidStorageMargin: 20,
  lidStorageBarSize: 8.5,
  lidStorageCordD: 4.6,
  lidStorageCordN: 5,
};

/** A part in place, coloured by kind in the previews: `plate`, `post`, `mount` (a bolt-on part) or `cell`. */
export interface GoBoxPart {
  readonly name: string;
  readonly kind: 'plate' | 'post' | 'mount' | 'cell';
  readonly shape: Shape3D;
}

/** A bill of materials row; a screw's carries its length under the head. */
export interface GoBoxBomRow extends BomRow {
  readonly length?: number;
}

/** A face cut into the deck: where it sits, the ring's window and ears, its rebate, outline, and the deck's window. */
interface HeadCut {
  readonly at: Vec2;
  readonly win: Vec2;
  readonly holes: readonly Vec2[];
  readonly rebate: number;
  readonly profile: readonly Point[] | undefined;
  readonly deckWin: Vec2;
}

/** A column the lid plate reserves: a window grown by `clearance`, ringed by a duct. */
interface LidColumn {
  readonly at: Vec2;
  readonly size: Vec2;
  readonly profile: readonly Point[] | undefined;
  readonly clearance: number;
  readonly round: number;
}

const rectsOverlap = (a: Rect, b: Rect) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
const rectInside = (a: Rect, b: Rect) => a[0] >= b[0] && a[1] >= b[1] && a[2] <= b[2] && a[3] <= b[3];
const shift = (r: Rect, v: Vec2): Rect => [r[0] - v[0], r[1] - v[1], r[2] - v[0], r[3] - v[1]];

/** Socket cap screw lengths a fastener shop stocks (DIN 912 / ISO 4762), mm. */
const STOCK_LENGTHS = [
  4, 5, 6, 8, 10, 12, 14, 16, 18, 20, 22, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 90, 100, 110, 120, 130, 140,
  150, 160, 180, 200,
];
/** The shortest stock length that reaches `min`. */
const stockAtLeast = (min: number) => STOCK_LENGTHS.find((l) => l >= min - 1e-9);
const mm = (v: number) => `${Number(v.toFixed(2))} mm`;

/**
 * The go box from its parameters: `overrides` over `defaults`, and `frameOverrides`
 * over `frameParams`. Every placement is checked first, throwing a `DesignError`.
 */
export function design(overrides: Partial<GoBoxParams> = {}, frameOverrides: Partial<RigframeParams> = {}) {
  const g: GoBoxParams = { ...defaults, ...overrides };
  const frame = rigframe({ ...frameParams, ...frameOverrides });
  const p = frame.params;
  const t = p.plateThickness;
  const [W, D, H] = [p.boxWidth, p.boxDepth, p.boxHeight];
  const s = p.postSize;
  const chamfer = p.plateEdgeChamfer;
  const tol = p.baseTolerance;
  const layers = p.bridgeLayers;
  const layerH = p.bridgeLayerHeight;
  const centre: Vec2 = [W / 2, D / 2];

  // The deck bridges its own counterbores, so it checks them; the library checks its nut pockets.
  check(layers * layerH < p.counterboreDepth, "the deck's bridging support layers are deeper than its head counterbore");
  // The ear counterbores take the deck's bridging, deepened by what the steps take.
  const r = radios(g, layers, layerH);
  const mc = mountChecks(g, r);
  const wr = g.radioWinRound;
  const earD = r.radioEarD;

  // --- the floor's tie-downs: an M3 in from above, its nut captive in the underside ------------
  const m3 = isoNut(3);
  const tieDownBoltD = g.radioBoltD;
  // The nut plus boltClearance, as every nut pocket here; its thickness plus the bridging steps.
  const tieDownNutAf = m3.acrossFlats + p.boltClearance;
  const tieDownNutDepth = m3.thickness + layers * layerH;
  const tieDownNutR = tieDownNutAf / cos30 / 2;

  // --- the battery tray, its ribs and the deck's lip -----------------------------------------
  const batteryFloor = g.batteryFloor ?? g.batteryLipWall;
  const batteryRebate = t - batteryFloor;
  const batteryTrayH = g.batteryTrayH ?? t;
  check(
    batteryFloor > 0 && batteryFloor <= t,
    'the battery tray floor must be a rebate in the plate slab: thicker than nothing and no thicker than plateThickness (batteryFloor)',
  );
  check(
    batteryTrayH >= t,
    "the battery tray wall stops short of the plate's top face, so the pocket is shallower than the rebate it is cut for (raise batteryTrayH)",
  );
  const batteryAt = g.batteryAt ?? centre;
  // The cell's footprint as it lies, [x, y].
  const cell: Vec2 = g.batteryAlongDepth ? [g.batterySize[1], g.batterySize[0]] : [g.batterySize[0], g.batterySize[1]];
  const batteryOuterWidth = cell[0] + g.batteryClearance + 2 * g.batteryLipWall;
  const batteryOuterDepth = cell[1] + g.batteryClearance + 2 * g.batteryLipWall;
  // The pocket: what a part standing on a cradle has to leave open.
  const batteryPocketWidth = batteryOuterWidth - 2 * g.batteryLipWall;
  check(g.batteryLipWrap >= g.batteryLipWall, 'a battery lip corner section shorter than the wall is thick is not a wrap (raise batteryLipWrap)');
  check(
    2 * g.batteryLipWrap < Math.min(batteryOuterWidth, batteryOuterDepth),
    "the battery lip's corner sections meet in the middle of the short sides, so no break is left (lower batteryLipWrap)",
  );
  const batteryRibRuns: Vec2[] = [
    [g.batteryRibEnd, batteryAt[1] - batteryOuterDepth / 2],
    [batteryAt[1] + batteryOuterDepth / 2, D - g.batteryRibEnd],
  ];
  const batteryRibRunLen = Math.min(...batteryRibRuns.map(([a, b]) => b - a));
  const batteryRibBoltRows: Vec2 = [
    batteryAt[1] - batteryOuterDepth / 2 - g.batteryRibBoltGap,
    batteryAt[1] + batteryOuterDepth / 2 + g.batteryRibBoltGap,
  ];
  check(g.batteryRibW / 2 >= tieDownNutR, 'the battery rib arms are too narrow for their tie-down nut pockets (widen batteryRibW)');
  check(
    g.batteryRibBoltGap >= tieDownNutR && g.batteryRibBoltGap <= batteryRibRunLen - tieDownNutR,
    'the battery rib tie-downs do not sit on their rib arms: batteryRibBoltGap runs the nut pocket into the battery tray, or off the far end of the rib',
  );
  const batteryGap = H - t - batteryFloor - g.batteryHeight;
  // Sinking the cell drops its top face, so the lip grows by the same to keep its engagement.
  const batteryTopLipH = g.batteryTopLipH ?? t + batteryRebate;
  check(batteryGap >= 0, 'the battery is taller than the space between the two plates');
  check(
    batteryTopLipH > batteryGap,
    "the deck's battery lip does not reach past the battery's top face, so it cannot locate it (raise batteryTopLipH)",
  );
  check(
    H - t - batteryTopLipH > batteryTrayH,
    "the deck's battery lip reaches down into the bottom plate's tray (lower batteryTopLipH)",
  );
  // The strap: its legs stand in the tray wall's band, its feet on the rib tie-downs, its spine
  // on the cell's top face.
  const batteryStrapW = g.batteryStrapW ?? 2 * g.batteryRibW;
  const batteryStrapLen = batteryOuterDepth - 2 * g.batteryLipWall;
  const batteryStrapH = batteryFloor + g.batteryHeight - t;
  const batteryStrapRowOffset = batteryRibBoltRows[1] - batteryAt[1];
  check(
    batteryStrapW / 2 <= batteryOuterWidth / 2 - g.batteryLipWrap,
    'the battery strap is too wide for the break in the middle of the tray wall: its legs would land on a corner section (narrow batteryStrapW, or shorten batteryLipWrap)',
  );
  check(
    t + batteryStrapH + g.strapT <= H - t,
    'the battery strap stands into the deck: the band over the cell is thicker than the space left above it (thin strapT, or lower the cell)',
  );

  // --- the two cradles -----------------------------------------------------------------------
  const cradleRowPitch = (2 * g.cradleBoltPitch) / (g.cradleRowsN - 1);
  const cradleInOffset = batteryOuterWidth / 2 + g.cradleInset;
  const cradleOutOffset = cradleInOffset + g.cradleBoltSpan;
  const cradleY0 = (D - g.cradleLen) / 2;
  // Each rail across the box as offsets from the plate centre: the rail width on its column,
  // the inboard one extended (buried EPS) to butt the tray, the outboard one cut back to the
  // plate's chamfered edge.
  const cradleRailInExt = Math.max(0, g.cradleInset - g.cradleRailW / 2 + EPS);
  const cradleRailIn: Vec2 = [cradleInOffset - g.cradleRailW / 2 - cradleRailInExt, cradleInOffset + g.cradleRailW / 2];
  const cradleRailOut: Vec2 = [
    cradleOutOffset - g.cradleRailW / 2,
    Math.min(cradleOutOffset + g.cradleRailW / 2, W / 2 - chamfer - tol),
  ];
  check(
    W / 2 - cradleOutOffset - tieDownNutR >= chamfer,
    'the cradle bolt span is too wide for this plate: the outboard nut pocket reaches the plate edge chamfer',
  );
  check(
    cradleOutOffset + g.cradleRailW / 2 >= W / 2 - g.bottomPlateBrim,
    "the cradle's outboard rail misses the perimeter brim: it would hang over the hollowed middle of the plate",
  );
  check(
    cradleRailInExt <= g.cradleRailW,
    "the cradle's inboard rail is extended further than its own width to reach the battery tray, which makes it a slab rather than a rail (reduce cradleInset, or widen cradleRailW)",
  );
  check(cradleY0 >= s, 'the cradle rails are too long: they run into the corner posts (reduce cradleLen)');
  check(
    g.cradleLen / 2 - g.cradleBoltPitch >= tieDownNutR,
    "the cradle's end bolts hang off the ends of the rail (reduce cradleBoltPitch or lengthen cradleLen)",
  );
  const cradleColumns = (side: number) => [batteryAt[0] + side * cradleInOffset, batteryAt[0] + side * cradleOutOffset];
  const cradleRows = Array.from(
    { length: g.cradleRowsN },
    (_, i) => batteryAt[1] + (i - (g.cradleRowsN - 1) / 2) * cradleRowPitch,
  );

  // --- the heads -----------------------------------------------------------------------------
  // Both share one front line (their ear rows, so their window fronts too), each pushed as far
  // outboard as the deck allows, symmetrically about the seam.
  const headFront = (holes: readonly Vec2[]) => Math.min(...holes.map((h) => h[1]));
  const rt95At: Vec2 = g.rt95At ?? [W / 2 + g.radioHeadOffset, g.radioHeadFrontY - headFront(r.rt95Holes)];
  const g90At: Vec2 = g.g90At ?? [W / 2 - g.radioHeadOffset, g.radioHeadFrontY - headFront(r.g90Holes)];
  // A head's widest reach each way: window edge or ear counterbore, whichever is further.
  const headFrontCut = (win: Vec2, holes: readonly Vec2[]) => Math.min(-win[1] / 2, headFront(holes) - earD / 2);
  const headRearCut = (win: Vec2, holes: readonly Vec2[]) =>
    Math.max(win[1] / 2, Math.max(...holes.map((h) => h[1])) + earD / 2);
  const headHalfWidth = (win: Vec2, holes: readonly Vec2[]) =>
    Math.max(win[0] / 2, Math.max(...holes.map((h) => Math.abs(h[0]))) + earD / 2);
  // A head's whole cut, [x0, y0, x1, y1]: what the deck's other cuts are placed against.
  const headRect = (h: { at: Vec2; deckWin: Vec2; holes: readonly Vec2[] }): Rect => [
    h.at[0] - headHalfWidth(h.deckWin, h.holes),
    h.at[1] + headFrontCut(h.deckWin, h.holes),
    h.at[0] + headHalfWidth(h.deckWin, h.holes),
    h.at[1] + headRearCut(h.deckWin, h.holes),
  ];
  const heads: { readonly rt95: HeadCut; readonly g90: HeadCut } = {
    rt95: { at: rt95At, win: r.rt95Win, holes: r.rt95Holes, rebate: g.rt95RebateDepth, profile: r.rt95WinProfile, deckWin: r.rt95Win },
    g90: { at: g90At, win: r.g90Win, holes: r.g90Holes, rebate: g.g90RebateDepth, profile: undefined, deckWin: r.g90DeckWin },
  };
  const [seamX] = splitXCoords(frame.layout);
  check(seamX !== undefined, 'the go box splits its plates at the mid-span post (splitWidths)');
  const seam = seamX!;
  check(
    Math.min(rt95At[1] + headFrontCut(r.rt95Win, r.rt95Holes), g90At[1] + headFrontCut(r.g90DeckWin, r.g90Holes)) > p.postThin,
    'a radio head cutout reaches the flush mid-span post blades under the front of the deck: increase radioHeadFrontY',
  );
  check(
    g90At[0] + headHalfWidth(r.g90DeckWin, r.g90Holes) < seam && rt95At[0] - headHalfWidth(r.rt95Win, r.rt95Holes) > seam,
    'a radio head cutout crosses the split seam: it would be halved between the two printed sub-plates',
  );
  check(
    r.radioCboreDepth < t && g.radioCboreD > g.radioBoltD,
    'the radio ear counterbore is deeper than the top plate, or no wider than the screw hole',
  );
  // An ear sits on the diagonal from the window's corner, so the plate its counterbore leaves is
  // measured along it; the G90's deck window is looser, which comes straight off its web.
  const earWeb = (margin: number) => Math.SQRT2 * (margin + wr) - wr - g.radioCboreD / 2;
  check(
    earWeb(g.radioEarMargin) > 0 && earWeb(g.radioEarMargin - g.g90DeckClearance / 2) > 0,
    'the radio ear counterbores break into the face window: increase radioEarMargin, or tighten g90DeckClearance',
  );
  // How far inboard the front-left corner post reaches at a given y: the full footprint ahead of
  // its inner chamfer, the chamfer's diagonal, nothing behind it. Its rear face counts as post.
  const c = p.cornerInnerChamfer;
  const frontPostInnerX = (y: number) => (y > s ? 0 : y <= s - c ? s : s - (y - (s - c)));
  const deckOffset: Vec2 = [(g.topPlateWidth - W) / 2, (g.topPlateDepth - D) / 2];
  const topPlateLeftX = -deckOffset[0];
  const topPlateRightX = W + deckOffset[0];
  const topPlateBackY = D + deckOffset[1];
  const topPlateFrontY = -deckOffset[1];
  // How far out the deck is usable at y: the post, or behind it the deck's own edge.
  const deckClearLeft = (y: number) => (y > s ? topPlateLeftX + chamfer : frontPostInnerX(y));
  const deckClearRight = (y: number) => (y > s ? topPlateRightX - chamfer : W - frontPostInnerX(y));
  check(
    g90At[0] - headHalfWidth(r.g90DeckWin, r.g90Holes) > deckClearLeft(g90At[1] + headFrontCut(r.g90DeckWin, r.g90Holes)) &&
      rt95At[0] + headHalfWidth(r.rt95Win, r.rt95Holes) < deckClearRight(rt95At[1] + headFrontCut(r.rt95Win, r.rt95Holes)),
    "a radio head cutout runs off the clear deck: it reaches a front corner post under the plate, or the plate's own edge (reduce radioHeadOffset, or move the heads back with radioHeadFrontY)",
  );
  // The battery stands up under the deck between the heads, so each window clears the tray.
  check(
    g90At[0] + r.g90DeckWin[0] / 2 < batteryAt[0] - batteryOuterWidth / 2 &&
      rt95At[0] - r.rt95Win[0] / 2 > batteryAt[0] + batteryOuterWidth / 2,
    'a radio head window reaches the battery tray outline: the head body would foul the battery (increase radioHeadOffset, or move the heads back with radioHeadFrontY)',
  );
  // The deck lip is notched back to each head's cut, snapped past any wall an edge lands part
  // way through, so a wall is taken whole rather than shaved to a sliver.
  const wallBands = (at: number, outer: number): Vec2[] => [
    [at - outer / 2, at - outer / 2 + g.batteryLipWall],
    [at + outer / 2 - g.batteryLipWall, at + outer / 2],
  ];
  const snap = (v: number, bands: readonly Vec2[], hi: boolean) => {
    const band = bands.find((b) => v > b[0] && v < b[1]);
    return band ? (hi ? band[1] : band[0]) : v;
  };
  const headNotch = (h: Rect): Rect => {
    const xb = wallBands(batteryAt[0], batteryOuterWidth);
    const yb = wallBands(batteryAt[1], batteryOuterDepth);
    return [snap(h[0], xb, false), snap(h[1], yb, false), snap(h[2], xb, true), snap(h[3], yb, true)];
  };

  // --- the vent blocks -----------------------------------------------------------------------
  // One behind each head, its x span the head's whole cut, sharing one y band; the battery's
  // band down the middle stays blank.
  const ventRects: Rect[] = [heads.g90, heads.rt95].map((h) => {
    const hr = headRect(h);
    return [hr[0], g.ventY[0], hr[2], g.ventY[1]];
  });
  const batteryRect: Rect = [
    batteryAt[0] - batteryOuterWidth / 2,
    batteryAt[1] - batteryOuterDepth / 2,
    batteryAt[0] + batteryOuterWidth / 2,
    batteryAt[1] + batteryOuterDepth / 2,
  ];
  check(
    ventRects.every(
      (v) =>
        !(
          v[1] <= Math.max(rt95At[1] + headRearCut(r.rt95Win, r.rt95Holes), g90At[1] + headRearCut(r.g90DeckWin, r.g90Holes)) ||
          v[3] >= D - s ||
          v[0] <= topPlateLeftX + chamfer ||
          v[2] >= topPlateRightX - chamfer ||
          (v[0] < seam && v[2] > seam) ||
          rectsOverlap(v, batteryRect)
        ),
    ),
    'a vent block does not fit the clear deck: it reaches a head cutout, a back corner post, the plate\'s own edge, the split seam, or the battery standing under the deck',
  );
  // The rings hang under the deck and reach past the cut they ring, so it is the ring that has to
  // stay off the vent holes: checked against the first hole row, which the grid centres.
  const ventHoleFront = (v: Rect) =>
    v[1] + (v[3] - v[1] - (Math.floor((v[3] - v[1]) / g.ventPitch) - 1) * g.ventPitch) / 2 - g.ventHoleD / 2;
  check(
    retainerRect(g90At, r.g90Win, g.retainerWidth)[3] <= ventHoleFront(ventRects[0]!) &&
      retainerRect(rt95At, r.rt95Win, g.retainerWidth)[3] <= ventHoleFront(ventRects[1]!),
    "a head retainer reaches its vent block's holes: the ring bolted under the deck would stand over them (narrow retainerWidth, or move the blocks back with ventY)",
  );
  // A ring's pocket and its ear counterbores stack through the deck from opposite faces; what is
  // left between them is the web each cap screw bears on.
  check(
    Math.max(g.rt95RebateDepth, g.g90RebateDepth) + r.radioCboreDepth < t,
    "a head retainer's rebate and an ear counterbore would meet through the deck, leaving its cap screw nothing to bear on (reduce rt95RebateDepth / g90RebateDepth, or radioCboreSeat)",
  );
  // The G90's notches and wedge each stay over the ring's band, which keeps them from opening into
  // the case, and inside the head's own cut, which the vents are placed against.
  const g90Band = (half: number) => half + g.retainerWidth;
  check(
    r.g90DeckWin[1] / 2 + g.g90RearNotchDepth < Math.min(g90Band(r.g90Win[1] / 2), headRearCut(r.g90DeckWin, r.g90Holes)),
    "the G90's rear notch reaches past the retainer band under it, so it would open into the case, or past the head's cut rectangle into the vent block behind it (reduce g90RearNotchDepth)",
  );
  check(
    r.g90DeckWin[1] / 2 + g.g90CornerNotchDepth <
      Math.min(g90Band(r.g90Win[1] / 2), headRearCut(r.g90DeckWin, r.g90Holes), -headFrontCut(r.g90DeckWin, r.g90Holes)),
    "a G90 corner notch reaches past the retainer band under it, so it would open into the case, or past the head's cut rectangle into what is placed against it (reduce g90CornerNotchDepth)",
  );
  check(
    r.g90DeckWin[0] / 2 + g.g90ShortNotchDepth < Math.min(g90Band(r.g90Win[0] / 2), headHalfWidth(r.g90DeckWin, r.g90Holes)),
    "a G90 short-side notch reaches past the retainer band under it, so it would open into the case, or past the head's cut rectangle into what is placed against it (reduce g90ShortNotchDepth)",
  );
  // The wedge is cut deeper than the plate, so it opens the pocket floor along the window's edge:
  // at 45° it has come back by the plate it has left below that floor.
  check(
    r.g90DeckWin[0] / 2 + g.g90MicWedgeDepth - t + g.g90RebateDepth < g90Band(r.g90Win[0] / 2),
    "the G90's mic wedge cuts through the deck past the retainer band under it, so it would open into the case (reduce g90MicWedgeDepth, or g90RebateDepth)",
  );

  // --- the switch and the coax bulkheads -------------------------------------------------------
  // The deck's back-left corner arc's centre in x: inboard of it the straight back edge bounds it.
  const topPlateArcX = g.topPlateCornerRadius - deckOffset[0];
  const sw = g.switchHoleAt;
  check(
    sw[0] - g.switchHoleD / 2 >= topPlateArcX &&
      sw[0] + g.switchHoleD / 2 < seam &&
      sw[1] - g.switchHoleD / 2 > g.ventY[1] &&
      sw[1] + g.switchHoleD / 2 < topPlateBackY - chamfer,
    'the switch hole does not fit the clear back-left deck pocket: it reaches the corner post or its filet, the split seam, the vent blocks, or the plate back edge',
  );
  // Each on its radio's x, on the switch's rear line.
  const so239At: Vec2[] = [
    [g90At[0], sw[1]],
    [rt95At[0], sw[1]],
  ];
  const so239R = g.so239RecessD / 2;
  check(
    g.so239RecessDepth < t &&
      so239At.every(
        (q) =>
          !(
            q[1] + so239R >= topPlateBackY - chamfer ||
            Math.abs(q[0] - seam) <= so239R ||
            q[0] - so239R <= s ||
            q[0] + so239R >= W - s ||
            (q[1] + so239R > D - p.postThin && q[0] - so239R < seam + s && q[0] + so239R > seam - s) ||
            Math.hypot(q[0] - sw[0], q[1] - sw[1]) <= so239R + g.switchHoleD / 2
          ),
      ),
    'an SO-239 recess does not fit the clear rear deck: it reaches the plate back edge, the switch hole, the split seam, a corner post or the mid-span blade (or the recess is deeper than the plate)',
  );

  // --- the SB50 ------------------------------------------------------------------------------
  // Turned 90°: its face width runs along the box depth, so the pattern is narrow in x.
  const sb50Win: Vec2 = [g.sb50Face[1] + g.sb50ExtraClearance, g.sb50Face[0] + g.sb50ExtraClearance];
  const sb50BoltD = g.radioBoltD;
  const sb50CboreD = g.radioCboreD;
  const sb50CboreDepth = r.radioCboreDepth;
  const sb50BoltHoles: Vec2[] = [-1, 1].flatMap((sx) =>
    [-1, 1].map((sy): Vec2 => [sx * (sb50Win[0] / 2 + g.sb50BoltOffset), sy * g.sb50BoltRow]),
  );
  check(
    g.sb50RetainerWidth - g.sb50BoltOffset - sb50BoltD / 2 >= g.retainerWallMin && g.sb50BoltOffset - sb50BoltD / 2 >= g.retainerWallMin,
    "the SB50 retainer's band leaves too little material either side of an ear hole (widen sb50RetainerWidth, or move the bolts with sb50BoltOffset)",
  );
  check(
    g.sb50RebateDepth + sb50CboreDepth < t,
    "the SB50 retainer's rebate and its bolt counterbores would meet through the deck, leaving the cap screws nothing to bear on (reduce sb50RebateDepth)",
  );
  // The ear screws would run the whole ring; the relief brings the nut up to meet them instead.
  const sb50EarNutAf = m3.acrossFlats + p.boltClearance;
  const sb50EarNutDepth = g.sb50EarNutDepth ?? m3.thickness;
  const sb50EarReliefDepth = g.sb50RetainerThickness - g.sb50EarNutFromDeck;
  // The relief's widest cut; its nut pocket turns a flat to the near side, so never governs there.
  const sb50EarReliefW = Math.max(g.sb50EarReliefD, sb50EarNutAf / cos30);
  // It breaks the band's outer face on purpose, but must stay on that face's straight run.
  const sb50EarCornerReach = Math.hypot(g.sb50RetainerWidth - g.sb50BoltOffset, sb50Win[1] / 2 - g.sb50Round - g.sb50BoltRow);
  check(
    g.sb50BoltOffset - sb50EarReliefW / 2 >= g.retainerWallMin && sb50EarReliefW / 2 <= sb50EarCornerReach,
    "an SB50 ear relief does not fit the band it is bored up: it breaks into the window, or it reaches past the corner where the band's outer face gives way to its arc and wraps that corner instead of channelling the face (thin sb50EarReliefD)",
  );
  // M4 through holes across the ring: the only thing carrying the connector, against the cable.
  const m4 = isoNut(4);
  const sb50ThroughCboreDepth = g.sb50ThroughCboreDepth ?? g.sb50RetainerWidth;
  const sb50ThroughNutAf = m4.acrossFlats + p.boltClearance;
  const sb50ThroughNutDepth = g.sb50ThroughNutDepth ?? m4.thickness;
  const sb50ThroughHoles: Vec2[] = [
    ...(g.sb50ThroughHoles ?? [0, 1].map((k): Vec2 => [0, g.sb50ThroughFromFreeEnd + k * g.sb50ThroughGap])),
  ];
  const sb50ThroughW = Math.max(g.sb50ThroughD, g.sb50ThroughCboreD, sb50ThroughNutAf / cos30);
  check(
    g.sb50ThroughGap - sb50ThroughW >= g.retainerWallMin &&
      sb50ThroughHoles.every(
        ([y]) =>
          Math.abs(y) + sb50ThroughW / 2 <= sb50Win[1] / 2 - g.sb50Round &&
          Math.min(...sb50BoltHoles.map((h) => Math.abs(h[1] - y))) >= (sb50BoltD + sb50ThroughW) / 2,
      ),
    'an SB50 through hole does not fit the sides it is bored through: the two run into each other, or one runs off the straight face into the window\'s corner arc or into an ear hole coming the other way (move them, close up sb50ThroughGap, or thin sb50ThroughCboreD)',
  );
  const sb50At: Vec2 = g.sb50At ?? [W - 8, 182];
  const sb50Half: Vec2 = [sb50Win[0] / 2 + g.sb50BoltOffset + sb50CboreD / 2, Math.max(sb50Win[1] / 2, g.sb50BoltRow + sb50CboreD / 2)];
  const sb50Rect: Rect = [sb50At[0] - sb50Half[0], sb50At[1] - sb50Half[1], sb50At[0] + sb50Half[0], sb50At[1] + sb50Half[1]];
  const sb50RetainerRect = retainerRect(sb50At, sb50Win, g.sb50RetainerWidth);
  // The pocket the ring is rebated into: the widest thing the pattern puts in the deck.
  const pr = g.retainerRebateClearance;
  const sb50PocketRect: Rect = [sb50RetainerRect[0] - pr, sb50RetainerRect[1] - pr, sb50RetainerRect[2] + pr, sb50RetainerRect[3] + pr];
  check(g.sb50BoltOffset > sb50CboreD / 2, 'the SB50 bolt counterbores break into the face window: increase sb50BoltOffset');
  const topPlateArcY0 = topPlateFrontY + g.topPlateCornerRadius;
  const topPlateArcY1 = topPlateBackY - g.topPlateCornerRadius;
  const rebateClr = p.postRebateClearance;
  check(
    sb50PocketRect[2] < topPlateRightX - chamfer &&
      sb50PocketRect[1] > Math.max(topPlateArcY0, s + rebateClr) &&
      sb50PocketRect[3] < Math.min(topPlateArcY1, D - s - rebateClr) &&
      !rectsOverlap(sb50PocketRect, retainerRect(rt95At, r.rt95Win, g.retainerWidth + pr)),
    "the SB50 does not fit the clear right deck band: its retainer's pocket reaches the plate edge, a corner filet, a corner post's own pocket, or the RT95 head's",
  );

  // --- the mounts on the cradles -------------------------------------------------------------
  // How wide a part standing on a cradle can be: the rail it lands on, the battery pocket inboard
  // (the tray wall is flush, so it stands on that and stops tol short of the pocket), the edge.
  const cradleMountBounds = [
    g.cradleBoltSpan / 2 + g.cradleRailW / 2,
    cradleInOffset + g.cradleBoltSpan / 2 - batteryPocketWidth / 2 - tol,
    W / 2 - cradleInOffset - g.cradleBoltSpan / 2,
  ];
  const cradleMountBase = 2 * Math.min(...cradleMountBounds);
  const g90MountBase = g.g90MountBase ?? cradleMountBase;
  const g90MountLen = g.g90MountLen ?? g.cradleLen;
  check(
    cradleMountBounds.every((b) => g90MountBase / 2 <= b),
    "the G90's mount is wider than its cradle gives it: it hangs off the rail it lands on, off the plate edge outboard of it, or over the battery pocket beside it (narrow g90MountBase)",
  );
  // Bolted to every row of its cradle, the rows taken to offsets from the plate's centre.
  const g90MountRows = cradleRows.map((y) => y - batteryAt[1]);
  // The radio's bolts take nuts in the open window under the mount, inboard of the rail.
  check(
    Math.abs(g.g90RadioOffset[0]) + g.g90RadioPattern[0] / 2 + tieDownNutR <= g.cradleBoltSpan / 2 - g.cradleRailW / 2,
    'a G90 radio bolt lands on a cradle rail, so its nut has nowhere to go under the mount (close up g90RadioPattern, reduce g90RadioOffset, or narrow cradleRailW)',
  );
  // A nut-sized hole at each of the radio's bolts, for a cradle carried out over the brim; as
  // built all four fall in the window and it takes nothing.
  const g90RadioNutReliefD = tieDownNutAf / cos30 + 2 * tol;
  const g90MountAt: Vec2 = [batteryAt[0] - cradleInOffset - g.cradleBoltSpan / 2, batteryAt[1]];
  const rt95MountAt: Vec2 = [batteryAt[0] + cradleInOffset + g.cradleBoltSpan / 2, batteryAt[1]];
  const rt95MountSpan = g.rt95Body[0] + 2 * g.rt95BodyFit;
  const rt95MountBase = g.rt95MountBase ?? cradleMountBase;
  check(
    cradleMountBounds.every((b) => rt95MountBase / 2 <= b),
    "the RT95 mount's slab is wider than its cradle gives it: it hangs off the rail it lands on, off the plate edge outboard of it, or over the battery pocket beside it (narrow rt95MountBase)",
  );
  const rt95MountPivotZ = g.rt95MountPivotZ ?? g.rt95MountFloor + 18;
  check(
    t + rt95MountPivotZ + g.rt95MountCrown <= H - t,
    "the RT95 mount's upstands stand into the deck (lower rt95MountPivotZ, or raise boxHeight)",
  );
  // It takes the cradle's middle row pair; its upstands are as deep as those rows leave them, a
  // head and as much again for the driver short of each.
  const rt95MountRowOffset = cradleRowPitch * (g.cradleRowsN % 2 === 0 ? 0.5 : 1);
  const rt95MountDepth = g.rt95MountDepth ?? 2 * (rt95MountRowOffset - g.radioCboreD);

  // --- the face coupons ----------------------------------------------------------------------
  const faceCouponSize = (holes: readonly Vec2[], win: Vec2, cboreD: number, w: number): Vec2 => {
    const reach = (axis: 0 | 1) =>
      Math.max(Math.max(...holes.map((h) => h[axis])) + cboreD / 2, win[axis] / 2 + w + pr) + g.faceCouponMargin;
    return [2 * reach(0), 2 * reach(1)];
  };
  const rt95FaceCouponSize = faceCouponSize(r.rt95Holes, r.rt95Win, earD, g.retainerWidth);
  const g90FaceCouponSize = faceCouponSize(r.g90Holes, r.g90Win, earD, g.retainerWidth);
  const sb50FaceCouponSize = faceCouponSize(sb50BoltHoles, sb50Win, sb50CboreD, g.sb50RetainerWidth);

  // --- the lid frame ---------------------------------------------------------------------------
  const lidPostHeight = g.lidHeight - 2 * t;
  check(
    lidPostHeight > 2 * p.postRebateDepth,
    "the lid's bay is shorter than the spigots its posts grow at each end, so nothing is left between them (raise lidHeight)",
  );
  check(
    !frame.flags.thinIntermediates || p.footHeight === 0 || 2 * p.footHeight < lidPostHeight,
    "the lid's mid-span blades are shorter than their two flared feet (set footHeight to 0, or raise lidHeight)",
  );
  const lidCutRect = (at: Vec2, win: Vec2, grow: number): Rect => [
    at[0] - win[0] / 2 - grow,
    at[1] - win[1] / 2 - grow,
    at[0] + win[0] / 2 + grow,
    at[1] + win[1] / 2 + grow,
  ];
  // Each head's duct stays inside the head's own cut, which carries the deck's placement checks.
  check(
    g.lidFaceClearance >= 0 &&
      g.lidFaceBorder >= 0 &&
      [heads.rt95, heads.g90].every((h) => rectInside(lidCutRect(h.at, h.deckWin, g.lidFaceClearance + g.lidFaceBorder), headRect(h))),
    "a lid face duct reaches past its head's own cut rectangle, so it is no longer covered by the deck's placement checks — it could reach a back corner post, a mid-span blade, the plate edge or the split seam (reduce lidFaceClearance or lidFaceBorder)",
  );
  // On the switch in x, pushed as far back as keeps its duct on the plate.
  const lidSwitchAt: Vec2 = [
    sw[0],
    Math.min(sw[1], topPlateBackY - chamfer - tol - g.lidFaceBorder - g.lidSwitchCut[1] / 2),
  ];
  const lidSwitchRect = lidCutRect(lidSwitchAt, g.lidSwitchCut, g.lidFaceBorder);
  check(
    rectInside(
      [sw[0] - g.switchHoleD / 2, sw[1] - g.switchHoleD / 2, sw[0] + g.switchHoleD / 2, sw[1] + g.switchHoleD / 2],
      lidSwitchRect,
    ),
    "the lid's switch cutout has been pushed off its own switch hole: it is too deep to sit over the switch and still stay on the plate (reduce lidSwitchCut, or move the switch inboard with switchHoleAt)",
  );
  const lidExtraRects: Rect[] = [
    lidSwitchRect,
    ...so239At.map((q) => lidCutRect(q, [g.lidSo239CutD, g.lidSo239CutD], g.lidFaceBorder)),
  ];
  const lidHeadRects = [heads.rt95, heads.g90].map((h) => lidCutRect(h.at, h.deckWin, g.lidFaceClearance + g.lidFaceBorder));
  const lidFixedKeepouts: Rect[] = [
    ...frame.postFootprints().map((f) => {
      const b = f.outline.bounds();
      return [b.xMin - rebateClr, b.yMin - rebateClr, b.xMax + rebateClr, b.yMax + rebateClr] as const;
    }),
    ...frame.fastenerCenters.map(([x, y]): Rect => {
      const half = p.counterboreDiameter / 2;
      return [x - half, y - half, x + half, y + half];
    }),
    ...lidHeadRects,
  ];
  check(
    lidExtraRects.every(
      (q, i) =>
        !(
          q[0] <= topPlateLeftX + chamfer ||
          q[2] >= topPlateRightX - chamfer ||
          q[1] <= topPlateFrontY + chamfer ||
          q[3] >= topPlateBackY - chamfer ||
          (q[0] < seam && q[2] > seam) ||
          [...lidFixedKeepouts, ...lidExtraRects.filter((_, j) => j !== i)].some((k) => rectsOverlap(q, k))
        ),
    ),
    "a lid switch or bulkhead cutout does not fit the clear rear deck: its duct reaches the plate edge, the split seam, a post's rebate pocket, a fastening column, a head's own duct or one of the others (reduce lidSwitchCut / lidSo239CutD, or bring the heads in with radioHeadOffset)",
  );
  const lidColumns: LidColumn[] = [
    ...[heads.rt95, heads.g90].map((h) => ({ at: h.at, size: h.deckWin, profile: h.profile, clearance: g.lidFaceClearance, round: wr })),
    { at: lidSwitchAt, size: g.lidSwitchCut, profile: undefined, clearance: 0, round: wr },
    ...so239At.map((q) => ({
      at: q,
      size: [g.lidSo239CutD, g.lidSo239CutD] as const,
      profile: undefined,
      clearance: 0,
      round: g.lidSo239CutD / 2,
    })),
  ];
  // The storage opening: set out from what bounds it, so it closes up rather than run into one.
  const lidStorageRect: Rect = [
    topPlateLeftX + g.lidStorageMargin,
    Math.max(...lidHeadRects.map((q) => q[3])) + g.lidStorageMargin,
    topPlateRightX - g.lidStorageMargin,
    Math.min(...lidExtraRects.map((q) => q[1])) - g.lidStorageMargin,
  ];
  const lidStorageSize: Vec2 = [lidStorageRect[2] - lidStorageRect[0], lidStorageRect[3] - lidStorageRect[1]];
  check(
    lidStorageSize[0] > 2 * g.lidStorageRound &&
      lidStorageSize[1] > 2 * g.lidStorageRound &&
      g.lidStorageRound >= 0 &&
      g.lidStorageMargin > 0 &&
      lidStorageRect[0] > topPlateLeftX + chamfer &&
      lidStorageRect[2] < topPlateRightX - chamfer &&
      ![...lidFixedKeepouts, ...lidExtraRects].some((k) => rectsOverlap(lidStorageRect, k)),
    "the lid's storage opening does not fit the clear middle band: the head columns and the rear ones have closed up on it, its corners are bigger than it is, or it reaches the plate edge or something the plate carries (reduce lidStorageMargin / lidStorageRound, or bring the columns in)",
  );
  // The cord bars: as deep as the opening, the cord holes in equal cells, the two bolts on cell
  // boundaries one in from each end, half a pitch from the nearest cord hole.
  const barSize = g.lidStorageBarSize;
  const lidStorageBarLen = lidStorageSize[1];
  const lidStorageCordPitch = lidStorageBarLen / g.lidStorageCordN;
  const lidStorageCordRows = Array.from(
    { length: g.lidStorageCordN },
    (_, i) => (i - (g.lidStorageCordN - 1) / 2) * lidStorageCordPitch,
  );
  const lidStorageBarBoltRow = lidStorageBarLen / 2 - lidStorageCordPitch;
  const lidStorageBarBoltD = g.radioBoltD;
  const lidStorageBarCboreD = g.radioCboreD;
  // This plate prints duct up, its counterbored face on the bed: no roof to bridge.
  const lidStorageBarCboreDepth = g.radioCboreSeat;
  const lidStorageBarNutAf = tieDownNutAf;
  const lidStorageBarNutDepth = tieDownNutDepth - layers * layerH;
  const lidStorageBarNutWall = (barSize - lidStorageBarNutAf) / 2;
  check(
    lidStorageBarNutWall >= g.retainerWallMin && lidStorageBarNutDepth < barSize,
    "a lid storage bar's nut pocket does not fit its section: it leaves less than retainerWallMin through the narrow sides, or is deeper than the bar (widen lidStorageBarSize)",
  );
  const lidStorageBarBoltW = Math.max(lidStorageBarBoltD, lidStorageBarNutAf / cos30);
  check(
    lidStorageCordPitch / 2 > (lidStorageBarBoltW + g.lidStorageCordD) / 2,
    "a lid storage bar's nut pocket meets a cord hole inside it (raise lidStorageCordN, or thin lidStorageCordD)",
  );
  check(
    g.lidStorageCordD < barSize && lidStorageBarCboreD < barSize && lidStorageBarCboreDepth < t,
    'a lid storage bar is too slight for what is bored through it: a cord hole or a bolt head is wider than its section, or the counterbore is deeper than the plate',
  );
  // Sunk as far as it goes before the pocket buries the cord holes: they come out flush.
  const lidStorageBarRebateDepth = (barSize - g.lidStorageCordD) / 2;
  check(
    lidStorageBarRebateDepth + lidStorageBarCboreDepth < t,
    "the lid storage bar's rebate and its bolt counterbore would meet through the plate, leaving the cap screws nothing to bear on",
  );
  const lidStorageCy = (lidStorageRect[1] + lidStorageRect[3]) / 2;
  const lidStorageBarAt: Vec2[] = [
    [lidStorageRect[0] - barSize / 2, lidStorageCy],
    [lidStorageRect[2] + barSize / 2, lidStorageCy],
  ];
  const lidStorageBarRects: Rect[] = lidStorageBarAt.map(([x, y]) => [
    x - barSize / 2 - tol,
    y - lidStorageBarLen / 2 - tol,
    x + barSize / 2 + tol,
    y + lidStorageBarLen / 2 + tol,
  ]);
  check(
    lidStorageBarRects.every(
      (q) =>
        !(
          q[0] <= topPlateLeftX + chamfer ||
          q[2] >= topPlateRightX - chamfer ||
          [...lidFixedKeepouts, ...lidExtraRects].some((k) => rectsOverlap(q, k))
        ),
    ),
    'a lid storage bar does not fit the rail it bolts to: it reaches the plate\'s edge, or something the plate already carries (reduce lidStorageBarSize, or widen lidStorageMargin)',
  );

  // =============================================================================================
  // The parts
  // =============================================================================================

  const cache = new Map<string, unknown>();
  function cached<T>(key: string, build: () => T): T {
    if (!cache.has(key)) cache.set(key, build());
    return cache.get(key) as T;
  }
  const at = (shape: Shape3D, [x, y]: Vec2, z = 0) => translate(shape, [x, y, z]);
  /** The sub-plate `i`'s span in x, open at the deck's outer edges. */
  const span = (i: number): Vec2 => {
    const region = frame.regions[i];
    if (!region) throw new RangeError(`plate index ${i} is out of range: there are ${frame.regions.length} sub-plates`);
    return [i === 0 ? -Infinity : region[0], i === frame.regions.length - 1 ? Infinity : region[2]];
  };
  /** The tools that reach sub-plate `i`. */
  const within = (i: number, tools: readonly Shape3D[]) => {
    const [x0, x1] = span(i);
    return tools.filter((tool) => {
      const b = getBounds(tool);
      return b.xMax > x0 && b.xMin < x1;
    });
  };
  /** `shape` cut to the column of sub-plate `i`, z0..z1; empty pieces dropped. */
  const clip = (i: number, shapes: readonly Shape3D[], z0: number, z1: number) => {
    const [x0, x1] = span(i);
    const box = boxBetween(Math.max(x0, topPlateLeftX - 1), topPlateFrontY - 1, z0, Math.min(x1, topPlateRightX + 1), topPlateBackY + 1, z1);
    return shapes.map((sh) => common(sh, box)).filter((sh) => !isEmpty(sh));
  };

  /** The lid frame's turn-over: 180° about the box's width axis through its centre in depth, then up to `z`. */
  const turnOver = (shape: Shape3D, z: number) => translate(rotate(shape, 180, { axis: [1, 0, 0], at: [0, 0, 0] }), [0, D, z]);

  // --- the deck --------------------------------------------------------------------------------

  /** The deck's slab: the stock top plate's specification on the case opening, bridged on its top face. */
  const deckSlab = (i: number): ValidSolid =>
    cached(`deck-slab:${i}`, () => {
      const spec = frame.plateSpec('top', i, {
        width: g.topPlateWidth,
        depth: g.topPlateDepth,
        cornerRadius: g.topPlateCornerRadius,
        offset: deckOffset,
      });
      return translate(plate({ ...spec, bridgeLayers: layers }), [-deckOffset[0], -deckOffset[1], 0]);
    });

  /** What a head takes out of the deck's top face, at the origin: its window and counterbored ears. */
  const headFaceCut = (h: HeadCut) =>
    radioFrontPanel({
      win: h.deckWin,
      holes: h.holes,
      holeD: g.radioBoltD,
      t,
      r: wr,
      cboreD: g.radioCboreD,
      cboreDepth: r.radioCboreDepth,
      profile: h.profile,
      layers,
      layerH,
    });
  /** A ring's pocket in a face, at the origin: cut to the ring's window, not the deck's. */
  const headPocket = (h: HeadCut) => retainerPocket(h.win, h.rebate, g.retainerWidth, g.retainerOuterRound, pr);
  /** The G90's own cuts beside its window, at the origin: the mic wedge and the seven notches. */
  const g90WindowCuts = (): Shape3D[] => [
    faceWedgeRebate(r.g90DeckWin, r.g90MicWedgeY, g.g90MicWedgeW, g.g90MicWedgeDepth, t),
    faceEdgeNotch(r.g90DeckWin, r.g90RearNotchX, g.g90RearNotchLen, g.g90RearNotchDepth, t),
    ...faceCornerNotches(r.g90DeckWin, g.g90CornerNotchFromCorner, g.g90CornerNotchLen, g.g90CornerNotchDepth, t),
    ...faceShortSideNotches(r.g90DeckWin, r.g90ShortNotchY, g.g90ShortNotchLen, g.g90ShortNotchDepth, t),
  ];
  /** What the SB50 takes out, at the origin: its window and counterbored bolts from the top, its ring's pocket from below. */
  const sb50FaceCut = (): Shape3D[] => [
    ...radioFrontPanel({
      win: sb50Win,
      holes: sb50BoltHoles,
      holeD: sb50BoltD,
      t,
      r: g.sb50Round,
      cboreD: sb50CboreD,
      cboreDepth: sb50CboreDepth,
      layers,
      layerH,
    }),
    retainerPocket(sb50Win, g.sb50RebateDepth, g.sb50RetainerWidth, g.retainerOuterRound, pr),
  ];
  /** Each vent block's hole centres, dropping any over a bulkhead or the SB50's pocket. */
  const ventHoles = (): Vec2[] =>
    ventRects.flatMap((v) => {
      const mid: Vec2 = [(v[0] + v[2]) / 2, (v[1] + v[3]) / 2];
      return ventGrid(
        v[2] - v[0],
        v[3] - v[1],
        g.ventHoleD,
        g.ventPitch,
        so239At.map((q) => [q[0] - mid[0], q[1] - mid[1], g.so239VentMaskD] as const),
        [shift(sb50PocketRect, mid)],
      ).map(([x, y]): Vec2 => [x + mid[0], y + mid[1]]);
    });
  /** Everything cut from the deck's slab, in floor coordinates. */
  const deckCuts = (): Shape3D[] => [
    ...[heads.rt95, heads.g90].flatMap((h) => [...headFaceCut(h), headPocket(h)].map((tool) => at(tool, h.at))),
    ...g90WindowCuts().map((tool) => at(tool, g90At)),
    ...ventHoles().map(([x, y]) => cylinder(g.ventHoleD / 2, t + 2 * EPS, { at: [x, y, -EPS] })),
    cylinder(g.switchHoleD / 2, t + 2 * EPS, { at: [sw[0], sw[1], -EPS] }),
    ...sb50FaceCut().map((tool) => at(tool, sb50At)),
    ...so239At.flatMap((q) => coaxBulkhead(g.so239BoreD, g.so239FlatW, g.so239RecessD, g.so239RecessDepth, t).map((tool) => at(tool, q))),
  ];

  /** The four corner squares the tray wall and the deck lip are cut back to, z0..z0 + h. */
  const lipWraps = (z0: number, h: number) =>
    [-1, 1].flatMap((sx) =>
      [-1, 1].map((sy) => {
        const x = batteryAt[0] + sx * (batteryOuterWidth / 2 - g.batteryLipWrap / 2);
        const y = batteryAt[1] + sy * (batteryOuterDepth / 2 - g.batteryLipWrap / 2);
        return boxBetween(x - g.batteryLipWrap / 2, y - g.batteryLipWrap / 2, z0, x + g.batteryLipWrap / 2, y + g.batteryLipWrap / 2, z0 + h);
      }),
    );
  /** A wall on the tray's outline, z0..z1: the outer rounded rectangle less the pocket. */
  const trayWall = (z0: number, z1: number) =>
    cutTools(prism(roundedRect(batteryOuterWidth, batteryOuterDepth, g.batteryLipRound).translate(...batteryAt), z0, z1 - z0), [
      prism(
        roundedRect(batteryOuterWidth - 2 * g.batteryLipWall, batteryOuterDepth - 2 * g.batteryLipWall, g.batteryLipRound).translate(
          ...batteryAt,
        ),
        z0 - 1,
        z1 - z0 + 2,
      ),
    ]);
  /**
   * The deck's battery lip, in the deck's frame (z = -batteryTopLipH..0): the tray wall's
   * four corner sections, standing down off the underside, notched back to each head's cut.
   */
  const batteryTopLip = (): Shape3D[] =>
    cached('battery-top-lip', () => {
      const wall = trayWall(-batteryTopLipH, 0);
      const notches = [headRect(heads.rt95), headRect(heads.g90)]
        .map(headNotch)
        .map((n) => boxBetween(n[0], n[1], -batteryTopLipH - EPS, n[2], n[3], EPS));
      return lipWraps(-batteryTopLipH - EPS, batteryTopLipH + 2 * EPS)
        .map((wrap) => unwrap(cut(common(wall, wrap), compound(notches), { unsafe: true })))
        .filter((piece) => !isEmpty(piece));
    });

  /** Deck sub-plate `i` (the top plate), in its own frame: printed face down. */
  const deck = (i: number): ValidSolid =>
    cached(`deck:${i}`, () => {
      const cutDeck = cutTools(deckSlab(i), within(i, deckCuts()));
      const lip = clip(i, batteryTopLip(), -batteryTopLipH - EPS, EPS);
      return lip.length > 0 ? fuseSolids([cutDeck, ...lip]) : cutDeck;
    });

  // --- the floor ---------------------------------------------------------------------------------

  /** The window that hollows a floor plate to its brim, shrunk by `inset` on every side. */
  const bottomPlateWindow = (inset = 0) =>
    prism(
      roundedRect(
        W - 2 * g.bottomPlateBrim - 2 * inset,
        D - 2 * g.bottomPlateBrim - 2 * inset,
        Math.max(0, p.plateCornerRadius - g.bottomPlateBrim - inset),
      ).translate(...centre),
      -EPS,
      t + 2 * EPS,
    );

  /** The battery tray: a rebated floor ring, the wall's four corner sections, and the ribs to the brim. */
  const batteryTray = (): ValidSolid =>
    cached('battery-tray', () => {
      const ledge = g.batteryTrayBrim - g.batteryLipWall;
      const pocket: Vec2 = [batteryOuterWidth - 2 * g.batteryLipWall, batteryOuterDepth - 2 * g.batteryLipWall];
      const floor = prism(roundedRect(batteryOuterWidth, batteryOuterDepth, g.batteryLipRound).translate(...batteryAt), 0, batteryFloor);
      const wall = trayWall(batteryFloor, batteryTrayH);
      const corners = lipWraps(batteryFloor - EPS, batteryTrayH - batteryFloor + 2 * EPS).map((wrap) => common(wall, wrap));
      // A pair of rib arms butted along the seam, fore and aft, each overlapping the floor by EPS.
      const ribs = [-1, 0].flatMap((k) =>
        batteryRibRuns.map(([y0, y1]) =>
          boxBetween(batteryAt[0] + k * g.batteryRibW, y0 - EPS, 0, batteryAt[0] + (k + 1) * g.batteryRibW, y1 + EPS, t),
        ),
      );
      const window = prism(
        roundedRect(pocket[0] - 2 * ledge, pocket[1] - 2 * ledge, Math.max(0, g.batteryLipRound - ledge)).translate(...batteryAt),
        -EPS,
        batteryFloor + 2 * EPS,
      );
      return cutTools(fuseSolids([floor, ...corners, ...ribs]), [window]);
    });

  /** The two cradles' rails, either side of the tray. */
  const radioCradles = (): ValidSolid[] =>
    [-1, 1].flatMap((side) =>
      [cradleRailIn, cradleRailOut].map(([a, b]) => {
        const [x0, x1] = [batteryAt[0] + side * a, batteryAt[0] + side * b];
        return boxBetween(Math.min(x0, x1), cradleY0, 0, Math.max(x0, x1), cradleY0 + g.cradleLen, t);
      }),
    );

  /** One floor tie-down, at the origin: the M3 hole and its bridged nut pocket in the underside. */
  const tieDownPocket = () =>
    platePocket({
      thickness: t,
      holeD: tieDownBoltD,
      recess: { kind: 'nut', acrossFlats: tieDownNutAf, depth: tieDownNutDepth },
      face: 'bottom',
      bridgeLayers: layers,
      bridgeLayerHeight: layerH,
    });
  const tieDowns = (): Vec2[] => [
    ...[-1, 1].flatMap((side) => cradleColumns(side).flatMap((x) => cradleRows.map((y): Vec2 => [x, y]))),
    ...[batteryAt[0] - g.batteryRibW / 2, batteryAt[0] + g.batteryRibW / 2].flatMap((x) => batteryRibBoltRows.map((y): Vec2 => [x, y])),
  ];
  const g90RadioBolts = (): Vec2[] =>
    adapterPlateHoles(g.g90RadioPattern, g.g90RadioOffset).map(([x, y]): Vec2 => [g90MountAt[0] + x, g90MountAt[1] + y]);

  /**
   * Floor sub-plate `i` (the bottom plate): the stock plate hollowed to its brim, the tray and
   * cradles across the opening, then the tie-downs and the post rebates cut from the finished
   * plate — the tray's ribs fill two blade rebates back in, so they are cut again.
   */
  const bottomPlate = (i: number): ValidSolid =>
    cached(`bottom:${i}`, () => {
      const hollow = cutTools(frame.plate('bottom', i), [bottomPlateWindow()]);
      const extras = clip(i, [batteryTray(), ...radioCradles()], -EPS, batteryTrayH + EPS);
      const body = fuseSolids([hollow, ...extras]);
      const pocket = tieDownPocket();
      const tools: Shape3D[] = [
        ...tieDowns().flatMap((q) => pocket.map((tool) => at(tool, q))),
        ...g90RadioBolts().map(([x, y]) => cylinder(g90RadioNutReliefD / 2, t + 2 * EPS, { at: [x, y, -EPS] })),
      ];
      if (frame.flags.rebateBase) {
        for (const f of frame.postFootprints()) {
          tools.push(prism(f.outline.offset(rebateClr).drawing(), t - p.postRebateDepth, p.postRebateDepth + EPS));
        }
      }
      return cutTools(body, within(i, tools));
    });

  /** The cell itself, as it sits on the tray floor at its measured footprint. Not printed. */
  const theCell = () => prism(roundedRect(cell[0], cell[1], g.batteryLipRound).translate(...batteryAt), batteryFloor, g.batteryHeight);

  // --- the bolt-on parts -------------------------------------------------------------------------

  const theRt95Retainer = () => cached('rt95-retainer', () => rt95Retainer(g, r));
  const theG90Retainer = () => cached('g90-retainer', () => g90Retainer(g, r));
  const theSb50Retainer = () =>
    cached('sb50-retainer', () =>
      faceRetainer({
        ...retainerBase(g),
        win: sb50Win,
        holes: sb50BoltHoles,
        holeD: sb50BoltD,
        w: g.sb50RetainerWidth,
        t: g.sb50RetainerThickness,
        r: g.sb50Round,
        throughHoles: sb50ThroughHoles,
        throughD: g.sb50ThroughD,
        throughCboreD: g.sb50ThroughCboreD,
        throughCboreDepth: sb50ThroughCboreDepth,
        throughNutAf: sb50ThroughNutAf,
        throughNutDepth: sb50ThroughNutDepth,
        earReliefD: g.sb50EarReliefD,
        earReliefDepth: sb50EarReliefDepth,
        earNutAf: sb50EarNutAf,
        earNutDepth: sb50EarNutDepth,
      }),
    );
  const theBatteryStrap = () =>
    cached('battery-strap', () =>
      batteryStrap(batteryStrapLen, batteryStrapH, batteryStrapRowOffset, g.batteryRibW, batteryStrapW, g.strapT, tieDownBoltD, g),
    );
  const theG90Mount = () =>
    cached('g90-mount', () =>
      adapterPlate(
        g90MountBase,
        g90MountLen,
        g.cradleBoltSpan,
        g90MountRows,
        g.g90RadioPattern,
        g.g90RadioOffset,
        tieDownBoltD,
        g.radioCboreD,
        // A cradle bolt's head stands as far proud as the deck's counterbores seat the same head.
        g.radioCboreSeat,
        g,
      ),
    );
  const theRt95Mount = () =>
    cached('rt95-mount', () =>
      rt95Mount(rt95MountSpan, rt95MountBase, g.cradleBoltSpan, rt95MountRowOffset, rt95MountDepth, tieDownBoltD, g.radioCboreD, {
        ...g,
        rt95MountPivotZ: rt95MountPivotZ,
      }),
    );

  // Each as it goes in: on the floor's top face, or up into the deck's pocket.
  const placeStrap = () => at(theBatteryStrap(), batteryAt, t);
  const placeG90Mount = () => at(theG90Mount(), g90MountAt, t);
  const placeRt95Mount = () => at(theRt95Mount(), rt95MountAt, t);
  const placeSb50Retainer = () => at(theSb50Retainer(), sb50At, H - t - g.sb50RetainerThickness + g.sb50RebateDepth);
  /** A head's ring where its ear screws pull it: its top face on its pocket's floor. */
  const placeRetainer = (h: HeadCut, ring: Shape3D, thickness: number) => at(ring, h.at, H - t + h.rebate - thickness);
  const placeRt95Retainer = () => placeRetainer(heads.rt95, theRt95Retainer(), g.rt95RetainerThickness);
  const placeG90Retainer = () => placeRetainer(heads.g90, theG90Retainer(), g.g90RetainerThickness);

  // --- the face coupons ----------------------------------------------------------------------

  const couponSlab = ([x, y]: Vec2) => boxBetween(-x / 2, -y / 2, 0, x / 2, y / 2, t);
  const rt95FaceCoupon = () =>
    cached('rt95-face-coupon', () => cutTools(couponSlab(rt95FaceCouponSize), [...headFaceCut(heads.rt95), headPocket(heads.rt95)]));
  const g90FaceCoupon = () =>
    cached('g90-face-coupon', () =>
      cutTools(couponSlab(g90FaceCouponSize), [...headFaceCut(heads.g90), headPocket(heads.g90), ...g90WindowCuts()]),
    );
  const sb50FaceCoupon = () => cached('sb50-face-coupon', () => cutTools(couponSlab(sb50FaceCouponSize), sb50FaceCut()));

  // --- the lid frame -----------------------------------------------------------------------------

  /** Lid floor sub-plate `i`: the floor plate's own hollowing, and nothing in its window. */
  const lidBottomPlate = (i: number): ValidSolid =>
    cached(`lid-bottom:${i}`, () => cutTools(frame.plate('bottom', i), [bottomPlateWindow()]));

  /** A column's duct wall, z0..z1 in the deck's frame: the window grown by the border, less the window. */
  const ductRing = (col: LidColumn, z0: number, z1: number) =>
    at(
      cutTools(translate(faceWindow(col.size, z1 - z0 - 2 * EPS, col.round, col.profile, col.clearance + g.lidFaceBorder), [0, 0, z0 + EPS]), [
        translate(faceWindow(col.size, z1 - z0 + 2, col.round, col.profile, col.clearance), [0, 0, z0 - 1]),
      ]),
      col.at,
    );
  const lidDuctH = lidPostHeight + t;
  /**
   * The ducts, in the lid plate's frame, hanging off its inner face the whole depth of the lid:
   * through the bay, then held inside the far plate's window less a fit, so they wrap round its
   * brim rather than cut it.
   */
  const lidFaceDucts = (): Shape3D[] =>
    cached('lid-ducts', () =>
      lidColumns.flatMap((col) => {
        const window = translate(bottomPlateWindow(tol), [0, 0, lidPostHeight]);
        const far = common(ductRing(col, lidPostHeight - EPS, lidPostHeight + t), window);
        return [ductRing(col, -EPS, lidPostHeight), ...(isEmpty(far) ? [] : [far])].map((piece) => turnOver(piece, 0));
      }),
    );
  /** What the lid plate takes out: each column's window grown, the storage opening, the bars' bolts and pockets. */
  const lidCuts = (): Shape3D[] => [
    ...lidColumns.map((col) => turnOver(at(faceWindow(col.size, t, col.round, col.profile, col.clearance), col.at), t)),
    turnOver(
      at(faceWindow(lidStorageSize, t, g.lidStorageRound), [(lidStorageRect[0] + lidStorageRect[2]) / 2, lidStorageCy]),
      t,
    ),
    // The bars' bolts, counterbored into the plate's outer face: z = 0 before the turn-over.
    ...lidStorageBarAt.flatMap(([x, y]) =>
      [-1, 1].flatMap((sy) =>
        [
          cylinder(lidStorageBarBoltD / 2, t + 2 * EPS, { at: [x, y + sy * lidStorageBarBoltRow, -EPS] }),
          cylinder(lidStorageBarCboreD / 2, lidStorageBarCboreDepth + EPS, { at: [x, y + sy * lidStorageBarBoltRow, -EPS] }),
        ].map((tool) => turnOver(tool, t)),
      ),
    ),
    // The pocket each bar is rebated into, open on its inboard side into the storage opening.
    ...lidStorageBarAt.map(([x, y]) =>
      turnOver(
        boxBetween(
          x - barSize / 2 - tol,
          y - lidStorageBarLen / 2 - tol,
          -lidStorageBarRebateDepth,
          x + barSize / 2 + tol,
          y + lidStorageBarLen / 2 + tol,
          EPS,
        ),
        0,
      ),
    ),
  ];
  /** Lid top sub-plate `i`: the deck's own slab, cut clear over the columns and ducted; printed duct up. */
  const lidTopPlate = (i: number): ValidSolid =>
    cached(`lid-top:${i}`, () => {
      const cutPlate = cutTools(deckSlab(i), within(i, lidCuts()));
      const ducts = clip(i, lidFaceDucts(), -lidDuctH - EPS, EPS);
      return ducts.length > 0 ? fuseSolids([cutPlate, ...ducts]) : cutPlate;
    });

  /** A cord bar, as it prints: along y, its z = 0 face against the plate, its nuts in the far face. */
  const lidStorageBar = () =>
    cached('lid-storage-bar', () => {
      const pocket = platePocket({
        thickness: barSize,
        holeD: lidStorageBarBoltD,
        recess: { kind: 'nut', acrossFlats: lidStorageBarNutAf, depth: lidStorageBarNutDepth },
        face: 'top',
      });
      return cutTools(boxBetween(-barSize / 2, -lidStorageBarLen / 2, 0, barSize / 2, lidStorageBarLen / 2, barSize), [
        // Turned so a flat, not a corner, faces each narrow side.
        ...[-1, 1].flatMap((sy) =>
          pocket.map((tool) => translate(rotate(tool, 30, { axis: [0, 0, 1], at: [0, 0, 0] }), [0, sy * lidStorageBarBoltRow, 0])),
        ),
        ...lidStorageCordRows.map((y) =>
          cylinder(g.lidStorageCordD / 2, barSize + 2 * EPS, { at: [-barSize / 2 - EPS, y, barSize / 2], axis: [1, 0, 0] }),
        ),
      ]);
    });
  /** Both bars where they go, in the lid plate's frame: in their pockets on its inner face. */
  const placeLidStorageBars = () =>
    lidStorageBarAt.map((q) => turnOver(at(lidStorageBar(), q, -lidStorageBarRebateDepth), 0));

  // --- views ---------------------------------------------------------------------------------------

  const subPlates = frame.regions.map((_, i) => i);
  /** The box: the hollowed floor, the six posts, the deck. */
  const assembly = (): GoBoxPart[] => [
    ...subPlates.map((i): GoBoxPart => ({ name: `bottom-plate-${i}`, kind: 'plate', shape: bottomPlate(i) })),
    ...frame.placePosts(t).map((pl): GoBoxPart => ({ name: pl.name, kind: 'post', shape: pl.shape })),
    ...subPlates.map((i): GoBoxPart => ({ name: `top-plate-${i}`, kind: 'plate', shape: at(deck(i), [0, 0], H - t) })),
  ];
  /** The lid frame as modelled: its brim plate, its six shorter posts, its ducted plate over them. */
  const lidAssembly = (): GoBoxPart[] => [
    ...subPlates.map((i): GoBoxPart => ({ name: `lid-bottom-plate-${i}`, kind: 'plate', shape: lidBottomPlate(i) })),
    ...frame.placePosts(t, lidPostHeight).map((pl): GoBoxPart => ({ name: `lid-${pl.name}`, kind: 'post', shape: pl.shape })),
    ...subPlates.map((i): GoBoxPart => ({
      name: `lid-top-plate-${i}`,
      kind: 'plate',
      shape: at(lidTopPlate(i), [0, 0], g.lidHeight - t),
    })),
  ];
  /** The box closed: the lid frame turned over onto the deck. */
  const caseAssembly = (): GoBoxPart[] => [
    ...assembly(),
    ...lidAssembly().map((part) => ({ ...part, shape: turnOver(part.shape, H + g.lidHeight) })),
  ];
  const floorPlates = () => subPlates.map((i): GoBoxPart => ({ name: `bottom-plate-${i}`, kind: 'plate', shape: bottomPlate(i) }));

  // --- the bill of materials -----------------------------------------------------------------------

  /**
   * Every printed part and every fastener, counted from the layout and the patterns the
   * mounts are cut to; every screw's length worked out from the recess depths and part
   * thicknesses the geometry is cut from — what it runs under its head to come through its
   * nut, or to reach the radio it threads into.
   */
  function bom(): GoBoxBomRow[] {
    const n = frame.regions.length;
    const nCol = frame.fastenerCenters.length;
    const nCorner = frame.placements.filter((pl) => pl.kind === 'corner').length;
    const nJoined = frame.placements.filter((pl) => pl.spanX > 1 || pl.spanY > 1).length;
    const m = p.boltDiameter;
    // A column bolt runs the stack less its head's seat: the counterbore less its steps.
    const seat = p.counterboreDepth - layers * layerH;
    const columnBolt = H - seat;
    const lidColumnBolt = g.lidHeight - seat;
    // One M3 nut, as thick as the floor's pockets are cut for less their steps.
    const m3Nut = tieDownNutDepth - layers * layerH;
    const nG90Tie = 2 * g90MountRows.length;
    const nRt95Tie = 2 * 2;
    const nRibTie = 2 * batteryRibBoltRows.length;
    // An ear screw runs the deck's web under its head (the plate less the seat and the ring's
    // pocket, cut into opposite faces), then the ring, then its nut.
    const rt95Ear = t - g.radioCboreSeat - g.rt95RebateDepth + g.rt95RetainerThickness + m3Nut;
    const g90Ear = t - g.radioCboreSeat - g.g90RebateDepth + g.g90RetainerThickness + m3Nut;
    // The SB50's relief brings its nut up to meet the screw.
    const sb50Ear = t - g.radioCboreSeat - g.sb50RebateDepth + g.sb50EarNutFromDeck + m3Nut;
    // Its head lands on the connector, so the bolt spans the housing and the far band.
    const sb50Through = g.sb50Face[1] + g.sb50RetainerWidth;
    // A screw through a ring's side crosses the band, less its head's recess, and the window's fit.
    const rt95Face = mc.rt95FaceBand - g.retainerFaceCboreDepth + r.radioFaceOffset;
    const g90Side = g.retainerWidth - g.retainerSideCboreDepth + r.radioFaceOffset;
    // The radio's own screws end in the set: the box fixes only what they cross first.
    const g90Radio = g.adapterBossH + g.adapterT + m3Nut;
    const rt95PivotSeat = (rt95MountBase - rt95MountSpan) / 2 - g.rt95MountPivotCboreDepth;
    const barBolt = t - lidStorageBarCboreDepth - lidStorageBarRebateDepth + barSize;
    const screw = (part: string, qty: number, size: string, length: number, what: string): GoBoxBomRow => {
      const stock = stockAtLeast(length);
      return {
        part,
        qty,
        note: `${size} cap screw, ${mm(length)} minimum under the head — ${what}${stock ? ` (${size} × ${stock})` : ''}`,
        length,
      };
    };
    return [
      { part: 'top-plate', qty: n, note: 'the deck, one printable sub-plate each — print it face down' },
      { part: 'bottom-plate', qty: n, note: 'the hollowed floor brim, one printable sub-plate each' },
      { part: 'post', qty: nCorner, note: 'rounded corner post, inner corner chamfered' },
      { part: 'joined-post', qty: nJoined, note: 'thin mid-span blade, joined across the seam — front and back' },
      {
        part: 'lid-top-plate',
        qty: n,
        note: 'the lid plate, cut clear of both heads, the switch and both bulkheads and ducted the depth of the lid, its middle open for storage — print it duct up',
      },
      { part: 'lid-bottom-plate', qty: n, note: "the lid's hollowed brim, whole — the ducts wrap round it" },
      { part: 'lid-post', qty: nCorner, note: "the corner post again, at the lid's bay height" },
      { part: 'lid-joined-post', qty: nJoined, note: "the joined mid-span blade again, at the lid's bay height" },
      { part: 'lid-storage-bar', qty: lidStorageBarAt.length, note: "cord bar, one at each narrow end of the lid's storage opening" },
      { part: 'rt95-retainer', qty: 1, note: "rings the RT95's deck window, under the deck" },
      { part: 'g90-retainer', qty: 1, note: "rings the G90's deck window, under the deck" },
      { part: 'sb50-retainer', qty: 1, note: "rings the SB50's deck window, under the deck" },
      { part: 'battery-strap', qty: 1, note: 'over the cell, bolted to the rib tie-downs' },
      { part: 'g90-mount', qty: 1, note: 'the slab the G90 bolts down to, over its cradle' },
      { part: 'rt95-mount', qty: 1, note: "the U-bracket the RT95's body hangs in, over its cradle" },
      screw('column-bolt', nCol, `M${m}`, columnBolt, 'one per column, deck to the nut under the floor'),
      { part: 'column-nut', qty: nCol, note: `M${m} hex nut, one per column, captive under the floor` },
      screw('lid-column-bolt', nCol, `M${m}`, lidColumnBolt, 'one per lid column'),
      { part: 'lid-column-nut', qty: nCol, note: `M${m} hex nut, one per lid column, captive in the lid's brim plate` },
      screw('lid-storage-bar-bolt', 2 * lidStorageBarAt.length, 'M3', barBolt, 'the lid plate, the bar and its nut'),
      { part: 'lid-storage-bar-nut', qty: 2 * lidStorageBarAt.length, note: "M3 hex nut, pocketed in the bar's far face" },
      {
        part: 'lid-storage-cord',
        qty: g.lidStorageCordN,
        note: `elastic cord, ${mm(lidStorageSize[0] + barSize)} bar to bar per run, plus what the knots take`,
        length: lidStorageSize[0] + barSize,
      },
      screw('g90-mount-bolt', nG90Tie, 'M3', g.adapterT + t, 'the slab and the plate to its nut'),
      screw('rt95-mount-bolt', nRt95Tie, 'M3', g.rt95MountFloor + t, "the mount's slab and the plate to its nut"),
      screw('strap-bolt', nRibTie, 'M3', g.strapT + t, "the strap's foot and the plate to its nut"),
      {
        part: 'tie-down-nut',
        qty: nG90Tie + nRt95Tie + nRibTie,
        note: `M3 hex nut, captive in the floor's underside, one per tie-down (the cradles offer ${2 * 2 * g.cradleRowsN} holes, ${nG90Tie + nRt95Tie} of them used)`,
      },
      {
        part: 'g90-radio-bolt',
        qty: adapterPlateHoles(g.g90RadioPattern, g.g90RadioOffset).length,
        note: `M3 into the set's own pattern, ${mm(g90Radio)} of standoff, slab and nut under it — add the set's own foot`,
        length: g90Radio,
      },
      {
        part: 'rt95-pivot-screw',
        qty: 2,
        note: `M5 cap screw, ${mm(rt95PivotSeat)} of upstand under its recessed head before it enters the set — the radio's own side screw`,
        length: rt95PivotSeat,
      },
      screw('rt95-ear-bolt', r.rt95Holes.length, 'M3', rt95Ear, "deck into the RT95's ring and its nut"),
      screw('g90-ear-bolt', r.g90Holes.length, 'M3', g90Ear, "deck into the G90's shallower ring and its nut"),
      { part: 'ear-nut', qty: r.rt95Holes.length + r.g90Holes.length, note: 'M3 hex nut, one per ear screw' },
      screw('rt95-face-screw', 2, 'M3', rt95Face, "recessed, across the RT95 ring's long side onto the head"),
      screw('g90-side-screw', 4, 'M2', g90Side, "recessed, two per short side of the G90's ring onto the head"),
      screw('sb50-ear-bolt', sb50BoltHoles.length, 'M3', sb50Ear, "deck into the ring's relief"),
      { part: 'sb50-ear-nut', qty: sb50BoltHoles.length, note: 'M3 hex nut, captive at the end of each relief' },
      screw('sb50-through-bolt', sb50ThroughHoles.length, 'M4', sb50Through, "from the connector's face to the ring's far nut"),
      { part: 'sb50-through-nut', qty: sb50ThroughHoles.length, note: "M4 hex nut, pocketed in the ring's outboard face" },
      { part: 'sb50', qty: 1, note: 'Anderson SB50, up through the deck into its ring' },
      { part: 'so239', qty: so239At.length, note: 'bulkhead SO-239, one per radio' },
      { part: 'switch', qty: 1, note: `panel-mount switch, ${mm(g.switchHoleD)} through hole` },
    ];
  }

  return {
    params: g,
    frame,
    radios: r,
    mounts: mc,
    deckOffset,
    seamX: seam,
    heads,
    headRect,
    headNotch,
    tieDownBoltD,
    tieDownNutAf,
    tieDownNutDepth,
    batteryAt,
    batteryFloor,
    batteryTrayH,
    batteryTopLipH,
    batteryOuterWidth,
    batteryOuterDepth,
    batteryRibBoltRows,
    batteryStrapW,
    batteryStrapLen,
    batteryStrapH,
    batteryStrapRowOffset,
    cradleRows,
    cradleColumns,
    cradleMountBase,
    g90MountAt,
    g90MountBase,
    g90MountLen,
    g90MountRows,
    rt95MountAt,
    rt95MountSpan,
    rt95MountBase,
    rt95MountDepth,
    rt95MountRowOffset,
    rt95MountPivotZ,
    ventRects,
    so239At,
    sb50At,
    sb50Win,
    sb50BoltHoles,
    sb50Rect,
    sb50PocketRect,
    sb50ThroughHoles,
    sb50ThroughNutAf,
    sb50ThroughNutDepth,
    sb50ThroughCboreDepth,
    sb50EarNutAf,
    sb50EarNutDepth,
    sb50EarReliefDepth,
    rt95FaceCouponSize,
    g90FaceCouponSize,
    sb50FaceCouponSize,
    lidPostHeight,
    lidDuctH,
    lidColumns,
    lidSwitchAt,
    lidStorageRect,
    lidStorageSize,
    lidStorageBarLen,
    lidStorageBarAt,
    lidStorageBarBoltRow,
    lidStorageCordRows,
    lidStorageBarRebateDepth,
    lidStorageBarNutDepth,
    // the parts
    deckSlab,
    deck,
    bottomPlate,
    lidTopPlate,
    lidBottomPlate,
    post: () => frame.post(),
    joinedPost: () => frame.joinedPost(),
    lidPost: () => frame.post(lidPostHeight),
    lidJoinedPost: () => frame.joinedPost(lidPostHeight),
    lidStorageBar,
    rt95Retainer: theRt95Retainer,
    g90Retainer: theG90Retainer,
    sb50Retainer: theSb50Retainer,
    batteryStrap: theBatteryStrap,
    g90Mount: theG90Mount,
    rt95Mount: theRt95Mount,
    rt95FaceCoupon,
    g90FaceCoupon,
    sb50FaceCoupon,
    // what they are cut from, and where they go
    headFaceCut,
    headPocket,
    g90WindowCuts,
    sb50FaceCut,
    ventHoles,
    batteryTopLip,
    batteryTray,
    radioCradles,
    bottomPlateWindow,
    lidFaceDucts,
    theCell,
    turnOver,
    placeStrap,
    placeG90Mount,
    placeRt95Mount,
    placeSb50Retainer,
    placeRt95Retainer,
    placeG90Retainer,
    placeLidStorageBars,
    g90RadioBolts,
    tieDowns,
    // views
    assembly,
    lidAssembly,
    caseAssembly,
    floorPlates,
    bom,
  };
}

export type GoBox = ReturnType<typeof design>;

/** The go box as built. */
export const goBox = design();
