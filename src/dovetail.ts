/**
 * The dovetail split joint, in plan: the strip of tabs along each seam's clear run,
 * the outline of a sub-plate that carries it, the ridges and grooves that snap it
 * together, and the pin channels that lock it.
 *
 * Along a segment's run the seam is a strip of rounded dovetail tabs, `depth` across,
 * centred on the seam line: the low sub-plate's tab, then the high one's, by turns,
 * an even count of them, so a sub-plate turned round about the run's middle is its
 * neighbour. Every tab has straight flanks at `angle` from the pull direction, and
 * every corner — head, root, and where the straight seam turns into the first and
 * last flanks — is rounded tangent to its neighbours, so the strip has no kink to
 * concentrate stress. The posts at the ends stand on a straight butt seam.
 *
 * The nominal seam is the line both sub-plates are cut back from by the clearance:
 * a uniform gap, twice it, along the whole seam. A tab's head corner ends `radius -
 * clearance` round, the socket it sits in `radius + clearance`. Pulled apart, the flanks
 * meet once the sub-plates part by twice the clearance over the sine of the flank angle:
 * a close fit brings that within the slack of the seam posts' bolts, so the tabs share the
 * pull with them.
 *
 * A ridge along each tab's end, at mid-thickness, snaps into a groove in the end wall of
 * its socket as the sub-plates press together. The ridges push the sub-plates apart, so
 * they bear only once the flanks have met: each stands taller than the slack by the snap.
 *
 * Plan arithmetic and outlines only: the plate builder cuts them.
 */
import type { Rect, Seam, SeamSegment } from './layout.js';
import { Outline, type Point } from './outline.js';
import type { PlateJoint } from './plate.js';

export interface DovetailSpec {
  /** How far the tabs interlock across the seam. */
  readonly depth: number;
  /** A tab's width at its root; widened to fill the run. */
  readonly neckWidth: number;
  /** Flank angle from the pull direction, in degrees. */
  readonly angle: number;
  /** Every corner's radius on the nominal seam. */
  readonly cornerRadius: number;
  /** Fit clearance per side. */
  readonly clearance: number;
  /** The pin's diameter; 0 for none. */
  readonly pinD: number;
  /** Clearance round the pin, per side. */
  readonly pinClearance: number;
  /** How far a pair of pins lies either side of the seam line; 0 for one pin on it. */
  readonly pinOffset: number;
  /** How far the ridge on a tab's end must spring past its socket's wall, the flanks having met; 0 for no ridges. */
  readonly snap: number;
}

/** A snap ridge on a tab's end, or the groove in the socket's end wall that takes one, in plate coordinates. */
export interface SnapRun {
  /** As the seam's: `x` runs along Y, `y` along X. */
  readonly axis: 'x' | 'y';
  /** The wall it stands on or is cut into, and the way it points across the seam. */
  readonly at: number;
  readonly toward: -1 | 1;
  readonly from: number;
  readonly to: number;
  readonly kind: 'ridge' | 'groove';
}

/** A pin channel along a seam, in plate coordinates: the line it runs on and its extent along it. */
export interface PinChannel {
  /** As the seam's: `x` runs along Y at x = `at`, `y` along X at y = `at`. */
  readonly axis: 'x' | 'y';
  readonly at: number;
  readonly from: number;
  readonly to: number;
}

/** The tabs along one segment: `count` of them, each `width` wide on the seam line, from `start`. */
export interface Tabs {
  readonly count: number;
  readonly width: number;
  readonly start: number;
}

const rad = (deg: number) => (deg * Math.PI) / 180;

/** How far a tab's head overhangs its neck on each side. */
export function dovetailFlare(spec: DovetailSpec): number {
  return (spec.depth / 2) * Math.tan(rad(spec.angle));
}

/** The turn at every corner of the strip: a flank meets a head, or the straight seam, at 90° plus the angle. */
const turn = (spec: DovetailSpec) => Math.PI / 2 + rad(spec.angle);

/** How far a rounded corner of radius `r` reaches back along each side it joins. */
const tangentLength = (spec: DovetailSpec, r: number) => r * Math.tan(turn(spec) / 2);

/** What a tab's two head corners leave of its head, a tab `width` wide on the seam line. Not positive: they would meet. */
export function headFlat(spec: DovetailSpec, width: number): number {
  return width + 2 * dovetailFlare(spec) - 2 * tangentLength(spec, spec.cornerRadius);
}

/**
 * The corner radius where the straight seam turns into the first and last flanks.
 * That turn sits midway along the flank, so it gets what the head's corner leaves of
 * the half flank, up to the corner radius. Not positive: the corners would meet.
 */
export function junctionRadius(spec: DovetailSpec): number {
  const halfFlank = spec.depth / 2 / Math.cos(rad(spec.angle));
  const room = halfFlank - tangentLength(spec, spec.cornerRadius);
  return Math.min(spec.cornerRadius, room / Math.tan(turn(spec) / 2));
}

/**
 * The run a segment's tabs fill: its clear run, less the flare and the clearance at
 * each end, so no head reaches under a post.
 */
export function tabRun(segment: SeamSegment, spec: DovetailSpec): readonly [number, number] {
  const inset = dovetailFlare(spec) + spec.clearance;
  return [segment.clear[0] + inset, segment.clear[1] - inset];
}

/**
 * The tabs along a segment: as many pairs as fit at `neckWidth`, each tab then
 * widened so they fill the run exactly. None when not even a pair fits.
 */
export function dovetailTabs(segment: SeamSegment, spec: DovetailSpec): Tabs {
  const [u0, u1] = tabRun(segment, spec);
  const length = u1 - u0;
  const pitch = spec.neckWidth + 2 * dovetailFlare(spec);
  const count = length > 0 ? 2 * Math.floor(length / (2 * pitch) + 1e-9) : 0;
  return { count, width: count > 0 ? length / count : 0, start: u0 };
}

/** How far the sub-plates part, from where they are drawn, before the flanks meet. */
export function dovetailPlay(spec: DovetailSpec): number {
  return (2 * spec.clearance) / Math.sin(rad(spec.angle));
}

/** How far a snap ridge stands off its tab's end, and its groove goes into the wall: the gap, the play and the snap. */
export function snapHeight(spec: DovetailSpec): number {
  return spec.snap > 0 ? 2 * spec.clearance + dovetailPlay(spec) + spec.snap : 0;
}

/** Half a snap ridge's thickness at its foot: its faces slope at 30° from the wall, to press in and to print. */
export function snapHalfThickness(height: number): number {
  return height * Math.sqrt(3);
}

/** The pin's hole: the pin and its clearance each side. */
export function pinHoleD(spec: DovetailSpec): number {
  return spec.pinD + 2 * spec.pinClearance;
}

/** The wall a pair of pins keeps beside its holes: two lines of a 0.4 mm nozzle. */
const PIN_WALL = 0.8;

/**
 * How far apart a pair of pins can lie, as each one's distance from the seam line. Their
 * holes keep a wall from the `holeD` cut round each seam post's bolt, `boltAt` from the
 * line, and from the tabs' rounded corners: a hole that just touches where a flank turns
 * into its corner is a cut the kernel can't close. 0, for one pin on the line, where a
 * pair doesn't fit.
 */
export function widestPinOffset(spec: DovetailSpec, boltAt: number, holeD: number): number {
  if (!(spec.pinD > 0)) return 0;
  const r = pinHoleD(spec) / 2;
  const straight = spec.depth / 2 - tangentLength(spec, spec.cornerRadius) * Math.cos(rad(spec.angle));
  const offset = Math.min(boltAt - holeD / 2, straight) - PIN_WALL - r;
  return offset >= r + PIN_WALL / 2 ? offset : 0;
}

/** Where the pins lie across the seam, from its line: a pair either side, one on it, or none. */
export function pinOffsets(spec: DovetailSpec): readonly number[] {
  if (!(spec.pinD > 0)) return [];
  return spec.pinOffset > 0 ? [-spec.pinOffset, spec.pinOffset] : [0];
}

/** A corner of a path and the radius it is rounded to (0: left sharp). */
interface Vertex {
  readonly p: Point;
  readonly r: number;
}

/**
 * The nominal seam along one segment, from its start to its end: a straight butt seam
 * to the strip, the strip's corners, and on to the end. Each corner carries its radius;
 * the ends are left sharp, for the sub-plate's corners to take.
 *
 * Note: the low sub-plate has the first tab in every plate, so a blind or joiner frame's
 * top plate is not its bottom plate turned over, and `printableParts()` lists the two
 * apart. They could be one part: give the top plate's high sub-plate the first tab, and
 * turn its pin holes' teardrops over with it (`plateTools()`). Its halves would then no
 * longer mate with ones printed before.
 */
function segmentPath(seam: Seam, segment: SeamSegment, spec: DovetailSpec): Vertex[] {
  // Local coordinates: u along the seam, v across it, toward the high side.
  const at = (u: number, v: number): Point => (seam.axis === 'x' ? [seam.at + v, u] : [u, seam.at + v]);
  const { count, width, start } = dovetailTabs(segment, spec);
  const path: Vertex[] = [{ p: at(segment.from, 0), r: 0 }];
  if (count > 0) {
    const H = spec.depth / 2;
    const h = dovetailFlare(spec);
    const r = spec.cornerRadius;
    const rj = junctionRadius(spec);
    const u = (i: number) => start + i * width;
    // Tab i is the low sub-plate's (its head at +H) for even i, the high one's for odd.
    // Flank i crosses the seam line at u(i), leaning toward the tab whose lower flank it is.
    path.push({ p: at(u(0), 0), r: rj }, { p: at(u(0) - h, H), r });
    for (let i = 1; i < count; i++) {
      const head = i % 2 === 1 ? H : -H;
      path.push({ p: at(u(i) + h, head), r }, { p: at(u(i) - h, -head), r });
    }
    path.push({ p: at(u(count) + h, -H), r }, { p: at(u(count), 0), r: rj });
  }
  path.push({ p: at(segment.to, 0), r: 0 });
  return path;
}

/** The segment of `seam` running from `from` to `to`, if it is one. */
function segmentOf(seam: Seam | undefined, from: number, to: number): SeamSegment | undefined {
  return seam?.segments.find((s) => Math.abs(s.from - from) < 1e-6 && Math.abs(s.to - to) < 1e-6);
}

/** The region's four sides, each a seam segment or a plate edge, counterclockwise from the bottom. */
function sides(region: Rect, seams: readonly Seam[]) {
  const [x0, y0, x1, y1] = region;
  const find = (axis: 'x' | 'y', at: number) => seams.find((s) => s.axis === axis && Math.abs(s.at - at) < 1e-6);
  const ySeam = (y: number) => {
    const seam = find('y', y);
    const segment = segmentOf(seam, x0, x1);
    return seam && segment ? { seam, segment } : undefined;
  };
  const xSeam = (x: number) => {
    const seam = find('x', x);
    const segment = segmentOf(seam, y0, y1);
    return seam && segment ? { seam, segment } : undefined;
  };
  return { bottom: ySeam(y0), right: xSeam(x1), top: ySeam(y1), left: xSeam(x0) };
}

/**
 * A sub-plate's outline in plan: its grid cell, each side on a seam following the
 * seam's joint, the rest carried `margin` past the plate edge, then cut back by the
 * clearance all round. Counterclockwise; its corners on the plate edges lie outside
 * the plate, so only the seams cut it.
 */
export function subPlateOutline(region: Rect, seams: readonly Seam[], spec: DovetailSpec, margin: number): Outline {
  const [x0, y0, x1, y1] = region;
  const side = sides(region, seams);
  // A corner's coordinates: carried past the plate on each side that is a plate edge.
  const X0 = side.left ? x0 : x0 - margin;
  const X1 = side.right ? x1 : x1 + margin;
  const Y0 = side.bottom ? y0 : y0 - margin;
  const Y1 = side.top ? y1 : y1 + margin;
  /** A seam's path between two corners: its ends moved onto them, along the seam. */
  const along = (s: { seam: Seam; segment: SeamSegment }, reversed: boolean, from: Point, to: Point): Vertex[] => {
    const path = segmentPath(s.seam, s.segment, spec);
    const ordered = reversed ? [...path].reverse() : path;
    return [{ p: from, r: 0 }, ...ordered.slice(1, -1), { p: to, r: 0 }];
  };
  const straight = (from: Point, to: Point): Vertex[] => [
    { p: from, r: 0 },
    { p: to, r: 0 },
  ];
  // Width seams run along +y and depth seams along +x, so the right and bottom sides
  // follow their seams forward, the left and top sides backward.
  const bl: Point = [X0, Y0];
  const br: Point = [X1, Y0];
  const tr: Point = [X1, Y1];
  const tl: Point = [X0, Y1];
  const bottom = side.bottom ? along(side.bottom, false, bl, br) : straight(bl, br);
  const right = side.right ? along(side.right, false, br, tr) : straight(br, tr);
  const top = side.top ? along(side.top, true, tr, tl) : straight(tr, tl);
  const left = side.left ? along(side.left, true, tl, bl) : straight(tl, bl);
  const loop = [...bottom, ...right.slice(1), ...top.slice(1), ...left.slice(1, -1)];
  return rounded(loop).offset(-spec.clearance);
}

/**
 * The pin channels a sub-plate takes: a pair along each of its seam sides that reaches a
 * plate edge, for pins to be pushed in from there. They run edge to edge, or from the
 * edge to the end of the clear run before a crossing; a segment between two crossings
 * takes none. They lie either side of the seam line, between the seam posts' bolts: one
 * pin on the line is a hinge's, where two hold the sub-plates from folding. Each runs
 * `margin` past an edge.
 */
export function pinChannels(region: Rect, seams: readonly Seam[], spec: DovetailSpec, margin: number): PinChannel[] {
  const offsets = pinOffsets(spec);
  if (offsets.length === 0) return [];
  const side = sides(region, seams);
  const channels: PinChannel[] = [];
  for (const s of [side.bottom, side.right, side.top, side.left]) {
    if (!s) continue;
    const extent = pinExtent(s.segment, margin);
    if (!extent) continue;
    for (const offset of offsets) channels.push({ axis: s.seam.axis, at: s.seam.at + offset, from: extent[0], to: extent[1] });
  }
  return channels;
}

/** How far a jointed sub-plate's outline and pin channels run past the plate edge, to cut it cleanly. */
const JOINT_MARGIN = 1;

/** The joint a sub-plate is cut to: its outline, pin channels and snaps, its seams' edges chamfered by `chamfer`. */
export function dovetailJoint(region: Rect, seams: readonly Seam[], spec: DovetailSpec, chamfer: number): PlateJoint {
  return {
    outline: subPlateOutline(region, seams, spec, JOINT_MARGIN),
    chamfer,
    pins: pinChannels(region, seams, spec, JOINT_MARGIN),
    pinHoleD: pinHoleD(spec),
    snaps: snapRuns(region, seams, spec),
    snapHeight: snapHeight(spec),
  };
}

/**
 * The snap ridges and grooves a sub-plate takes: a ridge on each of its own tabs' ends and
 * a groove for each of its neighbours'. A groove runs the end's flat length, between its
 * rounded corners; a ridge stops its own height short of that at both ends, clear of them.
 */
export function snapRuns(region: Rect, seams: readonly Seam[], spec: DovetailSpec): SnapRun[] {
  const height = snapHeight(spec);
  if (!(height > 0)) return [];
  const side = sides(region, seams);
  const runs: SnapRun[] = [];
  // The region is the low side of the seams on its right and top, the high side of the others.
  for (const [s, low] of [
    [side.bottom, false],
    [side.right, true],
    [side.top, true],
    [side.left, false],
  ] as const) {
    if (!s) continue;
    const { count, width, start } = dovetailTabs(s.segment, spec);
    for (let i = 0; i < count; i++) {
      // Even tabs are the low sub-plate's and point to the high side (see `segmentPath()`).
      const toward = i % 2 === 0 ? 1 : -1;
      const own = (i % 2 === 0) === low;
      const middle = start + (i + 0.5) * width;
      const half = headFlat(spec, width) / 2 - (own ? height : 0);
      runs.push({
        axis: s.seam.axis,
        at: s.seam.at + toward * (spec.depth / 2 + (own ? -spec.clearance : spec.clearance)),
        toward,
        from: middle - half,
        to: middle + half,
        kind: own ? 'ridge' : 'groove',
      });
    }
  }
  return runs;
}

/**
 * Where a segment's pins run along it: edge to edge, or from its edge to the end of
 * its clear run; carried `margin` past an edge. None between two crossings.
 */
export function pinExtent(segment: SeamSegment, margin = 0): readonly [number, number] | undefined {
  if (!segment.fromEdge && !segment.toEdge) return undefined;
  return [
    segment.fromEdge ? segment.from - margin : segment.clear[0],
    segment.toEdge ? segment.to + margin : segment.clear[1],
  ];
}

/**
 * A closed path of corners as an outline, each corner of positive radius rounded by an
 * arc tangent to both sides it joins.
 */
function rounded(path: readonly Vertex[]): Outline {
  const n = path.length;
  const corners = path.map((v, i) => {
    const a = path[(i - 1 + n) % n]!.p;
    const b = path[(i + 1) % n]!.p;
    const p = v.p;
    if (!(v.r > 0)) return { enter: p, exit: p };
    const d1 = unit([p[0] - a[0], p[1] - a[1]]);
    const d2 = unit([b[0] - p[0], b[1] - p[1]]);
    const cross = d1[0] * d2[1] - d1[1] * d2[0];
    const dot = d1[0] * d2[0] + d1[1] * d2[1];
    const delta = Math.atan2(cross, dot);
    const t = v.r * Math.tan(Math.abs(delta) / 2);
    const enter: Point = [p[0] - d1[0] * t, p[1] - d1[1] * t];
    const exit: Point = [p[0] + d2[0] * t, p[1] + d2[1] * t];
    const left = delta > 0;
    const normal: Point = left ? [-d1[1], d1[0]] : [d1[1], -d1[0]];
    const centre: Point = [enter[0] + normal[0] * v.r, enter[1] + normal[1] * v.r];
    return { enter, exit, arc: { centre, direction: left ? ('ccw' as const) : ('cw' as const) } };
  });
  const outline = new Outline(corners[0]!.exit);
  for (let i = 1; i <= n; i++) {
    const c = corners[i % n]!;
    outline.lineTo(c.enter);
    if (c.arc) outline.arcTo(c.arc.centre, c.exit, c.arc.direction);
  }
  return outline.close();
}

function unit(v: Point): Point {
  const l = Math.hypot(v[0], v[1]);
  return [v[0] / l, v[1] / l];
}
