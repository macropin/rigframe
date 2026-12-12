/**
 * The frame: `rigframe(params)` resolves a set of parameters, validates them, and
 * returns everything built from them — the layout, each printable part, the parts
 * placed in the assembly, and the checks that the parts fit.
 *
 * Every builder reads the same layout (`fastenerCenters`, `placements`, `regions`,
 * `wallRects`), so a plate hole, the post bored over it, the rebate it seats in,
 * the panel beside it and the bill of materials can never disagree.
 *
 * Plates sit at `plateZ(i)`, i = 0 (bottom) .. levels (top); each tier of posts
 * stands at `tierZ(k)`. In the exploded view plate i rises an extra 2i gaps and
 * tier k an extra 2k + 1, so each tier floats between its plates.
 */
import {
  compound,
  getBounds,
  isEmpty,
  measureVolume,
  rotate,
  translate,
  unwrap,
  type Compound,
  type Shape3D,
  type ValidSolid,
} from 'brepjs';

import {
  defaults,
  dimsOf,
  dovetailSpecOf,
  flagsOf,
  layoutSpecOf,
  panelSpecOf,
  settle,
  withBays,
  type Dims,
  type Flags,
  type RigframeParams,
  type SettledParams,
} from './config.js';
import { pinChannels, pinHoleD, subPlateOutline } from './dovetail.js';
import { roundHole, type BoreSpec, type Recess } from './fasteners.js';
import {
  centersInRect,
  lipBoxes,
  panelBoxes,
  placementBores,
  plateRegions,
  postCenters,
  postPlacements,
  rectsInRect,
  seams as seamsOf,
  splitXCoords,
  splitYCoords,
  wallBodyBoxes,
  wallLipRects,
  wallPanelBodyRects,
  wallPanelRects,
  type LayoutSpec,
  type PanelBox,
  type Placement,
  type Rect,
  type Seam,
  type Vec2,
} from './layout.js';
import type { Outline } from './outline.js';
import { panel } from './panel.js';
import { plate, type PlateSpec } from './plate.js';
import { blockPost, cornerPost, thinCornerPost, thinPost } from './post.js';
import { centredRect, cornerAngle, cornerPostProfile, placeProfile, thinCornerProfile } from './profiles.js';
import { boxBetween, common, cutTools, fuseSolids } from './solid.js';
import { validate } from './validate.js';

/** A plate's place in the stack: the bottom, the top, or a middle plate between two bays. */
export type PlateRole = 'bottom' | 'top' | 'middle';

/** What a placed part is. */
export type PartKind = 'plate' | 'post' | 'panel';

/** The colour each kind of part is drawn in. */
export const partColours: Readonly<Record<PartKind, string>> = {
  plate: '#dcdcdc', // Gainsboro
  post: '#4682b4', // SteelBlue
  panel: '#deb887', // BurlyWood
};

/** A part in its place in the assembly. */
export interface PlacedPart {
  /** A name for the part's place, unique in the assembly: `plate-0-bottom`, `post-1-3`, `panel-0-2`. */
  readonly name: string;
  readonly kind: PartKind;
  readonly shape: ValidSolid;
}

/** A rebated post's outline where it meets a plate, in plate coordinates. */
export interface PostFootprint {
  /** The placement's footprint centre. */
  readonly x: number;
  readonly y: number;
  readonly outline: Outline;
}

/**
 * Another footprint for a plate over the frame — an oversized deck, say. The plate
 * carries the frame's columns, grooves, rebates and seams, moved to where the
 * frame stands on it.
 */
export interface PlateFootprint {
  readonly width: number;
  readonly depth: number;
  /** Default: `plateCornerRadius`. */
  readonly cornerRadius?: number;
  /** Where the frame's origin lands on the plate. Default: the frame centred on it. */
  readonly offset?: Vec2;
}

/** A panel of one bay: its size and where it sits, in the bay's frame. */
export interface BayPanel {
  /** The tongue that seats in the grooves. */
  readonly tongue: PanelBox;
  /** With `panelFlush`, the flange that brings its outer face flush with the edge. */
  readonly body?: PanelBox | undefined;
  /** With `panelLip`, the lip down each end that drops into its post's lip recess. */
  readonly lips?: readonly PanelBox[] | undefined;
}

/** The frame built from a set of parameters. See `rigframe`. */
export interface Rigframe {
  /** Every parameter, optional ones settled to the values the geometry reads. */
  readonly params: SettledParams;
  readonly dims: Dims;
  readonly flags: Flags;
  /** The post layout, as every function in ./layout.ts takes it. */
  readonly layout: LayoutSpec;
  /** Every fastening column: one per post, a joined pair carrying two. */
  readonly fastenerCenters: readonly Vec2[];
  /** Every post part and where it stands, a joined pair as one. */
  readonly placements: readonly Placement[];
  /** The sub-plate grid: one region per printable sub-plate. */
  readonly regions: readonly Rect[];
  /** The seams the splits cut the plates on, each in segments between the crossings. */
  readonly seams: readonly Seam[];
  /** The wall panels' footprints: the plate and post grooves, and the panels' tongues. */
  readonly wallRects: readonly Rect[];
  /** With `panelFlush`, each panel's flush body, in `wallRects` order. */
  readonly wallBodyRects: readonly Rect[];
  /** With `panelLip`, the lip recess at each end of each panel's groove, two per `wallRects` entry. */
  readonly wallLipRects: readonly Rect[];
  /** The bore every post column is cut with. */
  readonly bore: BoreSpec;

  /** z of the underside of plate i, 0 (bottom) .. levels (top), in the assembly. */
  plateZ(i: number): number;
  /** z of the plate face tier k's posts stand on. */
  tierZ(k: number): number;

  /** Whether a post is rebated: every post, or only those built to the corner profile. */
  postRebated(cornerProfile: boolean): boolean;
  /** How far a post reaches into the plate below / above it: its spigots. */
  postBaseExtension(cornerProfile: boolean): number;
  postTipExtension(cornerProfile: boolean): number;
  /** Height of a post part spanning a clear bay height `h`, spigots included. */
  postPartHeight(cornerProfile: boolean, h?: number): number;
  /** Every rebated post's outline where it meets a plate. */
  postFootprints(): PostFootprint[];

  /**
   * The specification `plate()` builds a plate from, so a custom plate can start
   * from the stock one. With a `footprint`, the plate is that size instead, the
   * frame's features moved onto it: build it, then move it by minus the offset to
   * stand it over the frame.
   */
  plateSpec(role: PlateRole, index?: number, footprint?: PlateFootprint): PlateSpec;
  /** A plate by its role, built upright; `index` picks a sub-plate of a split. */
  plate(role: PlateRole, index?: number): ValidSolid;
  /** A corner post in the active corner style, rounded corner at the origin; `h` a clear bay height. */
  post(h?: number): ValidSolid;
  /** A thin blade post, as on a front or back edge. */
  thinPost(h?: number): ValidSolid;
  /** The part a joined split pair becomes, spanning X, as on a front or back edge. */
  joinedPost(h?: number): ValidSolid;
  /** The post a placement stands, in plate coordinates, standing on z = 0 less its base spigot: grooves cut. */
  placedPost(placement: Placement, h?: number): ValidSolid;

  /** The panels of bay `level` (0, the bottom, by default), in the bay's frame. */
  bayPanels(level?: number): BayPanel[];
  /** One panel, centred on the origin as `panel()` builds it: the tongue, and the flush body fused on. */
  panelPart(p: BayPanel): ValidSolid;

  /** A tier of posts standing on z, spanning clear height `h`. */
  placePosts(z: number, h?: number, tier?: number): PlacedPart[];
  /** Every plate in the stack, spread `gap` apart for an exploded view. */
  placePlates(gap?: number): PlacedPart[];
  /** Every panel, per bay, riding with its tier of posts. */
  placePanels(gap?: number): PlacedPart[];
  /** Plates, posts and (with `showPanels`) panels in place. */
  assembly(gap?: number): PlacedPart[];
  /** The assembly as one compound, for the brep CLI. */
  assemblyShape(gap?: number): Compound;

  /**
   * Volume of frame material a rod of the nominal bolt diameter meets on any
   * column, over the full height: 0 iff one rod per column passes clean through
   * every plate hole and post bore.
   */
  rodClearance(): number;
  /** Volume shared by any plate and any post: 0 iff no post fouls a plate. */
  postSeating(): number;
  /** Volume of post inside the plates' bands: what the rebated ends seat; 0 without rebates. */
  rebateEngagement(): number;
}

const volume = (shape: Shape3D): number => unwrap(measureVolume(shape));

/** The volume of a ∩ b, 0 when their boxes don't even overlap. */
function sharedVolume(a: Shape3D, b: Shape3D): number {
  const p = getBounds(a);
  const q = getBounds(b);
  const apart =
    p.xMax <= q.xMin || q.xMax <= p.xMin || p.yMax <= q.yMin || q.yMax <= p.yMin || p.zMax <= q.zMin || q.zMax <= p.zMin;
  if (apart) return 0;
  const shared = common(a, b);
  return isEmpty(shared) ? 0 : volume(shared);
}

/**
 * Resolves `params` over the defaults, validates them (throwing a `DesignError` at
 * the first problem) and returns the frame they build. Nothing is built until a
 * part is asked for.
 */
/** How far a jointed sub-plate's outline and pin channels run past the plate edge, to cut it cleanly. */
const JOINT_MARGIN = 1;

export function rigframe(params: Partial<RigframeParams> = {}): Rigframe {
  const p = settle({ ...defaults, ...withBays(params) });
  const f = flagsOf(p);
  const d = dimsOf(p, f);
  validate(p, f, d);

  const s = p.postSize;
  const layout = layoutSpecOf(p, f, d);
  const panelSpec = panelSpecOf(p);
  const fastenerCenters = postCenters(layout);
  const placements = postPlacements(layout);
  const regions = plateRegions(layout);
  const seams = seamsOf(layout);
  const dovetail = dovetailSpecOf(p);
  const wallRects = p.panelSeatsInPosts ? wallPanelRects(layout, panelSpec) : [];
  const wallBodyRects = p.panelSeatsInPosts && p.panelFlush ? wallPanelBodyRects(layout, panelSpec) : [];
  const lipRects = p.panelSeatsInPosts && p.panelLip ? wallLipRects(wallRects, p.panelLipSize, p.boxWidth, p.boxDepth) : [];
  const bore: BoreSpec = {
    diameter: d.postBoreD,
    depth: p.boltEngagement,
    through: f.boredThrough,
    hex: f.joinerMode,
  };

  const plateZ = (i: number) => i * p.plateThickness + d.bayHeights.slice(0, i).reduce((sum, h) => sum + h, 0);
  const tierZ = (k: number) => plateZ(k) + p.plateThickness;
  const bayHeight = (k: number) => d.bayHeights[k] ?? d.postHeight;

  const postRebated = (cornerProfile: boolean) => f.hasRebate && (p.postRebatePosts === 'all' || cornerProfile);
  const postBaseExtension = (cp: boolean) => (f.rebateBase && postRebated(cp) ? p.postRebateDepth : 0);
  const postTipExtension = (cp: boolean) => (f.rebateTip && postRebated(cp) ? p.postRebateDepth : 0);
  const postPartHeight = (cp: boolean, h = d.postHeight) => h + postBaseExtension(cp) + postTipExtension(cp);

  /** A placement's style and cross-section. */
  function shapeOf(pl: Placement) {
    const cornerProfile = pl.kind !== 'edge';
    const thin = p.intermediatePostStyle === 'thin' && pl.kind === 'edge';
    return {
      cornerProfile,
      thin,
      // Narrowed on the axis that faces out by the thin style; a joined part spans two footprints.
      sx: thin && pl.thinX ? p.postThin : s * pl.spanX,
      sy: thin && pl.thinY ? p.postThin : s * pl.spanY,
      angle: cornerProfile ? cornerAngle(pl.x, pl.y, p.boxWidth, p.boxDepth) : 0,
    };
  }

  /** A placement's post outline where it meets a plate, in plate coordinates. */
  function postOutline(pl: Placement): Outline {
    const { cornerProfile, thin, sx, sy, angle } = shapeOf(pl);
    // A blade presents its flared foot at the plate face.
    const fx = thin && p.footHeight > 0 && pl.thinY ? sx + 2 * p.footFlare : sx;
    const fy = thin && p.footHeight > 0 && pl.thinX ? sy + 2 * p.footFlare : sy;
    const profile = thin
      ? centredRect(s, fx, fy)
      : cornerProfile
        ? f.thinCorners
          ? thinCornerProfile(s, p.postThin, p.cornerThinChamfer)
          : cornerPostProfile(s, p.cornerInnerChamfer, d.cornerRound)
        : centredRect(s, sx, sy);
    return placeProfile(profile, s, pl.x, pl.y, angle);
  }

  function postFootprints(): PostFootprint[] {
    return placements
      .filter((pl) => postRebated(shapeOf(pl).cornerProfile))
      .map((pl) => ({ x: pl.x, y: pl.y, outline: postOutline(pl) }));
  }

  /** Whether an outline reaches strictly into region r: a post joined across a seam is in both sub-plates. */
  const reaches = (o: Outline, r: Rect) => {
    const b = o.bounds();
    return b.xMin < r[2] && b.xMax > r[0] && b.yMin < r[3] && b.yMax > r[1];
  };

  function plateSpec(role: PlateRole, index = 0, footprint?: PlateFootprint): PlateSpec {
    const width = footprint?.width ?? p.boxWidth;
    const depth = footprint?.depth ?? p.boxDepth;
    const [ox, oy] = footprint?.offset ?? [(width - p.boxWidth) / 2, (depth - p.boxDepth) / 2];
    // The sub-plate grid on this footprint: the frame's own seams, moved onto it.
    const xb = [0, ...splitXCoords(layout).map((x) => x + ox), width];
    const yb = [0, ...splitYCoords(layout).map((y) => y + oy), depth];
    const grid: Rect[] = [];
    for (let i = 0; i < xb.length - 1; i++) {
      for (let j = 0; j < yb.length - 1; j++) grid.push([xb[i]!, yb[j]!, xb[i + 1]!, yb[j + 1]!]);
    }
    const region = grid[index];
    if (!region) throw new RangeError(`plate index ${index} is out of range: there are ${grid.length} sub-plates`);
    // The seams moved onto the footprint, their edge ends out to its edges.
    const footprintSeams = seams.map((seam): Seam => {
      const [da, du, length] = seam.axis === 'x' ? [ox, oy, depth] : [oy, ox, width];
      return {
        ...seam,
        at: seam.at + da,
        segments: seam.segments.map((sg) => ({
          ...sg,
          from: sg.fromEdge ? 0 : sg.from + du,
          to: sg.toEdge ? length : sg.to + du,
          clear: [sg.clear[0] + du, sg.clear[1] + du] as const,
        })),
      };
    });
    const top = role === 'top';
    const bottom = role === 'bottom';
    // Which end of a pass-through column this plate captures: the head below and the
    // nut above, unless throughBoltInverted swaps them.
    const headHere = f.throughMode && p.throughBoltInverted ? top : bottom;
    const nutHere = f.throughMode && p.throughBoltInverted ? bottom : top;
    const cbore = p.boltCounterbore && (headHere || (top && !f.throughMode));
    const nut = f.throughMode && nutHere && p.nutPocket;
    const recess: Recess | undefined = nut
      ? { kind: 'nut', acrossFlats: d.nutPocketAf, depth: p.nutPocketDepth }
      : cbore
        ? { kind: 'counterbore', diameter: p.counterboreDiameter, depth: p.counterboreDepth }
        : undefined;
    // Only the top plate's outer face is z = t; the rest face out (or have no recess) at z = 0.
    const outerFace = top ? 'top' : 'bottom';
    const centers = fastenerCenters.map(([x, y]): Vec2 => [x + ox, y + oy]);
    const grooves = wallRects.map((g): Rect => [g[0] + ox, g[1] + oy, g[2] + ox, g[3] + oy]);
    return {
      width,
      depth,
      thickness: p.plateThickness,
      cornerRadius: footprint?.cornerRadius ?? p.plateCornerRadius,
      edgeChamfer: p.plateEdgeChamfer,
      chamferTop: p.plateChamferTop,
      chamferBottom: p.plateChamferBottom,
      // The edge left square under every post's foot, on the faces posts stand on or come
      // down on.
      squareUnder: p.plateChamferAtPosts
        ? undefined
        : {
            outlines: placements.map((pl) => postOutline(pl).translate(ox, oy)).filter((o) => reaches(o, region)),
            top: !top,
            bottom: !bottom,
          },
      centers: centersInRect(centers, region),
      holeD: d.boltHoleD,
      outerFace,
      recess,
      // These plates print as modelled, so the recess that faces down is on z = 0.
      bridgeLayers: outerFace === 'bottom' ? p.bridgeLayers : 0,
      bridgeLayerHeight: p.bridgeLayerHeight,
      grooves: rectsInRect(grooves, region),
      grooveDepth: p.panelGrooveDepth,
      groovesBothFaces: role === 'middle',
      clip: grid.length > 1 && !f.dovetailSeams ? region : undefined,
      joint: f.dovetailSeams
        ? {
            outline: subPlateOutline(region, footprintSeams, dovetail, JOINT_MARGIN),
            chamfer: p.dovetailChamfer,
            pins: pinChannels(region, footprintSeams, dovetail, JOINT_MARGIN),
            pinHoleD: pinHoleD(dovetail),
          }
        : undefined,
      // The upper face seats the bases of the posts standing on it, the underside the
      // tops of the posts below it.
      rebates: f.hasRebate
        ? {
            outlines: postFootprints()
              .map((fp) => fp.outline.translate(ox, oy))
              .filter((o) => reaches(o, region)),
            depth: p.postRebateDepth,
            clearance: p.postRebateClearance,
            top: f.rebateBase && !top,
            bottom: f.rebateTip && !bottom,
          }
        : undefined,
    };
  }

  const cache = new Map<string, ValidSolid>();
  function cached(key: string, build: () => ValidSolid): ValidSolid {
    let shape = cache.get(key);
    if (!shape) {
      shape = build();
      cache.set(key, shape);
    }
    return shape;
  }

  function post(h = d.postHeight): ValidSolid {
    const hp = postPartHeight(true, h);
    return cached(`corner:${hp}`, () =>
      f.thinCorners
        ? thinCornerPost({ h: hp, s, t: p.postThin, ch: p.cornerThinChamfer, bore })
        : cornerPost({ h: hp, s, c: p.cornerInnerChamfer, r: d.cornerRound, bore, outset: p.cornerPostOutset }),
    );
  }

  function thinBlade(hp: number, sx: number, sy: number, thinX: boolean, thinY: boolean, bores: readonly Vec2[]) {
    return cached(`blade:${hp}:${sx}:${sy}:${thinX}:${thinY}:${JSON.stringify(bores)}`, () =>
      thinPost({ h: hp, s, sx, sy, footHeight: p.footHeight, footFlare: p.footFlare, thinX, thinY, bore, bores }),
    );
  }

  function block(hp: number, sx: number, sy: number, bores: readonly Vec2[]) {
    return cached(`block:${hp}:${sx}:${sy}:${JSON.stringify(bores)}`, () => blockPost({ h: hp, s, sx, sy, bore, bores }));
  }

  function thinPostPart(h = d.postHeight): ValidSolid {
    return thinBlade(postPartHeight(false, h), s, p.postThin, false, true, [[0, 0]]);
  }

  function joinedPost(h = d.postHeight): ValidSolid {
    const hp = postPartHeight(false, h);
    const bores: Vec2[] = [
      [-s / 2, 0],
      [s / 2, 0],
    ];
    return f.thinIntermediates ? thinBlade(hp, 2 * s, p.postThin, false, true, bores) : block(hp, 2 * s, s, bores);
  }

  /** A placement's post in plate coordinates, its base at z = -baseExtension, before any groove. */
  function standingPost(pl: Placement, h: number): ValidSolid {
    const { cornerProfile, thin, sx, sy, angle } = shapeOf(pl);
    const hp = postPartHeight(cornerProfile, h);
    const bores = placementBores(pl, s);
    let shape: ValidSolid;
    if (thin) shape = thinBlade(hp, sx, sy, pl.thinX, pl.thinY, bores);
    else if (cornerProfile) {
      // Turned about the footprint centre so its round points at its own corner.
      const c = post(h);
      shape = angle === 0 ? c : rotate(c, angle, { at: [s / 2, s / 2, 0], axis: [0, 0, 1] });
    } else shape = block(hp, sx, sy, bores);
    return translate(shape, [pl.x - s / 2, pl.y - s / 2, -postBaseExtension(cornerProfile)]);
  }

  function placedPost(pl: Placement, h = d.postHeight): ValidSolid {
    const standing = standingPost(pl, h);
    if (!p.panelSeatsInPosts || wallRects.length === 0) return standing;
    // Each wall panel's footprint cuts the full groove it seats in, full height, and the
    // lip recess at its floor.
    const { cornerProfile } = shapeOf(pl);
    const z0 = -postBaseExtension(cornerProfile) - 1;
    const z1 = z0 + postPartHeight(cornerProfile, h) + 2;
    const b = getBounds(standing);
    const tools = [...wallRects, ...lipRects]
      .filter((g) => g[0] < b.xMax && g[2] > b.xMin && g[1] < b.yMax && g[3] > b.yMin)
      .map((g) => boxBetween(g[0], g[1], z0, g[2], g[3], z1));
    return cutTools(standing, tools);
  }

  function bayPanels(level = 0): BayPanel[] {
    // One bay, its two plates included.
    const span = bayHeight(level) + 2 * p.plateThickness;
    const tongues = panelBoxes(wallRects, {
      grooveWidth: p.panelGrooveWidth,
      grooveDepth: p.panelGrooveDepth,
      clearance: p.panelGrooveClearance,
      plateThickness: p.plateThickness,
      bayHeight: span,
    });
    const bodies = wallBodyBoxes(
      wallBodyRects,
      { clearance: p.panelGrooveClearance, plateThickness: p.plateThickness, bayHeight: span },
      p.boxWidth,
      p.boxDepth,
    );
    const lips = lipBoxes(lipRects, wallRects, {
      clearance: p.panelGrooveClearance,
      plateThickness: p.plateThickness,
      bayHeight: span,
    });
    // wallRects, wallBodyRects and lipRects run edge by edge, gap by gap, in the same order.
    return tongues.map((tongue, i) => ({
      tongue,
      body: bodies[i],
      lips: lips.length > 0 ? lips.slice(2 * i, 2 * i + 2) : undefined,
    }));
  }

  function panelPart(bp: BayPanel): ValidSolid {
    const [cx, cy, cz] = bp.tongue.centre;
    const tongue = panel(bp.tongue.size);
    const extras = [bp.body, ...(bp.lips ?? [])].filter((x): x is PanelBox => x !== undefined);
    if (extras.length === 0) return tongue;
    const moved = extras.map((x) => translate(panel(x.size), [x.centre[0] - cx, x.centre[1] - cy, x.centre[2] - cz]));
    return fuseSolids([tongue, ...moved]);
  }

  function placePosts(z: number, h = d.postHeight, tier = 0): PlacedPart[] {
    return placements.map((pl, i) => ({
      name: `post-${tier}-${i}`,
      kind: 'post',
      shape: translate(placedPost(pl, h), [0, 0, z]),
    }));
  }

  function placePlates(gap = 0): PlacedPart[] {
    const parts: PlacedPart[] = [];
    for (let i = 0; i <= p.levels; i++) {
      const role: PlateRole = i === 0 ? 'bottom' : i === p.levels ? 'top' : 'middle';
      const z = plateZ(i) + 2 * i * gap;
      regions.forEach((_, idx) => {
        const name = regions.length > 1 ? `plate-${i}-${role}-${idx}` : `plate-${i}-${role}`;
        parts.push({ name, kind: 'plate', shape: translate(cached(`plate:${role}:${idx}`, () => plate(plateSpec(role, idx))), [0, 0, z]) });
      });
    }
    return parts;
  }

  function placePanels(gap = 0): PlacedPart[] {
    const parts: PlacedPart[] = [];
    for (let k = 0; k < p.levels; k++) {
      const z = plateZ(k) + (2 * k + 1) * gap;
      bayPanels(k).forEach((bp, i) => {
        const [cx, cy, cz] = bp.tongue.centre;
        parts.push({ name: `panel-${k}-${i}`, kind: 'panel', shape: translate(panelPart(bp), [cx, cy, cz + z]) });
      });
    }
    return parts;
  }

  function assembly(gap = 0): PlacedPart[] {
    const parts = placePlates(gap);
    for (let k = 0; k < p.levels; k++) parts.push(...placePosts(tierZ(k) + (2 * k + 1) * gap, bayHeight(k), k));
    if (p.showPanels) parts.push(...placePanels(gap));
    return parts;
  }

  function rodClearance(): number {
    const ov = 1;
    const rods = fastenerCenters.map(([x, y]) => translate(roundHole(p.boltDiameter, -ov, p.boxHeight + 2 * ov), [x, y, 0]));
    let shared = 0;
    for (const part of assembly(0)) for (const rod of rods) shared += sharedVolume(part.shape, rod);
    return shared;
  }

  function allPosts(): PlacedPart[] {
    const parts: PlacedPart[] = [];
    for (let k = 0; k < p.levels; k++) parts.push(...placePosts(tierZ(k), bayHeight(k), k));
    return parts;
  }

  function postSeating(): number {
    const plates = placePlates(0);
    let shared = 0;
    for (const post of allPosts()) for (const pl of plates) shared += sharedVolume(post.shape, pl.shape);
    return shared;
  }

  function rebateEngagement(): number {
    const bands: Shape3D[] = [];
    for (let i = 0; i <= p.levels; i++) {
      bands.push(boxBetween(0, 0, plateZ(i), p.boxWidth, p.boxDepth, plateZ(i) + p.plateThickness));
    }
    let shared = 0;
    for (const post of allPosts()) for (const band of bands) shared += sharedVolume(post.shape, band);
    return shared;
  }

  return {
    params: p,
    dims: d,
    flags: f,
    layout,
    fastenerCenters,
    placements,
    regions,
    seams,
    wallRects,
    wallBodyRects,
    wallLipRects: lipRects,
    bore,
    plateZ,
    tierZ,
    postRebated,
    postBaseExtension,
    postTipExtension,
    postPartHeight,
    postFootprints,
    plateSpec,
    plate: (role, index = 0) => cached(`plate:${role}:${index}`, () => plate(plateSpec(role, index))),
    post,
    thinPost: thinPostPart,
    joinedPost,
    placedPost,
    bayPanels,
    panelPart,
    placePosts,
    placePlates,
    placePanels,
    assembly,
    assemblyShape: (gap = 0) => compound(assembly(gap).map((part) => part.shape)),
    rodClearance,
    postSeating,
    rebateEngagement,
  };
}
