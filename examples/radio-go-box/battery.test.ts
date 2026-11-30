/**
 * The battery's fit cases, the OpenSCAD model's tests/battery.scad: the cell as it
 * sits in its tray, against everything that closes round it — the deck's lip, the
 * heads coming down through the deck, the rings under it, the strap over it and the
 * mounts beside it.
 */
import '../../tests/kernel.js';

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { compound, cylinder, translate, type Shape3D } from 'brepjs';
import { boxBetween } from 'brepjs-rigframe';

import { outside, shared } from '../../tests/metrics.js';
import { goBox } from './go-box.js';

const EMPTY = 1e-6;
const empty = (v: number, what: string) => assert.ok(v < EMPTY, `${what}: ${v} mm³, expected none`);
const all = (shapes: readonly Shape3D[]) => compound([...shapes]);

const g = goBox.params;
const p = goBox.frame.params;
const t = p.plateThickness;
const H = p.boxHeight;
const [bx, by] = goBox.batteryAt;
const outerW = goBox.batteryOuterWidth;
const outerD = goBox.batteryOuterDepth;
const wall = g.batteryLipWall;
/** The M3's nominal shank. */
const M3_SHANK = 3;

const cell = () => goBox.theCell();
/** The deck's lip, where the assembled deck puts it. */
const deckLip = () => translate(all(goBox.batteryTopLip()), [0, 0, H - t]);
const tray = () => goBox.batteryTray();
/** A 1 mm cube, its minimum corner at [x - 0.5, y - 0.5, z]. */
const probe = (x: number, y: number, z: number) => boxBetween(x - 0.5, y - 0.5, z, x + 0.5, y + 0.5, z + 1);
/** The middle of a corner section's leg along the rear wall: the wall's own middle is a break. */
const legX = bx + outerW / 2 - g.batteryLipWrap / 2;
const rearWallY = by + outerD / 2 - wall / 2;
/** A probe in the middle of each of the four sides, in the wall's thickness. */
const breakProbes = (z: number) =>
  all([
    probe(bx, by - outerD / 2 + wall / 2, z),
    probe(bx, by + outerD / 2 - wall / 2, z),
    probe(bx - outerW / 2 + wall / 2, by, z),
    probe(bx + outerW / 2 - wall / 2, by, z),
  ]);
const top = goBox.batteryFloor + g.batteryHeight;

describe('the battery under the deck', () => {
  test('the deck lip drops alongside the cell, not onto it', () => {
    empty(shared(cell(), deckLip()), 'cell ∩ lip');
  });
  test('no radio face window reaches the cell', () => {
    const columns = [goBox.heads.rt95, goBox.heads.g90].map(({ at: [x, y], win }) =>
      boxBetween(x - win[0] / 2, y - win[1] / 2, 0, x + win[0] / 2, y + win[1] / 2, H - t),
    );
    empty(shared(cell(), all(columns)), 'cell ∩ head columns');
  });
  test("the deck lip reaches past the cell's top face", () => {
    empty(outside(probe(legX, rearWallY, top - 1), deckLip()), 'probe outside the lip');
  });
  test('the deck lip stays out of both head retainer footprints', () => {
    empty(shared(deckLip(), all([goBox.placeRt95Retainer(), goBox.placeG90Retainer()])), 'lip ∩ rings');
  });
  // The RT95's ring reaches below the cell's top face even pocketed into the deck, so plan
  // clearance alone keeps it off the cell.
  test('neither retainer ring reaches the cell', () => {
    empty(shared(cell(), all([goBox.placeRt95Retainer(), goBox.placeG90Retainer()])), 'cell ∩ rings');
  });
  test('the deck lip is broken in the middle of all four sides', () => {
    empty(shared(breakProbes(H - t - goBox.batteryTopLipH / 2), deckLip()), 'side probes ∩ lip');
  });
});

describe('the battery in its tray', () => {
  test('the cell drops into the rebated tray', () => {
    empty(shared(cell(), tray()), 'cell ∩ tray');
  });
  test('the rebated floor carries the cell', () => {
    const floorY = by + outerD / 2 - (wall + g.batteryTrayBrim) / 2;
    empty(outside(probe(bx, floorY, goBox.batteryFloor - 1), tray()), 'probe outside the floor');
  });
  test("the tray's corner section stands beside the cell", () => {
    empty(outside(probe(legX, rearWallY, goBox.batteryTrayH - 1), tray()), 'probe outside the tray');
  });
  test('the tray wall is broken in the middle of all four sides', () => {
    empty(shared(breakProbes(goBox.batteryTrayH - 1), tray()), 'side probes ∩ tray');
  });
});

describe('the strap and the mounts round the battery', () => {
  const strap = () => goBox.placeStrap();
  test('the strap wraps the cell without reaching into it', () => {
    empty(shared(cell(), strap()), 'cell ∩ strap');
  });
  test("the strap's spine lands on the cell's top face", () => {
    empty(outside(probe(bx, by, top), strap()), 'probe outside the strap');
  });
  test("the strap's legs pass through the tray's and the lip's breaks", () => {
    empty(shared(strap(), all([tray(), deckLip()])), 'strap ∩ tray and lip');
  });
  test('every strap bore admits its rib tie-down', () => {
    const bolts = [bx - g.batteryRibW / 2, bx + g.batteryRibW / 2].flatMap((x) =>
      goBox.batteryRibBoltRows.map((y) => cylinder(M3_SHANK / 2, t + g.strapT, { at: [x, y, 0] })),
    );
    empty(shared(all(bolts), strap()), 'bolts ∩ strap');
  });
  // The tray wall is flush with the plate, so a cradle mount stands on it: the width each is cut
  // to is all that keeps it off the cell.
  test('neither cradle mount reaches the cell', () => {
    empty(shared(cell(), all([goBox.placeG90Mount(), goBox.placeRt95Mount()])), 'cell ∩ mounts');
  });
});
