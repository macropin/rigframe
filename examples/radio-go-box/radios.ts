/**
 * The radios: the measured faces each head is cut for, and what a head, the SB50
 * and the coax bulkheads take out of the deck.
 *
 * This is the user's own geometry, not part of Rigframe: the NEGATIVES cut from a
 * library part. Both radios mount face up in the deck, so every cut here goes
 * through the plate thickness (the z axis), centred on the origin; the caller
 * places it.
 *
 * ⚠ The radio sizes are the units in hand, and the deck cut from them fits. They
 *   are not a specification: measure your radio, and print its face coupon (a thin
 *   slab carrying just its cutout) before you print a deck.
 *
 * Units: millimetres.
 */
import { cylinder, drawCircle, drawRectangle, rotate, translate, type Drawing, type Shape3D, type ValidSolid } from 'brepjs';
import { boxBetween, check, Outline, platePocket, prism, type Point, type Vec2 } from 'brepjs-rigframe';

/** Overshoot, so a cut breaks cleanly out of the face it is made in. */
export const EPS = 0.01;

// ---------------------------------------------------------------------------
// Measured faces, and how a window is cut to one
// ---------------------------------------------------------------------------

export interface RadioParams {
  /** Corner radius of a face window. */
  readonly radioWinRound: number;
  /** Fit clearance, added to each face dimension. */
  readonly radioFaceClearance: number;
  /**
   * Extra clearance on top of that fit, added to each face dimension: a head is fed
   * up through its window from inside the box, so the window has to pass the whole
   * head rather than merely fit the face it presents.
   */
  readonly radioFaceExtraClearance: number;
  /**
   * ⚠ Window edge to ear centre, in both axes. Derived, not a published pattern:
   * neither head has mounting ears, so this is the hole pattern of the retainer you
   * print. An ear sits on the diagonal from the window's rounded corner.
   */
  readonly radioEarMargin: number;
  /** The RT95's head face, width × height: the head in hand, smaller than the body it comes off. */
  readonly rt95Face: Vec2;
  /**
   * The RT95's face as an outline, traced off a 3D model of the head and centred on
   * its own bounding box, the top edge (+y) carrying a hump: a raised centre
   * section, its flanks ramped at 25°. Each shoulder outboard of a ramp is 22.5
   * wide, putting the ramp's foot at 60.6 - 22.5 = 38.1; the ramp rises the hump's
   * 2.938 over 2.938 / tan 25° = 6.301, so the hump's top starts at 31.799. The
   * hump's height and the bounding box are the trace's; the shoulder width and the
   * ramp angle are set here.
   */
  readonly rt95FaceTrace: readonly Point[];
  /** ⚠ The RT95's body cross-section, width × height: the maker's published shell, nothing proud of it. */
  readonly rt95Body: Vec2;
  /** The G90's head face, width × height: the head in hand. */
  readonly g90Face: Vec2;
  /**
   * How much looser the deck's G90 window is cut than its ring's opening, added to
   * each dimension. The ring is the fit to the face; the deck only has to pass it.
   */
  readonly g90DeckClearance: number;
  /** ⚠ The G90's body cross-section, width × height: the maker's published shell. */
  readonly g90Body: Vec2;
  /**
   * ⚠ The G90's mic wedge, for its RJ-45 plug: centre in from the front end of the
   * window's inner (+x) short side, width along it, and depth into the plate — deeper
   * than the plate, so it cuts right through. The jack position is not published.
   */
  readonly g90MicWedgeFromFront: number;
  readonly g90MicWedgeW: number;
  readonly g90MicWedgeDepth: number;
  /**
   * ⚠ The G90's rear notch, in the +y long side of its deck window: length along the
   * side, depth outboard of it, and its near end in from the outer (-x) end. What it
   * clears is not published.
   */
  readonly g90RearNotchLen: number;
  readonly g90RearNotchDepth: number;
  readonly g90RearNotchFromOuter: number;
  /** ⚠ The G90's four corner notches, one at each end of each long side: centre in from the corner. */
  readonly g90CornerNotchLen: number;
  readonly g90CornerNotchDepth: number;
  readonly g90CornerNotchFromCorner: number;
  /** ⚠ The G90's short-side notches, one in each short side: centre down from the top long side. */
  readonly g90ShortNotchLen: number;
  readonly g90ShortNotchDepth: number;
  readonly g90ShortNotchFromTop: number;
  /** M3 clearance: every ear, and the deck's other M3 bolts. */
  readonly radioBoltD: number;
  /** The ear counterbore for an M3 socket cap head (ISO 4762: 5.5 across, 3.0 tall), with play. */
  readonly radioCboreD: number;
  /** Where the head lands, down from the deck's top face: 0.2 below it. */
  readonly radioCboreSeat: number;
}

export const radioDefaults: RadioParams = {
  radioWinRound: 1.5,
  radioFaceClearance: 0.2,
  radioFaceExtraClearance: 1.0,
  radioEarMargin: 3,
  rt95Face: [121, 38],
  rt95FaceTrace: [
    [-60.6, -19.1],
    [60.6, -19.1],
    [60.6, 16.162],
    [38.1, 16.162],
    [31.799, 19.1],
    [-31.799, 19.1],
    [-38.1, 16.162],
    [-60.6, 16.162],
  ],
  rt95Body: [124, 39],
  g90Face: [121.5, 46.5],
  g90DeckClearance: 0.5,
  g90Body: [120, 45],
  g90MicWedgeFromFront: 17.25,
  g90MicWedgeW: 13,
  g90MicWedgeDepth: 10,
  g90RearNotchLen: 48.5,
  g90RearNotchDepth: 1.5,
  g90RearNotchFromOuter: 30,
  g90CornerNotchLen: 6,
  g90CornerNotchDepth: 1,
  g90CornerNotchFromCorner: 14.5,
  g90ShortNotchLen: 6,
  g90ShortNotchDepth: 1,
  g90ShortNotchFromTop: 18,
  radioBoltD: 3.4,
  radioCboreD: 6,
  radioCboreSeat: 3.2,
};

/** The vertices of an outline, in order. */
export const vertices = (o: Outline): Point[] => o.segments.map((s) => s.from);

/**
 * A polygon with its convex corners rounded to `r` and its concave ones left sharp:
 * shrunk by `r` with mitred joins, then grown back by `r` with rounded ones. The
 * outline keeps its size; each convex corner comes out at radius `r`, as a rounded
 * rectangle's four do.
 */
export function roundConvex(points: readonly Point[], r: number): Outline {
  if (r <= 0) return Outline.polygon(points);
  const v = vertices(Outline.polygon(points).offset(-r));
  const n = v.length;
  const turn = Math.sign(Outline.polygon(v).signedArea()) || 1;
  const dir = (i: number): Point => {
    const a = v[i]!;
    const b = v[(i + 1) % n]!;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
  };
  // Each edge's outward normal, and the points the moved edges reach at each vertex.
  const normal = (i: number): Point => [turn * dir(i)[1], -turn * dir(i)[0]];
  const at = (i: number, k: number): Point => [v[i]![0] + r * normal(k)[0], v[i]![1] + r * normal(k)[1]];
  const corners = v.map((_, i) => {
    const prev = (i - 1 + n) % n;
    const [ax, ay] = dir(prev);
    const [bx, by] = dir(i);
    const convex = turn * (ax * by - ay * bx) > 0;
    const arrive = at(i, prev);
    const leave = at(i, i);
    if (convex) return { convex, arrive, leave };
    // A concave corner stays sharp: where the two moved edges meet.
    const cross = ax * by - ay * bx;
    const s = ((leave[0] - arrive[0]) * by - (leave[1] - arrive[1]) * bx) / cross;
    const join: Point = [arrive[0] + s * ax, arrive[1] + s * ay];
    return { convex, arrive: join, leave: join };
  });
  const outline = new Outline(corners[0]!.leave);
  for (let k = 1; k <= n; k++) {
    const i = k % n;
    const c = corners[i]!;
    outline.lineTo(c.arrive);
    if (c.convex) outline.arcTo(v[i]!, c.leave, turn > 0 ? 'ccw' : 'cw');
  }
  return outline.close();
}

/** A rounded rectangle centred on the origin; a square rounded to half its side is a circle. */
export function roundedRect(w: number, h: number, r: number): Drawing {
  if (r <= 0) return drawRectangle(w, h);
  if (Math.abs(w - h) < 1e-9 && 2 * r >= w - 1e-9) return drawCircle(w / 2);
  return drawRectangle(w, h, r);
}

/** A face's window: the face plus both clearances, on each axis. */
export const radioWindow = (p: RadioParams, face: Vec2): Vec2 => [
  face[0] + p.radioFaceExtraClearance + p.radioFaceClearance,
  face[1] + p.radioFaceExtraClearance + p.radioFaceClearance,
];

/** The four ear centres around a window, from its centre. */
export const radioEars = (p: RadioParams, win: Vec2): Vec2[] =>
  [-1, 1].flatMap((sx) =>
    [-1, 1].map((sy): Vec2 => [sx * (win[0] / 2 + p.radioEarMargin), sy * (win[1] / 2 + p.radioEarMargin)]),
  );

/** The span of a point list on one axis. */
const span = (pts: readonly Point[], axis: 0 | 1) =>
  Math.max(...pts.map((q) => q[axis])) - Math.min(...pts.map((q) => q[axis]));

/** Whether a point is inside a polygon (ray casting). */
function inside(at: Vec2, poly: readonly Point[]): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]!;
    const [xj, yj] = poly[j]!;
    if (yi > at[1] !== yj > at[1] && at[0] < ((xj - xi) * (at[1] - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/** The distance from a point to a segment. */
function segmentDistance(at: Vec2, a: Point, b: Point): number {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const k = Math.max(0, Math.min(1, ((at[0] - a[0]) * dx + (at[1] - a[1]) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(at[0] - a[0] - k * dx, at[1] - a[1] - k * dy);
}

/**
 * The plate an ear's widest cut (diameter `d`) leaves between itself and a traced
 * window: the shortest distance to the outline, less its radius; negative if the
 * ear is inside it. Rounding the window's convex corners only puts plate back, so
 * the sharp outline is the conservative reading.
 */
export function earWebTraced(profile: readonly Point[], at: Vec2, d: number): number {
  if (inside(at, profile)) return -d / 2;
  return Math.min(...profile.map((a, i) => segmentDistance(at, a, profile[(i + 1) % profile.length]!))) - d / 2;
}

/** Everything derived from the measured faces, checked. `layers` and `layerH` are the deck's bridging. */
export function radios(p: RadioParams, layers: number, layerH: number) {
  const rt95Win = radioWindow(p, p.rt95Face);
  const g90Win = radioWindow(p, p.g90Face);
  const g90DeckWin: Vec2 = [g90Win[0] + p.g90DeckClearance, g90Win[1] + p.g90DeckClearance];
  // The same fit per side, for a face given as an outline.
  const radioFaceOffset = (p.radioFaceExtraClearance + p.radioFaceClearance) / 2;
  // The trace scaled onto the measured face: its shape is the model's, its gross size the
  // measurement's, so the window it makes has exactly rt95Win's bounding box and everything set out
  // from rt95Win stays where it is.
  const rt95FaceProfile = p.rt95FaceTrace.map(
    (q): Point => [(q[0] * p.rt95Face[0]) / span(p.rt95FaceTrace, 0), (q[1] * p.rt95Face[1]) / span(p.rt95FaceTrace, 1)],
  );
  const rt95WinProfile = vertices(Outline.polygon(rt95FaceProfile).offset(radioFaceOffset));
  // The ear counterbore as cut: the seat plus what its bridging steps take back.
  const radioCboreDepth = p.radioCboreSeat + layers * layerH;
  const r = {
    radioFaceOffset,
    rt95Win,
    rt95Holes: radioEars(p, rt95Win),
    rt95FaceProfile,
    rt95WinProfile,
    // The window's +y shoulder where the hump's ramp meets it: vertex 3 of the outline.
    rt95WinShoulder: rt95WinProfile[3]!,
    g90Win,
    g90Holes: radioEars(p, g90Win),
    g90DeckWin,
    // Off the ring's window: the wedge is centred on the jack, a feature of the head.
    g90MicWedgeY: p.g90MicWedgeFromFront - g90Win[1] / 2,
    // Off the deck's window: a notch is a feature of the outline it is cut in.
    g90RearNotchX: -g90DeckWin[0] / 2 + p.g90RearNotchFromOuter + p.g90RearNotchLen / 2,
    g90ShortNotchY: g90DeckWin[1] / 2 - p.g90ShortNotchFromTop,
    radioCboreDepth,
    radioCboreLayers: layers,
    radioCboreLayerH: layerH,
    // The widest cut an ear makes: what a head's placement is checked against.
    radioEarD: Math.max(p.radioBoltD, p.radioCboreD),
  };

  const wr = p.radioWinRound;
  check(
    Math.abs(r.g90MicWedgeY) + p.g90MicWedgeW / 2 <= g90Win[1] / 2 - wr,
    "the G90's mic wedge runs off the straight part of the window's inner short side into a corner arc (move it with g90MicWedgeFromFront, or narrow g90MicWedgeW)",
  );
  check(
    p.g90RearNotchFromOuter >= wr && p.g90RearNotchFromOuter + p.g90RearNotchLen <= g90DeckWin[0] - wr,
    "the G90's rear notch runs off the straight part of the window's rear long side into a corner arc (move it with g90RearNotchFromOuter, or shorten g90RearNotchLen)",
  );
  check(
    p.g90CornerNotchFromCorner - p.g90CornerNotchLen / 2 >= wr &&
      p.g90CornerNotchFromCorner + p.g90CornerNotchLen / 2 <= g90DeckWin[0] / 2,
    "the G90's corner notches run off the straight part of their long side, into a corner arc or into each other (move them with g90CornerNotchFromCorner, or shorten g90CornerNotchLen)",
  );
  check(
    Math.abs(r.g90ShortNotchY) + p.g90ShortNotchLen / 2 <= g90DeckWin[1] / 2 - wr,
    'a G90 short-side notch runs off the straight part of its side into a corner arc (move it with g90ShortNotchFromTop, or shorten g90ShortNotchLen)',
  );
  // The inner one shares its side with the wedge, and cuts right through: where they met it
  // would take the ramp's mouth away. Either side of the wedge will do.
  check(
    r.g90ShortNotchY - p.g90ShortNotchLen / 2 >= r.g90MicWedgeY + p.g90MicWedgeW / 2 ||
      r.g90ShortNotchY + p.g90ShortNotchLen / 2 <= r.g90MicWedgeY - p.g90MicWedgeW / 2,
    "the G90's short-side notch runs into the mic wedge sharing that side (move it with g90ShortNotchFromTop, or the wedge with g90MicWedgeFromFront)",
  );
  // The ear ring is set out from rt95Win, the traced window's bounding box; this holds if a
  // re-trace ever leaves that box.
  check(
    Math.min(...r.rt95Holes.map((h) => earWebTraced(rt95WinProfile, h, r.radioEarD))) > 0,
    'an RT95 ear counterbore breaks into the traced face window: move the ear ring out with radioEarMargin, or narrow radioCboreD',
  );
  return r;
}

export type Radios = ReturnType<typeof radios>;

// ---------------------------------------------------------------------------
// Cuts: each centred on the origin, through a plate z = 0..t
// ---------------------------------------------------------------------------

/**
 * A face window: the rounded rectangle `win`, or the outline `profile` with its
 * convex corners rounded to `r`, opened out by `grow` per side (every convex corner
 * then at `r + grow`).
 */
export function faceWindow(win: Vec2, t: number, r: number, profile?: readonly Point[], grow = 0): ValidSolid {
  const drawing = profile
    ? roundConvex(profile, r).offset(grow).drawing()
    : roundedRect(win[0] + 2 * grow, win[1] + 2 * grow, r + grow);
  return prism(drawing, -EPS, t + 2 * EPS);
}

/** What a face takes out of a plate: its window, and a hole at each ear, counterbored and bridged in the z = t face. */
export interface FrontPanelSpec {
  readonly win: Vec2;
  readonly holes: readonly Vec2[];
  readonly holeD: number;
  readonly t: number;
  readonly r: number;
  /** The head counterbore, cut into the z = t face; 0 for a plain hole. */
  readonly cboreD?: number;
  readonly cboreDepth?: number;
  /** The window as an outline, for a face that is not a rectangle. */
  readonly profile?: readonly Point[] | undefined;
  /** Bridging steps in each counterbore's roof, which faces down as the deck prints. */
  readonly layers?: number;
  readonly layerH?: number;
}

export function radioFrontPanel(spec: FrontPanelSpec): Shape3D[] {
  const cboreD = spec.cboreD ?? 0;
  const cboreDepth = spec.cboreDepth ?? 0;
  // The library's own plate pocket, seated on the z = t face, so its steps land against the roof.
  const ear = platePocket({
    thickness: spec.t,
    holeD: spec.holeD,
    recess: cboreD > 0 && cboreDepth > 0 ? { kind: 'counterbore', diameter: cboreD, depth: cboreDepth } : undefined,
    face: 'top',
    bridgeLayers: spec.layers ?? 0,
    bridgeLayerHeight: spec.layerH ?? 0,
  });
  return [
    faceWindow(spec.win, spec.t, spec.r, spec.profile),
    ...spec.holes.flatMap(([x, y]) => ear.map((tool) => translate(tool, [x, y, 0]))),
  ];
}

/**
 * A 45° wedge rebate in the z = t face at the window's +x short side: it opens that
 * side out by `depth` at the face and closes back onto the window line `depth` down.
 * Clearance for a plug going into a socket just inside a face-up head. `yOffset` is
 * the wedge's centre along the side, `w` its width.
 */
export function faceWedgeRebate(win: Vec2, yOffset: number, w: number, depth: number, t: number): Shape3D {
  const x0 = win[0] / 2;
  // The section in (x, z): both square sides pushed EPS past the material they meet, the
  // hypotenuse still at exactly 45°.
  const section = Outline.polygon([
    [x0 - EPS, t + EPS],
    [x0 - EPS, t - depth - EPS],
    [x0 + depth + EPS, t + EPS],
  ]);
  // Extruded along z, then turned so that z runs along -y.
  const wedge = rotate(prism(section.drawing(), 0, w), 90, { axis: [1, 0, 0], at: [0, 0, 0] });
  return translate(wedge, [0, yOffset + w / 2, 0]);
}

/**
 * A square notch right through the plate in the window's +y long side: `len` along
 * it, centred `xOffset` from the window's centre, `depth` outboard of its edge.
 */
export function faceEdgeNotch(win: Vec2, xOffset: number, len: number, depth: number, t: number): Shape3D {
  return boxBetween(xOffset - len / 2, win[1] / 2 - EPS, -EPS, xOffset + len / 2, win[1] / 2 + depth, t + EPS);
}

/** The same notch at each end of each long side, centred `fromCorner` in from the corner. */
export function faceCornerNotches(win: Vec2, fromCorner: number, len: number, depth: number, t: number): Shape3D[] {
  const notch = (sx: number) => faceEdgeNotch(win, sx * (win[0] / 2 - fromCorner), len, depth, t);
  // The -y side is the +y one turned about the window's centre.
  return [-1, 1].flatMap((sx) => [notch(sx), rotate(notch(sx), 180, { axis: [0, 0, 1], at: [0, 0, 0] })]);
}

/** The same notch in each short side, both `yOffset` from the window's centre. */
export function faceShortSideNotches(win: Vec2, yOffset: number, len: number, depth: number, t: number): Shape3D[] {
  return [-1, 1].map((sx) =>
    sx > 0
      ? boxBetween(win[0] / 2 - EPS, yOffset - len / 2, -EPS, win[0] / 2 + depth, yOffset + len / 2, t + EPS)
      : boxBetween(-win[0] / 2 - depth, yOffset - len / 2, -EPS, -win[0] / 2 + EPS, yOffset + len / 2, t + EPS),
  );
}

/**
 * The hole centres of a grid of round vents filling `w` × `h` on `pitch`, centred on
 * the origin. A hole is dropped whole if its bore would break into a `mask` circle
 * ([x, y, diameter]) or a `keepout` rectangle ([x0, y0, x1, y1]) grown by the bore's
 * radius — the grown rectangle keeps square corners, so a hole just off a corner is
 * dropped too, conservative by at most (√2 - 1) · d / 2.
 */
export function ventGrid(
  w: number,
  h: number,
  d: number,
  pitch: number,
  mask: readonly (readonly [number, number, number])[] = [],
  keepout: readonly (readonly [number, number, number, number])[] = [],
): Vec2[] {
  const nx = Math.max(1, Math.floor(w / pitch));
  const ny = Math.max(1, Math.floor(h / pitch));
  const holes: Vec2[] = [];
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      const q: Vec2 = [(i - (nx - 1) / 2) * pitch, (j - (ny - 1) / 2) * pitch];
      const masked = mask.some((m) => Math.hypot(m[0] - q[0], m[1] - q[1]) < (m[2] + d) / 2);
      const kept = keepout.some(
        (k) => q[0] > k[0] - d / 2 && q[0] < k[2] + d / 2 && q[1] > k[1] - d / 2 && q[1] < k[3] + d / 2,
      );
      if (!masked && !kept) holes.push(q);
    }
  }
  return holes;
}

/**
 * A bulkhead coax adapter (SO-239): a double-D through hole, a circle of `d` with a
 * flat chord either side `across` apart (flats facing ±y), and a recess for its
 * shoulder in the plate's underside.
 */
export function coaxBulkhead(d: number, across: number, recessD: number, recessDepth: number, t: number): Shape3D[] {
  const a = across / 2;
  const x = Math.sqrt((d / 2) ** 2 - a * a);
  const doubleD = new Outline([x, -a])
    .arcTo([0, 0], [x, a], 'ccw')
    .lineTo([-x, a])
    .arcTo([0, 0], [-x, -a], 'ccw')
    .close();
  return [prism(doubleD.drawing(), -EPS, t + 2 * EPS), cylinder(recessD / 2, recessDepth + EPS, { at: [0, 0, -EPS] })];
}
