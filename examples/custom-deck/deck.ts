/**
 * A custom deck on a Rigframe frame: the build both models in this directory
 * share.
 *
 * The frame is sized to stand on the floor of a case that is wider at its rim than
 * at its floor, so the top plate — the deck — is bigger than the frame and is not
 * the stock plate. It is built with the library's own `plate()` from the stock top
 * plate's specification, given its own footprint: the frame's columns, rebates and
 * split seam land on it where the posts do, and the deck stays one end of every
 * fastening column. Then it takes its own cutouts: a window and four counterbored
 * ear holes for each device face, and a vent grid behind each.
 *
 * Both plates are wider than a print bed, so they split across the width. The halves
 * meet in a dovetail seam, locked by a pair of pins along it, and the mid-span posts the split
 * doubles are joined back into one part spanning the seam. The pass-through columns
 * are inverted — every bolt drops in from the deck — and every post end is rebated
 * into its plate.
 *
 * Every cutout is placed against the frame's own layout and checked clear of it, so
 * the frame and the cutouts can't fight.
 *
 * Units: millimetres, in the frame's coordinates: its floor footprint from the
 * origin, the deck overhanging it on every side.
 */
import { cylinder, drawRectangle, mirror, translate, type Shape3D, type ValidSolid } from 'brepjs';
import {
  cutTools,
  DesignError,
  platePocket,
  plate,
  prism,
  rigframe,
  teardropHole,
  type PlacedPart,
  type PlateSpec,
  type Vec2,
} from 'rigframe';

// ---------------------------------------------------------------------------
// The frame
// ---------------------------------------------------------------------------

export const frame = rigframe({
  // The case floor: the frame stands on it.
  boxWidth: 355,
  boxDepth: 242,
  boxHeight: 114,
  plateCornerRadius: 20,
  // The deck's top face is the operating surface: square at its edge.
  plateChamferTop: false,
  postSize: 27,
  cornerInnerChamfer: 20,
  cornerPostOutset: 2,
  // One thin post mid-span on the front and back.
  postsAlongWidth: 1,
  intermediatePostStyle: 'thin',
  postThin: 15,
  // Split across the width in a pinned dovetail seam, the doubled posts joined back into one.
  splitWidths: [1],
  splitJoint: 'dovetail',
  splitPostsJoined: true,
  // One rod per column, dropped in from the deck.
  postFastening: 'through',
  throughBoltInverted: true,
  // Every post end keyed into its plate.
  postRebate: 'both',
  // The deck prints face down, the bottom plate as modelled: both bridge the recess
  // that faces down, so deepen each recess by what its steps take.
  bridgeLayers: 2,
  counterboreDepth: 5.1, // 4.5 + 0.6
  nutPocketDepth: 4.6, // 4.0 + 0.6
});

const p = frame.params;

// ---------------------------------------------------------------------------
// The deck
// ---------------------------------------------------------------------------

/** The deck: the case rim, its own corner round. */
export const DECK = { width: 384, depth: 267, cornerRadius: 30 } as const;
/** Where the frame's origin lands on the deck: centred. */
export const DECK_OFFSET: Vec2 = [(DECK.width - p.boxWidth) / 2, (DECK.depth - p.boxDepth) / 2];

/** A device face: its window, and the M3 ear holes either side of it. */
export const FACE = {
  window: [140, 52] as const,
  windowRound: 4,
  earPitch: [156, 40] as const,
  earHoleD: 3.4,
  earCboreD: 6.5,
  // The M3 head height, plus the bridging steps (the deck prints face down).
  earCboreDepth: 3.0 + 0.6,
};

/** The two device faces, side by side, in frame coordinates: one in the middle of each half of the deck. */
export const FACES: readonly Vec2[] = [
  [(p.boxWidth - DECK.width / 2) / 2, 70],
  [(p.boxWidth + DECK.width / 2) / 2, 70],
];

/** A vent grid behind each face: round holes on a square pitch. */
export const VENT = { holeD: 4, pitch: 9, columns: 15, rows: 7, gapBehindFace: 26 };

/** Keep every cutout this far clear of a column's widest cut and of the seam's. */
const MARGIN = 3;

/** The axis-aligned box a face's cuts take, [x0, y0, x1, y1], in frame coordinates. */
function faceRect([x, y]: Vec2) {
  const w = Math.max(FACE.window[0], FACE.earPitch[0] + FACE.earCboreD) / 2;
  const d = Math.max(FACE.window[1], FACE.earPitch[1] + FACE.earCboreD) / 2;
  return [x - w, y - d, x + w, y + d] as const;
}

/** A face's vent grid, as its hole centres. */
function ventHoles([x, y]: Vec2): Vec2[] {
  const y0 = faceRect([x, y])[3] + VENT.gapBehindFace;
  const holes: Vec2[] = [];
  for (let i = 0; i < VENT.columns; i++) {
    for (let j = 0; j < VENT.rows; j++) {
      holes.push([x + (i - (VENT.columns - 1) / 2) * VENT.pitch, y0 + j * VENT.pitch]);
    }
  }
  return holes;
}

/**
 * Checks every cutout against the frame: clear of each fastening column's widest
 * cut, of the split seam's, and inside the deck.
 */
function checkCutouts(): void {
  const column = frame.dims.columnPlateHoleD / 2 + MARGIN;
  const [seam] = frame.regions.length > 1 ? [frame.regions[0]![2]] : [];
  // The dovetail tabs span dovetailDepth across the seam line, centred on it, and each
  // sub-plate is cut back from them by the clearance, and deeper by the snap grooves.
  const joint = frame.flags.dovetailSeams ? p.dovetailDepth / 2 + p.dovetailClearance + frame.dims.snapHeight : 0;
  for (const at of FACES) {
    const r = faceRect(at);
    const vents = ventHoles(at);
    const boxes = [r, ...vents.map(([x, y]) => [x - VENT.holeD / 2, y - VENT.holeD / 2, x + VENT.holeD / 2, y + VENT.holeD / 2] as const)];
    for (const [cx, cy] of frame.fastenerCenters) {
      for (const b of boxes) {
        const dx = Math.max(b[0] - cx, 0, cx - b[2]);
        const dy = Math.max(b[1] - cy, 0, cy - b[3]);
        if (Math.hypot(dx, dy) < column) {
          throw new DesignError(`a cutout at [${at}] reaches the fastening column at [${cx}, ${cy}]`);
        }
      }
    }
    for (const b of boxes) {
      if (seam !== undefined && b[0] < seam + joint + MARGIN && b[2] > seam - joint - MARGIN) {
        throw new DesignError(`a cutout at [${at}] reaches the split seam at x = ${seam}`);
      }
      const [ox, oy] = DECK_OFFSET;
      if (b[0] < -ox + MARGIN || b[2] > p.boxWidth + ox - MARGIN || b[1] < -oy + MARGIN || b[3] > p.boxDepth + oy - MARGIN) {
        throw new DesignError(`a cutout at [${at}] runs off the deck`);
      }
    }
  }
}

checkCutouts();

/** What the faces and vents take out of the deck, in frame coordinates. */
function cutouts(): Shape3D[] {
  const t = p.plateThickness;
  const tools: Shape3D[] = [];
  // The ear counterbores open on the deck's top face, which prints face down: the
  // library's own bridged pocket, with the same layer scheme as the columns.
  const ear = platePocket({
    thickness: t,
    holeD: FACE.earHoleD,
    recess: { kind: 'counterbore', diameter: FACE.earCboreD, depth: FACE.earCboreDepth },
    face: 'top',
    bridgeLayers: p.bridgeLayers,
    bridgeLayerHeight: p.bridgeLayerHeight,
  });
  for (const [x, y] of FACES) {
    const window = drawRectangle(FACE.window[0], FACE.window[1], FACE.windowRound).translate(x, y);
    tools.push(prism(window, -1, t + 2));
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        const at = [x + (sx * FACE.earPitch[0]) / 2, y + (sy * FACE.earPitch[1]) / 2, 0] as const;
        tools.push(...ear.map((tool) => translate(tool, [...at])));
      }
    }
    for (const [hx, hy] of ventHoles([x, y])) tools.push(cylinder(VENT.holeD / 2, t + 2, { at: [hx, hy, -1] }));
  }
  return tools;
}

/**
 * The seam's pin channels, their teardrops turned to point at z = 0: the stock
 * plates print as modelled, so the library points them at z = t, but the deck prints
 * face down, z = 0 up.
 */
function pinChannels(joint: NonNullable<PlateSpec['joint']>): Shape3D[] {
  const mid = p.plateThickness / 2;
  return joint.pins.map((pin) =>
    mirror(teardropHole(joint.pinHoleD, pin.axis === 'x' ? 'y' : 'x', pin.at, mid, pin.from, pin.to), {
      normal: [0, 0, 1],
      at: [0, 0, mid],
    }),
  );
}

/**
 * Sub-plate `index` of the deck, in frame coordinates, standing on z = 0: the
 * stock top plate's specification on the deck's footprint, its z = t recesses
 * bridged and its pin channels turned since it prints face down, then the cutouts.
 */
export function deckPlate(index: number): ValidSolid {
  const spec = frame.plateSpec('top', index, { ...DECK, offset: DECK_OFFSET });
  const { joint } = spec;
  const blank = plate({ ...spec, bridgeLayers: p.bridgeLayers, joint: joint && { ...joint, pins: [] } });
  const pinned = joint ? cutTools(blank, pinChannels(joint)) : blank;
  return cutTools(translate(pinned, [-DECK_OFFSET[0], -DECK_OFFSET[1], 0]), cutouts());
}

/** The whole box: the stock bottom plates and posts, and the deck on top. */
export function assembly(): PlacedPart[] {
  const top = p.boxHeight - p.plateThickness;
  return [
    ...frame.placePlates(0).filter((part) => part.name.includes('bottom')),
    ...frame.placePosts(frame.tierZ(0)),
    ...frame.regions.map((_, i) => ({
      name: `deck-${i}`,
      kind: 'plate' as const,
      shape: translate(deckPlate(i), [0, 0, top]),
    })),
  ];
}
