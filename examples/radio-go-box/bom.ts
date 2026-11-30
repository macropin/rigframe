/**
 * Prints the go box's bill of materials: every printed part and fastener, counted
 * from the layout and the patterns the mounts are cut to, each screw's length worked
 * out from the geometry. See `bom()` in ./go-box.ts.
 *
 *   make -C examples bom
 */
import { goBox } from './go-box.js';

const rows = goBox.bom();
const width = Math.max(...rows.map((row) => row.part.length));
for (const row of rows) console.log(`${String(row.qty).padStart(3)}  ${row.part.padEnd(width)}  ${row.note}`);
