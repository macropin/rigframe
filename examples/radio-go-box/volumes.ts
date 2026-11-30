/**
 * The go box's printed parts in closed form: each one's volume worked out from its
 * parameters, apart from the geometry — what each model's `expected` block and the
 * fit tests hold the built part to. Exact areas throughout: a bore is a circle, a
 * window's corner a quarter circle, a traced window its outline's own area.
 *
 * Every figure assumes the cuts it subtracts do not meet, which the go box's own
 * placement checks hold.
 */
import { EPS, roundConvex } from './radios.js';
import type { GoBox } from './go-box.js';

const circle = (d: number) => (Math.PI * d * d) / 4;
const hex = (af: number) => (Math.sqrt(3) / 2) * af * af;
/** A rounded rectangle's area. */
const rrect = (w: number, h: number, r: number) => w * h - (4 - Math.PI) * r * r;
/** The part of a circle of radius `r` beyond a chord `d` from its centre. */
const segment = (r: number, d: number) => (d >= r ? 0 : r * r * Math.acos(d / r) - d * Math.sqrt(r * r - d * d));

/** A lug: its shank to `h - round`, then its free end rounded over (a quarter circle turned round the axis). */
export function lugVolume(d: number, h: number, round: number): number {
  const r = d / 2;
  const k = r - round;
  return Math.PI * r * r * (h - round) + Math.PI * (k * k * round + (Math.PI / 2) * k * round * round + (2 / 3) * round ** 3);
}

/** The plan area of bridging step `i` of `layers`, as the library cuts it: the slot clipped by the recess, then polygons on the hole. */
export function stepArea(i: number, layers: number, cboreD: number, holeD: number): number {
  const r = cboreD / 2;
  const w = holeD / 2 + (layers - i) * EPS;
  if (i === 0) return 2 * (w * Math.sqrt(r * r - w * w) + r * r * Math.asin(w / r));
  const n = 2 ** (i + 1);
  return n * w * w * Math.tan(Math.PI / n);
}

/** What a bridged counterbore takes beyond the hole it is cut round: `depth` is the whole cut. */
export function counterboreVolume(cboreD: number, holeD: number, depth: number, layers: number, layerH: number): number {
  let v = (circle(cboreD) - circle(holeD)) * (depth - layers * layerH);
  for (let i = 0; i < layers; i++) v += (stepArea(i, layers, cboreD, holeD) - circle(holeD)) * layerH;
  return v;
}

export function volumes(b: GoBox) {
  const g = b.params;
  const p = b.frame.params;
  const r = b.radios;
  const t = p.plateThickness;
  const wr = g.radioWinRound;
  const layers = p.bridgeLayers;
  const layerH = p.bridgeLayerHeight;
  const bore = circle(g.radioBoltD);
  const ear = counterboreVolume(g.radioCboreD, g.radioBoltD, r.radioCboreDepth, layers, layerH);
  const clr = g.retainerRebateClearance;
  const rt95Window = roundConvex(r.rt95WinProfile, wr).area();
  /** A ring's pocket in a face: its outline grown by the clearance, less the window and ear holes through it. */
  const pocket = (win: readonly [number, number], w: number, windowArea: number, depth: number) =>
    (rrect(win[0] + 2 * (w + clr), win[1] + 2 * (w + clr), g.retainerOuterRound + clr) - windowArea - 4 * bore) * depth;

  // The posts: a section run the part's height, less its bores.
  const s = p.postSize;
  const cornerArea = s * s - p.cornerInnerChamfer ** 2 / 2 - (1 - Math.PI / 4) * p.plateCornerRadius ** 2 - circle(b.frame.dims.postBoreD);
  const bladeArea = 2 * s * p.postThin - 2 * circle(b.frame.dims.postBoreD);
  const post = (h: number) => cornerArea * b.frame.postPartHeight(true, h);
  const joinedPost = (h: number) => bladeArea * b.frame.postPartHeight(false, h);

  // The rings: the band, less its ear holes, and whatever each carries.
  const band = (win: readonly [number, number], w: number, opening: number) =>
    rrect(win[0] + 2 * w, win[1] + 2 * w, g.retainerOuterRound) - opening;
  const rt95FaceBore =
    circle(g.radioBoltD) * b.mounts.rt95FaceBand + (circle(g.retainerFaceCboreD) - circle(g.radioBoltD)) * g.retainerFaceCboreDepth;
  const rt95Retainer =
    g.rt95RetainerThickness * (band(r.rt95Win, g.retainerWidth, rt95Window) - 4 * bore) -
    2 * rt95FaceBore +
    2 * lugVolume(g.retainerLugD, g.retainerLugH, g.retainerLugRound);
  const side = circle(g.retainerSideBoltD);
  const g90Retainer =
    g.g90RetainerThickness * (band(r.g90Win, g.retainerWidth, rrect(r.g90Win[0], r.g90Win[1], wr)) - 4 * bore) -
    4 * (g.retainerWidth * side + g.retainerSideCboreDepth * (circle(g.retainerSideCboreD) - side)) +
    // Each block buried EPS in the band: its own bulk, plus the burial below the ring's free end.
    2 * (g.g90SideBlockLen * (g.g90SideBlockH + EPS) * g.g90SideBlockThickness - g.g90SideBlockLen * EPS * g.g90RetainerThickness);
  const w50 = g.sb50RetainerWidth;
  const thru = circle(g.sb50ThroughD);
  const sb50Through =
    2 * w50 * thru +
    b.sb50ThroughCboreDepth * (circle(g.sb50ThroughCboreD) - thru) +
    b.sb50ThroughNutDepth * (hex(b.sb50ThroughNutAf) - thru);
  // Each ear's relief, less the part of it beyond the band's outer face, then its nut pocket.
  const reliefEdge = w50 - g.sb50BoltOffset;
  const sb50Relief =
    (b.sb50EarReliefDepth - b.sb50EarNutDepth) * (circle(g.sb50EarReliefD) - segment(g.sb50EarReliefD / 2, reliefEdge) - bore) +
    b.sb50EarNutDepth * (hex(b.sb50EarNutAf) - bore);
  const sb50Retainer =
    g.sb50RetainerThickness * (band(b.sb50Win, w50, rrect(b.sb50Win[0], b.sb50Win[1], g.sb50Round)) - 4 * bore) -
    b.sb50ThroughHoles.length * sb50Through -
    4 * sb50Relief;

  // The strap: its hat section across its width, less the four foot bores.
  const strapEnd = b.batteryStrapRowOffset + g.radioBoltD / 2 + g.strapEnd;
  const st = g.strapT;
  const strapSection =
    2 * st * (b.batteryStrapH + st) + st * b.batteryStrapLen + 2 * st * (strapEnd - b.batteryStrapLen / 2 - st);
  const batteryStrap = b.batteryStrapW * strapSection - 4 * bore * st;

  // The adapter plate: the slab less its hollow, the standoffs, less every bore.
  const hollow = [g.g90RadioPattern[0] - g.adapterBossD, g.g90RadioPattern[1] - g.adapterBossD] as const;
  const g90Mount =
    b.g90MountBase * b.g90MountLen * g.adapterT -
    rrect(hollow[0], hollow[1], g.adapterBossD / 2) * g.adapterT +
    4 * circle(g.adapterBossD) * g.adapterBossH -
    2 * b.g90MountRows.length * bore * g.adapterT -
    4 * bore * (g.adapterT + g.adapterBossH);

  // The RT95 mount: the slab, the upstands above it, the pivot, its two recesses, the tie-downs.
  // An upstand's section is its seat, the two tangents up to the crown, and the arc over the
  // top: a trapezoid under the circle's segment above the tangent points, less what is in the slab.
  const upstand = (b.rt95MountBase - b.rt95MountSpan) / 2;
  const floor = g.rt95MountFloor;
  const crown = g.rt95MountCrown;
  const rt95MountEnd = b.rt95MountRowOffset + g.radioBoltD / 2 + g.strapEnd;
  const seat = b.rt95MountDepth / 2;
  const pivotZ = b.rt95MountPivotZ;
  const turn = Math.atan2(-pivotZ, seat) + Math.acos(crown / Math.hypot(seat, pivotZ));
  const [tx, tz] = [crown * Math.cos(turn), pivotZ + crown * Math.sin(turn)];
  const widthAt = (z: number) => 2 * seat - (2 * (seat - tx) * z) / tz;
  const upstandArea =
    ((2 * seat + 2 * tx) / 2) * tz + segment(crown, tz - pivotZ) - ((2 * seat + widthAt(floor)) / 2) * floor;
  const rt95Mount =
    b.rt95MountBase * 2 * rt95MountEnd * floor +
    2 * upstand * upstandArea -
    2 * upstand * circle(g.rt95MountPivotD) -
    2 * g.rt95MountPivotCboreDepth * (circle(g.rt95MountPivotCboreD) - circle(g.rt95MountPivotD)) -
    4 * floor * bore;

  // The face coupons: the slab, less the window, the ears and their counterbores, the ring's
  // pocket, and on the G90 the wedge and the seven notches standing on the pocket's floor.
  const coupon = ([x, y]: readonly [number, number]) => x * y * t;
  const rt95FaceCoupon =
    coupon(b.rt95FaceCouponSize) - rt95Window * t - 4 * bore * t - 4 * ear - pocket(r.rt95Win, g.retainerWidth, rt95Window, g.rt95RebateDepth);
  const g90DeckWindow = rrect(r.g90DeckWin[0], r.g90DeckWin[1], wr);
  const overPocket = t - g.g90RebateDepth;
  const micWedge = ((g.g90MicWedgeDepth + g.g90MicWedgeDepth - overPocket) / 2) * overPocket * g.g90MicWedgeW;
  const notches =
    (g.g90RearNotchLen * g.g90RearNotchDepth +
      4 * g.g90CornerNotchLen * g.g90CornerNotchDepth +
      2 * g.g90ShortNotchLen * g.g90ShortNotchDepth) *
    overPocket;
  const g90FaceCoupon =
    coupon(b.g90FaceCouponSize) -
    g90DeckWindow * t -
    4 * bore * t -
    4 * ear -
    pocket(r.g90Win, g.retainerWidth, g90DeckWindow, g.g90RebateDepth) -
    micWedge -
    notches;
  const sb50Window = rrect(b.sb50Win[0], b.sb50Win[1], g.sb50Round);
  const sb50FaceCoupon =
    coupon(b.sb50FaceCouponSize) - sb50Window * t - 4 * bore * t - 4 * ear - pocket(b.sb50Win, w50, sb50Window, g.sb50RebateDepth);

  // The cord bar: its section the bar's length, less two bolts with their nut pockets and the cord holes.
  const bar = g.lidStorageBarSize;
  const lidStorageBar =
    bar * bar * b.lidStorageBarLen -
    2 * (bore * bar + (hex(b.tieDownNutAf) - bore) * b.lidStorageBarNutDepth) -
    g.lidStorageCordN * circle(g.lidStorageCordD) * bar;

  return {
    post: post(b.frame.dims.postHeight),
    joinedPost: joinedPost(b.frame.dims.postHeight),
    lidPost: post(b.lidPostHeight),
    lidJoinedPost: joinedPost(b.lidPostHeight),
    rt95Retainer,
    g90Retainer,
    sb50Retainer,
    batteryStrap,
    g90Mount,
    rt95Mount,
    rt95FaceCoupon,
    g90FaceCoupon,
    sb50FaceCoupon,
    lidStorageBar,
    // the pieces, for the fit tests
    rt95Window,
    g90DeckWindow,
    micWedge,
    earCounterbore: ear,
  };
}
