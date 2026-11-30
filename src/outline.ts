/**
 * Closed 2D outlines of lines and circular arcs: the post profiles, and the
 * rebate pockets cut to them.
 *
 * An outline knows its exact area (Green's theorem), its bounds, how to move
 * rigidly, and how to grow by a mitred offset — OpenSCAD's `offset(delta = …)`:
 * every line moves out by the offset, every arc changes radius about its own
 * centre, and the joins are re-intersected, so corners stay sharp and an arc that
 * met its neighbours tangentially still does. The same outline gives the brepjs
 * drawing the geometry is extruded from, so a profile and its pocket can't
 * disagree.
 *
 * Arcs are given by centre, end point and the way they turn, as in gorillacart's
 * outline.ts. Angles in degrees at the API, radians inside.
 */
import { draw, type Drawing } from 'brepjs';

/** A 2D point, [x, y]. */
export type Point = readonly [number, number];

export type Segment =
  | { readonly kind: 'line'; readonly from: Point; readonly to: Point }
  | {
      readonly kind: 'arc';
      readonly from: Point;
      readonly to: Point;
      readonly centre: Point;
      readonly r: number;
      /** Start angle in radians, from +X toward +Y. */
      readonly a0: number;
      /** Signed sweep in radians: positive counterclockwise. */
      readonly sweep: number;
    };

/** Axis-aligned bounds of a 2D shape. */
export interface Bounds2D {
  readonly xMin: number;
  readonly xMax: number;
  readonly yMin: number;
  readonly yMax: number;
}

const EPS = 1e-9;

const sub = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]];
const add = (a: Point, b: Point): Point => [a[0] + b[0], a[1] + b[1]];
const scale = (a: Point, k: number): Point => [a[0] * k, a[1] * k];
const dist = (a: Point, b: Point): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
const polar = (c: Point, r: number, a: number): Point => [c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)];

/** A closed outline of lines and arcs, drawn point to point. */
export class Outline {
  readonly start: Point;
  private readonly segs: Segment[] = [];
  private pointer: Point;

  constructor(start: Point) {
    this.start = start;
    this.pointer = start;
  }

  /** A polygon through `points`, closed back to the first. */
  static polygon(points: readonly Point[]): Outline {
    const [first, ...rest] = points;
    if (!first) throw new Error('a polygon needs points');
    const outline = new Outline(first);
    for (const p of rest) outline.lineTo(p);
    return outline.close();
  }

  /** An axis-aligned rectangle from [x0, y0] to [x1, y1]. */
  static rect(x0: number, y0: number, x1: number, y1: number): Outline {
    return Outline.polygon([
      [x0, y0],
      [x1, y0],
      [x1, y1],
      [x0, y1],
    ]);
  }

  /** An outline of ready-made segments, each starting where the last ended. */
  static of(segments: readonly Segment[]): Outline {
    const [first] = segments;
    if (!first) throw new Error('an outline needs segments');
    const outline = new Outline(first.from);
    outline.segs.push(...segments);
    outline.pointer = segments[segments.length - 1]!.to;
    return outline;
  }

  get segments(): readonly Segment[] {
    return this.segs;
  }

  /** A line from the pointer to `to`. A move of no length is dropped. */
  lineTo(to: Point): this {
    if (dist(this.pointer, to) < EPS) return this;
    this.segs.push({ kind: 'line', from: this.pointer, to });
    this.pointer = to;
    return this;
  }

  /** An arc round `centre` from the pointer to `to`, which must be as far from the centre. */
  arcTo(centre: Point, to: Point, direction: 'ccw' | 'cw'): this {
    const r = dist(this.pointer, centre);
    if (Math.abs(dist(to, centre) - r) > 1e-6) {
      throw new Error(`arc ends ${dist(to, centre)} from its centre, not ${r}`);
    }
    const a0 = Math.atan2(this.pointer[1] - centre[1], this.pointer[0] - centre[0]);
    const a1 = Math.atan2(to[1] - centre[1], to[0] - centre[0]);
    const turn = (((a1 - a0) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI); // [0, 2π)
    const sweep = direction === 'ccw' ? turn : turn - 2 * Math.PI;
    if (Math.abs(sweep) < EPS || Math.abs(Math.abs(sweep) - 2 * Math.PI) < EPS) {
      throw new Error('arc of no length, or a full circle');
    }
    this.segs.push({ kind: 'arc', from: this.pointer, to, centre, r, a0, sweep });
    this.pointer = to;
    return this;
  }

  /** Back to the start, with a line if the last segment didn't end there. */
  close(): this {
    return this.lineTo(this.start);
  }

  /** Enclosed area by Green's theorem: positive when it runs counterclockwise. */
  signedArea(): number {
    let twice = 0;
    for (const s of this.segs) {
      if (s.kind === 'line') {
        twice += s.from[0] * s.to[1] - s.to[0] * s.from[1];
      } else {
        const { centre: c, r, a0, sweep } = s;
        const a1 = a0 + sweep;
        twice +=
          r * r * sweep + c[0] * r * (Math.sin(a1) - Math.sin(a0)) - c[1] * r * (Math.cos(a1) - Math.cos(a0));
      }
    }
    return twice / 2;
  }

  /** Enclosed area. */
  area(): number {
    return Math.abs(this.signedArea());
  }

  /** Length of the boundary. */
  perimeter(): number {
    return this.segs.reduce(
      (sum, s) => sum + (s.kind === 'line' ? dist(s.from, s.to) : Math.abs(s.sweep) * s.r),
      0,
    );
  }

  bounds(): Bounds2D {
    const xs: number[] = [];
    const ys: number[] = [];
    for (const s of this.segs) {
      xs.push(s.from[0], s.to[0]);
      ys.push(s.from[1], s.to[1]);
      if (s.kind === 'arc') {
        // Any axis extreme the arc passes through.
        for (let k = -4; k <= 4; k++) {
          const a = (k * Math.PI) / 2;
          const t = s.sweep > 0 ? a - s.a0 : s.a0 - a;
          if (t > 0 && t < Math.abs(s.sweep)) {
            const p = polar(s.centre, s.r, a);
            xs.push(p[0]);
            ys.push(p[1]);
          }
        }
      }
    }
    return { xMin: Math.min(...xs), xMax: Math.max(...xs), yMin: Math.min(...ys), yMax: Math.max(...ys) };
  }

  /** Rotated by `angle` degrees counterclockwise about `about`. */
  rotate(angle: number, about: Point = [0, 0]): Outline {
    const a = (angle * Math.PI) / 180;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const turn = (p: Point): Point => {
      const [dx, dy] = sub(p, about);
      return [about[0] + dx * ca - dy * sa, about[1] + dx * sa + dy * ca];
    };
    return Outline.of(
      this.segs.map((s): Segment =>
        s.kind === 'line'
          ? { kind: 'line', from: turn(s.from), to: turn(s.to) }
          : { ...s, from: turn(s.from), to: turn(s.to), centre: turn(s.centre), a0: s.a0 + a },
      ),
    );
  }

  /** Moved by [dx, dy]. */
  translate(dx: number, dy: number): Outline {
    const move = (p: Point): Point => [p[0] + dx, p[1] + dy];
    return Outline.of(
      this.segs.map((s): Segment =>
        s.kind === 'line'
          ? { kind: 'line', from: move(s.from), to: move(s.to) }
          : { ...s, from: move(s.from), to: move(s.to), centre: move(s.centre) },
      ),
    );
  }

  /**
   * Grown outward by `delta` (shrunk for a negative one), with sharp mitred joins:
   * OpenSCAD's `offset(delta = …)`. Lines move along their outward normal; arcs keep
   * their centre and change radius; each join is where the two moved neighbours
   * meet again, so a tangent join stays tangent.
   */
  offset(delta: number): Outline {
    if (delta === 0) return this;
    const orientation = Math.sign(this.signedArea()) || 1;
    const moved = this.segs.map((s): Segment => {
      if (s.kind === 'line') {
        const [ux, uy] = scale(sub(s.to, s.from), 1 / dist(s.to, s.from));
        const n = scale([uy, -ux], orientation * delta);
        return { kind: 'line', from: add(s.from, n), to: add(s.to, n) };
      }
      // A counterclockwise arc in a counterclockwise outline bulges outward, so it grows.
      const r = s.r + orientation * Math.sign(s.sweep) * delta;
      if (r <= EPS) throw new Error('offset shrinks an arc to nothing');
      return { ...s, r, from: polar(s.centre, r, s.a0), to: polar(s.centre, r, s.a0 + s.sweep) };
    });
    const n = moved.length;
    const joins: Point[] = moved.map((s, i) => join(s, moved[(i + 1) % n]!));
    return Outline.of(
      moved.map((s, i): Segment => {
        const from = joins[(i - 1 + n) % n]!;
        const to = joins[i]!;
        if (s.kind === 'line') return { kind: 'line', from, to };
        const a0 = Math.atan2(from[1] - s.centre[1], from[0] - s.centre[0]);
        const a1 = Math.atan2(to[1] - s.centre[1], to[0] - s.centre[0]);
        // Keep the direction of turn and the nearest equivalent sweep.
        let sweep = a1 - a0;
        while (sweep - s.sweep > Math.PI) sweep -= 2 * Math.PI;
        while (s.sweep - sweep > Math.PI) sweep += 2 * Math.PI;
        return { ...s, from, to, a0, sweep };
      }),
    );
  }

  /** As a brepjs drawing, each arc through its midpoint. */
  drawing(): Drawing {
    let pen = draw([...this.start]);
    for (const s of this.segs) {
      if (s.kind === 'line') {
        pen = pen.lineTo([...s.to]);
      } else {
        const mid = polar(s.centre, s.r, s.a0 + s.sweep / 2);
        pen = pen.threePointsArcTo([...s.to], [...mid]);
      }
    }
    return pen.close();
  }
}

/**
 * Where two consecutive offset segments meet: the intersection of the curves they
 * lie on nearest the end of the first. A tangent join, where the moved end points
 * already coincide, is that point.
 */
function join(a: Segment, b: Segment): Point {
  const end = a.to;
  if (dist(end, b.from) < 1e-9) return end;
  const near = scale(add(end, b.from), 0.5);
  let candidates: Point[] = [];
  if (a.kind === 'line' && b.kind === 'line') {
    const hit = lineLine(a.from, a.to, b.from, b.to);
    candidates = hit ? [hit] : [];
  } else if (a.kind === 'line' && b.kind === 'arc') {
    candidates = lineCircle(a.from, a.to, b.centre, b.r);
  } else if (a.kind === 'arc' && b.kind === 'line') {
    candidates = lineCircle(b.from, b.to, a.centre, a.r);
  } else if (a.kind === 'arc' && b.kind === 'arc') {
    candidates = circleCircle(a.centre, a.r, b.centre, b.r);
  }
  if (candidates.length === 0) return near;
  return candidates.reduce((best, p) => (dist(p, near) < dist(best, near) ? p : best));
}

/** The intersection of the infinite lines through p1-p2 and p3-p4, or none if parallel. */
function lineLine(p1: Point, p2: Point, p3: Point, p4: Point): Point | undefined {
  const d1 = sub(p2, p1);
  const d2 = sub(p4, p3);
  const cross = d1[0] * d2[1] - d1[1] * d2[0];
  if (Math.abs(cross) < 1e-12 * dist(p1, p2) * dist(p3, p4)) return undefined;
  const t = ((p3[0] - p1[0]) * d2[1] - (p3[1] - p1[1]) * d2[0]) / cross;
  return add(p1, scale(d1, t));
}

/** Where the infinite line through p1-p2 meets the circle (c, r). */
function lineCircle(p1: Point, p2: Point, c: Point, r: number): Point[] {
  const d = sub(p2, p1);
  const f = sub(p1, c);
  const A = d[0] * d[0] + d[1] * d[1];
  const B = 2 * (f[0] * d[0] + f[1] * d[1]);
  const C = f[0] * f[0] + f[1] * f[1] - r * r;
  const disc = B * B - 4 * A * C;
  if (disc < -1e-9 * A) return [];
  const root = Math.sqrt(Math.max(disc, 0));
  return [(-B - root) / (2 * A), (-B + root) / (2 * A)].map((t) => add(p1, scale(d, t)));
}

/** Where two circles meet. */
function circleCircle(c1: Point, r1: number, c2: Point, r2: number): Point[] {
  const d = dist(c1, c2);
  if (d < EPS || d > r1 + r2 + EPS || d < Math.abs(r1 - r2) - EPS) return [];
  const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(r1 * r1 - a * a, 0));
  const u = scale(sub(c2, c1), 1 / d);
  const m = add(c1, scale(u, a));
  return [add(m, scale([-u[1], u[0]], h)), add(m, scale([u[1], -u[0]], h))];
}
