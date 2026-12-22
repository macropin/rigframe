/**
 * Whether two parts are one part to print: whether either can be turned in the hand into
 * the other. A mirror image can't be, though its volume, area and size are the same.
 *
 * Every part is built square to the axes, so only the quarter turns are tried.
 */
import { getBounds, getFaces, measureArea, measureSurfaceProps, measureVolume, unwrap, type ValidSolid } from 'brepjs';

type Vec3 = readonly [number, number, number];

/** What a part is matched by, wherever it is placed. */
export interface PartMeasure {
  readonly volume: number;
  readonly area: number;
  /** Its size along each axis. */
  readonly size: Vec3;
  /** Each face's area, and its centre from the middle of the part. Measured when first asked for. */
  readonly faces: () => readonly { readonly area: number; readonly at: Vec3 }[];
}

/** How far apart two lengths may be, and two areas or volumes for their size, and still be the same. */
const LENGTH = 1e-3;
const RELATIVE = 1e-6;

const sameLength = (a: number, b: number) => Math.abs(a - b) <= LENGTH;
const sameMeasure = (a: number, b: number) => Math.abs(a - b) <= RELATIVE * Math.max(1, a, b);
const samePoint = (a: Vec3, b: Vec3) => a.every((v, i) => sameLength(v, b[i]!));

export function measurePart(shape: ValidSolid): PartMeasure {
  const b = getBounds(shape);
  const middle: Vec3 = [(b.xMin + b.xMax) / 2, (b.yMin + b.yMax) / 2, (b.zMin + b.zMax) / 2];
  let faces: ReturnType<PartMeasure['faces']> | undefined;
  return {
    volume: unwrap(measureVolume(shape)),
    area: unwrap(measureArea(shape)),
    size: [b.xMax - b.xMin, b.yMax - b.yMin, b.zMax - b.zMin],
    faces: () =>
      (faces ??= getFaces(shape).map((face) => {
        const { area, centerOfMass: c } = unwrap(measureSurfaceProps(face));
        return { area, at: [c[0] - middle[0], c[1] - middle[1], c[2] - middle[2]] };
      })),
  };
}

/** A turn: the axis each of x, y and z is read from, and its sign. */
interface Turn {
  readonly from: Vec3;
  readonly sign: Vec3;
}

/** The 24 quarter turns: every way to swap and reverse the axes that isn't a mirror. */
const TURNS: readonly Turn[] = (
  [
    [[0, 1, 2], 1],
    [[1, 2, 0], 1],
    [[2, 0, 1], 1],
    [[0, 2, 1], -1],
    [[2, 1, 0], -1],
    [[1, 0, 2], -1],
  ] as const
).flatMap(([from, parity]) =>
  [1, -1].flatMap((x) => [1, -1].map((y): Turn => ({ from, sign: [x, y, parity * x * y] }))),
);

const swap = (v: Vec3, { from }: Turn): Vec3 => [v[from[0]]!, v[from[1]]!, v[from[2]]!];
const turned = (v: Vec3, turn: Turn): Vec3 => {
  const [x, y, z] = swap(v, turn);
  return [x * turn.sign[0], y * turn.sign[1], z * turn.sign[2]];
};

/** Whether one part, turned, is the other. */
export function congruent(a: PartMeasure, b: PartMeasure): boolean {
  if (!sameMeasure(a.volume, b.volume) || !sameMeasure(a.area, b.area)) return false;
  const turns = TURNS.filter((turn) => samePoint(swap(a.size, turn), b.size));
  if (turns.length === 0 || a.faces().length !== b.faces().length) return false;
  // Some turn lays every face of one on a face of the other.
  return turns.some((turn) => {
    const left = [...b.faces()];
    return a.faces().every((face) => {
      const at = turned(face.at, turn);
      const i = left.findIndex((other) => sameMeasure(face.area, other.area) && samePoint(at, other.at));
      if (i < 0) return false;
      left.splice(i, 1);
      return true;
    });
  });
}
