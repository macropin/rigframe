/**
 * The render cases: every part and config the suite builds.
 *
 * Each builds one shape: a single part, or an assembly as a compound.
 */
import { compound, type Shape3D } from 'brepjs';

import { calibration } from '../models/calibration.brep.js';
import { ladderParts, ladders, rigframe, type RigframeParams } from '../src/index.js';

export type CasePart =
  | 'plate'
  | 'nut_plate'
  | 'middle_plate'
  | 'post'
  | 'thin_post'
  | 'joined_post'
  | 'panel'
  | 'ladder'
  | 'assembled'
  | 'exploded';

export interface RenderCase {
  readonly name: string;
  readonly part: CasePart;
  readonly params: Partial<RigframeParams>;
  /** The sub-plate a plate part builds, or which ladder. */
  readonly index?: number;
}

/** Wall panels on all four edges, seated in the posts. */
const FLUSH: Partial<RigframeParams> = {
  panelSeatsInPosts: true,
  grooveFront: true,
  grooveBack: true,
  grooveLeft: true,
  grooveRight: true,
};
/** A width split at the single width intermediate post. */
const SPLIT: Partial<RigframeParams> = { postsAlongWidth: 1, splitWidths: [1] };
const JOIN: Partial<RigframeParams> = { splitPostsJoined: true };
/** Each doubled post left a touching pair, one under each sub-plate: joined is the default. */
const PAIR: Partial<RigframeParams> = { splitPostsJoined: false };
/** The split, dovetailed. */
const DOVE: Partial<RigframeParams> = { ...SPLIT, splitJoint: 'dovetail' };
/** A width and a depth split, crossing, dovetailed. */
const DOVE_GRID: Partial<RigframeParams> = {
  postsAlongWidth: 1,
  postsAlongDepth: 1,
  splitWidths: [1],
  splitDepths: [1],
  splitJoint: 'dovetail',
};
const GRID: Partial<RigframeParams> = { postsAlongWidth: 2, postsAlongDepth: 1 };
const THIN: Partial<RigframeParams> = { ...GRID, intermediatePostStyle: 'thin' };
/** Every post end held between ridges. */
const RIDGE: Partial<RigframeParams> = { postRebate: 'both', postRebateStyle: 'ridge' };

/**
 * A case. One that names no `intermediatePostStyle` builds block intermediates, one that
 * names no `bridgeLayers` plain recesses, and one that names no `postRebate` flat-ended posts,
 * as every case did before thin posts, bridging and rebates became the default, so its golden
 * still pins the geometry it was written for; the thin, bridged and rebated cases name theirs.
 */
const c = (name: string, part: CasePart, given: Partial<RigframeParams> = {}, index?: number): RenderCase => {
  const params: Partial<RigframeParams> = {
    intermediatePostStyle: 'block',
    bridgeLayers: 0,
    postRebate: 'none',
    ...given,
  };
  return index === undefined ? { name, part, params } : { name, part, params, index };
};
const thin: Partial<RigframeParams> = { intermediatePostStyle: 'thin' };

export const renderCases: readonly RenderCase[] = [
  // The frame exactly as it comes.
  { name: 'stock_assembled', part: 'assembled', params: {} },
  // In miniature, dovetailed and panelled: the calibration frame, as its config has it.
  { name: 'calibration_assembled', part: 'assembled', params: calibration },
  c('plate', 'plate'),
  c('post', 'post'),
  c('assembled', 'assembled'),
  c('exploded', 'exploded'),
  // Pass-through: the bottom plate is unchanged, so only the post, the nut plate and
  // the assembly differ.
  c('through_post', 'post', { postFastening: 'through' }),
  c('through_nut_plate', 'nut_plate', { postFastening: 'through' }),
  c('through_assembled', 'assembled', { postFastening: 'through' }),
  // Panelled: each nut pocket and the grooves beside it go past one another in depth, clear in plan.
  c('through_paneled_assembled', 'assembled', { ...THIN, postFastening: 'through', showPanels: true, ...FLUSH }),
  // Inverted: the counterbore moves to the top plate, the nut pocket to the bottom.
  c('through_inverted_plate', 'plate', { postFastening: 'through', throughBoltInverted: true }),
  c('through_inverted_top_plate', 'nut_plate', { postFastening: 'through', throughBoltInverted: true }),
  // Joiner: the plates are the blind mode's, so only the post and assembly change.
  c('joiner_post', 'post', { postFastening: 'joiner' }),
  c('joiner_plate', 'plate', { postFastening: 'joiner' }),
  c('joiner_assembled', 'assembled', { postFastening: 'joiner' }),
  // Inserts: the blind mode's plates, a wider hole in each post end.
  c('insert_post', 'post', { postFastening: 'insert' }),
  c('insert_assembled', 'assembled', { postFastening: 'insert' }),
  // Chicago: the bolt's plate is the blind mode's; the barrel's takes a wider hole and head.
  c('chicago_post', 'post', { postFastening: 'chicago' }),
  c('chicago_plate', 'plate', { postFastening: 'chicago' }),
  c('chicago_barrel_plate', 'nut_plate', { postFastening: 'chicago' }),
  c('chicago_inverted_bridged_plate', 'plate', { postFastening: 'chicago', throughBoltInverted: true, bridgeLayers: 2 }),
  c('chicago_assembled', 'assembled', { postFastening: 'chicago' }),
  c('chicago_no_counterbore_plate', 'nut_plate', { postFastening: 'chicago', boltCounterbore: false }),
  // With its thread extension: a barrel in both plates.
  c('chicago_extended_plate', 'plate', { postFastening: 'chicago', barrelExtension: true }),
  c('chicago_extended_two_level_assembled', 'assembled', { postFastening: 'chicago', barrelExtension: true, levels: 2 }),
  // Levels.
  c('two_level_assembled', 'assembled', { levels: 2, postFastening: 'through' }),
  c('middle_plate', 'middle_plate', { levels: 2, postFastening: 'through' }),
  c('three_level_exploded', 'exploded', { levels: 3, postFastening: 'through' }),
  c('two_level_paneled', 'assembled', {
    levels: 2,
    postFastening: 'through',
    showPanels: true,
    panelGrooveDepth: 3,
    ...FLUSH,
  }),
  // Unequal bays: a tall main bay under a short shelf, panelled per bay.
  c('unequal_bays_assembled', 'assembled', {
    bayHeights: [110, 40],
    postFastening: 'through',
    showPanels: true,
    panelGrooveDepth: 3,
    panelSeatsInPosts: true,
    grooveLeft: true,
    grooveBack: true,
  }),
  // Bridging: only a recess that prints facing the bed is stepped, and deepened by its steps.
  c('bridged_plate', 'plate', { bridgeLayers: 2 }),
  c('bridged_turned_top_plate', 'nut_plate', { bridgeLayers: 2 }),
  c('bridged_top_plate_unchanged', 'nut_plate', { postFastening: 'through', bridgeLayers: 2 }),
  c('bridged_nut_pocket_plate', 'plate', { postFastening: 'through', throughBoltInverted: true, bridgeLayers: 2 }),
  // A washer under each head: a wider, deeper counterbore, in whichever plate has the head.
  c('washer_plate', 'plate', { boltWasher: true }),
  c('washer_bridged_plate', 'plate', { boltWasher: true, bridgeLayers: 2 }),
  c('washer_through_inverted_top_plate', 'nut_plate', { boltWasher: true, postFastening: 'through', throughBoltInverted: true }),
  // Post rebates.
  c('rebate_plate', 'plate', { postRebate: 'both' }),
  c('rebate_top_plate', 'nut_plate', { postRebate: 'both' }),
  c('rebate_post', 'post', { postRebate: 'both' }),
  c('rebate_bottom_post', 'post', { postRebate: 'bottom' }),
  c('rebate_assembled', 'assembled', { postRebate: 'both' }),
  c('rebate_bottom_top_plate_unchanged', 'nut_plate', { postRebate: 'bottom' }),
  c('rebate_top_bottom_plate_unchanged', 'plate', { postRebate: 'top' }),
  c('rebate_thin_assembled', 'assembled', { ...THIN, postRebate: 'both' }),
  c('rebate_middle_plate', 'middle_plate', { levels: 2, postFastening: 'through', postRebate: 'both' }),
  c('rebate_paneled_assembled', 'assembled', { showPanels: true, postsAlongWidth: 1, postRebate: 'both', ...FLUSH }),
  c('rebate_corners_plate', 'plate', { ...GRID, postRebate: 'bottom', postRebatePosts: 'corners' }),
  c('rebate_corners_assembled', 'assembled', { ...GRID, postRebate: 'both', postRebatePosts: 'corners' }),
  // Ridges beside the posts, in place of pockets.
  c('ridge_plate', 'plate', RIDGE),
  c('ridge_top_plate', 'nut_plate', { ...RIDGE, postFastening: 'through', bridgeLayers: 2 }),
  c('ridge_middle_plate', 'middle_plate', { ...RIDGE, postRebate: 'bottom', levels: 2, postFastening: 'through' }),
  c('ridge_thin_assembled', 'assembled', { ...RIDGE, ...THIN }),
  c('ridge_paneled_assembled', 'assembled', { ...RIDGE, ...THIN, showPanels: true, ...FLUSH }),
  c('ridge_dovetail_grid_plate', 'plate', { ...RIDGE, ...DOVE_GRID, ...thin }, 0),
  // Intermediate posts and styles.
  c('intermediate_plate', 'plate', GRID),
  c('intermediate_assembled', 'assembled', GRID),
  c('thin_post', 'thin_post'),
  c('corner_outset_post', 'post', { cornerPostOutset: 2 }),
  c('corner_outset_plate', 'plate', { cornerPostOutset: 2 }),
  c('corner_outset_assembled', 'assembled', { cornerPostOutset: 2 }),
  c('thin_assembled', 'assembled', THIN),
  c('thin_plate', 'plate', THIN),
  c('thin_through_nut_plate', 'nut_plate', { ...THIN, postFastening: 'through' }),
  // Wall panels.
  c('flush_enclosed_plate', 'plate', FLUSH),
  c('flush_enclosed_assembled', 'assembled', { showPanels: true, ...FLUSH }),
  c('flush_intermediate_assembled', 'assembled', {
    showPanels: true,
    postsAlongWidth: 1,
    postsAlongDepth: 1,
    ...FLUSH,
  }),
  c('flush_enclosed_exploded', 'exploded', { showPanels: true, ...FLUSH }),
  c('panel', 'panel', { panelSeatsInPosts: true, grooveFront: true }),
  c('flush_thick_plate', 'plate', { panelFlush: true, ...FLUSH }),
  c('flush_thick_assembled', 'assembled', { showPanels: true, panelFlush: true, ...FLUSH }),
  // Locked panels: an L-shaped groove in every post, a lip down each panel end.
  c('lip_panel', 'panel', { panelSeatsInPosts: true, grooveFront: true, panelLip: true }),
  c('lip_enclosed_assembled', 'assembled', { showPanels: true, panelLip: true, postsAlongWidth: 1, ...FLUSH }),
  // Panels seated in thin posts, their columns moved out toward the edge.
  c('thin_enclosed_plate', 'plate', { ...THIN, ...FLUSH }),
  c('thin_enclosed_assembled', 'assembled', { ...THIN, showPanels: true, ...FLUSH }),
  c('thin_lip_enclosed_assembled', 'assembled', { ...THIN, showPanels: true, panelLip: true, ...FLUSH }),
  // Plate splits, the seam posts a touching pair.
  c('split_assembled', 'assembled', { ...SPLIT, ...PAIR }),
  c('split_plate_a', 'plate', SPLIT, 0),
  c('split_plate_b', 'plate', SPLIT, 1),
  c('split_depth_assembled', 'assembled', { postsAlongDepth: 1, splitDepths: [1], ...PAIR }),
  c('grid_assembled', 'assembled', { postsAlongWidth: 1, postsAlongDepth: 1, splitWidths: [1], splitDepths: [1], ...PAIR }),
  c('split_thin_assembled', 'assembled', { intermediatePostStyle: 'thin', ...SPLIT, ...PAIR }),
  c('split_through_assembled', 'assembled', { postFastening: 'through', ...SPLIT, ...PAIR }),
  c('split_joiner_assembled', 'assembled', { postFastening: 'joiner', ...SPLIT, ...PAIR }),
  c('split_two_level_assembled', 'assembled', { levels: 2, postFastening: 'through', ...SPLIT, ...PAIR }),
  // The same fastenings through the default thin posts, joined.
  c('split_through_thin_assembled', 'assembled', { postFastening: 'through', ...SPLIT, ...thin }),
  c('split_joiner_thin_assembled', 'assembled', { postFastening: 'joiner', ...SPLIT, ...thin }),
  c('split_paneled_assembled', 'assembled', {
    showPanels: true,
    panelSeatsInPosts: true,
    grooveFront: true,
    grooveBack: true,
    ...SPLIT,
    ...PAIR,
  }),
  // Joined split pairs.
  c('joined_post', 'joined_post', { ...SPLIT, ...JOIN }),
  c('joined_thin_post', 'joined_post', { intermediatePostStyle: 'thin', ...SPLIT, ...JOIN }),
  c('split_joined_assembled', 'assembled', { ...SPLIT, ...JOIN }),
  c('split_thin_joined_assembled', 'assembled', { intermediatePostStyle: 'thin', ...SPLIT, ...JOIN }),
  c('joined_no_split_assembled', 'assembled', JOIN),
  // Dovetailed split plates, the seam posts joined: the two halves of a centred split are one part, turned round.
  c('dovetail_plate_a', 'plate', DOVE, 0),
  c('dovetail_plate_b', 'plate', DOVE, 1),
  c('dovetail_top_plate', 'nut_plate', DOVE, 0),
  c('dovetail_assembled', 'assembled', DOVE),
  c('dovetail_grid_plate', 'plate', DOVE_GRID, 0),
  c('dovetail_grid_assembled', 'assembled', DOVE_GRID),
  c('dovetail_rebated_middle_plate', 'middle_plate', { ...DOVE, levels: 2, postFastening: 'through', postRebate: 'both' }, 0),
  c('dovetail_plain_plate', 'plate', { ...DOVE, dovetailPinD: 0, dovetailChamfer: 0, dovetailSnap: 0 }, 0),
  c('dovetail_no_snap_plate', 'plate', { ...DOVE, dovetailSnap: 0 }, 0),
  c('dovetail_one_pin_plate', 'plate', { ...DOVE, dovetailPinOffset: 0 }, 0),
  // The ladders its fit is calibrated with, and one for another plate and tab shape.
  c('ladder_clearance', 'ladder', {}, 0),
  c('ladder_snap', 'ladder', {}, 1),
  c('ladder_pin', 'ladder', {}, 2),
  c('ladder_pin_thick', 'ladder', { plateThickness: 10, dovetailPinD: 3, dovetailNeckWidth: 6 }, 2),
  // Short, wide tabs with steep flanks in a looser fit, the pin's clearance its own.
  c('dovetail_steep_plate', 'plate', { ...DOVE, dovetailDepth: 8, dovetailNeckWidth: 8, dovetailAngle: 45, dovetailCornerRadius: 1.5, dovetailClearance: 0.1, dovetailPinClearance: 0.3 }, 0),
  // Over the default thin posts.
  c('dovetail_thin_assembled', 'assembled', { ...DOVE, ...thin }),
  c('dovetail_grid_thin_assembled', 'assembled', { ...DOVE_GRID, ...thin }),
  // Per-face plate edge chamfer.
  c('chamfer_top_off_plate', 'plate', { plateChamferTop: false }),
  c('chamfer_bottom_off_plate', 'plate', { plateChamferBottom: false }),
  c('chamfer_off_assembled', 'assembled', { plateChamferTop: false, plateChamferBottom: false }),
  // The plate edge left square under the posts: corner and edge posts, a middle plate's two
  // faces, and split plates under a joined pair of thin posts.
  c('chamfer_at_posts_off_plate', 'plate', { plateChamferAtPosts: false, ...GRID }),
  c('chamfer_at_posts_off_middle_plate', 'middle_plate', { plateChamferAtPosts: false, levels: 2, postFastening: 'through' }),
  c('chamfer_at_posts_off_assembled', 'assembled', {
    plateChamferAtPosts: false,
    intermediatePostStyle: 'thin',
    postThin: 14,
    ...SPLIT,
    ...JOIN,
  }),
  // Bolt sizes other than M5: every fastener dimension is looked up for the size.
  c('m3_plate', 'plate', { boltDiameter: 3 }),
  c('m6_plate', 'plate', { boltDiameter: 6 }),
  c('m6_post', 'post', { boltDiameter: 6 }),
  c('m6_assembled', 'assembled', { boltDiameter: 6 }),
  c('m8_plate', 'plate', { boltDiameter: 8, plateThickness: 12 }),
  c('m6_through_nut_plate', 'nut_plate', { boltDiameter: 6, postFastening: 'through' }),
  c('m3_joiner_post', 'post', { boltDiameter: 3, postFastening: 'joiner' }),
  // Every dimension given, so no table lookup runs: the M5 figures, so this is the stock plate.
  c('manual_fastener_plate', 'plate', {
    postHoleDiameter: 4.2,
    counterboreDiameter: 9.5,
    counterboreDepth: 5,
    nutAcrossFlats: 8,
    nutPocketDepth: 4.7,
    joinerAcrossFlats: 8,
  }),
];

/** Builds a case's shape. */
export function buildCase(rc: RenderCase): Shape3D {
  const frame = rigframe(rc.params);
  switch (rc.part) {
    case 'plate':
      return frame.plate('bottom', rc.index ?? 0);
    case 'nut_plate':
      return frame.plate('top', rc.index ?? 0);
    case 'middle_plate':
      return frame.plate('middle', rc.index ?? 0);
    case 'post':
      return frame.post();
    case 'thin_post':
      return frame.thinPost();
    case 'joined_post':
      return frame.joinedPost();
    case 'panel': {
      // In place, each panel where it stands in the frame.
      const [first, ...rest] = frame.placePanels(0);
      if (!first) throw new Error('the config has no panel');
      return rest.length === 0 ? first.shape : compound([first, ...rest].map((p) => p.shape));
    }
    case 'ladder':
      return compound(ladderParts(ladders(rc.params)[rc.index ?? 0]!).map((p) => p.shape));
    case 'assembled':
      return frame.assemblyShape(0);
    case 'exploded':
      return frame.assemblyShape(frame.params.explodeGap);
  }
}
