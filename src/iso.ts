/**
 * ISO fastener dimensions, looked up by nominal diameter.
 *
 * Rigframe sizes every fastener feature from the bolt's nominal diameter: the
 * tapping drill (nominal less the ISO 261 coarse pitch), the ISO 4762 socket cap
 * head and the ISO 7089 washer under it the counterbore is cut for, and the ISO 4032
 * hex nut the nut pocket and the joiner hex cut are cut for.
 *
 * Units: millimetres.
 */
import { DesignError } from './params.js';

/** A metric screw size: its coarse pitch and ISO 4762 socket cap head. */
export interface ScrewSpec {
  /** ISO 261 coarse thread pitch. */
  readonly pitch: number;
  /** ISO 4762 socket cap head diameter, dk. */
  readonly headDiameter: number;
  /** ISO 4762 socket cap head height, k. */
  readonly headHeight: number;
}

/** An ISO 4032 hex nut. */
export interface NutSpec {
  /** Width across the flats, s. */
  readonly acrossFlats: number;
  /** Thickness, m. */
  readonly thickness: number;
}

/** An ISO 7089 plain washer. */
export interface WasherSpec {
  /** Outside diameter, d2. */
  readonly diameter: number;
  /** Thickness, h. */
  readonly thickness: number;
}

/** [nominal, pitch, dk, k, s, m, d2, h] for each tabulated size. */
const METRIC: readonly (readonly [number, number, number, number, number, number, number, number])[] = [
  [1.6, 0.35, 3.0, 1.6, 3.2, 1.3, 4, 0.3],
  [2, 0.4, 3.8, 2.0, 4.0, 1.6, 5, 0.3],
  [2.5, 0.45, 4.5, 2.5, 5.0, 2.0, 6, 0.5],
  [3, 0.5, 5.5, 3.0, 5.5, 2.4, 7, 0.5],
  [4, 0.7, 7.0, 4.0, 7.0, 3.2, 9, 0.8],
  [5, 0.8, 8.5, 5.0, 8.0, 4.7, 10, 1.0],
  [6, 1.0, 10.0, 6.0, 10.0, 5.2, 12, 1.6],
  [8, 1.25, 13.0, 8.0, 13.0, 6.8, 16, 1.6],
  [10, 1.5, 16.0, 10.0, 16.0, 8.4, 20, 2.0],
  [12, 1.75, 18.0, 12.0, 18.0, 10.8, 24, 2.5],
  [14, 2.0, 21.0, 14.0, 21.0, 12.8, 28, 2.5],
  [16, 2.0, 24.0, 16.0, 24.0, 14.8, 30, 3.0],
  [20, 2.5, 30.0, 20.0, 30.0, 18.0, 37, 3.0],
  [24, 3.0, 36.0, 24.0, 36.0, 21.5, 44, 4.0],
];

/** The nominal diameters the tables carry. */
export const isoSizes: readonly number[] = METRIC.map((row) => row[0]);

function row(diameter: number) {
  const found = METRIC.find((r) => Math.abs(r[0] - diameter) < 1e-9);
  if (!found) {
    throw new DesignError(
      `boltDiameter ${diameter} is not in the ISO tables (M${isoSizes.join(', M')}): ` +
        'set postHoleDiameter, counterboreDiameter, counterboreDepth, nutAcrossFlats, ' +
        'nutPocketDepth and joinerAcrossFlats to build it, and washerDiameter and washerThickness with boltWasher',
    );
  }
  return found;
}

/** The ISO 4762 socket cap screw of nominal `diameter`. */
export function isoScrew(diameter: number): ScrewSpec {
  const [, pitch, headDiameter, headHeight] = row(diameter);
  return { pitch, headDiameter, headHeight };
}

/** The ISO 4032 hex nut of nominal `diameter`. */
export function isoNut(diameter: number): NutSpec {
  const [, , , , acrossFlats, thickness] = row(diameter);
  return { acrossFlats, thickness };
}

/** The ISO 7089 plain washer for a bolt of nominal `diameter`. */
export function isoWasher(diameter: number): WasherSpec {
  const [, , , , , , outside, thickness] = row(diameter);
  return { diameter: outside, thickness };
}
