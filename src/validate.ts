/**
 * Parameter validation: one place that fails loudly on impossible geometry,
 * before anything is built.
 *
 * The checks run in order, the most fundamental for a given input first. A failed
 * check throws a `DesignError`.
 */
import { dovetailSpecOf, layoutSpecOf, ridgeSpecOf, type Dims, type Flags, type SettledParams } from './config.js';
import { dovetailTabs, headFlat, junctionRadius, pinHoleD, snapHalfThickness } from './dovetail.js';
import { insertRoom } from './hardware.js';
import { minPostGap, postCenters, seams, type SeamSegment } from './layout.js';
import { check } from './params.js';
import { ridgesClear } from './ridges.js';
import { columnToGroove, thinnestWeb } from './webs.js';

const COS30 = Math.cos(Math.PI / 6);

const whole = (n: number) => Number.isInteger(n);

/** A length worked out for a message, without a float's tail. */
const mm = (v: number) => String(Math.round(v * 1000) / 1000);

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
    p.levels === 1 || f.tied,
    'multiple levels require postFastening "through" or "chicago" (a middle plate has posts on both faces, so it must be clamped by one fastening per column, not bolted)',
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
  check(!f.insertMode || p.postSize > p.insertHoleDiameter, 'postSize must exceed insertHoleDiameter');
  check(p.boltDiameter > 0, 'boltDiameter must be positive');

  // --- rounded corner post (posts sit flush: its radius is the plate's) ---
  check(
    d.cornerRound > 0,
    'plateCornerRadius must be positive (the rounded corner post needs a positive radius)',
  );
  check(
    d.cornerRound <= p.postSize,
    "plateCornerRadius must be at most postSize (it is the rounded corner post's radius too)",
  );
  // The inner chamfer's plan line is x + y = 2*postSize - cornerInnerChamfer, so its
  // distance from the bore at [inset, inset] is (2*postSize - chamfer - 2*inset)/√2.
  // The facet must clear that bore — and the wider counterbore seat, where one bears
  // on the post face — or a large chamfer silently eats into the column. The worst
  // case bore is the round rod / pilot hole, or the joiner hex's corners.
  const boreW = f.joinerMode ? d.joinerHexAf / COS30 : d.postBoreD;
  const cornerFacetClear = Math.max(boreW, d.headRecessD);
  check(p.cornerInnerChamfer >= 0, 'cornerInnerChamfer must be non-negative');
  check(p.cornerInnerChamfer < p.postSize, 'cornerInnerChamfer must be less than the post size');
  // An oversized bore is a more fundamental error, reported by the fastening checks.
  check(
    boreW >= p.postSize ||
      p.cornerInnerChamfer <=
        2 * p.postSize - 2 * d.cornerColumnInset - (Math.SQRT2 * cornerFacetClear) / 2 + 1e-9,
    'cornerInnerChamfer is too large: the inner-corner facet would cut into the bolt bore / counterbore seat (reduce cornerInnerChamfer or increase postSize)',
  );

  // --- outboard corner columns --------------------------------------------
  // The bore and its plate hole move toward the outer corner together, so the new
  // limits are the post's outer faces and the rounded corner they move into.
  const cornerHoleW = Math.max(d.columnPlateHoleD, cornerFacetClear);
  check(p.cornerPostOutset >= 0, 'cornerPostOutset must be non-negative');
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
  // A thin post's column is at its middle, postThin/2 in from the plate edge. Thin is
  // the default style and, left unset, postThin follows the corner: say where it came
  // from, and that a block post needs neither.
  const thinFrom = " (unset, postThin is postSize - cornerInnerChamfer / 2; or set intermediatePostStyle: 'block')";
  check(
    !hasThin || p.postThin > boreW,
    `postThin too small for the bore: the bolt / rod / joiner cut would breach the thin post's faces${thinFrom}`,
  );
  // Its plate hole must stay inboard of the plate edge and of the edge chamfer.
  const edgeChamfer = p.plateChamferTop || p.plateChamferBottom ? p.plateEdgeChamfer : 0;
  check(
    !hasThin || p.postThin > d.columnPlateHoleD + 2 * edgeChamfer,
    `postThin too small: the bolt hole / counterbore / nut pocket of a thin post would breach the plate edge or its chamfer (need postThin > the widest plate cut + 2 * plateEdgeChamfer)${thinFrom}`,
  );

  // --- plates and fit ----------------------------------------------------
  check(p.baseTolerance >= 0, 'baseTolerance must be non-negative');
  check(p.plateThickness > 0, 'plateThickness must be positive');
  check(
    p.plateEdgeChamfer >= 0 && p.plateEdgeChamfer < p.plateThickness / 2,
    'plateEdgeChamfer must be between 0 and half the plate thickness',
  );
  // The chamfer runs round the corners inside their radius, which it would use up.
  check(
    edgeChamfer === 0 || p.plateCornerRadius > edgeChamfer,
    'plateCornerRadius must exceed plateEdgeChamfer (the chamfer would leave the plate no rounded corner)',
  );
  check(p.boltClearance >= 0, 'boltClearance must be non-negative');
  // Blind and insert fastening only: the other modes engage nothing.
  check(
    f.boredThrough || f.insertMode || (p.postHoleDiameter > 0 && p.postHoleDiameter < p.boltDiameter),
    'postHoleDiameter must be positive and less than boltDiameter (the bolt threads into it)',
  );
  check(f.boredThrough || p.boltEngagement > 0, 'boltEngagement must be positive');
  check(
    f.boredThrough || 2 * p.boltEngagement <= shortestBay,
    'boltEngagement is too deep for the post height (2*boltEngagement <= boxHeight - 2*plateThickness)',
  );
  check(!p.boltCounterbore || p.counterboreClearance >= 0, 'counterboreClearance must be non-negative');
  check(!f.counterbored || p.counterboreDepth > 0, 'counterboreDepth must be positive');
  check(
    !f.counterbored || p.counterboreDepth < p.plateThickness,
    'counterboreDepth must be less than plateThickness (unset, it is the head height, plus washerThickness with boltWasher and bridgeLayers * bridgeLayerHeight where it is bridged)',
  );
  check(
    !f.counterbored || p.counterboreDiameter > d.boltHoleD,
    'counterboreDiameter must exceed the bolt hole diameter',
  );
  check(!p.boltWasher || p.washerThickness > 0, 'washerThickness must be positive');
  check(
    !p.boltWasher || p.washerDiameter > d.boltHoleD,
    'washerDiameter must exceed the bolt hole diameter (the washer must seat on the plate round it)',
  );
  check(
    !p.boltWasher || !f.counterbored || p.counterboreDiameter >= p.washerDiameter,
    'counterboreDiameter must be at least washerDiameter (the washer must drop into the counterbore)',
  );

  // --- gradual bridging ---------------------------------------------------
  // The steps must fit in the recess they bridge, with a seat left below them.
  check(
    p.bridgeLayers >= 0 && whole(p.bridgeLayers),
    'bridgeLayers must be a non-negative whole number (it counts print layers)',
  );
  check(p.bridgeLayers === 0 || p.bridgeLayerHeight > 0, 'bridgeLayerHeight must be positive when bridgeLayers > 0');
  check(
    !f.headBridged || d.headSeatDepth > 0,
    'the bridging support layers are deeper than the counterbore (reduce bridgeLayers / bridgeLayerHeight, or deepen counterboreDepth)',
  );
  check(
    !f.nutBridged || d.nutSeatDepth > 0,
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
  check(
    p.postRebateStyle === 'pocket' || p.postRebateStyle === 'ridge',
    'postRebateStyle must be "pocket" or "ridge"',
  );
  check(!f.hasRebate || p.postRebateDepth > 0, 'postRebateDepth must be positive when post rebates are on');
  check(!(f.hasRebate || f.hasRidge) || p.postRebateClearance >= 0, 'postRebateClearance must be non-negative');
  check(
    p.postRebatePosts === 'all' || p.postRebatePosts === 'corners',
    'postRebatePosts must be "all" or "corners"',
  );
  check(!f.hasRebate || p.postRebateDepth < p.plateThickness, 'postRebateDepth must be less than plateThickness');
  // Rebates are the default: say how to do without the pocket.
  const unpocketed = "; or set postRebateStyle: 'ridge', which cuts no pocket, or postRebate: 'none'";
  check(
    !f.hasRebate || !f.counterbored || p.postRebateDepth + p.counterboreDepth < p.plateThickness,
    `the post rebate and the head counterbore would meet through the plate (reduce postRebateDepth, counterboreDepth or bridgeLayers, or raise plateThickness above ${mm(p.postRebateDepth + p.counterboreDepth)}${unpocketed})`,
  );
  check(
    !f.hasRebate || !(f.throughMode && p.nutPocket) || p.postRebateDepth + p.nutPocketDepth < p.plateThickness,
    `the post rebate and the nut pocket would meet through the plate (reduce postRebateDepth, nutPocketDepth or bridgeLayers, or raise plateThickness above ${mm(p.postRebateDepth + p.nutPocketDepth)}${unpocketed})`,
  );
  check(
    !f.hasRebate || !(f.chicagoMode && p.boltCounterbore) || p.postRebateDepth + d.barrelRecessDepth < p.plateThickness,
    `the post rebate and the barrel head's counterbore would meet through the plate (reduce postRebateDepth, barrelHeadHeight or bridgeLayers, or raise plateThickness above ${mm(p.postRebateDepth + d.barrelRecessDepth)}${unpocketed})`,
  );
  check(
    p.levels === 1 || !(f.rebateBase && f.rebateTip) || 2 * p.postRebateDepth < p.plateThickness,
    'post rebates on both faces of a middle plate would meet through it (need 2*postRebateDepth < plateThickness)',
  );

  check(
    !f.hasRidge || (p.postRebateRidgeHeight > 0 && p.postRebateRidgeHeight < shortestBay),
    'postRebateRidgeHeight must be positive and less than the clear height of every bay',
  );
  check(!f.hasRidge || p.postRebateRidgeWidth > 0, 'postRebateRidgeWidth must be positive');
  check(
    p.levels === 1 || !(f.ridgeBase && f.ridgeTip),
    'ridges on both faces of a middle plate would leave it no flat face to print on (set postRebate to "bottom" or "top")',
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
  // A thin post seats its panels in its side faces as a block does, but its column is
  // level with the groove: the groove and lip recess must stay inside its depth, and
  // clear the column along the wall.
  check(
    !p.panelSeatsInPosts || !hasThin || p.panelCover + p.panelGrooveWidth + (p.panelLip ? p.panelLipSize : 0) < p.postThin,
    'the panel groove must fit within postThin (need panelCover + panelGrooveWidth, and panelLipSize with panelLip, < postThin)',
  );
  check(
    !p.panelSeatsInPosts || !hasThin || p.postSize / 2 - p.panelGrooveDepth > Math.max(boreW, d.columnPlateHoleD) / 2,
    "panelGrooveDepth too deep for thin posts: a groove would reach the column's bore or plate hole (need postSize/2 - panelGrooveDepth > half the widest)",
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

  // --- post fastening -----------------------------------------------------
  check(
    p.postFastening === 'blind' || f.insertMode || f.throughMode || f.chicagoMode || f.joinerMode,
    'postFastening must be "blind", "insert", "through", "chicago" or "joiner"',
  );

  // --- threaded inserts ---------------------------------------------------
  // A plate hole as wide as the insert would let a tight bolt draw it out of the post.
  check(
    !f.insertMode || p.insertHoleDiameter > d.boltHoleD,
    'insertHoleDiameter must exceed the bolt hole diameter (the plate round its hole keeps the insert in the post)',
  );
  check(!f.insertMode || p.insertLength > 0, 'insertLength must be positive');
  check(
    !f.insertMode || p.boltEngagement >= p.insertLength + insertRoom,
    `boltEngagement is too shallow for the insert: it needs ${mm(p.insertLength + insertRoom)}, insertLength and ${insertRoom} mm below it for the plastic it displaces`,
  );

  // --- pass-through fasteners ---------------------------------------------
  check(!f.throughMode || p.tieRodClearance >= 0, 'tieRodClearance must be non-negative');
  check(
    !f.throughMode || d.tieRodHoleD < p.postSize,
    'the tie-rod through hole is too large for the post (reduce boltDiameter or tieRodClearance, or increase postSize)',
  );
  check(!f.throughMode || !p.nutPocket || p.nutPocketDepth > 0, 'nutPocketDepth must be positive');
  check(
    !f.throughMode || !p.nutPocket || p.nutPocketDepth < p.plateThickness,
    'nutPocketDepth must be less than plateThickness',
  );
  check(
    !f.throughMode || !p.nutPocket || d.nutPocketAf > d.boltHoleD,
    'nutAcrossFlats must exceed boltDiameter (the nut pocket must surround the rod hole)',
  );
  // The nut pocket is on the outer face, the grooves on the inner one, so they meet only
  // where they overlap both in depth and in plan. In plan the pocket counts at its corners.
  // In depth it goes to the nut's seat: the bridging steps past it stay inside its outline.
  check(
    !f.throughMode ||
      !p.nutPocket ||
      !f.hasGroove ||
      d.nutSeatDepth + p.panelGrooveDepth < p.plateThickness ||
      columnToGroove(p, f, d) > d.nutPocketAf / COS30 / 2,
    `nut pocket and panel groove would overlap inside the plate (reduce panelGrooveDepth or nutPocketDepth, or raise plateThickness above ${mm(d.nutSeatDepth + p.panelGrooveDepth)})`,
  );

  // --- Chicago bolts ------------------------------------------------------
  if (f.chicagoMode) checkBarrels(p, f, d);

  // --- joiner fasteners (worst case: the hex's circumscribed diameter) ----
  check(!f.joinerMode || p.joinerClearance >= 0, 'joinerClearance must be non-negative');
  check(
    !f.joinerMode || p.joinerAcrossFlats > d.boltHoleD,
    'joinerAcrossFlats must exceed the bolt hole diameter (the bolt must reach the joiner through the hex cut)',
  );
  check(
    !f.joinerMode || d.joinerHexAf / COS30 < p.postSize,
    'the joiner hex cut is too large for the post (reduce joinerAcrossFlats or joinerClearance, or increase postSize)',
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
    'split posts would overlap their neighbours (reduce splitWidths, splitDepths, postsAlongWidth or postsAlongDepth, or increase boxWidth or boxDepth)',
  );

  // --- post ridges --------------------------------------------------------
  // Along a post's side face, from the plate's edge chamfer or the wall panel to the
  // face's inner end, no shorter than its foot is wide; and clear of the next post.
  if (f.hasRidge) {
    const ridge = ridgeSpecOf(p, f);
    const start = Math.max(...Object.values(ridge.start));
    check(
      ridge.cornerReach - start >= ridge.width,
      'no room for a ridge beside the corner posts: it runs from the plate edge chamfer, or the wall panel, to the inner chamfer (reduce cornerInnerChamfer, postRebateRidgeHeight or postRebateRidgeWidth, or increase postSize)',
    );
    check(
      ridge.cornersOnly || p.postsAlongWidth + p.postsAlongDepth === 0 || ridge.edgeReach - start >= ridge.width,
      'no room for a ridge beside the intermediate posts: it runs from the plate edge chamfer, or the wall panel, to their inner face (increase postThin or postSize, or reduce postRebateRidgeHeight or postRebateRidgeWidth)',
    );
    check(
      ridgesClear(layoutSpecOf(p, f, d), ridge),
      'a ridge beside one post would foul the next (reduce postRebateRidgeHeight, postRebateRidgeWidth or the posts along that edge, or enlarge the box)',
    );
  }

  // --- thinnest web -------------------------------------------------------
  // The checks above only keep the cuts from meeting: this asks for more between them.
  check(p.minWeb >= 0, 'minWeb must be non-negative');
  if (p.minWeb > 0) {
    const web = thinnestWeb(p, f, d);
    check(
      web.thickness >= p.minWeb - 1e-9,
      `minWeb: ${web.where} is ${web.thickness.toFixed(2)} mm thick, less than ${p.minWeb} (it is set by ${web.setBy})`,
    );
  }

  // --- split joint --------------------------------------------------------
  check(p.splitJoint === 'butt' || p.splitJoint === 'dovetail', "splitJoint must be 'butt' or 'dovetail'");
  if (f.dovetailSeams) checkDovetail(p, f, d, seams(layoutSpecOf(p, f, d)).flatMap((seam) => seam.segments));
}

/** The checks on a Chicago bolt's barrel: in the post, in the plate, and along the column. */
function checkBarrels(p: SettledParams, f: Flags, d: Dims): void {
  check(p.barrelDiameter > p.boltDiameter, 'barrelDiameter must exceed boltDiameter (the barrel is threaded inside)');
  check(p.barrelClearance >= 0, 'barrelClearance must be non-negative');
  check(
    d.postBoreD < p.postSize,
    "the barrel's bore is too large for the post (reduce barrelDiameter or barrelClearance, or increase postSize)",
  );
  if (p.boltCounterbore) {
    check(p.barrelHeadHeight > 0, 'barrelHeadHeight must be positive');
    check(
      d.barrelRecessDepth < p.plateThickness,
      `barrelHeadHeight is too deep for the plate: its counterbore, with any bridging steps, must be less than plateThickness (raise plateThickness above ${mm(d.barrelRecessDepth)})`,
    );
  }
  check(p.barrelHeadDiameter > d.barrelHoleD, "barrelHeadDiameter must exceed the barrel's plate hole (barrelDiameter + boltClearance)");
  // A groove meets the recess only where they overlap both in depth and in plan, as it does
  // a nut pocket; the barrel's hole and bore run past every depth.
  const apart = f.hasGroove ? columnToGroove(p, f, d) : Infinity;
  check(
    apart > Math.max(d.barrelHoleD, d.postBoreD) / 2,
    'panelGrooveDepth too deep: a panel groove would reach the barrel (reduce it, panelCover or panelGrooveWidth)',
  );
  check(
    !p.boltCounterbore || d.barrelSeatDepth + p.panelGrooveDepth < p.plateThickness || apart > d.barrelRecessD / 2,
    `barrel counterbore and panel groove would overlap inside the plate (reduce panelGrooveDepth or barrelHeadHeight, or raise plateThickness above ${mm(d.barrelSeatDepth + p.panelGrooveDepth)})`,
  );
  // The bolt engages its own diameter of thread at least. The barrel stops inside the bay it
  // starts in, as the next plate has only the bolt's hole; and two leave a gap between them.
  check(p.barrelLength >= p.boltDiameter, 'barrelLength must be at least boltDiameter (the bolt needs that much thread)');
  const ends = [d.bayHeights[0]!, d.bayHeights[d.bayHeights.length - 1]!];
  const bay = f.barrelAtBothEnds ? Math.min(...ends) : ends[p.throughBoltInverted ? 0 : 1]!;
  const room = p.plateThickness - d.barrelSeatDepth + bay;
  check(p.barrelLength <= room, `barrelLength is too long: the barrel would reach the next plate (${mm(room)} at most)`);
  check(
    !f.barrelAtBothEnds || 2 * p.barrelLength < p.boxHeight - 2 * d.barrelSeatDepth,
    'barrelLength is too long: the barrels would meet before they clamp (shorten it, or set barrelExtension: false)',
  );
}

/** The checks on a dovetail seam, for each of its segments. */
export function checkDovetail(p: SettledParams, f: Flags, d: Dims, segments: readonly SeamSegment[]): void {
  const dt = dovetailSpecOf(p);
  check(p.dovetailDepth > 0, 'dovetailDepth must be positive');
  check(p.dovetailNeckWidth > 0, 'dovetailNeckWidth must be positive');
  check(p.dovetailAngle > 0 && p.dovetailAngle <= 45, 'dovetailAngle must be over 0 and at most 45 degrees');
  check(p.dovetailClearance >= 0, 'dovetailClearance must be non-negative');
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
  const tabs = segments.map((segment) => dovetailTabs(segment, dt));
  check(
    tabs.every((run) => run.count >= 2),
    'dovetailNeckWidth: a seam between its posts is too short for a pair of tabs — narrow the neck, lower dovetailAngle or dovetailDepth, or split at posts further apart',
  );
  check(
    tabs.every((run) => headFlat(dt, run.width) > 0),
    "dovetailCornerRadius is too large for the tabs: a head's two rounded corners would meet — reduce it, or raise dovetailNeckWidth",
  );
  check(p.dovetailSnap >= 0, 'dovetailSnap must be non-negative');
  if (p.dovetailSnap > 0) {
    const ridge = `dovetailSnap: the ridge on a tab's end, ${d.snapHeight.toFixed(2)} mm tall,`;
    check(
      snapHalfThickness(d.snapHeight) < p.plateThickness / 2 - p.dovetailChamfer,
      `${ridge} is too thick for the plate between the seam's chamfers — reduce it or dovetailClearance, or raise plateThickness`,
    );
    check(
      tabs.every((run) => headFlat(dt, run.width) > 2 * d.snapHeight),
      `${ridge} doesn't fit between the end's rounded corners — reduce it, dovetailClearance or dovetailCornerRadius, or raise dovetailNeckWidth`,
    );
  }
  check(p.dovetailPinD >= 0, 'dovetailPinD must be non-negative');
  if (p.dovetailPinD > 0) {
    check(p.dovetailPinClearance >= 0, 'dovetailPinClearance must be non-negative');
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
    // Across the seam, clear of each other, inside the tabs, and clear of the bolt hole and
    // recess of each post at its ends.
    const o = p.dovetailPinOffset;
    check(
      o === 0 || o > r,
      `dovetailPinOffset must be 0, for one pin on the seam line, or over ${r.toFixed(2)} mm, to keep the pair's holes apart`,
    );
    check(
      o + r < p.dovetailDepth / 2 - p.dovetailClearance,
      "dovetailPinOffset: the pin holes would break out of the tabs' ends — reduce it, or raise dovetailDepth",
    );
    check(
      o + r < (p.postSize - d.columnPlateHoleD) / 2,
      'dovetailPinOffset: the pin holes would break into the bolt holes beside the seam — reduce it, dovetailPinD or dovetailPinClearance, or raise postSize',
    );
  }
}
