/**
 * The hardware in a frame's columns, as solids: for the previews, the README's pictures
 * and the fit tests. Threads are drawn plain, at the nominal diameter.
 */
import { rotate, translate, type ValidSolid } from 'brepjs';

import { cutTools, fuseSolids, heatSetInsert, hexagonOutline, isoNut, isoScrew, prism, roundHole, type Rigframe } from '../src/index.js';

/** A piece of hardware in its place in a column. */
export interface Fitting {
  readonly name: 'bolt' | 'rod' | 'nut' | 'washer' | 'insert' | 'barrel' | 'joiner';
  readonly shape: ValidSolid;
}

const round = (d: number, z0: number, h: number) => roundHole(d, z0, h) as ValidSolid;
const upturned = (shape: ValidSolid) => rotate(shape, 180, { axis: [1, 0, 0] });
const raised = (shape: ValidSolid, z: number) => translate(shape, [0, 0, z]);

/** An ISO 4762 screw standing on its tip, the underside of its head at z = 0; its socket is the ISO key's, near enough. */
export function screw(d: number, length: number): ValidSolid {
  const { headDiameter, headHeight } = isoScrew(d);
  const socket = prism(hexagonOutline(0.8 * d).drawing(), headHeight / 2, headHeight);
  const head = cutTools(round(headDiameter, 0, headHeight), [socket]);
  return fuseSolids([head, round(d, -length, length + 0.1)]);
}

/** A hex nut or joiner for thread `d`, standing on z = 0. */
export function hexNut(d: number, acrossFlats: number, height: number): ValidSolid {
  return cutTools(prism(hexagonOutline(acrossFlats).drawing(), 0, height), [round(d, -1, height + 2)]);
}

/** A ring from z = `z0` to `z0 + h`. */
const ring = (outside: number, inside: number, z0: number, h: number) => cutTools(round(outside, z0, h), [round(inside, z0 - 1, h + 2)]);

/** A Chicago bolt's barrel, open end down, the underside of its head at z = 0, threaded up to it. */
export function barrel({ params: p }: Rigframe): ValidSolid {
  const [d, h] = [p.boltDiameter, p.barrelHeadHeight];
  const socket = prism(hexagonOutline(0.8 * d).drawing(), h / 2, h);
  const body = fuseSolids([round(p.barrelHeadDiameter, 0, h), round(p.barrelDiameter, -p.barrelLength, p.barrelLength + 0.1)]);
  return cutTools(body, [socket, round(d, -p.barrelLength - 1, p.barrelLength + 1)]);
}

/** Everything in one column of a frame, assembled, its axis on x = y = 0: the corner posts', where the rebates differ. */
export function columnHardware(frame: Rigframe): Fitting[] {
  const { params: p, dims: d, flags: f } = frame;
  const [M, H] = [p.boltDiameter, p.boxHeight];
  const washer = p.boltWasher ? p.washerThickness : 0;
  // The underside of a bolt's head, in from the plate's outer face.
  const under = (p.boltCounterbore ? d.headSeatDepth : 0) - washer;
  const found: Fitting[] = [];
  /** Adds a fitting built for the top of the column, head up at `depth` in from the outer face, or the same at the bottom. */
  const add = (name: Fitting['name'], shape: ValidSolid, end: 'top' | 'bottom', depth: number) =>
    found.push({ name, shape: end === 'top' ? raised(shape, H - depth) : raised(upturned(shape), depth) });
  const bolt = (end: 'top' | 'bottom', length: number) => {
    add('bolt', screw(M, length), end, under);
    if (washer > 0) add('washer', ring(p.washerDiameter, d.boltHoleD, -washer, washer), end, under);
  };

  if (f.tied) {
    const [near, far] = p.throughBoltInverted ? (['top', 'bottom'] as const) : (['bottom', 'top'] as const);
    if (f.throughMode) {
      const { thickness } = isoNut(M);
      const seat = p.nutPocket ? d.nutSeatDepth : 0;
      bolt(near, H - under - Math.max(0, seat - thickness));
      add('nut', hexNut(M, p.nutAcrossFlats, thickness), far, seat);
    } else {
      // Every thread one and a half diameters into its barrel.
      const tip = d.barrelSeatDepth + p.barrelLength - 1.5 * M;
      add('barrel', barrel(frame), far, d.barrelSeatDepth);
      if (f.barrelAtBothEnds) {
        add('barrel', barrel(frame), near, d.barrelSeatDepth);
        found.push({ name: 'rod', shape: round(M, tip, H - 2 * tip) });
      } else bolt(near, H - under - tip);
    }
    return found;
  }

  for (const end of ['bottom', 'top'] as const) {
    // The post's end, in from the plate's outer face.
    const seat = p.plateThickness - (end === 'bottom' ? frame.postBaseExtension(true) : frame.postTipExtension(true));
    // Into a joiner two diameters, or short of the bore's floor.
    bolt(end, seat - under + (f.joinerMode ? 2 * M : p.boltEngagement - 1));
    if (f.insertMode) add('insert', ring(heatSetInsert(M).diameter, M, -p.insertLength, p.insertLength), end, seat);
  }
  if (f.joinerMode) {
    const z0 = frame.tierZ(0) - frame.postBaseExtension(true);
    const h = frame.postPartHeight(true);
    found.push({ name: 'joiner', shape: raised(hexNut(M, p.joinerAcrossFlats, h - 2), z0 + 1) });
  }
  return found;
}
