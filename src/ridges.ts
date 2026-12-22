/**
 * The ridges of `postRebateStyle: 'ridge'`: where each stands on a plate, in plan.
 * Pure arithmetic, no geometry.
 *
 * A ridge runs along each side face of a post, a clearance off it, so the post can't
 * turn on its bolt. In section it is a wedge: upright toward the post, falling away from
 * it at 45° from a narrow crest, so it is widest where it is loaded. The outer face is flush with the plate edge, with no plate to stand
 * a ridge on, and the inner face, a corner post's chamfer with it, is left clear, so
 * the box holds as much.
 */
import { postPlacements, type LayoutSpec, type Placement, type Rect, type Vec2 } from './layout.js';

export interface RidgeSpec {
  /** Fit clearance between a ridge and its post. */
  readonly clearance: number;
  /** Thickness at its foot, out from the post: the crest, and the 45° slope beyond it. */
  readonly width: number;
  /** How far in from the plate edge a ridge starts, along the wall it stands at. */
  readonly start: {
    readonly front: number;
    readonly back: number;
    readonly left: number;
    readonly right: number;
  };
  /** How far in from the plate edge a corner post's side faces reach: to its inner chamfer. */
  readonly cornerReach: number;
  /** The same for an intermediate post. */
  readonly edgeReach: number;
  /** Only the posts built to the corner profile have ridges. */
  readonly cornersOnly: boolean;
}

const TOL = 1e-6;

export interface Ridge {
  /** Its foot in plan, slope included, in plate coordinates. */
  readonly rect: Rect;
  /** The way its slope falls, away from its post: a unit step along X or Y. */
  readonly falls: Vec2;
}

function placedRidges(layout: LayoutSpec, spec: RidgeSpec): (Ridge & { /** The post it stands against. */ readonly post: Placement })[] {
  const { width: w, depth: d, postSize: s } = layout;
  const placements = postPlacements(layout);
  /** From `start` to `reach` in from the edge a post at `at` is nearer, of the two `length` apart. */
  const inward = (at: number, length: number, [low, high]: readonly [number, number], reach: number) =>
    at < length / 2 ? ([low, reach] as const) : ([length - reach, length - high] as const);
  /** Out from a face at `at`, facing up or down its axis. */
  const outward = (at: number, dir: 1 | -1) => {
    const a = at + dir * spec.clearance;
    return dir > 0 ? ([a, a + spec.width] as const) : ([a - spec.width, a] as const);
  };
  const frontBack = [spec.start.front, spec.start.back] as const;
  const leftRight = [spec.start.left, spec.start.right] as const;

  return placements.flatMap((post): ReturnType<typeof placedRidges> => {
    // A crossing's four posts stand face to face, so none can turn.
    if (post.kind === 'cluster' || (spec.cornersOnly && post.kind !== 'corner')) return [];
    const reach = post.kind === 'corner' ? spec.cornerReach : spec.edgeReach;
    /** Along the front or back wall: against the face that looks up or down X. */
    const alongX = (dir: 1 | -1) => {
      const [x0, x1] = outward(post.x + (dir * s * post.spanX) / 2, dir);
      const [y0, y1] = inward(post.y, d, frontBack, reach);
      return { rect: [x0, y0, x1, y1] as const, falls: [dir, 0] as const, post };
    };
    /** Along the left or right wall. */
    const alongY = (dir: 1 | -1) => {
      const [y0, y1] = outward(post.y + (dir * s * post.spanY) / 2, dir);
      const [x0, x1] = inward(post.x, w, leftRight, reach);
      return { rect: [x0, y0, x1, y1] as const, falls: [0, dir] as const, post };
    };
    if (post.kind === 'corner') {
      return [alongX(post.x < w / 2 ? 1 : -1), alongY(post.y < d / 2 ? 1 : -1)];
    }
    // A split pair left unjoined stands face to face across the seam: a ridge at its far sides only.
    const paired = (dir: 1 | -1) =>
      placements.some(
        (o) =>
          Math.abs(o.x - post.x - (post.thinY ? dir * s : 0)) < TOL &&
          Math.abs(o.y - post.y - (post.thinX ? dir * s : 0)) < TOL,
      );
    return ([-1, 1] as const)
      .filter((dir) => !paired(dir))
      .map((dir) => (post.thinY ? alongX(dir) : alongY(dir)));
  });
}

/** Every ridge a plate face carries, in plate coordinates. */
export function postRidges(layout: LayoutSpec, spec: RidgeSpec): Ridge[] {
  return placedRidges(layout, spec).map(({ rect, falls }) => ({ rect, falls }));
}

/** Whether every ridge stands at least the clearance off every post but its own. */
export function ridgesClear(layout: LayoutSpec, spec: RidgeSpec): boolean {
  const s = layout.postSize;
  const c = spec.clearance - TOL;
  const placements = postPlacements(layout);
  return placedRidges(layout, spec).every(({ rect, post }) =>
    placements.every((o) => {
      if (o.x === post.x && o.y === post.y) return true;
      const edge = o.kind === 'edge';
      const hx = edge && o.thinX ? spec.edgeReach / 2 : (s * o.spanX) / 2;
      const hy = edge && o.thinY ? spec.edgeReach / 2 : (s * o.spanY) / 2;
      return rect[0] >= o.x + hx + c || rect[2] <= o.x - hx - c || rect[1] >= o.y + hy + c || rect[3] <= o.y - hy - c;
    }),
  );
}
