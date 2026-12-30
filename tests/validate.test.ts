/**
 * The validate layer: every check in validate() passes for valid input and fails,
 * with its own message, for invalid input. No geometry is built: `rigframe()`
 * validates before it builds anything.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { defaults, DesignError, rigframe, settle, type RigframeParams } from '../src/index.js';

type Case = readonly [name: string, params: Partial<RigframeParams> | Record<string, unknown>, message?: string];

const THIN1 = { postsAlongWidth: 1, intermediatePostStyle: 'thin' } as const;
/** A thin post as shallow as its bolt hole allows: no counterbore, square plate edges. */
const THIN_SHALLOW = { ...THIN1, postThin: 8, boltCounterbore: false, plateChamferTop: false, plateChamferBottom: false } as const;
/** Flat-ended posts: no pocket in the plates, which rebated posts, the default, take. */
const FLAT = { postRebate: 'none' } as const;
const RIDGE = { postRebateStyle: 'ridge' } as const;
const SPLIT = { postsAlongWidth: 1, splitWidths: [1] } as const;
const DOVE = { ...SPLIT, splitJoint: 'dovetail' } as const;
const GRID = { postsAlongWidth: 1, postsAlongDepth: 1, splitWidths: [1], splitDepths: [1] } as const;
/** One wall panel, on the front. */
const PANEL = { grooveFront: true, panelSeatsInPosts: true } as const;
/** Pass-through, its panel groove wide enough to come beside the corner posts' nut pockets. */
const NEAR = { ...PANEL, postFastening: 'through', panelCover: 2, panelGrooveWidth: 5 } as const;
const INSERT = { postFastening: 'insert' } as const;
const CHICAGO = { postFastening: 'chicago' } as const;
const EXTENDED = { ...CHICAGO, barrelExtension: true } as const;
const MIDDLE = { levels: 2, postFastening: 'through', boltCounterbore: false, nutPocket: false } as const;

/** [name, params, the message expected; none = it passes]. */
const cases: readonly Case[] = [
  ['defaults_ok', {}],
  ['small_valid_box_ok', { boxWidth: 120, boxDepth: 120, boxHeight: 90 }],
  ['corner_radius_too_big', { plateCornerRadius: 200 }, 'plateCornerRadius is too large'],
  // From a config file or plain JavaScript, whose types nothing checks.
  ['bare_split_width', { splitWidths: 1 as unknown as number[] }, 'splitWidths must be a list, in square brackets, not 1'],
  ['bare_split_depth', { splitDepths: 1 as unknown as number[] }, 'splitDepths must be a list'],
  ['bare_bay_height', { bayHeights: 80 as unknown as number[] }, 'bayHeights must be a list'],
  ['list_of_text', { bayHeights: ['50', '60'], postFastening: 'through' }, 'bayHeights must be a list of numbers, not ["50","60"]'],
  ['unknown_name', { boxWdith: 300 }, 'boxWdith is not a parameter: did you mean boxWidth?'],
  ['unknown_name_by_its_case', { boltdiameter: 4 }, 'boltdiameter is not a parameter: did you mean boltDiameter?'],
  ['unknown_name_every_object_has', { toString: 1 }, 'toString is not a parameter'],
  ['number_as_text', { boxWidth: '300' }, 'boxWidth must be a finite number, not "300"'],
  ['number_null', { panelCover: null }, 'panelCover must be a finite number, not null'],
  ['number_nan', { boxWidth: NaN }, 'boxWidth must be a finite number, not NaN'],
  ['number_infinite', { boxWidth: Infinity }, 'boxWidth must be a finite number, not Infinity'],
  ['number_looked_up_as_text', { postThin: 'auto' }, 'postThin must be a finite number, not "auto"'],
  ['switch_as_text', { boltCounterbore: 'false' }, 'boltCounterbore must be true or false, not "false"'],
  ['choice_not_text', { postFastening: true }, 'postFastening must be "blind", "insert", "through", "chicago" or "joiner"'],
  ['box_too_short', { boxHeight: 10, plateThickness: 8 }, 'boxHeight must be greater'],
  ['width_too_small', { boxWidth: 40 }, 'boxWidth too small'],
  ['depth_too_small', { boxDepth: 40 }, 'boxDepth too small'],
  ['post_smaller_than_hole', { postSize: 3 }, 'postSize must exceed'],
  // Rounded corner post: posts sit flush, so its radius is the plate corner radius.
  ['rounded_needs_radius', { plateCornerRadius: 0 }, 'the rounded corner post needs a positive radius'],
  [
    'rounded_radius_too_big',
    { postSize: 8, cornerInnerChamfer: 4, plateCornerRadius: 16 },
    'plateCornerRadius must be at most postSize',
  ],
  ['corner_chamfer_negative', { cornerInnerChamfer: -1 }, 'cornerInnerChamfer must be non-negative'],
  ['corner_chamfer_too_big', { cornerInnerChamfer: 25 }, 'cornerInnerChamfer must be less than the post size'],
  // The facet must clear the counterbore seat: with postSize 20 the bound is
  // 20 - √2 * 9.5 / 2 ≈ 13.28, so 12 clears and 16 cuts the seat.
  ['corner_chamfer_clears_bore', { cornerInnerChamfer: 12 }],
  ['corner_chamfer_hits_bore', { cornerInnerChamfer: 16 }, 'would cut into the bolt bore'],
  // Outboard corner columns.
  ['corner_outset_ok', { cornerPostOutset: 3 }],
  ['corner_outset_negative', { cornerPostOutset: -1 }, 'cornerPostOutset must be non-negative'],
  // 4 leaves the column 6 from the edge: the counterbore reaches past the R12 arc.
  ['corner_outset_breaks_corner', { cornerPostOutset: 4 }, 'break out through the rounded plate corner'],
  // 6 leaves it 4 from the edge, inside the counterbore's own radius.
  ['corner_outset_off_the_post', { cornerPostOutset: 6 }, "breach the post's outer faces"],
  // Dimensional checks.
  ['base_tolerance_ok', { baseTolerance: 0.3 }],
  ['base_tolerance_negative', { baseTolerance: -0.1 }, 'baseTolerance must be non-negative'],
  ['plate_thickness_zero', { plateThickness: 0 }, 'plateThickness must be positive'],
  ['plate_chamfer_too_big', { plateEdgeChamfer: 10 }, 'plateEdgeChamfer must be between'],
  // The chamfer runs round the plate's corners, inside their radius.
  ['corner_radius_at_the_chamfer', { plateCornerRadius: 1.5 }, 'plateCornerRadius must exceed plateEdgeChamfer'],
  ['corner_radius_at_the_chamfer_one_face', { plateCornerRadius: 1.5, plateChamferTop: false }, 'plateCornerRadius must exceed plateEdgeChamfer'],
  ['corner_radius_past_the_chamfer_ok', { plateCornerRadius: 1.6 }],
  ['corner_radius_no_chamfer_ok', { plateCornerRadius: 1, plateEdgeChamfer: 0 }],
  ['corner_radius_no_chamfered_face_ok', { plateCornerRadius: 1, plateChamferTop: false, plateChamferBottom: false }],
  ['engagement_too_deep', { boltEngagement: 80 }, 'boltEngagement is too deep'],
  ['engagement_zero', { boltEngagement: 0 }, 'boltEngagement must be positive'],
  ['bolt_clearance_negative', { boltClearance: -4 }, 'boltClearance must be non-negative'],
  ['bolt_clearance_none_ok', { boltClearance: 0 }],
  ['post_hole_zero', { postHoleDiameter: 0 }, 'postHoleDiameter must be positive'],
  ['post_hole_wide_as_the_bolt', { postHoleDiameter: 5 }, 'postHoleDiameter must be positive and less than boltDiameter'],
  ['through_ignores_the_post_hole_ok', { postFastening: 'through', postHoleDiameter: 5 }],
  ['counterbore_too_deep', { counterboreDepth: 10 }, 'counterboreDepth must be less than plateThickness'],
  ['counterbore_depth_zero', { counterboreDepth: 0, bridgeLayers: 0 }, 'counterboreDepth must be positive'],
  ['no_counterbore_ignores_its_depth_ok', { boltCounterbore: false, counterboreDepth: 0 }],
  ['counterbore_too_small', { counterboreDiameter: 3 }, 'counterboreDiameter must exceed'],
  ['counterbore_clearance_negative', { counterboreClearance: -3 }, 'counterboreClearance must be non-negative'],
  ['m3_ok', { boltDiameter: 3 }],
  ['m6_ok', { ...FLAT, boltDiameter: 6 }],
  ['m8_counterbore_needs_a_thicker_plate', { boltDiameter: 8 }, 'counterboreDepth must be less than plateThickness'],
  ['m8_thicker_plate_ok', { boltDiameter: 8, plateThickness: 12 }],
  ['untabulated_bolt_size', { boltDiameter: 9 }, 'boltDiameter 9 is not in the ISO tables'],
  [
    'untabulated_bolt_size_given_every_dimension_ok',
    {
      boltDiameter: 9,
      postHoleDiameter: 7.8,
      counterboreDiameter: 15,
      counterboreDepth: 6,
      nutAcrossFlats: 14,
      nutPocketDepth: 7,
      joinerAcrossFlats: 14,
      postSize: 26,
      plateCornerRadius: 12,
      plateThickness: 10,
      cornerInnerChamfer: 6,
    },
  ],
  [
    'bolt_diameter_negative',
    {
      boltDiameter: -9,
      postHoleDiameter: 7.8,
      counterboreDiameter: 15,
      counterboreDepth: 6,
      nutAcrossFlats: 14,
      nutPocketDepth: 7,
      joinerAcrossFlats: 14,
      postSize: 26,
      plateCornerRadius: 12,
      plateThickness: 10,
      cornerInnerChamfer: 6,
    },
    'boltDiameter must be positive',
  ],
  // Gradual bridging.
  ['bridge_ok', { bridgeLayers: 2 }],
  ['bridge_layers_negative', { bridgeLayers: -1 }, 'bridgeLayers must be a non-negative whole number'],
  ['bridge_layers_fractional', { bridgeLayers: 1.5 }, 'bridgeLayers must be a non-negative whole number'],
  ['bridge_height_zero', { bridgeLayers: 2, bridgeLayerHeight: 0 }, 'bridgeLayerHeight must be positive'],
  // A looked-up recess is deepened by its steps; given, it must hold them: 6 mm doesn't fit in 5.
  ['bridge_deepens_past_the_plate', { bridgeLayers: 2, bridgeLayerHeight: 3 }, 'counterboreDepth must be less than plateThickness (unset'],
  ['bridge_deeper_than_cbore', { counterboreDepth: 5, bridgeLayers: 2, bridgeLayerHeight: 3 }, 'deeper than the counterbore'],
  ['bridge_all_of_cbore', { counterboreDepth: 5, bridgeLayers: 2, bridgeLayerHeight: 2.5 }, 'deeper than the counterbore'],
  // Inverted, the nut pocket is on the underside: 5 mm doesn't fit in 4.7.
  [
    'bridge_deeper_than_nut_pocket',
    { ...FLAT, postFastening: 'through', throughBoltInverted: true, nutPocketDepth: 4.7, bridgeLayers: 2, bridgeLayerHeight: 2.5 },
    'deeper than the nut pocket',
  ],
  // The head above isn't bridged, so its counterbore needn't hold the steps.
  [
    'bridge_not_the_head_above_ok',
    { ...FLAT, postFastening: 'through', throughBoltInverted: true, counterboreDepth: 0.5, bridgeLayers: 2 },
  ],
  // With no recess facing down there is nothing to bridge.
  ['bridge_inert_without_recess_ok', { boltCounterbore: false, bridgeLayers: 2, bridgeLayerHeight: 3 }],
  // A nut pocket and a panel groove, cut from the plate's two faces, may each go past the
  // other's floor while they are apart in plan, as the stock sizes are at every post.
  ['nut_pocket_beside_groove_ok', { ...PANEL, postFastening: 'through' }],
  ['nut_pocket_beside_groove_inverted_ok', { ...PANEL, postFastening: 'through', throughBoltInverted: true }],
  ['nut_pocket_beside_groove_thin_ok', { ...PANEL, ...THIN1, postFastening: 'through' }],
  ['nut_pocket_beside_groove_block_ok', { ...PANEL, ...THIN1, intermediatePostStyle: 'block', postFastening: 'through' }],
  // A groove 7 in from the edge comes within 3 of a corner column across the wall, so the pocket's
  // corners, 4.79 out, reach it once it comes within 3.73 along the wall.
  ['nut_pocket_just_clear_of_groove_ok', { ...NEAR, panelGrooveDepth: 6.26 }],
  ['nut_pocket_reaches_groove', { ...NEAR, panelGrooveDepth: 6.28 }, 'nut pocket and panel groove would overlap'],
  // The same in plan, but with plate left between their floors: 4.7 and 6.28 in 11.
  ['nut_pocket_above_groove_ok', { ...NEAR, panelGrooveDepth: 6.28, plateThickness: 11 }],
  ['nut_pocket_above_groove_too_thin', { ...NEAR, panelGrooveDepth: 6.28, plateThickness: 10.9 }, 'nut pocket and panel groove would overlap'],
  // Nothing to reach: no pocket, or a cap bolt in each plate.
  ['groove_no_nut_pocket_ok', { ...NEAR, panelGrooveDepth: 6.28, nutPocket: false }],
  // Washers.
  ['washer_ok', { ...FLAT, boltWasher: true }],
  ['washer_thin_posts_ok', { ...FLAT, boltWasher: true, postsAlongWidth: 1 }],
  ['washer_no_counterbore_ok', { boltWasher: true, boltCounterbore: false }],
  ['washer_thickness_zero', { boltWasher: true, washerThickness: 0 }, 'washerThickness must be positive'],
  ['washer_too_small', { boltWasher: true, washerDiameter: 5.3 }, 'washerDiameter must exceed the bolt hole diameter'],
  ['washer_wider_than_cbore', { boltWasher: true, counterboreDiameter: 9.5 }, 'counterboreDiameter must be at least washerDiameter'],
  ['washer_no_clearance_ok', { ...FLAT, boltWasher: true, counterboreDiameter: 10 }],
  ['washer_off_unchecked_ok', { washerThickness: 0, washerDiameter: 1 }],
  ['washer_m6_needs_a_thicker_plate', { boltWasher: true, boltDiameter: 6 }, 'plus washerThickness with boltWasher'],
  ['washer_m6_thicker_plate_ok', { boltWasher: true, boltDiameter: 6, plateThickness: 10 }],
  ['washer_over_rebate', { boltWasher: true, postRebate: 'both' }, 'the post rebate and the head counterbore would meet'],
  // The rebates it meets are the default, so the message says how to do without the pocket.
  ['washer_over_default_rebate', { boltWasher: true }, "set postRebateStyle: 'ridge'"],
  ['washer_beside_ridges_ok', { boltWasher: true, postRebateStyle: 'ridge' }],
  ['washer_over_default_rebate_thicker_plate_ok', { boltWasher: true, plateThickness: 10 }],
  // Post rebates.
  ['rebate_ok', { postRebate: 'both' }],
  ['rebate_m6_bridged', { postRebate: 'both', boltDiameter: 6 }, 'counterboreDepth or bridgeLayers'],
  ['rebate_m6_unbridged_ok', { postRebate: 'both', boltDiameter: 6, bridgeLayers: 0 }],
  ['rebate_invalid', { postRebate: 'middle' }, 'postRebate must be'],
  ['rebate_depth_zero', { postRebate: 'both', postRebateDepth: 0 }, 'postRebateDepth must be positive'],
  [
    'rebate_clearance_negative',
    { postRebate: 'both', postRebateClearance: -0.1 },
    'postRebateClearance must be non-negative',
  ],
  [
    'rebate_deeper_than_plate',
    { postRebate: 'both', postRebateDepth: 9 },
    'postRebateDepth must be less than plateThickness',
  ],
  // 4 + 5 mm of recess in an 8 mm plate.
  ['rebate_meets_counterbore', { postRebate: 'both', postRebateDepth: 4 }, 'rebate and the head counterbore'],
  [
    'rebate_meets_nut_pocket',
    { postRebate: 'both', postFastening: 'through', boltCounterbore: false, postRebateDepth: 4.5 },
    'rebate and the nut pocket',
  ],
  // A middle plate is rebated on both faces: 2 x 4.2 mm in an 8 mm plate.
  [
    'rebate_meets_itself_in_a_middle_plate',
    { ...MIDDLE, postRebate: 'both', postRebateDepth: 4.2 },
    'both faces of a middle plate',
  ],
  ['rebate_posts_invalid', { postRebate: 'both', postRebatePosts: 'edges' }, 'postRebatePosts must be'],
  ['rebate_corners_ok', { postRebate: 'both', postRebatePosts: 'corners', postsAlongWidth: 2 }],
  ['rebate_one_end_in_a_middle_plate_ok', { ...MIDDLE, postRebate: 'top', postRebateDepth: 4.2 }],
  // Ridges beside the posts, in place of pockets: they take nothing from the plate.
  ['rebate_style_invalid', { postRebateStyle: 'groove' }, 'postRebateStyle must be'],
  ['ridge_ok', { ...RIDGE }],
  ['ridge_m6_bridged_ok', { ...RIDGE, boltDiameter: 6 }],
  ['ridge_pocket_depth_inert_ok', { ...RIDGE, postRebateDepth: 9 }],
  ['ridge_off_unchecked_ok', { ...RIDGE, postRebate: 'none', postRebateRidgeWidth: 0 }],
  ['ridge_clearance_negative', { ...RIDGE, postRebateClearance: -0.1 }, 'postRebateClearance must be non-negative'],
  ['ridge_height_zero', { ...RIDGE, postRebateRidgeHeight: 0 }, 'postRebateRidgeHeight must be positive'],
  ['ridge_taller_than_a_bay', { ...RIDGE, postRebateRidgeHeight: 154 }, 'less than the clear height of every bay'],
  ['ridge_width_zero', { ...RIDGE, postRebateRidgeWidth: 0 }, 'postRebateRidgeWidth must be positive'],
  // A middle plate prints on one face, so its ridges stand on the other alone.
  ['ridge_both_faces_of_a_middle_plate', { ...MIDDLE, ...RIDGE }, 'no flat face to print on'],
  ['ridge_one_face_of_a_middle_plate_ok', { ...MIDDLE, ...RIDGE, postRebate: 'top' }],
  // A corner post's side face is 20 - 12 long, and the ridge starts past the 1.5 edge chamfer: no
  // less than the width of its foot, its height and crest together, is left.
  ['ridge_corner_face_ok', { ...RIDGE, cornerInnerChamfer: 12, postRebateRidgeWidth: 5 }],
  ['ridge_corner_face_too_short', { ...RIDGE, cornerInnerChamfer: 12, postRebateRidgeWidth: 5.1 }, 'no room for a ridge beside the corner posts'],
  // Panelled, it starts at the groove's inner wall, 5 in.
  ['ridge_beside_panel_ok', { ...RIDGE, ...PANEL, cornerInnerChamfer: 12.7 }],
  ['ridge_beside_panel_too_short', { ...RIDGE, ...PANEL, cornerInnerChamfer: 12.8 }, 'no room for a ridge beside the corner posts'],
  ['ridge_thin_post_too_short', { ...RIDGE, ...THIN1, cornerInnerChamfer: 4, postThin: 13, postRebateRidgeWidth: 10.5 }, 'no room for a ridge beside the intermediate posts'],
  ['ridge_corners_only_ok', { ...RIDGE, ...THIN1, cornerInnerChamfer: 4, postThin: 13, postRebateRidgeWidth: 10.5, postRebatePosts: 'corners' }],
  // Posts 22.7 apart leave exactly a ridge and its clearance each side between them.
  ['ridge_between_posts_ok', { ...RIDGE, boxWidth: 65.4, postsAlongWidth: 1 }],
  ['ridge_fouls_the_next_post', { ...RIDGE, boxWidth: 65.2, postsAlongWidth: 1 }, 'a ridge beside one post would foul the next'],
  // Pass-through fasteners.
  ['through_ok', { postFastening: 'through' }],
  ['through_ignores_engagement', { postFastening: 'through', boltEngagement: 80 }],
  ['fastening_invalid', { postFastening: 'welded' }, 'postFastening must be'],
  [
    'rod_clearance_negative',
    { postFastening: 'through', tieRodClearance: -0.1 },
    'tieRodClearance must be non-negative',
  ],
  ['rod_bore_too_big', { postFastening: 'through', tieRodClearance: 12 }, 'tie-rod through hole is too large'],
  [
    'nut_pocket_too_deep',
    { ...FLAT, postFastening: 'through', nutPocketDepth: 10 },
    'nutPocketDepth must be less than plateThickness',
  ],
  ['nut_too_small', { postFastening: 'through', nutAcrossFlats: 4 }, 'nutAcrossFlats must exceed boltDiameter'],
  ['nut_only_matches_the_bolt', { postFastening: 'through', nutAcrossFlats: 5 }, 'nutAcrossFlats must exceed boltDiameter'],
  ['nut_just_clears_the_bolt_ok', { postFastening: 'through', nutAcrossFlats: 5.2 }],
  ['through_inverted_ok', { postFastening: 'through', throughBoltInverted: true }],
  ['inverted_inert_on_blind_ok', { throughBoltInverted: true }],
  // Joiner fasteners.
  ['joiner_ok', { postFastening: 'joiner' }],
  ['joiner_ignores_engagement', { postFastening: 'joiner', boltEngagement: 80 }],
  [
    'joiner_clearance_negative',
    { postFastening: 'joiner', joinerClearance: -0.1 },
    'joinerClearance must be non-negative',
  ],
  ['joiner_af_too_small', { postFastening: 'joiner', joinerAcrossFlats: 4 }, 'joinerAcrossFlats must exceed'],
  ['joiner_hex_too_big', { postFastening: 'joiner', joinerAcrossFlats: 20 }, 'joiner hex cut is too large'],
  // The M5 joiner's hex cut is 9.70 across its corners.
  ['joiner_thin_ok', { postFastening: 'joiner', ...THIN1 }],
  ['joiner_thin_too_narrow', { postFastening: 'joiner', ...THIN1, postThin: 9.6 }, 'postThin too small for the bore'],
  ['joiner_single_level_only', { levels: 2, postFastening: 'joiner' }, 'multiple levels require'],
  // Threaded inserts.
  ['insert_ok', { ...INSERT }],
  ['insert_thin_ok', { ...INSERT, ...THIN1 }],
  ['insert_panelled_thin_ok', { ...INSERT, ...THIN1, ...PANEL }],
  ['insert_ignores_the_post_hole_ok', { ...INSERT, postHoleDiameter: 5 }],
  // The M5 insert is 9.5 long, and its hole takes 1 more.
  ['insert_shallow_ok', { ...INSERT, boltEngagement: 10.5 }],
  ['insert_too_shallow', { ...INSERT, boltEngagement: 10.4 }, 'boltEngagement is too shallow for the insert: it needs 10.5'],
  ['insert_engagement_too_deep', { ...INSERT, boltEngagement: 80 }, 'boltEngagement is too deep'],
  ['insert_length_zero', { ...INSERT, insertLength: 0 }, 'insertLength must be positive'],
  ['insert_passes_the_plate_hole', { ...INSERT, insertHoleDiameter: 5.3 }, 'insertHoleDiameter must exceed the bolt hole diameter'],
  ['insert_caught_by_the_plate_ok', { ...INSERT, insertHoleDiameter: 5.4 }],
  ['insert_wider_than_the_post', { ...INSERT, insertHoleDiameter: 20 }, 'postSize must exceed insertHoleDiameter'],
  ['insert_off_unchecked_ok', { insertHoleDiameter: 1, insertLength: 0 }],
  ['insert_single_level_only', { levels: 2, ...INSERT }, 'multiple levels require'],
  ['insert_untabulated', { ...INSERT, boltDiameter: 12, plateThickness: 16 }, 'boltDiameter 12 is not in the table of heat-set inserts'],
  ['insert_untabulated_given_ok', { ...INSERT, boltDiameter: 12, plateThickness: 16, cornerInnerChamfer: 4, insertHoleDiameter: 14, insertLength: 12 }],
  ['no_insert_untabulated_ok', { boltDiameter: 12, plateThickness: 16, cornerInnerChamfer: 4 }],
  // Chicago bolts.
  ['chicago_ok', { ...CHICAGO }],
  ['chicago_inverted_ok', { ...CHICAGO, throughBoltInverted: true }],
  ['chicago_extended_ok', { ...EXTENDED }],
  ['chicago_ignores_engagement', { ...CHICAGO, boltEngagement: 80 }],
  ['chicago_levels_ok', { ...CHICAGO, levels: 2 }],
  ['chicago_extended_levels_ok', { ...EXTENDED, levels: 2 }],
  ['chicago_washer_ok', { ...CHICAGO, ...FLAT, boltWasher: true }],
  ['barrel_no_wider_than_the_bolt', { ...CHICAGO, barrelDiameter: 5 }, 'barrelDiameter must exceed boltDiameter'],
  ['barrel_clearance_negative', { ...CHICAGO, barrelClearance: -0.1 }, 'barrelClearance must be non-negative'],
  ['barrel_too_wide_for_the_post', { ...CHICAGO, boltCounterbore: false, barrelDiameter: 19.6 }, "the barrel's bore is too large for the post"],
  ['barrel_head_height_zero', { ...CHICAGO, barrelHeadHeight: 0 }, 'barrelHeadHeight must be positive'],
  ['barrel_head_proud_ok', { ...CHICAGO, boltCounterbore: false, barrelHeadHeight: 0 }],
  ['barrel_head_too_deep', { ...CHICAGO, ...FLAT, barrelHeadHeight: 8 }, 'barrelHeadHeight is too deep for the plate'],
  ['barrel_head_over_rebate', { ...CHICAGO, barrelHeadHeight: 6 }, "the post rebate and the barrel head's counterbore would meet"],
  ['barrel_head_beside_ridges_ok', { ...CHICAGO, ...RIDGE, barrelHeadHeight: 6 }],
  // Its plate hole is 6.8.
  ['barrel_head_through_its_hole', { ...CHICAGO, barrelHeadDiameter: 6.8 }, "barrelHeadDiameter must exceed the barrel's plate hole"],
  ['barrel_head_catches_ok', { ...CHICAGO, barrelHeadDiameter: 7 }],
  // The extension leaves no bolt head, so its counterbore and washer aren't checked.
  ['extended_ignores_the_bolt_head_ok', { ...EXTENDED, counterboreDepth: 10, counterboreDiameter: 1, boltWasher: true }],
  ['chicago_checks_the_bolt_head', { ...CHICAGO, counterboreDepth: 10 }, 'counterboreDepth must be less than plateThickness'],
  ['barrel_too_short', { ...CHICAGO, barrelLength: 4.9 }, 'barrelLength must be at least boltDiameter'],
  ['barrel_shortest_ok', { ...CHICAGO, barrelLength: 5 }],
  // From its seat 4 in, 4 of plate and a 14 bay.
  ['barrel_fills_the_bay_ok', { ...CHICAGO, boxHeight: 30, barrelLength: 18 }],
  ['barrel_reaches_the_next_plate', { ...CHICAGO, boxHeight: 30, barrelLength: 18.1 }, 'barrelLength is too long: the barrel would reach the next plate (18 at most)'],
  // Above, the barrel stands in the top bay; inverted, in the bottom one; extended, in both.
  ['barrel_in_the_tall_bay_ok', { ...CHICAGO, bayHeights: [10, 60] }],
  ['barrel_in_the_short_bay', { ...CHICAGO, bayHeights: [10, 60], throughBoltInverted: true }, 'the barrel would reach the next plate (14 at most)'],
  ['barrels_in_a_short_bay', { ...EXTENDED, bayHeights: [10, 60] }, 'the barrel would reach the next plate (14 at most)'],
  // 48 between the plates' faces, less the two seats: 40 between the heads.
  ['barrels_meet', { ...EXTENDED, boxHeight: 48 }, 'the barrels would meet'],
  ['barrels_apart_ok', { ...EXTENDED, boxHeight: 48.1 }],
  // An M5 head's counterbore is 13 across: a thin post must be 3 deeper, for the edge chamfers.
  ['chicago_thin_too_shallow', { ...CHICAGO, ...THIN1, postThin: 16 }, 'breach the plate edge'],
  ['chicago_thin_ok', { ...CHICAGO, ...THIN1, postThin: 16.1 }],
  ['chicago_panelled_ok', { ...CHICAGO, ...PANEL }],
  // The groove is 3 from the corner column across the wall and 3.73 along it: 4.79 away. In
  // depth, 4 of seat and 6.27 of groove pass one another in the plate.
  ['barrel_head_reaches_groove', { ...NEAR, ...CHICAGO, panelGrooveDepth: 6.27 }, 'barrel counterbore and panel groove would overlap'],
  ['barrel_head_above_groove_ok', { ...NEAR, ...CHICAGO, panelGrooveDepth: 6.27, plateThickness: 11 }],
  ['barrel_reaches_groove', { ...NEAR, ...CHICAGO, panelGrooveDepth: 9, plateThickness: 14 }, 'a panel groove would reach the barrel'],
  ['chicago_untabulated', { ...CHICAGO, boltDiameter: 3 }, 'boltDiameter 3 is not in the table of Chicago bolts'],
  ['chicago_untabulated_given_ok', { ...CHICAGO, boltDiameter: 3, barrelDiameter: 4.5, barrelHeadDiameter: 8, barrelHeadHeight: 1.5 }],
  // Multiple levels.
  ['levels_ok', { levels: 2, postFastening: 'through' }],
  ['levels_zero', { levels: 0 }, 'levels must be at least 1'],
  ['levels_fractional', { levels: 1.5, postFastening: 'through' }, 'levels must be a whole number'],
  ['levels_need_through', { levels: 2 }, 'multiple levels require'],
  ['levels_too_tall', { levels: 25, postFastening: 'through' }, 'boxHeight is too small for this many levels'],
  // Unequal bays set levels and boxHeight; given as well, they must agree.
  ['bays_ok', { bayHeights: [110, 40], postFastening: 'through' }],
  ['bays_agree_ok', { bayHeights: [110, 40], levels: 2, boxHeight: 174, postFastening: 'through' }],
  ['bays_levels_mismatch', { bayHeights: [110, 40], levels: 3, postFastening: 'through' }, 'levels (3) must match bayHeights'],
  [
    'bays_box_height_mismatch',
    { bayHeights: [110, 40], boxHeight: 170, postFastening: 'through' },
    'boxHeight (170) must match bayHeights',
  ],
  ['bay_not_positive', { bayHeights: [110, 0], postFastening: 'through' }, 'every bayHeights entry must be positive'],
  ['bays_need_through', { bayHeights: [110, 40] }, 'multiple levels require'],
  // The shortest bay bounds a blind bolt's engagement.
  ['one_short_bay_ok', { bayHeights: [40] }],
  ['one_bay_too_short_for_engagement', { bayHeights: [30] }, 'boltEngagement is too deep'],
  [
    'middle_groove_clash',
    {
      levels: 2,
      postFastening: 'through',
      nutPocket: false,
      panelSeatsInPosts: true,
      grooveFront: true,
      panelGrooveDepth: 5,
    },
    'panel grooves on both faces',
  ],
  // Intermediate posts.
  ['intermediate_ok', { postsAlongWidth: 2, postsAlongDepth: 1 }],
  ['posts_width_negative', { postsAlongWidth: -1 }, 'postsAlongWidth must be a non-negative'],
  ['posts_width_fractional', { postsAlongWidth: 1.5 }, 'postsAlongWidth must be a non-negative whole number'],
  ['posts_width_overlap', { postsAlongWidth: 20 }, 'postsAlongWidth too high'],
  ['posts_depth_overlap', { postsAlongDepth: 20 }, 'postsAlongDepth too high'],
  // Thin intermediate style.
  ['thin_ok', { postsAlongWidth: 2, intermediatePostStyle: 'thin' }],
  ['thin_style_invalid', { postsAlongWidth: 1, intermediatePostStyle: 'wedge' }, 'intermediatePostStyle must be'],
  ['post_thin_too_big', { ...THIN1, postThin: 30 }, 'postThin must be between 0 and postSize'],
  ['thin_through_ok', { ...THIN1, postFastening: 'through' }],
  ['thin_narrower_than_pilot', { ...THIN1, postThin: 4 }, 'postThin too small for the bore'],
  // The column is postThin/2 from the edge: the 9.5 counterbore and two 1.5 edge chamfers need over 12.5.
  ['thin_breaches_plate_edge', { ...THIN1, postThin: 12 }, 'breach the plate edge'],
  ['thin_unchamfered_edge_ok', { ...THIN1, postThin: 12, plateChamferTop: false, plateChamferBottom: false }],
  // With no counterbore, the widest cut is the M5 nut pocket, 9.58 across its corners.
  [
    'thin_breaches_plate_edge_at_nut',
    { ...THIN1, postThin: 9.5, postFastening: 'through', boltCounterbore: false, plateChamferTop: false, plateChamferBottom: false },
    'breach the plate edge',
  ],
  [
    'thin_no_nut_pocket_ok',
    { ...THIN1, postThin: 9.5, postFastening: 'through', boltCounterbore: false, nutPocket: false, plateChamferTop: false, plateChamferBottom: false },
  ],
  // Left unset, postThin is postSize - cornerInnerChamfer/2: 13.5 here, short of the 9.5
  // counterbore and two 2.5 edge chamfers. The message says where the depth came from, and
  // offers the block style, which the default thin one may surprise.
  [
    'thin_from_corner_breaches_plate_edge',
    { ...THIN1, plateEdgeChamfer: 2.5, cornerInnerChamfer: 13 },
    "breach the plate edge or its chamfer (need postThin > the widest plate cut + 2 * plateEdgeChamfer) (unset, postThin is postSize - cornerInnerChamfer / 2; or set intermediatePostStyle: 'block')",
  ],
  ['thin_from_corner_block_ok', { postsAlongWidth: 1, intermediatePostStyle: 'block', plateEdgeChamfer: 2.5, cornerInnerChamfer: 13 }],
  ['thin_given_clears_plate_edge_ok', { ...THIN1, plateEdgeChamfer: 2.5, cornerInnerChamfer: 13, postThin: 15 }],
  // Wall panels.
  ['flush_ok', { panelSeatsInPosts: true, grooveFront: true, showPanels: true }],
  ['grooves_need_seats', { grooveFront: true }, 'wall panels require panelSeatsInPosts'],
  [
    'groove_too_deep',
    { panelSeatsInPosts: true, grooveFront: true, panelGrooveDepth: 10 },
    'panelGrooveDepth must be between 0 and the plate thickness',
  ],
  ['groove_width_zero', { panelSeatsInPosts: true, panelGrooveWidth: 0 }, 'panelGrooveWidth must be positive'],
  ['flush_thin_ok', { panelSeatsInPosts: true, ...THIN1, grooveFront: true, showPanels: true }],
  ['flush_thin_lip_ok', { panelSeatsInPosts: true, ...THIN1, grooveFront: true, showPanels: true, panelLip: true }],
  ['flush_thin_style_no_posts_ok', { panelSeatsInPosts: true, intermediatePostStyle: 'thin', grooveFront: true }],
  ['flush_cover_too_big', { panelSeatsInPosts: true, panelCover: 10 }, 'panelCover + panelGrooveWidth must fit'],
  [
    'panel_clearance_negative',
    { panelSeatsInPosts: true, panelGrooveClearance: -0.1 },
    'panelGrooveClearance must be non-negative',
  ],
  [
    'panel_no_thickness',
    { panelSeatsInPosts: true, panelGrooveClearance: 2 },
    'panelGrooveWidth must exceed twice the clearance',
  ],
  ['flush_thick_ok', { panelSeatsInPosts: true, panelFlush: true, grooveFront: true, showPanels: true }],
  ['flush_without_seats', { panelFlush: true }, 'panelFlush requires panelSeatsInPosts'],
  // Locked panels.
  ['lip_ok', { panelSeatsInPosts: true, grooveFront: true, showPanels: true, panelLip: true }],
  ['lip_without_seats', { panelLip: true }, 'panelLip requires panelSeatsInPosts'],
  ['lip_flush', { panelSeatsInPosts: true, grooveFront: true, panelLip: true, panelFlush: true }, 'panelLip does not support panelFlush'],
  ['lip_no_length', { panelSeatsInPosts: true, panelLip: true, panelLipSize: 0.4 }, 'panelLipSize must exceed twice panelGrooveClearance'],
  ['lip_no_shoulder', { panelSeatsInPosts: true, panelLip: true, panelLipSize: 4 }, 'panelLipSize must exceed twice panelGrooveClearance'],
  ['lip_past_post_centre', { panelSeatsInPosts: true, panelLip: true, panelLipSize: 3.5, panelCover: 4 }, 'panelCover + panelGrooveWidth + panelLipSize must fit'],
  // The shoulder reaches 2 + 3 + 3.5 in from the corner post's face, the chamfer's line 20 + 20 - c.
  ['lip_beside_corner_chamfer_ok', { panelSeatsInPosts: true, panelLip: true, panelLipSize: 3.5, cornerInnerChamfer: 11.5 }],
  [
    'lip_through_corner_chamfer',
    { panelSeatsInPosts: true, panelLip: true, panelLipSize: 3.5, cornerInnerChamfer: 13 },
    "would break out through the corner post's inner chamfer",
  ],
  // A thin post 8 deep, no counterbore and square plate edges: the groove reaches 3 + 3,
  // and the lip recess 2 more.
  ['thin_groove_in_post_ok', { ...THIN_SHALLOW, panelSeatsInPosts: true, grooveFront: true, panelCover: 3 }],
  [
    'thin_groove_past_post',
    { ...THIN_SHALLOW, panelSeatsInPosts: true, grooveFront: true, panelCover: 3, panelLip: true },
    'the panel groove must fit within postThin',
  ],
  // A 5.5 groove into a 20 post's side stops 4.5 from its column, inside the counterbore's radius.
  [
    'block_groove_beside_column_ok',
    { postsAlongWidth: 1, intermediatePostStyle: 'block', panelSeatsInPosts: true, grooveFront: true, panelGrooveDepth: 5.5 },
  ],
  [
    'thin_groove_reaches_column',
    { ...THIN1, panelSeatsInPosts: true, grooveFront: true, panelGrooveDepth: 5.5 },
    'a groove would reach the column',
  ],
  // Plate splits.
  ['split_ok', SPLIT],
  ['split_depth_ok', { postsAlongDepth: 1, splitDepths: [1] }],
  ['split_index_out_of_range', { postsAlongWidth: 1, splitWidths: [2] }, 'splitWidths indices must be between'],
  ['split_no_intermediate', { splitWidths: [1] }, 'splitWidths indices must be between'],
  ['split_depth_out_of_range', { postsAlongDepth: 1, splitDepths: [2] }, 'splitDepths indices must be between'],
  ['split_overlap', { postsAlongWidth: 5, splitWidths: [1, 2, 3, 4, 5] }, 'split posts would overlap'],
  // Each doubled post carries one centred column, so the default post fits every mode.
  ['split_through_ok', { ...SPLIT, postFastening: 'through' }],
  ['split_through_levels_ok', { ...SPLIT, levels: 2, postFastening: 'through' }],
  ['split_joiner_ok', { ...SPLIT, postFastening: 'joiner' }],
  ['split_thin_ok', { ...SPLIT, intermediatePostStyle: 'thin', splitPostsJoined: false }],
  ['split_thin_joined_ok', { ...SPLIT, intermediatePostStyle: 'thin', splitPostsJoined: true }],
  ['split_joined_ok', { ...SPLIT, splitPostsJoined: true }],
  [
    'split_joined_grid_ok',
    { postsAlongWidth: 1, postsAlongDepth: 1, splitWidths: [1], splitDepths: [1], splitPostsJoined: true },
  ],
  ['joined_no_split_ok', { splitPostsJoined: true }],
  // The thinnest web. Each pair allows the web named at its thickness, and refuses it just over.
  ['min_web_negative', { minWeb: -1 }, 'minWeb must be non-negative'],
  ['min_web_off_ok', { ...FLAT, plateThickness: 5.7 }],
  ['min_web_off_lets_a_groove_through_the_edge_ok', { ...PANEL, panelCover: 0 }],
  // Over the bridging steps, which the counterbore is deepened by.
  ['min_web_head_ok', { ...FLAT, minWeb: 2.4 }],
  ['min_web_head', { ...FLAT, minWeb: 2.41 }, 'the bottom plate under the bolt head is 2.40 mm thick, less than 2.41'],
  ['min_web_head_unbridged_ok', { ...FLAT, bridgeLayers: 0, minWeb: 3 }],
  ['min_web_head_unbridged', { ...FLAT, bridgeLayers: 0, minWeb: 3.01 }, 'the bottom plate under the bolt head is 3.00'],
  ['min_web_head_washer', { ...FLAT, boltWasher: true, minWeb: 1.41 }, 'the bottom plate under the bolt head is 1.40'],
  ['min_web_head_no_counterbore_ok', { boltCounterbore: false, minWeb: 4 }],
  ['min_web_head_over_rebate_ok', { postRebate: 'both', minWeb: 0.9 }],
  ['min_web_head_over_top_rebate', { postRebate: 'top', minWeb: 0.91 }, 'the top plate under the bolt head is 0.90'],
  ['min_web_head_over_bottom_rebate', { postRebate: 'bottom', minWeb: 0.91 }, 'the bottom plate under the bolt head is 0.90'],
  ['min_web_nut_ok', { ...FLAT, postFastening: 'through', nutPocketDepth: 6, minWeb: 2 }],
  ['min_web_nut', { ...FLAT, postFastening: 'through', nutPocketDepth: 6, minWeb: 2.01 }, 'the top plate under the nut is 2.00'],
  [
    'min_web_nut_inverted',
    { ...FLAT, postFastening: 'through', throughBoltInverted: true, nutPocketDepth: 6, minWeb: 2.01 },
    'the bottom plate under the nut is 2.00',
  ],
  // A barrel's head 5 high, and its bridging steps, in the plate at the far end of its column, or in both.
  ['min_web_barrel_ok', { ...FLAT, ...EXTENDED, barrelHeadHeight: 5, minWeb: 2.4 }],
  ['min_web_barrel', { ...FLAT, ...EXTENDED, barrelHeadHeight: 5, minWeb: 2.41 }, 'the bottom plate under the barrel head is 2.40'],
  ['min_web_barrel_to_edge_ok', { ...FLAT, ...CHICAGO, bridgeLayers: 0, minWeb: 2.67 }],
  ['min_web_barrel_to_edge', { ...FLAT, ...CHICAGO, bridgeLayers: 0, minWeb: 2.68 }, 'the plate between the column of a corner post and the plate edge is 2.67'],
  ['min_web_barrel_over_rebate', { ...CHICAGO, counterboreDepth: 3, minWeb: 1.91 }, 'the top plate under the barrel head is 1.90'],
  [
    'min_web_barrel_inverted',
    { ...CHICAGO, throughBoltInverted: true, counterboreDepth: 3, minWeb: 1.91 },
    'the bottom plate under the barrel head is 1.90',
  ],
  // An insert's 6.5 hole, 10/√2 from the chamfer.
  ['min_web_insert_to_chamfer_ok', { ...FLAT, ...INSERT, boltCounterbore: false, plateThickness: 12, minWeb: 3.82 }],
  [
    'min_web_insert_to_chamfer',
    { ...FLAT, ...INSERT, boltCounterbore: false, plateThickness: 12, minWeb: 3.83 },
    'a corner post between its bore and its inner chamfer is 3.82',
  ],
  ['min_web_under_groove_ok', { ...PANEL, boltCounterbore: false, panelGrooveDepth: 6.5, minWeb: 1.5 }],
  [
    'min_web_under_groove',
    { ...PANEL, boltCounterbore: false, panelGrooveDepth: 6.5, minWeb: 1.51 },
    'the plate under a panel groove is 1.50',
  ],
  ['min_web_middle_grooves_ok', { ...MIDDLE, ...PANEL, plateThickness: 10, panelCover: 3, minWeb: 2 }],
  ['min_web_middle_grooves', { ...MIDDLE, ...PANEL, plateThickness: 10, panelCover: 3, minWeb: 2.01 }, 'a middle plate between the cuts in its two faces is 2.00'],
  // 8 less the groove's 2 over the rebate's 5.
  [
    'min_web_middle_groove_over_rebate',
    { ...MIDDLE, ...PANEL, panelGrooveDepth: 2, postRebate: 'top', postRebateDepth: 5, minWeb: 1.01 },
    'a middle plate between the cuts in its two faces is 1.00',
  ],
  ['min_web_middle_rebates', { ...MIDDLE, postRebate: 'both', postRebateDepth: 3, minWeb: 2.01 }, 'a middle plate between the cuts in its two faces is 2.00'],
  ['min_web_lip_ok', { ...FLAT, ...PANEL, minWeb: 2 }],
  ['min_web_lip', { ...FLAT, ...PANEL, minWeb: 2.01 }, 'the lip outboard of a panel groove is 2.00'],
  ['min_web_no_lip', { ...PANEL, panelCover: 0, minWeb: 0.1 }, 'the lip outboard of a panel groove is 0.00'],
  ['min_web_shoulder_ok', { ...FLAT, ...PANEL, panelLip: true, panelLipSize: 3, minWeb: 1 }],
  ['min_web_shoulder', { ...FLAT, ...PANEL, panelLip: true, panelLipSize: 3, minWeb: 1.01 }, "the shoulder that catches a panel's lip is 1.00"],
  // A thin post's column is 7.5 in: its counterbore stops 2.75 short of the edge.
  ['min_web_thin_edge_ok', { ...FLAT, ...THIN1, bridgeLayers: 0, minWeb: 2.75 }],
  ['min_web_thin_edge', { ...FLAT, ...THIN1, bridgeLayers: 0, minWeb: 2.76 }, 'the plate between the column of a thin post and the plate edge is 2.75'],
  // Its groove's corner is [6, 2.5] from the column, 6.5 away.
  ['min_web_thin_groove_ok', { ...FLAT, ...THIN1, ...PANEL, minWeb: 1.75 }],
  ['min_web_thin_groove', { ...FLAT, ...THIN1, ...PANEL, minWeb: 1.76 }, 'the plate between the column of a thin post and a panel groove is 1.75'],
  // Panels on the other edges only: the thin post carries no groove.
  ['min_web_thin_no_groove_ok', { ...FLAT, ...THIN1, panelSeatsInPosts: true, grooveLeft: true, minWeb: 2 }],
  // The recess stops over the groove: 12 - 5 - 4 between their depths, and 1.75 in plan.
  ['min_web_groove_below_recess_ok', { ...THIN1, ...PANEL, plateThickness: 12, minWeb: 2 }],
  // The joiner's hex is 4.85 out to its corners; the lip recess is [6, 0.5] from the column.
  ['min_web_joiner_groove_ok', { ...FLAT, ...THIN1, ...PANEL, panelLip: true, postFastening: 'joiner', minWeb: 1.17 }],
  [
    'min_web_joiner_groove',
    { ...FLAT, ...THIN1, ...PANEL, panelLip: true, postFastening: 'joiner', minWeb: 1.18 },
    'a thin post between its bore and a panel groove is 1.17',
  ],
  // The column is 12 - 2√2 inside the R12 round, less the hex's corners.
  ['min_web_bore_to_outer_face_ok', { postFastening: 'joiner', cornerInnerChamfer: 4, boltCounterbore: false, minWeb: 4.32 }],
  [
    'min_web_bore_to_outer_face',
    { postFastening: 'joiner', cornerInnerChamfer: 4, boltCounterbore: false, minWeb: 4.33 },
    'a corner post between its bore and its outer face is 4.32',
  ],
  // The chamfer is 7/√2 from the column, the pilot hole 2.1 of it.
  ['min_web_bore_to_chamfer_ok', { cornerInnerChamfer: 13, boltCounterbore: false, minWeb: 2.84 }],
  [
    'min_web_bore_to_chamfer',
    { cornerInnerChamfer: 13, boltCounterbore: false, minWeb: 2.86 },
    'a corner post between its bore and its inner chamfer is 2.85',
  ],
  // Outset, the corner columns clear the chamfer; a crossing's posts keep theirs in the middle.
  ['min_web_outset_clears_chamfer_ok', { cornerInnerChamfer: 13, boltCounterbore: false, cornerPostOutset: 1, minWeb: 2.86 }],
  [
    'min_web_crossing_chamfer',
    { ...GRID, cornerInnerChamfer: 13, boltCounterbore: false, cornerPostOutset: 1, minWeb: 2.86 },
    'a corner post between its bore and its inner chamfer is 2.85',
  ],
  ['min_web_behind_groove_ok', { ...FLAT, ...PANEL, panelCover: 3, cornerInnerChamfer: 13, minWeb: 1 }],
  ['min_web_behind_groove', { ...FLAT, ...PANEL, panelCover: 3, cornerInnerChamfer: 13, minWeb: 1.01 }, 'a corner post behind a panel groove is 1.00'],
  [
    'min_web_between_grooves',
    { ...THIN1, ...PANEL, intermediatePostStyle: 'block', plateThickness: 12, panelGrooveDepth: 9.5, boltCounterbore: false, minWeb: 1.01 },
    'an intermediate post between its two panel grooves is 1.00',
  ],
  // Split there, each post of the pair carries one groove.
  [
    'min_web_split_pair_one_groove_ok',
    { ...SPLIT, ...PANEL, intermediatePostStyle: 'block', plateThickness: 12, panelGrooveDepth: 9.5, boltCounterbore: false, minWeb: 1.01 },
  ],
  // The split joint.
  ['dovetail_ok', DOVE],
  ['dovetail_grid_ok', { ...GRID, splitJoint: 'dovetail' }],
  ['dovetail_pairs_ok', { ...DOVE, splitPostsJoined: false }],
  ['dovetail_through_levels_ok', { ...DOVE, levels: 2, postFastening: 'through' }],
  ['dovetail_rebated_ok', { ...DOVE, postRebate: 'both' }],
  ['dovetail_no_pin_ok', { ...DOVE, dovetailPinD: 0 }],
  ['dovetail_no_chamfer_ok', { ...DOVE, dovetailChamfer: 0 }],
  // Unsplit, or butt-jointed, the dovetail's sizes go unread.
  ['dovetail_no_split_ok', { splitJoint: 'dovetail', dovetailNeckWidth: 0 }],
  ['butt_ignores_dovetail_ok', { ...SPLIT, dovetailNeckWidth: 0 }],
  ['split_joint_unknown', { ...SPLIT, splitJoint: 'scarf' }, "splitJoint must be 'butt' or 'dovetail'"],
  ['dovetail_depth_zero', { ...DOVE, dovetailDepth: 0 }, 'dovetailDepth must be positive'],
  ['dovetail_neck_zero', { ...DOVE, dovetailNeckWidth: 0 }, 'dovetailNeckWidth must be positive'],
  ['dovetail_angle_zero', { ...DOVE, dovetailAngle: 0 }, 'dovetailAngle must be over 0 and at most 45'],
  ['dovetail_angle_45_ok', { ...DOVE, dovetailAngle: 45, dovetailDepth: 8, dovetailCornerRadius: 1.5 }],
  ['dovetail_angle_past_45', { ...DOVE, dovetailAngle: 46 }, 'dovetailAngle must be over 0 and at most 45'],
  // Two tabs that deep and steep are wider than a crossing leaves room for.
  ['dovetail_grid_deep_and_steep', { ...GRID, splitJoint: 'dovetail', dovetailAngle: 45 }, 'too short for a pair of tabs'],
  ['dovetail_clearance_negative', { ...DOVE, dovetailClearance: -0.1 }, 'dovetailClearance must be non-negative'],
  ['dovetail_corner_at_clearance', { ...DOVE, dovetailClearance: 0.05, dovetailCornerRadius: 0.05 }, 'dovetailCornerRadius must exceed dovetailClearance'],
  // Each rounded end of a half flank reaches past its middle.
  ['dovetail_corner_too_large', { ...DOVE, dovetailCornerRadius: 3, dovetailDepth: 8 }, 'dovetailCornerRadius is too large for the flanks'],
  ['dovetail_corner_deeper_ok', { ...DOVE, dovetailCornerRadius: 3 }],
  // Both corners of a narrow tab's head: a wider neck leaves them room.
  ['dovetail_corners_meet_on_the_head', { ...DOVE, dovetailCornerRadius: 5.6, dovetailChamfer: 0.2 }, "a head's two rounded corners would meet"],
  ['dovetail_corners_wider_neck_ok', { ...DOVE, dovetailCornerRadius: 5.6, dovetailChamfer: 0.2, dovetailNeckWidth: 6 }],
  ['dovetail_chamfer_negative', { ...DOVE, dovetailChamfer: -0.1 }, 'dovetailChamfer must be at least 0'],
  ['dovetail_chamfer_too_large', { ...DOVE, dovetailChamfer: 2 }, "under the seam's tightest corner radius"],
  ['dovetail_no_room', { ...DOVE, dovetailNeckWidth: 60 }, 'too short for a pair of tabs'],
  ['dovetail_snap_none_ok', { ...DOVE, dovetailSnap: 0 }],
  ['dovetail_snap_negative', { ...DOVE, dovetailSnap: -0.1 }, 'dovetailSnap must be non-negative'],
  ['dovetail_snap_too_thick', { ...DOVE, dovetailSnap: 2.1 }, 'is too thick for the plate'],
  ['dovetail_snap_thicker_plate_ok', { ...DOVE, dovetailSnap: 2.1, plateThickness: 10 }],
  ['dovetail_snap_too_long', { ...DOVE, dovetailCornerRadius: 5.4, dovetailChamfer: 0.2 }, "doesn't fit between the end's rounded corners"],
  ['dovetail_no_snap_ignores_the_corners_ok', { ...DOVE, dovetailCornerRadius: 5.4, dovetailChamfer: 0.2, dovetailSnap: 0 }],
  ['dovetail_pin_negative', { ...DOVE, dovetailPinD: -1 }, 'dovetailPinD must be non-negative'],
  ['dovetail_pin_clearance_negative', { ...DOVE, dovetailPinClearance: -0.1 }, 'dovetailPinClearance must be non-negative'],
  // Without a pin, its clearance goes unread.
  ['dovetail_no_pin_ignores_its_clearance_ok', { ...DOVE, dovetailPinD: 0, dovetailPinClearance: -0.1 }],
  ['dovetail_pin_too_tall', { ...DOVE, dovetailPinD: 5.5 }, 'dovetailPinD is too large for the plate'],
  ['dovetail_pin_into_rebate', { ...DOVE, postRebate: 'both', dovetailPinD: 3.4 }, 'dovetailPinD is too large for the plate'],
  ['dovetail_pin_into_bolt_holes', { ...DOVE, plateThickness: 20, dovetailPinD: 10.5 }, 'the pin holes would break into the bolt holes'],
  ['dovetail_pin_offset_none_ok', { ...DOVE, dovetailPinOffset: 0 }],
  ['dovetail_pin_offset_negative', { ...DOVE, dovetailPinOffset: -1 }, 'dovetailPinOffset must be 0'],
  ['dovetail_pin_offset_holes_meet', { ...DOVE, dovetailPinOffset: 0.9 }, "to keep the pair's holes apart"],
  ['dovetail_pin_offset_ok', { ...DOVE, dovetailPinOffset: 4 }],
  ['dovetail_pin_offset_into_bolt_holes', { ...DOVE, dovetailPinOffset: 4.4 }, 'the pin holes would break into the bolt holes'],
  ['dovetail_pin_offset_past_the_tabs', { ...DOVE, postSize: 40, dovetailPinOffset: 7.2 }, "break out of the tabs' ends"],
  // No room for a pair this fat: one pin, on the line, unless a pair is asked for.
  ['dovetail_fat_pin_ok', { ...DOVE, postRebate: 'none', dovetailPinD: 5 }],
  ['dovetail_fat_pins_into_bolt_holes', { ...DOVE, postRebate: 'none', dovetailPinD: 5, dovetailPinOffset: 2.7 }, 'the pin holes would break into the bolt holes'],
  ['dovetail_no_pin_ignores_its_offset_ok', { ...DOVE, dovetailPinD: 0, dovetailPinOffset: 0.9 }],
  ['dovetail_pin_beside_bolt_holes_ok', { ...DOVE, plateThickness: 20, dovetailPinD: 10 }],
];

/** Every parameter's name, as a whole word. */
const aParameter = new RegExp(`\\b(${Object.keys(settle(defaults)).join('|')})\\b`);

for (const [name, params, message] of cases) {
  test(name, () => {
    const build = () => rigframe(params as Partial<RigframeParams>);
    if (message === undefined) {
      assert.doesNotThrow(build);
    } else {
      assert.throws(build, (error: unknown) => {
        assert.ok(error instanceof DesignError, `a DesignError, not ${String(error)}`);
        assert.ok(error.message.includes(message), `"${error.message}" names "${message}"`);
        const named = aParameter.test(error.message) || Object.keys(params).some((given) => error.message.startsWith(given));
        assert.ok(named, `"${error.message}" names a parameter`);
        return true;
      });
    }
  });
}

// [name, params, the cuts that would meet]: each on a plate too thin for them.
for (const [name, params, meet] of [
  ['an M6 head over a rebate', { boltDiameter: 6 }, 'the post rebate and the head counterbore'],
  ['a washer over a rebate', { boltWasher: true }, 'the post rebate and the head counterbore'],
  ['a nut over a rebate', { postFastening: 'through', plateThickness: 6, boltCounterbore: false }, 'the post rebate and the nut pocket'],
  ['a barrel head over a rebate', { ...CHICAGO, barrelHeadHeight: 6 }, "the post rebate and the barrel head's counterbore"],
  ['a barrel head beside a panel groove', { ...NEAR, ...CHICAGO, panelGrooveDepth: 6.27 }, 'barrel counterbore and panel groove'],
  ['a nut beside a panel groove', { ...NEAR, panelGrooveDepth: 6.28 }, 'nut pocket and panel groove'],
] as const) {
  test(`the plate thickness a message asks for is the least that will do: ${name}`, () => {
    const refusal = (plateThickness?: number) => {
      try {
        rigframe({ ...params, ...(plateThickness === undefined ? {} : { plateThickness }) } as Partial<RigframeParams>);
        return '';
      } catch (error) {
        return (error as Error).message;
      }
    };
    const message = refusal();
    assert.ok(message.startsWith(meet), message);
    const above = Number(/raise plateThickness above ([\d.]+)/.exec(message)?.[1]);
    assert.ok(refusal(above).startsWith(meet), `${above} is still too thin`);
    assert.ok(!refusal(above + 0.01).startsWith(meet), `past ${above} the cuts clear`);
  });
}

test('a name unlike any parameter gets no guess', () => {
  assert.throws(() => rigframe({ footFlare: 0 } as Partial<RigframeParams>), { name: 'DesignError', message: 'footFlare is not a parameter' });
});

test('a parameter given as undefined is left unset', () => {
  assert.deepEqual(rigframe({ boxWidth: undefined, nutPocket: undefined, postThin: undefined }).params, rigframe().params);
});

test("a frame's own params, every one of them settled, build it again", () => {
  const { params } = rigframe({ postsAlongWidth: 1, splitWidths: [1], splitJoint: 'dovetail' });
  assert.deepEqual(rigframe(params).params, params);
});
