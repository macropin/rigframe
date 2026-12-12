/**
 * Rigframe for brepjs: a parametric frame for 3D-printed enclosures — two or more
 * plates held apart by bolted posts, with optional wall panels.
 *
 *   import { rigframe } from 'rigframe';
 *   const frame = rigframe({ boxWidth: 300, postsAlongWidth: 1 });
 *   const plate = frame.plate('bottom');
 *
 * The kernel is the caller's to register, on the brepjs this package peers with.
 */
export { DesignError, check } from './params.js';
export {
  defaults,
  dimsOf,
  dovetailSpecOf,
  flagsOf,
  layoutSpecOf,
  panelSpecOf,
  settle,
  type CornerPostStyle,
  type Dims,
  type Flags,
  type IntermediatePostStyle,
  type PostFastening,
  type PostRebate,
  type PostRebatePosts,
  type RigframeParams,
  type SettledParams,
  type SplitJoint,
} from './config.js';
export { isoNut, isoScrew, isoSizes, type NutSpec, type ScrewSpec } from './iso.js';
export { validate } from './validate.js';
export { Outline, type Bounds2D, type Point, type Segment } from './outline.js';
export {
  centersInRect,
  lipBoxes,
  minPostGap,
  panelBoxes,
  placementBores,
  plateRegions,
  postCenters,
  postLayout,
  postPlacements,
  rectsInRect,
  seams,
  splitXCoords,
  splitYCoords,
  wallBodyBoxes,
  wallLipRects,
  wallPanelBodyRects,
  wallPanelRects,
  type BaySpec,
  type LayoutPost,
  type LayoutSpec,
  type PanelBox,
  type PanelSpec,
  type Placement,
  type PostKind,
  type Rect,
  type Seam,
  type SeamSegment,
  type Vec2,
} from './layout.js';
export {
  dovetailFlare,
  dovetailTabs,
  junctionRadius,
  pinChannels,
  pinExtent,
  pinHoleD,
  pinShift,
  subPlateOutline,
  tabRun,
  type DovetailSpec,
  type PinChannel,
  type Tabs,
} from './dovetail.js';
export { centredRect, cornerAngle, cornerPostProfile, placeProfile, thinCornerProfile } from './profiles.js';
export { boxBetween, common, cutTools, fuseSolids, prism, single } from './solid.js';
export { chamferedSlab, chamferedSlabVolume, type SlabSpec, type SquareUnder } from './slab.js';
export {
  bridgedRecess,
  hexagonOutline,
  ngonOutline,
  platePocket,
  postPocket,
  roundHole,
  supportStep,
  teardropHole,
  teardropOutline,
  type BoreSpec,
  type PlatePocketSpec,
  type Recess,
  type RecessSpec,
} from './fasteners.js';
export { plate, plateTools, type PlateJoint, type PlateRebates, type PlateSpec } from './plate.js';
export {
  blockPost,
  cornerPost,
  thinCornerPost,
  thinPost,
  type BlockPostSpec,
  type CornerPostSpec,
  type ThinCornerPostSpec,
  type ThinPostSpec,
} from './post.js';
export { panel } from './panel.js';
export {
  partColours,
  rigframe,
  type BayPanel,
  type PartKind,
  type PlacedPart,
  type PlateFootprint,
  type PlateRole,
  type PostFootprint,
  type Rigframe,
} from './frame.js';
export { bom, printableParts, type BomRow, type PrintablePart } from './bom.js';
