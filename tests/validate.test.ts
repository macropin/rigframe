/**
 * The validate layer: every check in validate() passes for valid input and fails,
 * with its own message, for invalid input. No geometry is built: `rigframe()`
 * validates before it builds anything.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { DesignError, rigframe, type RigframeParams } from '../src/index.js';

type Case = readonly [name: string, params: Partial<RigframeParams> | Record<string, unknown>, message?: string];

const THIN1 = { postsAlongWidth: 1, intermediatePostStyle: 'thin' } as const;
/** A thin post as shallow as its bolt hole allows: no counterbore, square plate edges. */
const THIN_SHALLOW = { ...THIN1, postThin: 8, boltCounterbore: false, plateChamferTop: false, plateChamferBottom: false } as const;
const SPLIT = { postsAlongWidth: 1, splitWidths: [1] } as const;
const DOVE = { ...SPLIT, splitJoint: 'dovetail' } as const;
const GRID = { postsAlongWidth: 1, postsAlongDepth: 1, splitWidths: [1], splitDepths: [1] } as const;
const MIDDLE = { levels: 2, postFastening: 'through', boltCounterbore: false, nutPocket: false } as const;

/** [name, params, the message expected; none = it passes]. */
const cases: readonly Case[] = [
  ['defaults_ok', {}],
  ['small_valid_box_ok', { boxWidth: 120, boxDepth: 120, boxHeight: 90 }],
  ['corner_radius_too_big', { plateCornerRadius: 200 }, 'plateCornerRadius is too large'],
  ['box_too_short', { boxHeight: 10, plateThickness: 8 }, 'boxHeight must be greater'],
  ['width_too_small', { boxWidth: 40 }, 'boxWidth too small'],
  ['depth_too_small', { boxDepth: 40 }, 'boxDepth too small'],
  ['post_smaller_than_hole', { postSize: 3 }, 'postSize must exceed'],
  // Rounded corner post: posts sit flush, so its radius is the plate corner radius.
  ['rounded_needs_radius', { plateCornerRadius: 0 }, 'the rounded corner post needs a positive radius'],
  [
    'rounded_radius_too_big',
    { postSize: 8, cornerInnerChamfer: 4, plateCornerRadius: 16 },
    'rounded corner radius exceeds the post size',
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
  ['engagement_too_deep', { boltEngagement: 80 }, 'boltEngagement is too deep'],
  ['counterbore_too_deep', { counterboreDepth: 10 }, 'counterboreDepth must be less than plateThickness'],
  ['counterbore_too_small', { counterboreDiameter: 3 }, 'counterboreDiameter must exceed'],
  ['m3_ok', { boltDiameter: 3 }],
  ['m6_ok', { boltDiameter: 6 }],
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
  // Gradual bridging.
  ['bridge_ok', { bridgeLayers: 2 }],
  ['bridge_layers_negative', { bridgeLayers: -1 }, 'bridgeLayers must be a non-negative whole number'],
  ['bridge_layers_fractional', { bridgeLayers: 1.5 }, 'bridgeLayers must be a non-negative whole number'],
  ['bridge_height_zero', { bridgeLayers: 2, bridgeLayerHeight: 0 }, 'bridgeLayerHeight must be positive'],
  // 2 x 3 = 6 mm of steps doesn't fit the 5 mm counterbore.
  ['bridge_deeper_than_cbore', { bridgeLayers: 2, bridgeLayerHeight: 3 }, 'deeper than the counterbore'],
  // Inverted: 2 x 2.5 = 5 mm doesn't fit the 4.7 mm nut pocket now on the underside.
  [
    'bridge_deeper_than_nut_pocket',
    { postFastening: 'through', throughBoltInverted: true, bridgeLayers: 2, bridgeLayerHeight: 2.5 },
    'deeper than the nut pocket',
  ],
  // With no recess facing down there is nothing to bridge.
  ['bridge_inert_without_recess_ok', { boltCounterbore: false, bridgeLayers: 2, bridgeLayerHeight: 3 }],
  // Post rebates.
  ['rebate_ok', { postRebate: 'both' }],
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
    { postFastening: 'through', nutPocketDepth: 10 },
    'nutPocketDepth must be less than plateThickness',
  ],
  ['nut_too_small', { postFastening: 'through', nutAcrossFlats: 4 }, 'the nut pocket must exceed'],
  ['nut_only_matches_the_bolt', { postFastening: 'through', nutAcrossFlats: 5 }, 'the nut pocket must exceed'],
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
  ['dovetail_angle_zero', { ...DOVE, dovetailAngle: 0 }, 'dovetailAngle must be between 0 and 45'],
  ['dovetail_angle_45', { ...DOVE, dovetailAngle: 45 }, 'dovetailAngle must be between 0 and 45'],
  ['dovetail_clearance_negative', { ...DOVE, dovetailClearance: -0.1 }, 'dovetailClearance must not be negative'],
  ['dovetail_corner_at_clearance', { ...DOVE, dovetailCornerRadius: 0.2 }, 'dovetailCornerRadius must exceed dovetailClearance'],
  // Each rounded end of a half flank reaches past its middle.
  ['dovetail_corner_too_large', { ...DOVE, dovetailCornerRadius: 3 }, 'dovetailCornerRadius is too large for the flanks'],
  ['dovetail_corner_deeper_ok', { ...DOVE, dovetailCornerRadius: 3, dovetailDepth: 12 }],
  ['dovetail_chamfer_negative', { ...DOVE, dovetailChamfer: -0.1 }, 'dovetailChamfer must be at least 0'],
  ['dovetail_chamfer_too_large', { ...DOVE, dovetailChamfer: 0.8 }, "under the seam's tightest corner radius"],
  ['dovetail_no_room', { ...DOVE, dovetailNeckWidth: 60 }, 'too short for a pair of tabs'],
  ['dovetail_pin_negative', { ...DOVE, dovetailPinD: -1 }, 'dovetailPinD must not be negative'],
  ['dovetail_pin_too_tall', { ...DOVE, dovetailPinD: 5.5 }, 'dovetailPinD is too large for the plate'],
  ['dovetail_pin_into_rebate', { ...DOVE, postRebate: 'both', dovetailPinD: 3.2 }, 'dovetailPinD is too large for the plate'],
  ['dovetail_pin_into_bolt_holes', { ...DOVE, plateThickness: 20, dovetailPinD: 9 }, 'the pin channel would break into the bolt holes'],
];

for (const [name, params, message] of cases) {
  test(name, () => {
    const build = () => rigframe(params as Partial<RigframeParams>);
    if (message === undefined) {
      assert.doesNotThrow(build);
    } else {
      assert.throws(build, (error: unknown) => {
        assert.ok(error instanceof DesignError, `a DesignError, not ${String(error)}`);
        assert.ok(error.message.includes(message), `"${error.message}" names "${message}"`);
        return true;
      });
    }
  });
}
