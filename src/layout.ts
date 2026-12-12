/**
 * Where everything goes: the post layout, the fastening columns, the sub-plate
 * grid and the wall panels. Pure arithmetic, no geometry.
 *
 * This is the single source of truth for positions. The plate holes, the post
 * placements, the rebate pockets, the panel grooves, the bill of materials and the
 * export all read these functions, so none of them can drift from another however
 * many posts are added.
 *
 * Every function takes the same `LayoutSpec`, the plate footprint and its posts.
 * Units: millimetres, plate coordinates (the footprint's minimum corner at the
 * origin).
 */

/** A 2D position, [x, y]. */
export type Vec2 = readonly [number, number];

/** An axis-aligned box in plan, [x0, y0, x1, y1]. */
export type Rect = readonly [number, number, number, number];

export interface LayoutSpec {
  /** The footprint the posts stand on: width in X and depth in Y. */
  readonly width: number;
  readonly depth: number;
  /** Side of a square post footprint. */
  readonly postSize: number;
  /** The posts' inset from the outer edges. 0, flush with the edge, is how Rigframe builds them. */
  readonly inset?: number;
  /** Intermediate posts evenly spaced along each width edge (front and back). */
  readonly postsAlongWidth?: number;
  /** Intermediate posts evenly spaced along each depth edge (left and right). */
  readonly postsAlongDepth?: number;
  /** 1-based indices of the width-edge posts that split the plate (cutting across X). */
  readonly splitWidths?: readonly number[];
  /** 1-based indices of the depth-edge posts that split the plate (cutting across Y). */
  readonly splitDepths?: readonly number[];
  /** Move the intermediate columns out to `flushInset` from the edge (flush thin blades). */
  readonly flush?: boolean;
  readonly flushInset?: number;
  /** Move the four corner columns diagonally outboard by this much on each axis. */
  readonly cornerOutset?: number;
  /** Merge each doubled split pair into one placement spanning both columns. */
  readonly joined?: boolean;
}

/**
 * What a post is: one of the four box `corner`s, an intermediate post on an
 * `edge`, or one of the 2x2 `cluster` at a crossing of a width and a depth split.
 * Corners and cluster posts are built to the corner profile.
 */
export type PostKind = 'corner' | 'edge' | 'cluster';

/** One post of the layout: its column, and which of its axes face the outside of the box. */
export interface LayoutPost {
  readonly x: number;
  readonly y: number;
  readonly kind: PostKind;
  /** It faces out in X (a left or right edge post): the thin style narrows X. */
  readonly thinX: boolean;
  /** It faces out in Y (a front or back edge post): the thin style narrows Y. */
  readonly thinY: boolean;
}

/** One post part and where it stands: a layout post, or a joined pair. */
export interface Placement extends LayoutPost {
  /** How many footprints the part spans in X and Y: 2 on the axis a joined pair straddled. */
  readonly spanX: 1 | 2;
  readonly spanY: 1 | 2;
}

/** The posts' wall panels: which edges carry one, and the groove they seat in. */
export interface PanelSpec {
  /** Post and plate material outboard of the panel. */
  readonly cover: number;
  readonly grooveWidth: number;
  readonly grooveDepth: number;
  readonly front: boolean;
  readonly back: boolean;
  readonly left: boolean;
  readonly right: boolean;
}

/** A panel or flush body: its centre and size, in a bay's frame (z from the bay's lower plate's underside). */
export interface PanelBox {
  readonly centre: readonly [number, number, number];
  readonly size: readonly [number, number, number];
  /** It runs along X (a front or back panel), else along Y. */
  readonly alongX: boolean;
}

const TOL = 1e-6;

/** The k-th of n evenly spaced positions between c0 and c1 (k = 1..n). */
function kpos(c0: number, c1: number, n: number, k: number): number {
  return c0 + ((c1 - c0) * k) / (n + 1);
}

function isSplit(splits: readonly number[], k: number): boolean {
  return splits.includes(k);
}

function range(n: number): number[] {
  return Array.from({ length: n }, (_, i) => i + 1);
}

/** The column range on each axis: the first and last post centres. */
function columns(spec: LayoutSpec) {
  const inset = spec.inset ?? 0;
  const h = spec.postSize / 2;
  return {
    cx0: inset + h,
    cx1: spec.width - inset - h,
    cy0: inset + h,
    cy1: spec.depth - inset - h,
  };
}

/**
 * Intermediate positions along an axis, each split index expanded to a touching
 * pair (∓ size/2) whose faces meet at the seam.
 */
function splitAxis(c0: number, c1: number, n: number, splits: readonly number[], size: number): number[] {
  return range(n).flatMap((k) => {
    const at = kpos(c0, c1, n, k);
    return isSplit(splits, k) ? [at - size / 2, at + size / 2] : [at];
  });
}

/** The seam coordinates along an axis: the split positions, ascending. */
function seamAxis(c0: number, c1: number, n: number, splits: readonly number[]): number[] {
  return range(n)
    .filter((k) => isSplit(splits, k))
    .map((k) => kpos(c0, c1, n, k));
}

/**
 * The post layout: the four corners, the intermediate posts evenly spaced along
 * each edge, each split position doubled into a touching pair, and a 2x2 cluster
 * at each crossing of a width split and a depth split, one post under each
 * surrounding sub-plate. Corners first, then the front, back, left and right edge
 * posts, then the clusters.
 *
 * `flush` moves the intermediate columns out to `flushInset` from the outer edge,
 * which seats a thin blade centred on its column flush with the plate edge. The
 * corners never move here (see `postCenters` for their outset).
 */
export function postLayout(spec: LayoutSpec): LayoutPost[] {
  const { cx0, cx1, cy0, cy1 } = columns(spec);
  const size = spec.postSize;
  const h = size / 2;
  const nW = spec.postsAlongWidth ?? 0;
  const nD = spec.postsAlongDepth ?? 0;
  const sw = spec.splitWidths ?? [];
  const sd = spec.splitDepths ?? [];
  const flush = spec.flush ?? false;
  const fi = spec.flushInset ?? 0;
  const iy0 = flush ? fi : cy0;
  const iy1 = flush ? spec.depth - fi : cy1;
  const ix0 = flush ? fi : cx0;
  const ix1 = flush ? spec.width - fi : cx1;
  const wxs = splitAxis(cx0, cx1, nW, sw, size);
  const dys = splitAxis(cy0, cy1, nD, sd, size);
  const sxs = seamAxis(cx0, cx1, nW, sw);
  const sys = seamAxis(cy0, cy1, nD, sd);
  const corner = (x: number, y: number): LayoutPost => ({ x, y, kind: 'corner', thinX: false, thinY: false });
  const cluster = (x: number, y: number): LayoutPost => ({ x, y, kind: 'cluster', thinX: false, thinY: false });
  return [
    corner(cx0, cy0),
    corner(cx1, cy0),
    corner(cx0, cy1),
    corner(cx1, cy1),
    // Front and back (width) edges face out in Y, so a thin post narrows Y.
    ...wxs.map((x): LayoutPost => ({ x, y: iy0, kind: 'edge', thinX: false, thinY: true })),
    ...wxs.map((x): LayoutPost => ({ x, y: iy1, kind: 'edge', thinX: false, thinY: true })),
    // Left and right (depth) edges face out in X.
    ...dys.map((y): LayoutPost => ({ x: ix0, y, kind: 'edge', thinX: true, thinY: false })),
    ...dys.map((y): LayoutPost => ({ x: ix1, y, kind: 'edge', thinX: true, thinY: false })),
    ...sxs.flatMap((sx) =>
      sys.flatMap((sy) => [
        cluster(sx - h, sy - h),
        cluster(sx + h, sy - h),
        cluster(sx - h, sy + h),
        cluster(sx + h, sy + h),
      ]),
    ),
  ];
}

/** Which member of a doubled pair a post at `c` is: -1 the low one, +1 the high one, 0 neither. */
function pairSide(seams: readonly number[], c: number, size: number): -1 | 0 | 1 {
  if (seams.some((s) => Math.abs(c - (s - size / 2)) < TOL)) return -1;
  if (seams.some((s) => Math.abs(c - (s + size / 2)) < TOL)) return 1;
  return 0;
}

/**
 * The post parts and where each stands: the layout, with each doubled split pair
 * merged into one part spanning both of its columns when `joined`. Only the
 * doubled edge posts join; a 2x2 cluster stays four posts. The columns don't move
 * (see `postCenters`), so a joined part carries one bore per column.
 */
export function postPlacements(spec: LayoutSpec): Placement[] {
  const { cx0, cx1, cy0, cy1 } = columns(spec);
  const size = spec.postSize;
  const joined = spec.joined ?? false;
  const sxs = seamAxis(cx0, cx1, spec.postsAlongWidth ?? 0, spec.splitWidths ?? []);
  const sys = seamAxis(cy0, cy1, spec.postsAlongDepth ?? 0, spec.splitDepths ?? []);
  return postLayout(spec).flatMap((p): Placement[] => {
    // A width-edge post pairs across an X seam, a depth-edge post across a Y seam.
    const jx = joined && p.thinY ? pairSide(sxs, p.x, size) : 0;
    const jy = joined && p.thinX ? pairSide(sys, p.y, size) : 0;
    // The low member carries the pair; the high one is dropped.
    if (jx > 0 || jy > 0) return [];
    return [
      {
        ...p,
        x: p.x - (jx * size) / 2,
        y: p.y - (jy * size) / 2,
        spanX: jx !== 0 ? 2 : 1,
        spanY: jy !== 0 ? 2 : 1,
      },
    ];
  });
}

/** The columns a placement carries, as offsets from its footprint centre: two for a joined pair. */
export function placementBores(p: Placement, postSize: number): Vec2[] {
  const xs = p.spanX > 1 ? [-1, 1] : [0];
  const ys = p.spanY > 1 ? [-1, 1] : [0];
  return xs.flatMap((ix) => ys.map((iy): Vec2 => [(ix * postSize) / 2, (iy * postSize) / 2]));
}

/**
 * Every fastening column — where the plate holes go — one per layout post, in
 * layout order. `cornerOutset` moves the four corner columns diagonally outboard,
 * toward their own corner, without moving any post footprint.
 */
export function postCenters(spec: LayoutSpec): Vec2[] {
  const outset = spec.cornerOutset ?? 0;
  return postLayout(spec).map((p): Vec2 =>
    p.kind === 'corner'
      ? [p.x + (p.x < spec.width / 2 ? -outset : outset), p.y + (p.y < spec.depth / 2 ? -outset : outset)]
      : [p.x, p.y],
  );
}

/** The X coordinates of the width-split seams, the planes the plate is cut on. */
export function splitXCoords(spec: LayoutSpec): number[] {
  const { cx0, cx1 } = columns(spec);
  return seamAxis(cx0, cx1, spec.postsAlongWidth ?? 0, spec.splitWidths ?? []);
}

/** The Y coordinates of the depth-split seams. */
export function splitYCoords(spec: LayoutSpec): number[] {
  const { cy0, cy1 } = columns(spec);
  return seamAxis(cy0, cy1, spec.postsAlongDepth ?? 0, spec.splitDepths ?? []);
}

/**
 * The grid of sub-plates the seams cut the footprint into, column-major (X outer,
 * Y inner): this order is the plate index a sub-plate is built by. One region,
 * the whole footprint, with no splits.
 */
export function plateRegions(spec: LayoutSpec): Rect[] {
  const xb = [0, ...splitXCoords(spec), spec.width];
  const yb = [0, ...splitYCoords(spec), spec.depth];
  const regions: Rect[] = [];
  for (let i = 0; i < xb.length - 1; i++) {
    for (let j = 0; j < yb.length - 1; j++) {
      regions.push([xb[i]!, yb[j]!, xb[i + 1]!, yb[j + 1]!]);
    }
  }
  return regions;
}

/** One stretch of a seam: from a plate edge or a crossing to the next. */
export interface SeamSegment {
  /** Its ends, along the seam: y for a width seam, x for a depth seam. */
  readonly from: number;
  readonly to: number;
  /** The run clear of the posts at its ends: the doubled pair at an edge, the cluster at a crossing. */
  readonly clear: readonly [number, number];
  /** Each end is a plate edge, not a crossing. */
  readonly fromEdge: boolean;
  readonly toEdge: boolean;
}

/** A seam: the plane a split cuts the plate on, in segments between the crossings. */
export interface Seam {
  /** `x`: a width split, the plane x = `at`, running along Y. `y`: a depth split, y = `at`, running along X. */
  readonly axis: 'x' | 'y';
  readonly at: number;
  readonly segments: readonly SeamSegment[];
}

/**
 * Every seam, width seams first, each cut into segments by the seams that cross it.
 * A segment's clear run stops at the posts: a post size in from a plate edge, where
 * the doubled pair stands, and a post size either side of a crossing, its cluster.
 */
export function seams(spec: LayoutSpec): Seam[] {
  const edge = (spec.inset ?? 0) + spec.postSize;
  const along = (length: number, crossings: readonly number[]): SeamSegment[] => {
    const ends = [0, ...crossings, length];
    return ends.slice(0, -1).map((from, i) => {
      const to = ends[i + 1]!;
      const fromEdge = i === 0;
      const toEdge = i === ends.length - 2;
      const clear = [from + (fromEdge ? edge : spec.postSize), to - (toEdge ? edge : spec.postSize)] as const;
      return { from, to, clear, fromEdge, toEdge };
    });
  };
  const xs = splitXCoords(spec);
  const ys = splitYCoords(spec);
  return [
    ...xs.map((at): Seam => ({ axis: 'x', at, segments: along(spec.depth, ys) })),
    ...ys.map((at): Seam => ({ axis: 'y', at, segments: along(spec.width, xs) })),
  ];
}

/** The centres strictly inside region `r`. Columns never land on a seam, so this is unambiguous. */
export function centersInRect(centers: readonly Vec2[], r: Rect): Vec2[] {
  return centers.filter((c) => c[0] > r[0] && c[0] < r[2] && c[1] > r[1] && c[1] < r[3]);
}

/** Smallest centre-to-centre distance between any two columns: a touching split pair is exactly one post size. */
export function minPostGap(centers: readonly Vec2[]): number {
  let gap = Infinity;
  for (let i = 0; i < centers.length; i++) {
    for (let j = i + 1; j < centers.length; j++) {
      gap = Math.min(gap, Math.hypot(centers[i]![0] - centers[j]![0], centers[i]![1] - centers[j]![1]));
    }
  }
  return gap;
}

/** Panel grooves whose centre lies inside region `r`. */
export function rectsInRect(rects: readonly Rect[], r: Rect): Rect[] {
  return rects.filter((g) => {
    const cx = (g[0] + g[2]) / 2;
    const cy = (g[1] + g[3]) / 2;
    return cx > r[0] && cx < r[2] && cy > r[1] && cy < r[3];
  });
}

/** An edge's posts, corner to corner, as their position and whether the gap after them is a seam. */
function axisPosts(c0: number, c1: number, n: number, splits: readonly number[], size: number) {
  const inner = range(n).flatMap((k) => {
    const at = kpos(c0, c1, n, k);
    return isSplit(splits, k)
      ? [
          { at: at - size / 2, seamAfter: true },
          { at: at + size / 2, seamAfter: false },
        ]
      : [{ at, seamAfter: false }];
  });
  return [{ at: c0, seamAfter: false }, ...inner, { at: c1, seamAfter: false }];
}

type AxisPost = ReturnType<typeof axisPosts>[number];

/** Panel runs between consecutive posts, each reaching `grooveDepth` into the post either end; none across a seam. */
function edgeSegments(posts: readonly AxisPost[], half: number, grooveDepth: number): [number, number][] {
  const runs: [number, number][] = [];
  for (let i = 0; i < posts.length - 1; i++) {
    if (!posts[i]!.seamAfter) runs.push([posts[i]!.at + half - grooveDepth, posts[i + 1]!.at - half + grooveDepth]);
  }
  return runs;
}

/** Flush-body runs, post inner face to inner face; none across a seam. */
function edgeBodySegments(posts: readonly AxisPost[], half: number): [number, number][] {
  const runs: [number, number][] = [];
  for (let i = 0; i < posts.length - 1; i++) {
    if (!posts[i]!.seamAfter) runs.push([posts[i]!.at + half, posts[i + 1]!.at - half]);
  }
  return runs;
}

function edgeRuns(spec: LayoutSpec) {
  const { cx0, cx1, cy0, cy1 } = columns(spec);
  const size = spec.postSize;
  return {
    x: axisPosts(cx0, cx1, spec.postsAlongWidth ?? 0, spec.splitWidths ?? [], size),
    y: axisPosts(cy0, cy1, spec.postsAlongDepth ?? 0, spec.splitDepths ?? [], size),
  };
}

/**
 * The wall panels' footprints, at the panel plane: a panel runs `cover` in from the
 * edge and seats `grooveDepth` into the side of every post it meets, the same depth
 * it seats into the plates. An intermediate post divides an edge into one panel per
 * gap, and a split's seam gap carries none. These rects are the single source for
 * the plate grooves, the post grooves and the panels.
 */
export function wallPanelRects(spec: LayoutSpec, panel: PanelSpec): Rect[] {
  const { x, y } = edgeRuns(spec);
  const half = spec.postSize / 2;
  const xseg = edgeSegments(x, half, panel.grooveDepth);
  const yseg = edgeSegments(y, half, panel.grooveDepth);
  const { width: w, depth: d } = spec;
  const { cover, grooveWidth: gw } = panel;
  return [
    ...(panel.front ? xseg.map(([a, b]): Rect => [a, cover, b, cover + gw]) : []),
    ...(panel.back ? xseg.map(([a, b]): Rect => [a, d - cover - gw, b, d - cover]) : []),
    ...(panel.left ? yseg.map(([a, b]): Rect => [cover, a, cover + gw, b]) : []),
    ...(panel.right ? yseg.map(([a, b]): Rect => [w - cover - gw, a, w - cover, b]) : []),
  ];
}

/**
 * The thick flush bodies of `panelFlush` panels: each fills the cover region of
 * one gap between posts, from the box edge to `cover + grooveWidth`, so the panel's
 * outer face is flush with the plate edge. The tongue (`wallPanelRects`) still
 * carries the seating, so the posts and plates are untouched.
 */
export function wallPanelBodyRects(spec: LayoutSpec, panel: PanelSpec): Rect[] {
  const { x, y } = edgeRuns(spec);
  const half = spec.postSize / 2;
  const xseg = edgeBodySegments(x, half);
  const yseg = edgeBodySegments(y, half);
  const { width: w, depth: d } = spec;
  const reach = panel.cover + panel.grooveWidth;
  return [
    ...(panel.front ? xseg.map(([a, b]): Rect => [a, 0, b, reach]) : []),
    ...(panel.back ? xseg.map(([a, b]): Rect => [a, d - reach, b, d]) : []),
    ...(panel.left ? yseg.map(([a, b]): Rect => [0, a, reach, b]) : []),
    ...(panel.right ? yseg.map(([a, b]): Rect => [w - reach, a, w, b]) : []),
  ];
}

/**
 * The lip recesses of `panelLip`: at each end of a wall panel's groove, where it seats
 * in a post, a square of side `size` at the groove's floor, opening off the groove
 * toward the inside of the box. Two per groove, the lower end first, in the order of
 * `rects` (`wallPanelRects`). `width` and `depth` are the box's.
 */
export function wallLipRects(rects: readonly Rect[], size: number, width: number, depth: number): Rect[] {
  return rects.flatMap((g): Rect[] => {
    if (g[2] - g[0] >= g[3] - g[1]) {
      const front = g[1] < depth - g[3];
      const [y0, y1] = front ? [g[3], g[3] + size] : [g[1] - size, g[1]];
      return [
        [g[0], y0, g[0] + size, y1],
        [g[2] - size, y0, g[2], y1],
      ];
    }
    const left = g[0] < width - g[2];
    const [x0, x1] = left ? [g[2], g[2] + size] : [g[0] - size, g[0]];
    return [
      [x0, g[1], x1, g[1] + size],
      [x0, g[3] - size, x1, g[3]],
    ];
  });
}

/** How a bay's panels are sized: their groove, its fit clearance, and the bay. */
export interface BaySpec {
  readonly grooveWidth: number;
  readonly grooveDepth: number;
  /** Fit clearance between panel and groove, per side. */
  readonly clearance: number;
  readonly plateThickness: number;
  /** One bay including its two plates: the clear height plus two plate thicknesses. */
  readonly bayHeight: number;
}

/**
 * The panels for a set of grooves, each sized to seat in its groove with the
 * clearance on every side: `grooveWidth - 2 * clearance` thick, `clearance` short
 * at each end, and into each plate's groove `grooveDepth - clearance`, so it never
 * bottoms out.
 */
export function panelBoxes(grooves: readonly Rect[], bay: BaySpec): PanelBox[] {
  return grooves.map((g) => {
    const dx = g[2] - g[0];
    const dy = g[3] - g[1];
    const alongX = dx >= dy;
    const run = (alongX ? dx : dy) - 2 * bay.clearance;
    const thick = bay.grooveWidth - 2 * bay.clearance;
    const h = bay.bayHeight - 2 * bay.plateThickness + 2 * bay.grooveDepth - 2 * bay.clearance;
    const cz = bay.plateThickness - bay.grooveDepth + bay.clearance + h / 2;
    return {
      centre: [(g[0] + g[2]) / 2, (g[1] + g[3]) / 2, cz],
      size: alongX ? [run, thick, h] : [thick, run, h],
      alongX,
    };
  });
}

/**
 * The lips for `wallLipRects`, each sized to its recess with the clearance on every
 * side: `clearance` off the groove's floor and short of the shoulder along the groove,
 * and standing off the panel's inner face — itself `clearance` off the groove's wall —
 * the recess's full size, so `clearance` short of its far wall. A lip spans only the
 * open bay between the plates, `clearance` short top and bottom, as a flush body does.
 * `groove` is the groove rect each recess opens off (`wallPanelRects`).
 */
export function lipBoxes(
  recesses: readonly Rect[],
  grooves: readonly Rect[],
  bay: Omit<BaySpec, 'grooveWidth' | 'grooveDepth'>,
): PanelBox[] {
  const c = bay.clearance;
  const h = bay.bayHeight - 2 * bay.plateThickness - 2 * c;
  const cz = bay.bayHeight / 2;
  return recesses.map((r, i) => {
    const g = grooves[Math.floor(i / 2)]!;
    const alongX = g[2] - g[0] >= g[3] - g[1];
    // Across the groove, moved back toward it by the clearance; along it, in from both ends.
    const back = alongX ? (r[1] > g[1] ? -c : c) : r[0] > g[0] ? -c : c;
    const [x0, x1, y0, y1] = alongX
      ? [r[0] + c, r[2] - c, r[1] + back, r[3] + back]
      : [r[0] + back, r[2] + back, r[1] + c, r[3] - c];
    return { centre: [(x0 + x1) / 2, (y0 + y1) / 2, cz], size: [x1 - x0, y1 - y0, h], alongX };
  });
}

/**
 * The flush bodies for `wallPanelBodyRects`. A body spans only the open bay
 * between the plates, `clearance` short top and bottom, so it never enters a plate
 * and the plate edge stays solid. Its outer face is flush with the box edge — the
 * exposed surface, no clearance — and only its inner face and its ends carry
 * `clearance`. `width` and `depth` are the box's.
 */
export function wallBodyBoxes(
  rects: readonly Rect[],
  bay: Omit<BaySpec, 'grooveWidth' | 'grooveDepth'>,
  width: number,
  depth: number,
): PanelBox[] {
  const h = bay.bayHeight - 2 * bay.plateThickness - 2 * bay.clearance;
  const cz = bay.bayHeight / 2;
  return rects.map((g) => {
    const dx = g[2] - g[0];
    const dy = g[3] - g[1];
    const alongX = dx >= dy;
    if (alongX) {
      const front = g[1] < depth - g[3];
      const thick = dy - bay.clearance;
      return {
        centre: [(g[0] + g[2]) / 2, front ? thick / 2 : depth - thick / 2, cz],
        size: [dx - 2 * bay.clearance, thick, h],
        alongX,
      };
    }
    const left = g[0] < width - g[2];
    const thick = dx - bay.clearance;
    return {
      centre: [left ? thick / 2 : width - thick / 2, (g[1] + g[3]) / 2, cz],
      size: [thick, dy - 2 * bay.clearance, h],
      alongX,
    };
  });
}
