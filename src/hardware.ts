/**
 * Fasteners no standard sizes, looked up by nominal diameter: heat-set inserts, and
 * the barrels of Chicago bolts. The figures are one maker's, close to most; a part of
 * another make is measured and its dimensions given.
 *
 * Units: millimetres.
 */
import { DesignError } from './params.js';

/** A brass heat-set insert, and the hole it is pressed into. */
export interface InsertSpec {
  /** The hole to print, straight-sided. */
  readonly holeDiameter: number;
  readonly length: number;
  /** Outside diameter, over the knurls. */
  readonly diameter: number;
  /** The least wall to leave round the hole. */
  readonly wall: number;
}

/** The female half of a Chicago bolt: a flat-seated head on a barrel threaded inside. */
export interface BarrelSpec {
  /** Outside diameter of the barrel. */
  readonly diameter: number;
  readonly headDiameter: number;
  readonly headHeight: number;
}

/** [nominal, hole, length, outside diameter, wall]: CNC Kitchen's inserts, the standard length of each. */
const INSERTS: readonly (readonly [number, number, number, number, number])[] = [
  [2, 3.2, 3.0, 3.6, 1.3],
  [2.5, 4.0, 4.0, 4.6, 1.6],
  [3, 4.0, 5.7, 4.6, 1.6],
  [4, 5.7, 8.1, 6.3, 2.1],
  [5, 6.5, 9.5, 7.1, 2.6],
  [6, 8.1, 12.7, 8.7, 3.3],
  [8, 9.7, 12.7, 10.2, 4.5],
  [10, 12.0, 12.7, 12.6, 6.0],
];

/** [nominal, barrel, head diameter, head height]: Accu's slotted pan head barrel nuts. */
const BARRELS: readonly (readonly [number, number, number, number])[] = [
  [4, 5.0, 10.0, 3.0],
  [5, 6.5, 12.0, 4.0],
  [6, 7.5, 14.0, 4.2],
  [8, 10.0, 17.5, 4.4],
];

/** Room below an insert, in its hole, for the plastic it displaces. */
export const insertRoom = 1;

/** The nominal diameters each table carries. */
export const insertSizes: readonly number[] = INSERTS.map((row) => row[0]);
export const barrelSizes: readonly number[] = BARRELS.map((row) => row[0]);

function rowOf<T extends readonly [number, ...number[]]>(table: readonly T[], diameter: number, what: string, set: string): T {
  const found = table.find((r) => Math.abs(r[0] - diameter) < 1e-9);
  if (!found) {
    const sizes = table.map((r) => `M${r[0]}`).join(', ');
    throw new DesignError(`boltDiameter ${diameter} is not in the table of ${what} (${sizes}): set ${set} to build it`);
  }
  return found;
}

/** The heat-set insert of thread `diameter`. */
export function heatSetInsert(diameter: number): InsertSpec {
  const [, holeDiameter, length, outside, wall] = rowOf(INSERTS, diameter, 'heat-set inserts', 'insertHoleDiameter and insertLength');
  return { holeDiameter, length, diameter: outside, wall };
}

/** The barrel of the Chicago bolt of thread `diameter`. */
export function chicagoBarrel(diameter: number): BarrelSpec {
  const set = 'barrelDiameter, barrelHeadDiameter and barrelHeadHeight';
  const [, barrel, headDiameter, headHeight] = rowOf(BARRELS, diameter, 'Chicago bolts', set);
  return { diameter: barrel, headDiameter, headHeight };
}
