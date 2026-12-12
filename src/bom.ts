/**
 * The bill of materials, and the printable parts behind it.
 *
 * Both are computed from the frame's own layout — the same placements, columns
 * and grooves the geometry is built from — so a count can never disagree with
 * what is modelled.
 *
 * `bom()` is arithmetic only. `printableParts()` builds every distinct part as it
 * prints: each plate and sub-plate, each post with whatever grooves the panels cut
 * into it, each panel laid flat. Congruent parts are listed once with their count.
 */
import { getBounds, measureArea, measureVolume, rotate, translate, unwrap, type ValidSolid } from 'brepjs';

import { pinExtent } from './dovetail.js';
import type { BayPanel, PlateRole, Rigframe } from './frame.js';
import type { Placement } from './layout.js';
import { cornerAngle } from './profiles.js';

/** ISO 4762 socket cap screw lengths, mm. */
const SCREW_LENGTHS = [
  5, 6, 8, 10, 12, 16, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160, 180, 200,
  220, 240, 260, 280, 300,
];

export interface BomRow {
  /** What it is: `plate`, `post`, `panel`, `bolt`, `rod`, `nut`, `joiner` or `pin`. */
  readonly part: string;
  readonly qty: number;
  readonly note: string;
}

const round1 = (v: number) => Math.round(v * 10) / 10;

/** The longest standard screw no longer than `max`, if there is one. */
function screwAtMost(max: number): number | undefined {
  return [...SCREW_LENGTHS].reverse().find((l) => l <= max + 1e-9);
}

/**
 * The bill of materials: printed parts by kind, then the hardware that fastens
 * them, with screw lengths worked out from the recess depths and part thicknesses
 * the geometry is cut from.
 */
export function bom(frame: Rigframe): BomRow[] {
  const { params: p, flags: f } = frame;
  const levels = p.levels;
  const regions = frame.regions.length;
  const nColumns = frame.fastenerCenters.length;
  const rows: BomRow[] = [];

  // --- printed parts -----------------------------------------------------
  const nPlates = (levels + 1) * regions;
  const split = regions > 1 ? `, ${regions} sub-plates each` : '';
  rows.push({
    part: 'plate',
    qty: nPlates,
    note: levels > 1 ? `bottom + ${levels - 1} middle + top${split}` : `top & bottom${split}`,
  });
  const nJoined = frame.placements.filter((pl) => pl.spanX > 1 || pl.spanY > 1).length;
  const corners = f.thinCorners ? 'thin L corners' : 'rounded corners';
  const intermediates = f.thinIntermediates ? ' + thin intermediates' : '';
  const joined = nJoined > 0 ? `, ${nJoined} joined across a seam` : '';
  rows.push({ part: 'post', qty: levels * frame.placements.length, note: `${corners}${intermediates}${joined}` });
  if (frame.wallRects.length > 0) {
    rows.push({ part: 'panel', qty: levels * frame.wallRects.length, note: 'one per selected edge per gap, per bay' });
  }

  // --- hardware ----------------------------------------------------------
  const M = `M${p.boltDiameter}`;
  const bridgeDepth = p.bridgeLayers * p.bridgeLayerHeight;
  // Where a head seats, from a plate's outer face: the counterbore floor, risen by
  // the bridging steps where the recess is bridged (the bottom plate's, here).
  const headSeat = (bridged: boolean) => (p.boltCounterbore ? p.counterboreDepth - (bridged ? bridgeDepth : 0) : 0);

  if (f.throughMode) {
    // One rod per column, head to nut through the whole stack.
    const headInTop = p.throughBoltInverted;
    const seat = headSeat(!headInTop);
    const span = p.boxHeight - seat;
    rows.push({
      part: 'rod',
      qty: nColumns,
      note: `${M} long bolt or threaded rod, 1 per column, at least ${round1(span)} mm under the head (head seat to the nut's outer face)`,
    });
    rows.push({ part: 'nut', qty: nColumns, note: `${M} hex nut, 1 per column` });
  } else {
    // Two bolts per column, one through each plate into the post (blind) or the joiner.
    // Group them by how much plate they pass, which a rebate and bridging change.
    const lengths = new Map<number, number>();
    for (const pl of frame.placements) {
      const cornerProfile = pl.kind !== 'edge';
      const columns = pl.spanX * pl.spanY;
      for (const end of ['bottom', 'top'] as const) {
        const plateLeft = p.plateThickness - headSeat(end === 'bottom');
        const spigot = end === 'bottom' ? frame.postBaseExtension(cornerProfile) : frame.postTipExtension(cornerProfile);
        const reach = plateLeft - spigot + (f.joinerMode ? 0 : p.boltEngagement);
        const key = round1(reach);
        lengths.set(key, (lengths.get(key) ?? 0) + columns * levels);
      }
    }
    if (f.joinerMode) {
      for (const [reach, qty] of [...lengths].sort((a, b) => a[0] - b[0])) {
        rows.push({
          part: 'bolt',
          qty,
          note: `${M} socket cap screw, 2 per column: ${reach} mm of plate under the head, plus the thread into the joiner`,
        });
      }
    } else {
      // A blind bolt may reach the bottom of its bore and no further: list the
      // longest standard screw each bore takes, grouped by that screw.
      const byScrew = new Map<string, { qty: number; reaches: number[] }>();
      for (const [reach, qty] of lengths) {
        const std = screwAtMost(reach);
        const key = std === undefined ? `≤${reach}` : String(std);
        const entry = byScrew.get(key) ?? { qty: 0, reaches: [] };
        entry.qty += qty;
        entry.reaches.push(reach);
        byScrew.set(key, entry);
      }
      for (const [key, { qty, reaches }] of [...byScrew].sort((a, b) => Math.min(...a[1].reaches) - Math.min(...b[1].reaches))) {
        const bore = Math.min(...reaches);
        rows.push({
          part: 'bolt',
          qty,
          note: key.startsWith('≤')
            ? `${M} socket cap screw, 2 per column: no standard length fits a ${bore} mm reach`
            : `${M} × ${key} socket cap screw, 2 per column (the bore takes up to ${bore} mm under the head)`,
        });
      }
    }
    if (f.joinerMode) {
      rows.push({
        part: 'joiner',
        qty: nColumns * levels,
        note: `${M} hex joiner / coupling nut, ${p.joinerAcrossFlats} mm across the flats, up to ${round1(frame.postPartHeight(true))} mm long, 1 per column`,
      });
    }
  }

  // The dovetail seams' pins: one along each seam segment that reaches a plate edge, in every plate.
  if (f.dovetailSeams && p.dovetailPinD > 0) {
    const lengths = new Map<number, number>();
    for (const seam of frame.seams) {
      for (const segment of seam.segments) {
        const extent = pinExtent(segment);
        if (!extent) continue;
        const key = round1(extent[1] - extent[0]);
        lengths.set(key, (lengths.get(key) ?? 0) + levels + 1);
      }
    }
    for (const [length, qty] of [...lengths].sort((a, b) => b[0] - a[0])) {
      rows.push({
        part: 'pin',
        qty,
        note: `${p.dovetailPinD} mm filament or rod, ${length} mm long, along the seams of each plate, pushed in from the plate edge`,
      });
    }
  }
  return rows;
}

/** One distinct printed part, as it prints, and how many to print. */
export interface PrintablePart {
  /** A file-safe name: `plate`, `top-plate-1`, `corner-post`, `post-b`, `panel`… */
  readonly name: string;
  readonly kind: 'plate' | 'post' | 'panel';
  readonly count: number;
  /** The part in its print orientation, standing on z = 0. */
  readonly shape: ValidSolid;
}

/** Volume, area and extents: equal for congruent parts. */
function signature(shape: ValidSolid): string {
  const b = getBounds(shape);
  const extents = [b.xMax - b.xMin, b.yMax - b.yMin, b.zMax - b.zMin].map((v) => v.toFixed(3)).sort();
  return [unwrap(measureVolume(shape)).toFixed(2), unwrap(measureArea(shape)).toFixed(2), ...extents].join('|');
}

/** Groups shapes by congruence, keeping the first of each and counting the rest. */
function group<T>(items: readonly T[], shapeOf: (item: T) => ValidSolid) {
  const groups: { first: T; shape: ValidSolid; count: number }[] = [];
  const index = new Map<string, number>();
  for (const item of items) {
    const shape = shapeOf(item);
    const key = signature(shape);
    const at = index.get(key);
    if (at === undefined) {
      index.set(key, groups.length);
      groups.push({ first: item, shape, count: 1 });
    } else {
      groups[at]!.count++;
    }
  }
  return groups;
}

/** Moved so its bounds start at the origin: x, y, z >= 0, standing on the bed. */
function onBed(shape: ValidSolid): ValidSolid {
  const b = getBounds(shape);
  return translate(shape, [-b.xMin, -b.yMin, -b.zMin]);
}

/** Letters to tell several distinct parts of a kind apart: a, b, c… */
const letter = (i: number) => String.fromCharCode(97 + i);

/**
 * Every distinct printable part of the frame, with its count, each built as it
 * prints: plates as modelled, z = 0 down; posts standing on an end; panels flat on
 * a broad face. Congruent parts — a blind-mode top plate and the bottom plate it
 * is a turned-over copy of, the four corner posts — are listed once.
 */
export function printableParts(frame: Rigframe): PrintablePart[] {
  const { params: p } = frame;
  const s = p.postSize;
  const parts: PrintablePart[] = [];

  // Plates: every role in the stack, every sub-plate. A plate is named for the
  // roles it serves — just `plate` when one part serves every role — and carries
  // its sub-plate index only when the roles it serves have more than one part.
  const roles: PlateRole[] = p.levels > 1 ? ['bottom', 'middle', 'top'] : ['bottom', 'top'];
  const plateItems = roles.flatMap((role) =>
    frame.regions.map((_, index) => ({ role, index, count: role === 'middle' ? p.levels - 1 : 1 })),
  );
  const plates = group(plateItems, (item) => frame.plate(item.role, item.index)).map((g) => {
    const members = plateItems.filter((item) => signature(frame.plate(item.role, item.index)) === signature(g.shape));
    return { ...g, members, roles: new Set(members.map((item) => item.role)) };
  });
  // Every role served by every plate part: the roles need not be named apart.
  const rolesAlike = plates.every((g) => g.roles.size === roles.length);
  const baseOf = (g: (typeof plates)[number]) => (rolesAlike || g.roles.size > 1 ? 'plate' : `${g.first.role}-plate`);
  for (const g of plates) {
    const base = baseOf(g);
    const several = plates.filter((o) => baseOf(o) === base).length > 1;
    parts.push({
      name: several ? `${base}-${g.first.index}` : base,
      kind: 'plate',
      count: g.members.reduce((sum, item) => sum + item.count, 0),
      shape: g.shape,
    });
  }

  // Posts: each tier's posts with their grooves, back in the footprint frame, corner
  // posts turned back to their canonical orientation. Bays of one height share them.
  const tiers = frame.dims.bayHeights.flatMap((h) => frame.placements.map((pl) => ({ pl, h })));
  const canonical = ({ pl, h }: { pl: Placement; h: number }): ValidSolid => {
    const placed = frame.placedPost(pl, h);
    const local = translate(placed, [s / 2 - pl.x, s / 2 - pl.y, 0]);
    if (pl.kind === 'edge') return onBed(local);
    const angle = cornerAngle(pl.x, pl.y, p.boxWidth, p.boxDepth);
    return onBed(angle === 0 ? local : rotate(local, -angle, { at: [s / 2, s / 2, 0], axis: [0, 0, 1] }));
  };
  const posts = group(tiers, canonical);
  const kindName = (pl: Placement) =>
    pl.kind === 'edge'
      ? pl.spanX > 1 || pl.spanY > 1
        ? 'joined-post'
        : p.intermediatePostStyle === 'thin'
          ? 'blade-post'
          : 'post'
      : pl.kind === 'cluster'
        ? 'cluster-post'
        : 'corner-post';
  const byName = new Map<string, number>();
  for (const g of posts) byName.set(kindName(g.first.pl), (byName.get(kindName(g.first.pl)) ?? 0) + 1);
  const seen = new Map<string, number>();
  for (const g of posts) {
    const base = kindName(g.first.pl);
    const i = seen.get(base) ?? 0;
    seen.set(base, i + 1);
    parts.push({
      name: (byName.get(base) ?? 0) > 1 ? `${base}-${letter(i)}` : base,
      kind: 'post',
      count: g.count,
      shape: g.shape,
    });
  }

  // Panels: every bay's, each laid flat on a broad face, its lips up.
  const flat = frame.dims.bayHeights.flatMap((_, level) =>
    frame.bayPanels(level).map((bp) => ({ bp, shape: layFlat(frame.panelPart(bp), bp, p.boxWidth, p.boxDepth) })),
  );
  const panels = group(flat, (item) => item.shape);
  panels.forEach((g, i) => {
    parts.push({
      name: panels.length > 1 ? `panel-${letter(i)}` : 'panel',
      kind: 'panel',
      count: g.count,
      shape: g.shape,
    });
  });
  return parts;
}

/**
 * A panel turned to lie on its broad face, which was across Y (a front or back panel) or
 * X. One with lips lies on its outer face, so its lips, on the inner one, stand up off
 * the bed: turned the other way for a back or a left panel, whose inside is -Y or +X.
 */
function layFlat(panel: ValidSolid, bp: BayPanel, width: number, depth: number): ValidSolid {
  const { alongX, centre } = bp.tongue;
  const flip = (bp.lips?.length ?? 0) > 0 && (alongX ? centre[1] > depth / 2 : centre[0] < width / 2);
  const angle = flip ? -90 : 90;
  const turned = alongX
    ? rotate(panel, angle, { at: [0, 0, 0], axis: [1, 0, 0] })
    : rotate(panel, angle, { at: [0, 0, 0], axis: [0, 1, 0] });
  return onBed(turned);
}
