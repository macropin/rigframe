/**
 * The webs: the material left standing between a frame's cuts, and between a cut and
 * a face, in its plates and posts. `minWeb` sets the thinnest the checks allow.
 *
 * Arithmetic on the parameters, at each kind of column the layout has. A hex cut
 * counts at its corners, as it may point them any way. The plates' edge chamfers and
 * the dovetail seams aren't counted.
 */
import type { Dims, Flags, SettledParams } from './config.js';

export interface Web {
  /** Where it stands, as a check names it. */
  readonly where: string;
  /** The parameters that set it. */
  readonly setBy: string;
  /** Its thickness where it is thinnest; not positive where the cuts meet. */
  readonly thickness: number;
}

/** A kind of column the layout has, with the post round it, measured in plan. */
interface Column {
  readonly post: string;
  /** From the column to the plate edge, round the corner where it stands inside the round. */
  readonly edge: number;
  /** The column in from the plate edge a groove runs along, and from the post face it is cut in. */
  readonly across: number;
  readonly along: number;
  /** A panel groove is cut in its post. */
  readonly panelled: boolean;
  /** The post face a groove is cut in: how far it reaches in from the plate edge. */
  readonly face: number;
  readonly setBy: string;
  readonly faceSetBy: string;
}

/** The edges with intermediate posts along them, by pair: how many, how many are split, and whether either is panelled. */
function postedEdges(p: SettledParams) {
  return [
    { posts: p.postsAlongWidth, splits: p.splitWidths.length, panelled: p.grooveFront || p.grooveBack },
    { posts: p.postsAlongDepth, splits: p.splitDepths.length, panelled: p.grooveLeft || p.grooveRight },
  ].filter((e) => e.posts > 0);
}

/** Each kind of column: a corner post's, and an intermediate's where there are any. */
function columnsOf(p: SettledParams, f: Flags, d: Dims): Column[] {
  const s = p.postSize;
  const inset = d.cornerColumnInset;
  const r = d.cornerRound;
  const thin = f.thinIntermediates;
  const edges = postedEdges(p);
  return [
    {
      post: 'a corner post',
      edge: inset < r ? r - (r - inset) * Math.SQRT2 : inset,
      across: inset,
      along: s - inset,
      panelled: f.hasGroove,
      face: s - p.cornerInnerChamfer,
      setBy: 'postSize and cornerPostOutset',
      faceSetBy: 'cornerInnerChamfer',
    },
    ...(edges.length > 0
      ? [
          {
            post: thin ? 'a thin post' : 'a block post',
            edge: thin ? d.flushInset : s / 2,
            across: thin ? d.flushInset : s / 2,
            along: s / 2,
            panelled: edges.some((e) => e.panelled),
            face: thin ? p.postThin : s,
            setBy: thin ? 'postThin' : 'postSize',
            faceSetBy: thin ? 'postThin' : 'postSize',
          },
        ]
      : []),
  ];
}

/** In plan, from a column to the nearest of the panel grooves beside it, cut `far` in from the plate edge. */
function toGroove(p: SettledParams, c: Column, far: number): number {
  return Math.hypot(c.along - p.panelGrooveDepth, Math.max(0, c.across - far, p.panelCover - c.across));
}

/** In plan, the least from any column to a panel groove in the plate; infinite with none. */
export function columnToGroove(p: SettledParams, f: Flags, d: Dims): number {
  const panelled = columnsOf(p, f, d).filter((c) => c.panelled);
  return Math.min(...panelled.map((c) => toGroove(p, c, p.panelCover + p.panelGrooveWidth)));
}

/** Every web of the frame. */
export function webs(p: SettledParams, f: Flags, d: Dims): Web[] {
  const found: Web[] = [];
  const add = (thickness: number, where: string, setBy: string) => found.push({ where, setBy, thickness });
  const t = p.plateThickness;
  const s = p.postSize;

  // --- through a plate ----------------------------------------------------
  const groove = f.hasGroove ? p.panelGrooveDepth : 0;
  // A rebate in the face a post stands on, and in the one it comes up to.
  const rebateTop = f.rebateBase ? p.postRebateDepth : 0;
  const rebateBottom = f.rebateTip ? p.postRebateDepth : 0;
  const boltR = d.boltHoleD / 2;
  const barrelR = d.barrelHoleD / 2;
  // The widest hole through a plate.
  const holeR = f.chicagoMode ? Math.max(boltR, barrelR) : boltR;
  /**
   * A recess's cuts, by how deep each goes and how far it reaches from the hole's centre:
   * to the seat, then each bridging step, a slot out to the recess's wall and then n-gons
   * on the hole (see `supportStep`).
   */
  const cuts = (seat: number, r: number, bridged: boolean, hole = boltR) => [
    { depth: seat, r },
    ...Array.from({ length: bridged ? p.bridgeLayers : 0 }, (_, i) => ({
      depth: seat + (i + 1) * p.bridgeLayerHeight,
      r: i === 0 ? r : hole / Math.cos(Math.PI / 2 ** (i + 1)),
    })),
  ];
  const head = {
    what: 'bolt head',
    depth: p.boltCounterbore ? p.counterboreDepth : 0,
    cuts: p.boltCounterbore ? cuts(d.headSeatDepth, p.counterboreDiameter / 2, f.headBridged) : [],
    setBy: 'counterboreDepth',
  };
  const nut = {
    what: 'nut',
    depth: p.nutPocket ? p.nutPocketDepth : 0,
    cuts: p.nutPocket ? cuts(d.nutSeatDepth, d.nutPocketAf / Math.sqrt(3), f.nutBridged) : [],
    setBy: 'nutPocketDepth',
  };
  const barrel = {
    what: 'barrel head',
    depth: p.boltCounterbore ? d.barrelRecessDepth : 0,
    cuts: p.boltCounterbore ? cuts(d.barrelSeatDepth, d.barrelRecessD / 2, f.barrelBridged, barrelR) : [],
    setBy: 'barrelHeadHeight',
  };
  // A head in both plates, or a tied column's head in one and its nut or barrel in the other.
  const near = f.barrelAtBothEnds ? barrel : head;
  const far = f.throughMode ? nut : f.chicagoMode ? barrel : head;
  const [bottom, top] = p.throughBoltInverted ? [far, near] : [near, far];
  const under = (role: string, recess: typeof head, rebate: number) =>
    add(
      t - recess.depth - rebate,
      `the ${role} plate under the ${recess.what}`,
      `plateThickness, ${recess.setBy} and postRebateDepth`,
    );
  under('bottom', bottom, rebateTop);
  under('top', top, rebateBottom);
  if (f.hasGroove) add(t - groove, 'the plate under a panel groove', 'plateThickness and panelGrooveDepth');
  if (p.levels > 1 && (f.hasGroove || f.hasRebate)) {
    // A groove runs into the footprint of the post at its end, so it lies over the rebate in the other face.
    add(
      t - Math.max(groove, rebateTop) - Math.max(groove, rebateBottom),
      'a middle plate between the cuts in its two faces',
      'plateThickness, panelGrooveDepth and postRebateDepth',
    );
  }

  // --- round each column --------------------------------------------------
  const boreR = (f.joinerMode ? d.joinerHexAf / Math.cos(Math.PI / 6) : d.postBoreD) / 2;
  const columns = columnsOf(p, f, d);
  // A groove's far side from the plate edge, and its lip recess's.
  const reach = p.panelCover + p.panelGrooveWidth;
  const lipReach = reach + (p.panelLip ? p.panelLipSize : 0);
  for (const c of columns) {
    add(c.edge - boreR, `${c.post} between its bore and its outer face`, c.setBy);
    add(c.edge - d.columnPlateHoleD / 2, `the plate between the column of ${c.post} and the plate edge`, c.setBy);
    if (!c.panelled) continue;
    add(
      toGroove(p, c, lipReach) - boreR,
      `${c.post} between its bore and a panel groove`,
      'panelCover, panelGrooveWidth, panelGrooveDepth and panelLipSize',
    );
    add(
      c.face - lipReach,
      `${c.post} behind a panel groove`,
      `${c.faceSetBy}, panelCover, panelGrooveWidth and panelLipSize`,
    );
    const apart = toGroove(p, c, reach);
    // Beside the hole; and beside each cut of the recess, or over it where the two depths leave a gap.
    const beside = [...bottom.cuts, ...top.cuts].map((cut) =>
      Math.hypot(Math.max(0, apart - cut.r), Math.max(0, t - cut.depth - groove)),
    );
    add(
      Math.min(apart - holeR, ...beside),
      `the plate between the column of ${c.post} and a panel groove`,
      'panelCover, panelGrooveWidth, panelGrooveDepth and plateThickness',
    );
  }
  // The inner chamfer, from the innermost column: a crossing's posts keep theirs in the middle.
  const innermost = p.splitWidths.length > 0 && p.splitDepths.length > 0 ? s / 2 : d.cornerColumnInset;
  add(
    (2 * s - p.cornerInnerChamfer - 2 * innermost) / Math.SQRT2 - boreR,
    'a corner post between its bore and its inner chamfer',
    'postSize and cornerInnerChamfer',
  );

  // --- beside a panel groove ----------------------------------------------
  if (f.hasGroove) add(p.panelCover, 'the lip outboard of a panel groove', 'panelCover');
  if (postedEdges(p).some((e) => e.panelled && e.posts > e.splits)) {
    add(s - 2 * groove, 'an intermediate post between its two panel grooves', 'postSize and panelGrooveDepth');
  }
  if (f.hasGroove && p.panelLip) {
    add(groove - p.panelLipSize, "the shoulder that catches a panel's lip", 'panelGrooveDepth and panelLipSize');
  }
  return found;
}

/** The thinnest web of the frame. */
export function thinnestWeb(p: SettledParams, f: Flags, d: Dims): Web {
  return webs(p, f, d).reduce((a, b) => (b.thickness < a.thickness ? b : a));
}
