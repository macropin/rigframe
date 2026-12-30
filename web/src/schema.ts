// The configurator's form: every parameter rigframe() takes, grouped as
// docs/parameters.md groups them, each with its control, its range, a line of
// help, and when it applies to the frame as it stands. A field that doesn't apply
// is hidden, and its value is neither built nor linked.
//
// The defaults are the library's (src/config.ts); nothing here restates one.

import { recessesOnBed, type Flags, type RigframeParams, type SettledParams } from '../../src/config.js';
import { isoSizes } from '../../src/iso.js';

export type ParamName = keyof RigframeParams;

/** What a field's `applies` and `derived` read: the frame as it stands. */
export interface Context {
  /** Every parameter: the defaults, the changes that apply, and what the bay heights set. */
  readonly values: RigframeParams;
  /** The same with every optional one filled in, as the geometry reads them. */
  readonly settled: SettledParams | undefined;
  readonly flags: Flags;
}

interface Base {
  readonly name: ParamName;
  readonly label: string;
  readonly help: string;
  /** Whether the parameter changes the frame as it stands. Default: always. */
  readonly applies?: (c: Context) => boolean;
}

/** A dimension or a count: a slider and a number box. */
export interface NumberField extends Base {
  readonly kind: 'number';
  /** `mm`, `°` for an angle, or `''` for a count, which takes whole numbers only. */
  readonly unit: 'mm' | '°' | '';
  readonly min: number;
  readonly max: number;
  readonly step: number;
  /** The value another parameter sets, when one does: shown, but not changeable. */
  readonly derived?: (c: Context) => number | undefined;
}

/**
 * An optional dimension: left unset, it takes the ISO figure, that of a common insert or
 * Chicago bolt, `baseTolerance` or half of it, half `panelGrooveDepth`, the depth the corner posts reach in, or the room beside
 * the seam posts' bolts.
 */
export interface AutoField extends Base {
  readonly kind: 'auto';
  readonly min: number;
  readonly max: number;
  readonly step: number;
  /** Where an unset value comes from. */
  readonly from: 'iso' | 'common' | 'base' | 'halfBase' | 'groove' | 'corner' | 'bolts';
}

/** A feature switched on or off. */
export interface ToggleField extends Base {
  readonly kind: 'toggle';
}

/** One of a few forms of a feature. */
export interface ChoiceField extends Base {
  readonly kind: 'choice';
  readonly options: readonly { readonly value: string | number; readonly label: string }[];
}

/** `bayHeights`: one clear height per bay, bottom up; empty for equal bays. */
export interface BaysField extends Base {
  readonly kind: 'bays';
  readonly min: number;
  readonly max: number;
  readonly step: number;
}

/** `splitWidths` / `splitDepths`: which intermediate posts along an edge the plates split at. */
export interface SplitsField extends Base {
  readonly kind: 'splits';
  /** The count of posts the 1-based indices pick from. */
  readonly along: 'postsAlongWidth' | 'postsAlongDepth';
}

export type Field = NumberField | AutoField | ToggleField | ChoiceField | BaysField | SplitsField;

export interface Group {
  readonly title: string;
  readonly fields: readonly Field[];
}

// ---------------------------------------------------------------------------
// When a field applies
// ---------------------------------------------------------------------------

const byBays = (c: Context) => c.values.bayHeights.length > 0;
const chamfered = (c: Context) => c.values.plateEdgeChamfer > 0;
const intermediates = (c: Context) => c.values.postsAlongWidth > 0 || c.values.postsAlongDepth > 0;
const rebated = (c: Context) => c.values.postRebate !== 'none';
const pocketed = (c: Context) => c.flags.hasRebate;
const ridged = (c: Context) => c.flags.hasRidge;
const dovetailed = (c: Context) => c.flags.dovetailSeams;
const blind = (c: Context) => !c.flags.boredThrough && !c.flags.insertMode;
const bolted = (c: Context) => !c.flags.barrelAtBothEnds;
const counterbored = (c: Context) => c.flags.counterbored;
const washered = (c: Context) => bolted(c) && c.values.boltWasher;
const inserted = (c: Context) => c.flags.insertMode;
const through = (c: Context) => c.flags.throughMode;
const chicago = (c: Context) => c.flags.chicagoMode;
const nutPocketed = (c: Context) => c.flags.throughMode && c.values.nutPocket;
const joiner = (c: Context) => c.flags.joinerMode;
/** A recess prints facing the bed, to bridge. */
const bridgeable = (c: Context) => {
  const onBed = recessesOnBed(c.values);
  return onBed.head || onBed.nut || onBed.barrel;
};
const seated = (c: Context) => c.values.panelSeatsInPosts;
const panelled = (c: Context) => c.values.panelSeatsInPosts && c.flags.hasGroove;

// ---------------------------------------------------------------------------
// The form
// ---------------------------------------------------------------------------

const choices = <T extends string>(...options: [T, string][]) =>
  options.map(([value, label]) => ({ value, label }));

export const groups: readonly Group[] = [
  {
    title: 'Overall size',
    fields: [
      { kind: 'number', name: 'boxWidth', label: 'Width', unit: 'mm', min: 50, max: 1000, step: 1, help: 'External width (X).' },
      { kind: 'number', name: 'boxDepth', label: 'Depth', unit: 'mm', min: 50, max: 1000, step: 1, help: 'External depth (Y).' },
      {
        kind: 'number',
        name: 'boxHeight',
        label: 'Height',
        unit: 'mm',
        min: 30,
        max: 1000,
        step: 1,
        help: 'External height (Z), outer face to outer face.',
        derived: (c) => (byBays(c) ? c.values.boxHeight : undefined),
      },
    ],
  },
  {
    title: 'Levels',
    fields: [
      {
        kind: 'number',
        name: 'levels',
        label: 'Levels',
        unit: '',
        min: 1,
        max: 6,
        step: 1,
        help: 'Stacked bays of equal height: N+1 plates and N tiers of posts, tied by one rod per column. More than one needs through or Chicago fastening.',
        derived: (c) => (byBays(c) ? c.values.levels : undefined),
      },
      {
        kind: 'bays',
        name: 'bayHeights',
        label: 'Bay heights',
        min: 5,
        max: 1000,
        step: 0.5,
        help: "Unequal bays: each bay's clear height between its plates, bottom up. They set the levels and the height.",
      },
    ],
  },
  {
    title: 'Plates',
    fields: [
      { kind: 'number', name: 'plateThickness', label: 'Thickness', unit: 'mm', min: 2, max: 30, step: 0.5, help: 'Plate thickness.' },
      {
        kind: 'number',
        name: 'plateCornerRadius',
        label: 'Corner radius',
        unit: 'mm',
        min: 0.5,
        max: 60,
        step: 0.5,
        help: "Rounded corner radius, in plan. Also the rounded corner posts' outer radius.",
      },
      {
        kind: 'number',
        name: 'plateEdgeChamfer',
        label: 'Edge chamfer',
        unit: 'mm',
        min: 0,
        max: 5,
        step: 0.1,
        help: 'Chamfer on the outermost edges; 0 for none.',
      },
      { kind: 'toggle', name: 'plateChamferTop', label: 'Chamfer the upper edge', help: 'Chamfer the upper outer edge of every plate.', applies: chamfered },
      { kind: 'toggle', name: 'plateChamferBottom', label: 'Chamfer the lower edge', help: 'Chamfer the lower outer edge of every plate.', applies: chamfered },
      {
        kind: 'toggle',
        name: 'plateChamferAtPosts',
        label: 'Chamfer under the posts',
        help: "Chamfer the edge where a post stands on the plate too. Off, it is left square under each post's foot.",
        applies: chamfered,
      },
    ],
  },
  {
    title: 'Corner posts',
    fields: [
      { kind: 'number', name: 'postSize', label: 'Post size', unit: 'mm', min: 6, max: 60, step: 0.5, help: 'Post cross-section: the side of its square footprint.' },
      {
        kind: 'number',
        name: 'cornerInnerChamfer',
        label: 'Inner chamfer',
        unit: 'mm',
        min: 0,
        max: 50,
        step: 0.5,
        help: 'Chamfer across the inner corner of a corner post.',
      },
      {
        kind: 'number',
        name: 'cornerPostOutset',
        label: 'Column outset',
        unit: 'mm',
        min: 0,
        max: 10,
        step: 0.1,
        help: 'Moves each corner column diagonally outboard by this much on each axis: the bore and its plate hole move together.',
      },
    ],
  },
  {
    title: 'Intermediate posts',
    fields: [
      {
        kind: 'number',
        name: 'postsAlongWidth',
        label: 'Along the width',
        unit: '',
        min: 0,
        max: 12,
        step: 1,
        help: 'Posts evenly spaced along each width edge (front and back).',
      },
      {
        kind: 'number',
        name: 'postsAlongDepth',
        label: 'Along the depth',
        unit: '',
        min: 0,
        max: 12,
        step: 1,
        help: 'Posts evenly spaced along each depth edge (left and right).',
      },
      {
        kind: 'choice',
        name: 'intermediatePostStyle',
        label: 'Style',
        options: choices(['thin', 'Thin'], ['block', 'Block']),
        help: 'Thin: a block that reaches less far into the box, its column moved out to its middle. Block: a square block flush with the plate edge, stiffer across the wall.',
        applies: intermediates,
      },
      {
        kind: 'auto',
        name: 'postThin',
        label: 'Thin post depth',
        from: 'corner',
        min: 2,
        max: 60,
        step: 0.5,
        help: 'How far a thin post reaches into the box from the plate edge.',
        applies: (c) => c.flags.thinIntermediates,
      },
    ],
  },
  {
    title: 'Fit',
    fields: [
      {
        kind: 'number',
        name: 'baseTolerance',
        label: 'Base tolerance',
        unit: 'mm',
        min: 0,
        max: 1,
        step: 0.05,
        help: 'Master fit clearance per side: every clearance left on auto takes it.',
      },
    ],
  },
  {
    title: 'Post rebates',
    fields: [
      {
        kind: 'choice',
        name: 'postRebate',
        label: 'Rebated ends',
        options: choices(['none', 'None'], ['bottom', 'Bottom'], ['top', 'Top'], ['both', 'Both']),
        help: 'Which post ends the plates hold, so the bolt is not left to locate them alone.',
      },
      {
        kind: 'choice',
        name: 'postRebateStyle',
        label: 'Style',
        options: choices(['pocket', 'Pocket'], ['ridge', 'Ridge']),
        help: 'Pocket: each end seats in a pocket cut to its outline in the plate face, and grows a spigot of the same depth, so the height is unchanged. Ridge: a thin ridge stands on the plate along each side of the post, not its inner face, and stops it turning: a wedge, upright toward the post and sloped at 45° away from it.',
        applies: rebated,
      },
      { kind: 'number', name: 'postRebateDepth', label: 'Depth', unit: 'mm', min: 0.1, max: 10, step: 0.1, help: 'Pocket depth into the plate face.', applies: pocketed },
      { kind: 'number', name: 'postRebateRidgeHeight', label: 'Ridge height', unit: 'mm', min: 0.5, max: 20, step: 0.5, help: 'Height above the plate face.', applies: ridged },
      { kind: 'number', name: 'postRebateRidgeWidth', label: 'Ridge width', unit: 'mm', min: 0.4, max: 10, step: 0.1, help: 'Thickness at the crest, out from the post. The foot is wider by the height, as the ridge slopes at 45°.', applies: ridged },
      {
        kind: 'auto',
        name: 'postRebateClearance',
        label: 'Clearance',
        from: 'base',
        min: 0,
        max: 1,
        step: 0.05,
        help: 'Fit clearance between the post and its pocket or ridges, per side.',
        applies: rebated,
      },
      {
        kind: 'choice',
        name: 'postRebatePosts',
        label: 'Posts',
        options: choices(['all', 'All'], ['corners', 'Corners']),
        help: 'Corners: only the posts built to the corner profile are rebated, which keys the plate against turning.',
        applies: rebated,
      },
    ],
  },
  {
    title: 'Fasteners',
    fields: [
      {
        kind: 'choice',
        name: 'boltDiameter',
        label: 'Bolt size',
        options: isoSizes.map((size) => ({ value: size, label: `M${size}` })),
        help: 'Every fastener dimension left on auto is looked up for this size.',
      },
      {
        kind: 'number',
        name: 'boltClearance',
        label: 'Hole clearance',
        unit: 'mm',
        min: 0,
        max: 2,
        step: 0.05,
        help: 'Clearance added to the plate holes, across the diameter.',
      },
      {
        kind: 'auto',
        name: 'postHoleDiameter',
        label: 'Pilot hole',
        from: 'iso',
        min: 1,
        max: 30,
        step: 0.1,
        help: 'Pilot hole bored into blind post ends. Auto: the tapping drill for the bolt size.',
        applies: blind,
      },
      {
        kind: 'number',
        name: 'boltEngagement',
        label: 'Engagement',
        unit: 'mm',
        min: 2,
        max: 80,
        step: 0.5,
        help: "How deep each post end is bored: for a blind bolt, or for an insert and the bolt's end past it.",
        applies: (c) => !c.flags.boredThrough,
      },
      { kind: 'toggle', name: 'boltCounterbore', label: 'Counterbore', help: "Counterbore the plate outer face for the bolt head, or a Chicago bolt's." },
      {
        kind: 'auto',
        name: 'counterboreDiameter',
        label: 'Counterbore diameter',
        from: 'iso',
        min: 2,
        max: 50,
        step: 0.1,
        help: 'Auto: the ISO 4762 socket cap head, or the washer under it, plus the counterbore clearance.',
        applies: counterbored,
      },
      {
        kind: 'number',
        name: 'counterboreClearance',
        label: 'Counterbore clearance',
        unit: 'mm',
        min: 0,
        max: 5,
        step: 0.1,
        help: 'Clearance round the head or its washer, across the diameter, while the counterbore diameter is on auto; and round a barrel\'s head.',
        applies: (c) => c.values.boltCounterbore && (chicago(c) || c.values.counterboreDiameter === undefined),
      },
      {
        kind: 'auto',
        name: 'counterboreDepth',
        label: 'Counterbore depth',
        from: 'iso',
        min: 0.5,
        max: 25,
        step: 0.1,
        help: 'Depth to the roof. Auto: the ISO 4762 head height, plus the washer and the bridging steps where it has them, so the head seats flush.',
        applies: counterbored,
      },
      {
        kind: 'toggle',
        name: 'boltWasher',
        label: 'Washer',
        help: 'Seat a plain washer under each bolt head, to spread its clamp. The counterbore is widened and deepened to take it, so thicken the plate to match.',
        applies: bolted,
      },
      {
        kind: 'auto',
        name: 'washerDiameter',
        label: 'Washer diameter',
        from: 'iso',
        min: 2,
        max: 60,
        step: 0.1,
        help: 'Outside diameter. Auto: the ISO 7089 washer.',
        applies: washered,
      },
      {
        kind: 'auto',
        name: 'washerThickness',
        label: 'Washer thickness',
        from: 'iso',
        min: 0.1,
        max: 10,
        step: 0.1,
        help: "Auto: the ISO 7089 washer's.",
        applies: washered,
      },
    ],
  },
  {
    title: 'Post fastening',
    fields: [
      {
        kind: 'choice',
        name: 'postFastening',
        label: 'Fastening',
        options: choices(['blind', 'Blind'], ['insert', 'Insert'], ['through', 'Through'], ['chicago', 'Chicago'], ['joiner', 'Joiner']),
        help: 'Blind: a bolt through each plate into a blind hole in each post end. Insert: the same, into a threaded insert heat-set in each post end. Through: one rod per column, head in one plate, nut in the other. Chicago: one Chicago bolt per column, its barrel in one plate and its bolt in the other. Joiner: two cap bolts per column meeting a hex joiner captured in the post.',
      },
      {
        kind: 'auto',
        name: 'insertHoleDiameter',
        label: 'Insert hole',
        from: 'common',
        min: 2,
        max: 30,
        step: 0.1,
        help: "The hole in each post end that the insert is pressed into: the maker's figure for it.",
        applies: inserted,
      },
      {
        kind: 'auto',
        name: 'insertLength',
        label: 'Insert length',
        from: 'common',
        min: 1,
        max: 40,
        step: 0.1,
        help: 'The engagement must be at least 1 mm deeper, for the plastic the insert displaces.',
        applies: inserted,
      },
      {
        kind: 'auto',
        name: 'tieRodClearance',
        label: 'Rod clearance',
        from: 'base',
        min: 0,
        max: 1,
        step: 0.05,
        help: 'Clearance on the post through hole, per side.',
        applies: through,
      },
      { kind: 'toggle', name: 'nutPocket', label: 'Nut pocket', help: 'Recess a hex nut pocket in the captured-nut plate.', applies: through },
      {
        kind: 'auto',
        name: 'nutAcrossFlats',
        label: 'Nut across the flats',
        from: 'iso',
        min: 2,
        max: 50,
        step: 0.1,
        help: 'Auto: the ISO 4032 nut. The pocket is this plus the hole clearance.',
        applies: nutPocketed,
      },
      {
        kind: 'auto',
        name: 'nutPocketDepth',
        label: 'Nut pocket depth',
        from: 'iso',
        min: 0.5,
        max: 25,
        step: 0.1,
        help: 'Depth to the roof. Auto: the ISO 4032 nut thickness, plus the bridging steps where it has them, so the nut seats flush.',
        applies: nutPocketed,
      },
      {
        kind: 'toggle',
        name: 'throughBoltInverted',
        label: 'Bolt from above',
        help: 'The bolt drops in from above: head in the top plate, nut or barrel in the bottom.',
        applies: (c) => c.flags.tied && bolted(c),
      },
      {
        kind: 'toggle',
        name: 'barrelExtension',
        label: 'Thread extension',
        help: 'A barrel in both plates, joined by a length of threaded rod, for a column no bolt is the length for. Off: one barrel, and a bolt that reaches it.',
        applies: chicago,
      },
      {
        kind: 'auto',
        name: 'barrelDiameter',
        label: 'Barrel diameter',
        from: 'common',
        min: 2,
        max: 40,
        step: 0.1,
        help: "Outside diameter of the Chicago bolt's barrel. No standard sets it, so measure yours.",
        applies: chicago,
      },
      {
        kind: 'number',
        name: 'barrelLength',
        label: 'Barrel length',
        unit: 'mm',
        min: 4,
        max: 100,
        step: 0.5,
        help: "The barrel's length under its head.",
        applies: chicago,
      },
      {
        kind: 'auto',
        name: 'barrelHeadDiameter',
        label: 'Barrel head diameter',
        from: 'common',
        min: 3,
        max: 60,
        step: 0.1,
        help: "The barrel's head, flat underneath. The counterbore clearance is added round it.",
        applies: chicago,
      },
      {
        kind: 'auto',
        name: 'barrelHeadHeight',
        label: 'Barrel head height',
        from: 'common',
        min: 0.5,
        max: 20,
        step: 0.1,
        help: 'Its counterbore is this deep, plus the bridging steps where it has them, so the head seats flush.',
        applies: (c) => chicago(c) && c.values.boltCounterbore,
      },
      {
        kind: 'auto',
        name: 'barrelClearance',
        label: 'Barrel clearance',
        from: 'base',
        min: 0,
        max: 1,
        step: 0.05,
        help: "Clearance between the barrel and the post's bore, per side.",
        applies: chicago,
      },
      {
        kind: 'auto',
        name: 'joinerAcrossFlats',
        label: 'Joiner across the flats',
        from: 'iso',
        min: 2,
        max: 50,
        step: 0.1,
        help: 'Auto: the ISO 4032 nut, which a coupling nut matches across the flats.',
        applies: joiner,
      },
      {
        kind: 'auto',
        name: 'joinerClearance',
        label: 'Joiner clearance',
        from: 'base',
        min: 0,
        max: 1,
        step: 0.05,
        help: 'Clearance on the hex cut, per side.',
        applies: joiner,
      },
    ],
  },
  {
    title: '3D printing',
    fields: [
      {
        kind: 'number',
        name: 'bridgeLayers',
        label: 'Bridging layers',
        unit: '',
        min: 0,
        max: 8,
        step: 1,
        help: 'Bridging steps in the roof of each recess that prints facing the bed, so a slicer bridges up to the hole; 0 for none.',
        applies: bridgeable,
      },
      {
        kind: 'number',
        name: 'bridgeLayerHeight',
        label: 'Layer height',
        unit: 'mm',
        min: 0.05,
        max: 1,
        step: 0.01,
        help: 'Height of each step: at least the layer height you print at.',
        applies: (c) => bridgeable(c) && c.values.bridgeLayers > 0,
      },
      {
        kind: 'number',
        name: 'minWeb',
        label: 'Thinnest web',
        unit: 'mm',
        min: 0,
        max: 10,
        step: 0.1,
        help: 'Refuse a frame with less material than this between two cuts, or a cut and a face; 0 for any.',
      },
    ],
  },
  {
    title: 'Panels',
    fields: [
      {
        kind: 'toggle',
        name: 'panelSeatsInPosts',
        label: 'Seat panels in the posts',
        help: 'Wall panels seat in full grooves in the posts as well as the plates. Needed for any panel.',
      },
      { kind: 'toggle', name: 'grooveFront', label: 'Front panel', help: 'A wall panel on the front edge.', applies: seated },
      { kind: 'toggle', name: 'grooveBack', label: 'Back panel', help: 'A wall panel on the back edge.', applies: seated },
      { kind: 'toggle', name: 'grooveLeft', label: 'Left panel', help: 'A wall panel on the left edge.', applies: seated },
      { kind: 'toggle', name: 'grooveRight', label: 'Right panel', help: 'A wall panel on the right edge.', applies: seated },
      { kind: 'toggle', name: 'showPanels', label: 'Show the panels', help: 'Place the panels in the assembly.', applies: panelled },
      {
        kind: 'number',
        name: 'panelGrooveWidth',
        label: 'Groove width',
        unit: 'mm',
        min: 0.5,
        max: 10,
        step: 0.1,
        help: 'Groove width, across the edge: the panel slides into this.',
        applies: panelled,
      },
      {
        kind: 'number',
        name: 'panelGrooveDepth',
        label: 'Groove depth',
        unit: 'mm',
        min: 0.5,
        max: 15,
        step: 0.1,
        help: 'Groove depth into the plate face and the post side faces.',
        applies: panelled,
      },
      {
        kind: 'auto',
        name: 'panelGrooveClearance',
        label: 'Groove clearance',
        from: 'base',
        min: 0,
        max: 1,
        step: 0.05,
        help: 'Fit clearance between panel and groove, per side.',
        applies: panelled,
      },
      {
        kind: 'number',
        name: 'panelCover',
        label: 'Cover',
        unit: 'mm',
        min: 0,
        max: 10,
        step: 0.1,
        help: 'Post and plate material left outboard of a panel.',
        applies: panelled,
      },
      {
        kind: 'toggle',
        name: 'panelFlush',
        label: 'Flush panels',
        help: 'Thicken each panel so its outer face sits flush with the plate edge.',
        applies: panelled,
      },
      {
        kind: 'toggle',
        name: 'panelLip',
        label: 'Lock panels into the posts',
        help: "An L-shaped groove in every post, and a lip down each panel end that drops into it, so a panel can't pull out of its grooves along its length. Not with flush panels.",
        applies: (c) => panelled(c) && !c.values.panelFlush,
      },
      {
        kind: 'auto',
        name: 'panelLipSize',
        label: 'Lip size',
        from: 'groove',
        min: 0.5,
        max: 7.5,
        step: 0.1,
        help: 'The lip recess, square: how far along the groove from its floor, and how far off it toward the inside.',
        applies: (c) => panelled(c) && !c.values.panelFlush && c.values.panelLip,
      },
    ],
  },
  {
    title: 'Plate splits',
    fields: [
      {
        kind: 'splits',
        name: 'splitWidths',
        label: 'Split at width posts',
        along: 'postsAlongWidth',
        help: "Split every plate at these posts along the width edges, counted from x = 0, cutting across X. Each split doubles the post's column, one under each sub-plate.",
        applies: (c) => c.values.postsAlongWidth > 0,
      },
      {
        kind: 'splits',
        name: 'splitDepths',
        label: 'Split at depth posts',
        along: 'postsAlongDepth',
        help: 'The same at the posts along the depth edges, counted from y = 0, cutting across Y.',
        applies: (c) => c.values.postsAlongDepth > 0,
      },
      {
        kind: 'toggle',
        name: 'splitPostsJoined',
        label: 'Join the split posts',
        help: 'Join each doubled pair into one post spanning both columns, which ties the sub-plates together across a butt seam. Off: a touching pair, one post under each sub-plate.',
        applies: (c) => c.flags.hasSplits,
      },
      {
        kind: 'choice',
        name: 'splitJoint',
        label: 'Joint',
        options: choices(['butt', 'Butt'], ['dovetail', 'Dovetail']),
        help: 'How sub-plates meet. Butt: square, edge to edge. Dovetail: between the post pairs, rounded dovetail tabs through the full thickness that press together from above, locked by a pair of pins along the seam.',
        applies: (c) => c.flags.hasSplits,
      },
      { kind: 'number', name: 'dovetailDepth', label: 'Tab depth', unit: 'mm', min: 1, max: 30, step: 0.5, help: 'How far the tabs interlock across the seam.', applies: dovetailed },
      { kind: 'number', name: 'dovetailNeckWidth', label: 'Neck width', unit: 'mm', min: 2, max: 60, step: 0.5, help: "A tab's width at its root, the narrowest; widened to fill the seam.", applies: dovetailed },
      { kind: 'number', name: 'dovetailAngle', label: 'Flank angle', unit: '°', min: 5, max: 45, step: 1, help: 'The flank angle from the pull direction. The steeper it is, the less the halves part before the tabs lock, and the wider the tabs.', applies: dovetailed },
      { kind: 'number', name: 'dovetailCornerRadius', label: 'Corner radius', unit: 'mm', min: 0.5, max: 10, step: 0.1, help: "The radius every corner of the tabs is rounded to, before the clearance.", applies: dovetailed },
      { kind: 'number', name: 'dovetailClearance', label: 'Clearance', unit: 'mm', min: 0, max: 1, step: 0.0025, help: "Fit clearance per side, along the whole seam: a close fit, so the tabs lock within the slack of the seam posts' bolts (0 = line to line). Calibrate this, the pin clearance and the snap to your printer before printing plates: see docs/calibration.md.", applies: dovetailed },
      { kind: 'number', name: 'dovetailChamfer', label: 'Bed chamfer', unit: 'mm', min: 0, max: 1, step: 0.05, help: "45° chamfer on the seam's edges on both faces: on the bed face against the first layers' spread, on the top a lead-in (0 = none).", applies: dovetailed },
      { kind: 'number', name: 'dovetailPinD', label: 'Pin diameter', unit: 'mm', min: 0, max: 4, step: 0.05, help: 'The pins, each in a teardrop hole along the seam at mid-thickness (0 = no pins).', applies: dovetailed },
      {
        kind: 'auto',
        name: 'dovetailPinClearance',
        label: 'Pin clearance',
        from: 'halfBase',
        min: 0,
        max: 1,
        step: 0.05,
        help: 'Clearance round each pin, per side.',
        applies: (c) => dovetailed(c) && c.values.dovetailPinD > 0,
      },
      {
        kind: 'auto',
        name: 'dovetailPinOffset',
        label: 'Pin offset',
        from: 'bolts',
        min: 0,
        max: 20,
        step: 0.1,
        help: "How far the pair of pins lies either side of the seam line, to keep the seam from folding (0 = one pin, on the line).",
        applies: (c) => dovetailed(c) && c.values.dovetailPinD > 0,
      },
      { kind: 'number', name: 'dovetailSnap', label: 'Snap', unit: 'mm', min: 0, max: 0.5, step: 0.01, help: "A ridge along each tab's end snaps into a groove in its socket as the halves press together: how far it must spring past the wall, once the tabs have locked (0 = no ridges).", applies: dovetailed },
    ],
  },
  {
    title: 'Display',
    fields: [
      {
        kind: 'number',
        name: 'explodeGap',
        label: 'Explode gap',
        unit: 'mm',
        min: 0,
        max: 200,
        step: 1,
        help: 'Vertical gap between parts in the exploded view.',
      },
    ],
  },
];

/** Every field, in the form's order. */
export const fields: readonly Field[] = groups.flatMap((group) => group.fields);

const byName = new Map<string, Field>(fields.map((field) => [field.name, field]));

/** The field for a parameter name, if it is one. */
export function fieldOf(name: string): Field | undefined {
  return byName.get(name);
}

/** Whether a field's value is built and linked: it applies, and no other parameter sets it. */
export function editable(field: Field, c: Context): boolean {
  if (field.applies && !field.applies(c)) return false;
  return field.kind !== 'number' || field.derived?.(c) === undefined;
}
