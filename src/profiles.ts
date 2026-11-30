/**
 * Plan-view profiles of the posts, as outlines.
 *
 * Every profile is built in its post's footprint frame: the square [0, s] x [0, s]
 * of side `postSize`, with the bolt column at its centre [s/2, s/2]. A corner
 * post's outer corner is at the local origin; the frame turns each one to face
 * its own box corner (see `placeProfile`).
 *
 * The same outlines are extruded into the posts and, grown by a clearance, cut as
 * the rebate pockets the posts seat in, so a pocket can't disagree with its post.
 */
import { Outline, type Point } from './outline.js';

/**
 * A rounded corner post: a square of side `s` with the outer corner (at the local
 * origin) rounded to radius `r` and the diagonally opposite inner corner chamfered
 * by `c`. The arc is centred at [r, r]: posts sit flush with the plate edge, so with
 * `r` the plate corner radius the arc is concentric with — and coincident with —
 * the plate's own rounded corner. The faces either side of the chamfer stay
 * parallel to the box walls.
 */
export function cornerPostProfile(s: number, c: number, r: number): Outline {
  const outline = new Outline([r, 0]).lineTo([s, 0]);
  if (c > 0) outline.lineTo([s, s - c]).lineTo([s - c, s]);
  else outline.lineTo([s, s]);
  return outline.lineTo([0, s]).lineTo([0, r]).arcTo([r, r], [r, 0], 'ccw').close();
}

/**
 * A thin corner post: two legs `t` thick butted into an L, inset from the box's
 * outer corner so each leg lies in the plane of a thin blade on that edge. A blade
 * of thickness `t` centred on its footprint has its outer face (s - t)/2 in from
 * the edge, so the L's outer corner is at [off, off] with off = (s - t)/2 and the
 * legs run out to the footprint edge s. The bolt column stays at the footprint
 * centre, where the two blades' centre lines cross. Every corner, the re-entrant
 * one included, is chamfered by `ch`.
 */
export function thinCornerProfile(s: number, t: number, ch: number): Outline {
  const off = (s - t) / 2;
  const points: Point[] = [
    [off + ch, off],
    [s - ch, off],
    [s, off + ch],
    [s, off + t - ch],
    [s - ch, off + t],
    [off + t + ch, off + t],
    [off + t, off + t + ch],
    [off + t, s - ch],
    [off + t - ch, s],
    [off + ch, s],
    [off, s - ch],
    [off, off + ch],
  ];
  return Outline.polygon(points);
}

/** A rectangle `sx` by `sy` centred on the footprint centre [s/2, s/2]. */
export function centredRect(s: number, sx: number, sy: number): Outline {
  const h = s / 2;
  return Outline.rect(h - sx / 2, h - sy / 2, h + sx / 2, h + sy / 2);
}

/**
 * Lays a footprint-frame profile out where the frame places its post: turned by
 * `angle` degrees about the footprint centre [s/2, s/2], then moved so that centre
 * lands on [x, y]. Turning about the centre keeps a centred bolt column put and
 * swings an outset one onto the diagonal of the corner it faces.
 */
export function placeProfile(profile: Outline, s: number, x: number, y: number, angle = 0): Outline {
  const h = s / 2;
  return profile.rotate(angle, [h, h]).translate(x - h, y - h);
}

/**
 * How far a corner-profile post at [x, y] is turned so its rounded corner points
 * at its own corner of a `width` x `depth` box: 0 at the origin corner, counting
 * counterclockwise round the box.
 */
export function cornerAngle(x: number, y: number, width: number, depth: number): number {
  return x > width / 2 ? (y > depth / 2 ? 180 : 90) : y > depth / 2 ? 270 : 0;
}
