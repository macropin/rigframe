/**
 * Parameter validation: one place that fails loudly on impossible geometry,
 * before anything is built.
 *
 * The checks run in order, the most fundamental for a given input first. A failed
 * check throws a `DesignError`.
 */
import { dovetailSpecOf, layoutSpecOf, type Dims, type Flags, type SettledParams } from './config.js';
import { dovetailTabs, junctionRadius, pinHoleD, pinShift } from './dovetail.js';
import { minPostGap, postCenters, seams } from './layout.js';
import { check } from './params.js';

const COS30 = Math.cos(Math.PI / 6);

const whole = (n: number) => Number.isInteger(n);

/** Throws a `DesignError` naming the first problem with the parameters. */
export function validate(p: SettledParams, f: Flags, d: Dims): void {
  // --- dimensional / relational checks ------------------------------------
  check(
    p.plateCornerRadius <= Math.min(p.boxWidth, p.boxDepth) / 2,
    'plateCornerRadius is too large for the plate footprint',
  );
  check(p.boxHeight > 2 * p.plateThickness, 'boxHeight must be greater than 2 * plateThickness');
  // N bays: N+1 plates, N tiers of posts.
  check(p.levels >= 1, 'levels must be at least 1');
  check(whole(p.levels), 'levels must be a whole number');
  check(
    p.levels === 1 || f.throughMode,
    'multiple levels require postFastening "through" (a middle plate has posts on both faces, so it must be tie-rod clamped, not bolted)',
  );
  check(p.bayHeights.every((h) => h > 0), 'every bayHeights entry must be positive');
  check(
    d.postHeight > 0,
    'boxHeight is too small for this many levels: need boxHeight > (levels+1)*plateThickness',
  );
  // The shortest bay bounds what a post end can carry.
  const shortestBay = Math.min(...d.bayHeights);
  check(p.boxWidth > 2 * p.postSize, 'boxWidth too small to fit the corner posts');
  check(p.boxDepth > 2 * p.postSize, 'boxDepth too small to fit the corner posts');
  check(p.postSize > p.postHoleDiameter, 'postSize must exceed postHoleDiameter');

  // --- rounded corner post (posts sit flush: its radius is the plate's) ---
  check(
    d.cornerRound > 0,
    'plateCornerRadius must be positive (the rounded corner post needs a positive radius)',
  );
  check(d.cornerRound <= p.postSize, 'the rounded corner radius exceeds the post size');
  // The inner chamfer's plan line is x + y = 2*postSize - cornerInnerChamfer, so its
  // distance from the bore at [inset, inset] is (2*postSize - chamfer - 2*inset)/√2.
  // The facet must clear that bore — and the wider counterbore seat, where one bears
  // on the post face — or a large chamfer silently eats into the column. The worst
  // case bore is the round rod / pilot hole, or the joiner hex's corners.
  const cornerBoreW = f.joinerMode ? d.joinerHexAf / COS30 : d.postBoreD;
  const cornerFacetClear = p.boltCounterbore ? Math.max(cornerBoreW, p.counterboreDiameter) : cornerBoreW;
  check(p.cornerInnerChamfer >= 0, 'cornerInnerChamfer must be non-negative');
  check(p.cornerInnerChamfer < p.postSize, 'cornerInnerChamfer must be less than the post size');
  // An oversized bore is a more fundamental error, reported by the fastening checks.
  check(
    cornerBoreW >= p.postSize ||
      p.cornerInnerChamfer <=
        2 * p.postSize - 2 * d.cornerColumnInset - (Math.SQRT2 * cornerFacetClear) / 2 + 1e-9,
    'cornerInnerChamfer is too large: the inner-corner facet would cut into the bolt bore / counterbore seat (reduce cornerInnerChamfer or increase postSize)',
  );

  // --- outboard corner columns --------------------------------------------
  // The bore and its plate hole move toward the outer corner together, so the new
  // limits are the post's outer faces and the rounded corner they move into.
  const cornerHoleW = Math.max(d.cornerPlateHoleD, cornerFacetClear);
  check(p.cornerPostOutset >= 0, 'cornerPostOutset must be non-negative');
  check(
    p.cornerPostOutset === 0 || !f.thinCorners,
    'cornerPostOutset requires rounded corner posts: the thin corner legs are only postThin wide, so an offset bore would breach them',
  );
  check(
    p.cornerPostOutset === 0 || d.cornerColumnInset > cornerHoleW / 2,
    "cornerPostOutset is too large: the corner bolt hole / counterbore would breach the post's outer faces",
  );
  check(
    p.cornerPostOutset === 0 ||
      d.cornerColumnInset >= d.cornerRound ||
      (d.cornerRound - d.cornerColumnInset) * Math.SQRT2 + cornerHoleW / 2 <= d.cornerRound + 1e-9,
    'cornerPostOutset is too large: the corner bolt hole / counterbore would break out through the rounded plate corner',
  );

  // --- thin corner posts --------------------------------------------------
  check(
    p.cornerPostStyle === 'auto' || p.cornerPostStyle === 'rounded' || p.cornerPostStyle === 'thin',
    'cornerPostStyle must be "auto", "rounded" or "thin"',
  );
  check(
    !f.thinCorners || (p.postThin > 0 && p.postThin <= p.postSize),
    'postThin must be between 0 and postSize (it sets the thin corner leg thickness)',
  );
  check(
    !f.thinCorners || p.postThin > cornerBoreW,
    'postThin too small for the corner bore: the bolt / rod / joiner cut would breach the thin corner legs',
  );
  check(
    !f.thinCorners || (p.cornerThinChamfer >= 0 && 2 * p.cornerThinChamfer < p.postThin),
    'cornerThinChamfer must be non-negative and less than half of postThin',
  );

  // --- intermediate posts -------------------------------------------------
  check(p.postsAlongWidth >= 0 && whole(p.postsAlongWidth), 'postsAlongWidth must be a non-negative whole number');
  check(p.postsAlongDepth >= 0 && whole(p.postsAlongDepth), 'postsAlongDepth must be a non-negative whole number');
  const widthPitch = (p.boxWidth - p.postSize) / (p.postsAlongWidth + 1);
  const depthPitch = (p.boxDepth - p.postSize) / (p.postsAlongDepth + 1);
  check(
    p.postsAlongWidth === 0 || widthPitch > p.postSize,
    'postsAlongWidth too high: intermediate posts would overlap along the width edges',
  );
  check(
    p.postsAlongDepth === 0 || depthPitch > p.postSize,
    'postsAlongDepth too high: intermediate posts would overlap along the depth edges',
  );

  // --- thin intermediate style (only checked when thin posts exist) -------
  check(
    p.intermediatePostStyle === 'block' || p.intermediatePostStyle === 'thin',
    'intermediatePostStyle must be "block" or "thin"',
  );
  const hasThin = f.thinIntermediates;
  check(!hasThin || (p.postThin > 0 && p.postThin <= p.postSize), 'postThin must be between 0 and postSize');
  check(!hasThin || p.postThin > p.postHoleDiameter, 'postThin must exceed the pilot hole diameter');
  check(
    !hasThin || (p.footHeight >= 0 && 2 * p.footHeight < shortestBay),
    'footHeight must be between 0 and half the post height (a foot at each end)',
  );
  check(!hasThin || p.footFlare >= 0, 'footFlare must be non-negative');
  // Feet flare along the edge, so neighbouring feet must not collide.
  check(
    !hasThin || p.postsAlongWidth === 0 || p.footHeight <= 0 || widthPitch > p.postSize + 2 * p.footFlare,
    'thin-post feet would collide along the width edges (reduce footFlare or postsAlongWidth)',
  );
  check(
    !hasThin || p.postsAlongDepth === 0 || p.footHeight <= 0 || depthPitch > p.postSize + 2 * p.footFlare,
    'thin-post feet would collide along the depth edges (reduce footFlare or postsAlongDepth)',
  );
  // A flush blade's column is postThin/2 from the edge: its plate hole must fit inboard of it.
  check(
    !f.flushIntermediates || p.postThin >= d.flushEdgeHoleD,
    'intermediatePostsFlush: postThin too small — the bolt hole/counterbore would breach the plate edge (need postThin >= counterboreDiameter, or the bolt hole with no counterbore)',
  );

  // --- plates and fit ----------------------------------------------------
  check(p.baseTolerance >= 0, 'baseTolerance must be non-negative');
  check(p.plateThickness > 0, 'plateThickness must be positive');
  check(
    p.plateEdgeChamfer >= 0 && p.plateEdgeChamfer < p.plateThickness / 2,
    'plateEdgeChamfer must be between 0 and half the plate thickness',
  );
  // Blind fastening only: the through and joiner modes engage nothing.
  check(
    f.boredThrough || 2 * p.boltEngagement <= shortestBay,
    'boltEngagement is too deep for the post height (2*boltEngagement <= boxHeight - 2*plateThickness)',
  );
  check(
    !p.boltCounterbore || p.counterboreDepth < p.plateThickness,
    'counterboreDepth must be less than plateThickness',
  );
  check(
    !p.boltCounterbore || p.counterboreDiameter > d.boltHoleD,
    'counterboreDiameter must exceed the bolt hole diameter',
  );

  // --- gradual bridging ---------------------------------------------------
  // The recess on a plate's underside is the head counterbore, or the nut pocket
  // when an inverted pass-through column puts it there. Its steps must fit in it.
  const bridgedNut = f.throughMode && p.nutPocket && p.throughBoltInverted;
  const bridgedCbore = p.boltCounterbore && !(f.throughMode && p.throughBoltInverted);
  const bridgeDepth = p.bridgeLayers * p.bridgeLayerHeight;
  check(
    p.bridgeLayers >= 0 && whole(p.bridgeLayers),
    'bridgeLayers must be a non-negative whole number (it counts print layers)',
  );
  check(p.bridgeLayers === 0 || p.bridgeLayerHeight > 0, 'bridgeLayerHeight must be positive when bridgeLayers > 0');
  check(
    p.bridgeLayers === 0 || !bridgedCbore || bridgeDepth < p.counterboreDepth,
    'the bridging support layers are deeper than the counterbore (reduce bridgeLayers / bridgeLayerHeight, or deepen counterboreDepth)',
  );
  check(
    p.bridgeLayers === 0 || !bridgedNut || bridgeDepth < p.nutPocketDepth,
    'the bridging support layers are deeper than the nut pocket (reduce bridgeLayers / bridgeLayerHeight, or deepen nutPocketDepth)',
  );

  // --- post rebates -------------------------------------------------------
  // A pocket is cut into a plate's inner face; whatever the fastener recesses into
  // the outer face is cut from the other side of the same column, so the two must
  // not meet. A middle plate has no outer recess but is rebated on both faces.
  check(
    p.postRebate === 'none' || p.postRebate === 'bottom' || p.postRebate === 'top' || p.postRebate === 'both',
    'postRebate must be "none", "bottom", "top" or "both"',
  );
  check(!f.hasRebate || p.postRebateDepth > 0, 'postRebateDepth must be positive when post rebates are on');
  check(!f.hasRebate || p.postRebateClearance >= 0, 'postRebateClearance must be non-negative');
  check(
    p.postRebatePosts === 'all' || p.postRebatePosts === 'corners',
    'postRebatePosts must be "all" or "corners"',
  );
  check(!f.hasRebate || p.postRebateDepth < p.plateThickness, 'postRebateDepth must be less than plateThickness');
  check(
    !f.hasRebate || !p.boltCounterbore || p.postRebateDepth + p.counterboreDepth < p.plateThickness,
    'the post rebate and the head counterbore would meet through the plate (reduce postRebateDepth or counterboreDepth)',
  );
  check(
    !f.hasRebate || !(f.throughMode && p.nutPocket) || p.postRebateDepth + p.nutPocketDepth < p.plateThickness,
    'the post rebate and the nut pocket would meet through the plate (reduce postRebateDepth or nutPocketDepth)',
  );
  check(
    p.levels === 1 || p.postRebate !== 'both' || 2 * p.postRebateDepth < p.plateThickness,
    'post rebates on both faces of a middle plate would meet through it (need 2*postRebateDepth < plateThickness)',
  );

  // --- panels (full grooves in flush posts) -------------------------------
  check(
    !f.hasGroove || p.panelSeatsInPosts,
    'wall panels require panelSeatsInPosts (the posts move flush with the plate edge to seat them)',
  );
  check(!p.panelSeatsInPosts || p.panelGrooveWidth > 0, 'panelGrooveWidth must be positive');
  check(
    !p.panelSeatsInPosts || (p.panelGrooveDepth > 0 && p.panelGrooveDepth < p.plateThickness),
    'panelGrooveDepth must be between 0 and the plate thickness',
  );
  check(
    !p.panelSeatsInPosts || !hasThin,
    'panelSeatsInPosts does not support thin intermediate posts (use the block style)',
  );
  check(
    !p.panelSeatsInPosts || !f.thinCorners,
    'panelSeatsInPosts does not support thin corner posts (use the rounded corner style)',
  );
  check(!p.panelSeatsInPosts || p.panelCover >= 0, 'panelCover must be non-negative');
  check(
    !p.panelSeatsInPosts || p.panelCover + p.panelGrooveWidth <= p.postSize / 2,
    'panelCover + panelGrooveWidth must fit within half the post (the wall groove must clear the post centre / bolt)',
  );
  check(
    !p.panelSeatsInPosts || 2 * p.panelGrooveDepth < p.postSize,
    'panelGrooveDepth too deep: opposing grooves in an intermediate post would meet (need 2*panelGrooveDepth < postSize)',
  );
  check(!p.panelSeatsInPosts || p.panelGrooveClearance >= 0, 'panelGrooveClearance must be non-negative');
  check(
    !p.panelSeatsInPosts || p.panelGrooveWidth > 2 * p.panelGrooveClearance,
    'panelGrooveWidth must exceed twice the clearance (panel would have no thickness)',
  );
  check(!p.panelFlush || p.panelSeatsInPosts, 'panelFlush requires panelSeatsInPosts');
  check(!p.panelLip || p.panelSeatsInPosts, 'panelLip requires panelSeatsInPosts');
  check(
    !p.panelLip || !p.panelFlush,
    'panelLip does not support panelFlush: the lips and the flush body would leave a panel no flat face to print on',
  );
  check(
    !p.panelLip || (p.panelLipSize > 2 * p.panelGrooveClearance && p.panelLipSize < p.panelGrooveDepth),
    'panelLipSize must exceed twice panelGrooveClearance (the lip would have no length) and be less than panelGrooveDepth (leaving a shoulder to catch the lip)',
  );
  check(
    !p.panelLip || p.panelCover + p.panelGrooveWidth + p.panelLipSize <= p.postSize / 2,
    'panelCover + panelGrooveWidth + panelLipSize must fit within half the post (the lip recess must clear the post centre / bolt)',
  );
  // The shoulder beside a corner post's groove reaches furthest toward its inner chamfer,
  // whose plan line is x + y = 2*postSize - cornerInnerChamfer.
  check(
    !p.panelLip || p.panelCover + p.panelGrooveWidth + p.panelLipSize + p.cornerInnerChamfer <= p.postSize,
    "the lip recess and its shoulder would break out through the corner post's inner chamfer (need panelCover + panelGrooveWidth + panelLipSize + cornerInnerChamfer <= postSize)",
  );
  // A middle plate carries grooves on both faces, so they must not meet through it.
  check(
    p.levels === 1 || !f.hasGroove || 2 * p.panelGrooveDepth < p.plateThickness,
    'panel grooves on both faces of a middle plate would meet through it (need 2*panelGrooveDepth < plateThickness)',
  );

  // --- pass-through fasteners ---------------------------------------------
  check(
    p.postFastening === 'blind' || p.postFastening === 'through' || p.postFastening === 'joiner',
    'postFastening must be "blind", "through" or "joiner"',
  );
  check(!f.throughMode || p.tieRodClearance >= 0, 'tieRodClearance must be non-negative');
  check(
    !f.throughMode || d.tieRodHoleD < p.postSize,
    'the tie-rod through hole is too large for the post cross-section',
  );
  check(!f.throughMode || !p.nutPocket || p.nutPocketDepth > 0, 'nutPocketDepth must be positive');
  check(
    !f.throughMode || !p.nutPocket || p.nutPocketDepth < p.plateThickness,
    'nutPocketDepth must be less than plateThickness',
  );
  check(
    !f.throughMode || !p.nutPocket || d.nutPocketAf > d.boltHoleD,
    'the nut pocket must exceed the bolt hole diameter (the pocket must surround the rod hole)',
  );
  // The nut pocket is on the outer face, the grooves on the inner one.
  check(
    !f.throughMode || !p.nutPocket || !f.hasGroove || p.nutPocketDepth + p.panelGrooveDepth < p.plateThickness,
    'nut pocket and panel groove would overlap inside the plate',
  );

  // --- joiner fasteners (worst case: the hex's circumscribed diameter) ----
  check(!f.joinerMode || p.joinerClearance >= 0, 'joinerClearance must be non-negative');
  check(
    !f.joinerMode || p.joinerAcrossFlats > d.boltHoleD,
    'joinerAcrossFlats must exceed the bolt hole diameter (the bolt must reach the joiner through the hex cut)',
  );
  check(
    !f.joinerMode || d.joinerHexAf / COS30 < p.postSize,
    'the joiner hex cut is too large for the post cross-section',
  );
  check(
    !f.joinerMode || !hasThin || p.postThin > d.joinerHexAf / COS30,
    'postThin too small for the joiner hex cut (the cut would breach the blade faces)',
  );

  // --- plate splits -------------------------------------------------------
  // Indices name an existing intermediate post, and the doubled posts / interior
  // clusters don't overlap their neighbours (a split pair touches at exactly
  // postSize, which is allowed).
  check(
    p.splitWidths.every((s) => whole(s) && s >= 1 && s <= p.postsAlongWidth),
    'splitWidths indices must be between 1 and postsAlongWidth',
  );
  check(
    p.splitDepths.every((s) => whole(s) && s >= 1 && s <= p.postsAlongDepth),
    'splitDepths indices must be between 1 and postsAlongDepth',
  );
  check(
    !f.hasSplits || minPostGap(postCenters(layoutSpecOf(p, f, d))) > p.postSize - 1e-6,
    'split posts would overlap their neighbours (reduce splits/posts or enlarge the box)',
  );
  // A split doubles a thin intermediate into two touching blades; a flared foot
  // would collide with its twin. Joining the pair removes the twin.
  const splitThin = f.thinIntermediates && !f.joinedSplitPosts && f.hasSplits;
  check(
    !splitThin || p.footHeight <= 0 || p.footFlare <= 0,
    'splitting a thin intermediate post doubles it into two touching blades whose flared feet would collide — join them (splitPostsJoined: true), set footFlare 0 or footHeight 0, or use block intermediate posts',
  );

  // --- split joint --------------------------------------------------------
  check(p.splitJoint === 'butt' || p.splitJoint === 'dovetail', "splitJoint must be 'butt' or 'dovetail'");
  if (!f.dovetailSeams) return;
  const dt = dovetailSpecOf(p);
  check(p.dovetailDepth > 0, 'dovetailDepth must be positive');
  check(p.dovetailNeckWidth > 0, 'dovetailNeckWidth must be positive');
  check(p.dovetailAngle > 0 && p.dovetailAngle < 45, 'dovetailAngle must be between 0 and 45 degrees');
  check(p.dovetailClearance >= 0, 'dovetailClearance must not be negative');
  check(
    p.dovetailCornerRadius > p.dovetailClearance,
    "dovetailCornerRadius must exceed dovetailClearance (a tab head's corner is rounded to their difference)",
  );
  // Where the straight seam turns into the strip, the corner shares a half flank with a head corner.
  const tightest = junctionRadius(dt) - p.dovetailClearance;
  check(
    tightest > 0,
    'dovetailCornerRadius is too large for the flanks: the rounded corners where the strip meets the straight seam would meet — reduce it, or raise dovetailDepth',
  );
  check(
    p.dovetailChamfer >= 0 && p.dovetailChamfer < tightest,
    `dovetailChamfer must be at least 0 and under the seam's tightest corner radius (${tightest.toFixed(2)} mm)`,
  );
  check(
    seams(layoutSpecOf(p, f, d)).every((seam) => seam.segments.every((sg) => dovetailTabs(sg, dt).count >= 2)),
    'dovetailNeckWidth: a seam between its posts is too short for a pair of tabs — narrow the neck, lower dovetailAngle or dovetailDepth, or split at posts further apart',
  );
  check(p.dovetailPinD >= 0, 'dovetailPinD must not be negative');
  if (p.dovetailPinD > 0) {
    // The teardrop at mid-thickness: its round bottom and pointed top inside the plate,
    // clear of the rebate floors on the faces posts seat in.
    const r = pinHoleD(dt) / 2;
    const t = p.plateThickness;
    const below = f.rebateTip ? p.postRebateDepth : 0;
    const above = f.rebateBase ? p.postRebateDepth : 0;
    check(
      t / 2 - r > below && t / 2 + r * Math.SQRT2 < t - above,
      'dovetailPinD is too large for the plate: its teardrop hole at mid-thickness would break into a face or a post rebate — reduce it, or raise plateThickness',
    );
    // Across the seam, clear of the bolt hole and recess of each post at its ends.
    const recess = Math.max(
      d.boltHoleD / 2,
      p.boltCounterbore ? p.counterboreDiameter / 2 : 0,
      f.throughMode && p.nutPocket ? d.nutPocketAf / Math.sqrt(3) : 0,
    );
    check(
      pinShift(dt) + r < p.postSize / 2 - recess,
      'dovetailPinD: the pin channel would break into the bolt holes beside the seam — reduce it or dovetailClearance, or raise dovetailAngle',
    );
  }
}
