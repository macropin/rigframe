/**
 * Smoke, golden and parity layers, for every render case (./cases.ts):
 *
 * - smoke: the case builds, every body is a valid solid, and a part is one body;
 * - golden: its volume, area and bounds match the committed baseline in golden/,
 *   tightly — the geometry is exact, so any change is a change;
 * - parity: its volume and bounds match the OpenSCAD model's own golden baseline
 *   (parity/openscad-goldens.json) within that model's faceting error.
 *
 * `UPDATE_GOLDENS=1` rewrites the baselines instead of comparing: regenerate them
 * only for an intended geometry change, and review the diff.
 */
import './kernel.js';

import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { test } from 'node:test';

import { buildCase, renderCases } from './cases.js';
import { allValid, boundsDelta, metrics, relative, type Metrics } from './metrics.js';

const GOLDEN = new URL('./golden/', import.meta.url);
const UPDATE = process.env.UPDATE_GOLDENS === '1';
/** Exact geometry: a baseline holds to rounding. */
const VOL_TOL = Number(process.env.VOL_TOL ?? 1e-6);
const BBOX_TOL = Number(process.env.BBOX_TOL ?? 1e-3);
/** The OpenSCAD model facets every arc at $fn = 64, which costs it up to ~0.1% of a post. */
const PARITY_VOL_TOL = 2e-3;
const PARITY_BBOX_TOL = 0.05;

const parity = JSON.parse(readFileSync(new URL('./parity/openscad-goldens.json', import.meta.url), 'utf8')) as Record<
  string,
  { volume: number; min: number[]; max: number[] }
>;

if (UPDATE) mkdirSync(GOLDEN, { recursive: true });

for (const rc of renderCases) {
  test(rc.name, () => {
    const shape = buildCase(rc);
    const m = metrics(shape);

    // smoke
    assert.ok(allValid(shape), 'every body is a valid solid');
    assert.ok(m.volume > 0, 'positive volume');
    if (rc.part !== 'assembled' && rc.part !== 'exploded') assert.equal(m.solids, 1, 'a part is one solid');

    // golden
    const file = new URL(`${rc.name}.json`, GOLDEN);
    if (UPDATE) {
      writeFileSync(file, `${JSON.stringify(m, null, 2)}\n`);
    } else {
      assert.ok(existsSync(file), `no golden baseline for ${rc.name}: run with UPDATE_GOLDENS=1`);
      const g = JSON.parse(readFileSync(file, 'utf8')) as Metrics;
      assert.equal(m.solids, g.solids, 'solid count');
      assert.ok(relative(m.volume, g.volume) <= VOL_TOL, `volume ${m.volume} vs golden ${g.volume}`);
      assert.ok(relative(m.area, g.area) <= VOL_TOL, `area ${m.area} vs golden ${g.area}`);
      assert.ok(boundsDelta(m.bounds, g.bounds) <= BBOX_TOL, `bounds ${JSON.stringify(m.bounds)} vs golden`);
    }

    // parity with the OpenSCAD model
    const scad = parity[rc.name];
    if (scad) {
      assert.ok(
        relative(m.volume, scad.volume) <= PARITY_VOL_TOL,
        `volume ${m.volume} vs OpenSCAD ${scad.volume} (${(relative(m.volume, scad.volume) * 100).toFixed(3)}%)`,
      );
      assert.ok(
        boundsDelta(m.bounds, scad) <= PARITY_BBOX_TOL,
        `bounds ${JSON.stringify(m.bounds)} vs OpenSCAD ${JSON.stringify(scad)}`,
      );
    }
  });
}
