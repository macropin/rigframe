# Using Rigframe as a library

[← README](../README.md)

Rigframe is a library for brepjs projects whose parts are `src/<name>.brep.ts` modules that the
`brep` CLI verifies and exports. A part imports the `rigframe` package, builds a frame from its own
parameters, and takes the parts it needs — stock, or customised with geometry of its own.

<details>
<summary><b>Contents</b></summary>

- [Install](#install)
- [A frame](#a-frame)
- [Parts](#parts)
- [Assemblies](#assemblies)
- [Bill of materials and export](#bill-of-materials-and-export)
- [Custom parts](#custom-parts)
- [The layout](#the-layout)
- [Checks](#checks)
- [Recipes](#recipes)
- [Lower-level builders](#lower-level-builders)
- [Coordinates](#coordinates)

</details>

## Install

```bash
npm install github:macropin/rigframe brepjs occt-wasm brepjs-cad
```

`brepjs` is a peer dependency: the library uses your project's copy, so the kernel your project
registers is the one it builds with. `occt-wasm` is only needed where the kernel is registered (the
`brep` CLI and the `rigframe` command do it themselves). `brepjs-cad` is the `brep` CLI: leave it out
of a project that has no `.brep.ts` parts. A git install builds the package on install (`prepare`).

In a `.brep.ts` part the `brep` CLI has registered the kernel already. Anywhere else — a script, a
test, a browser worker — register it once first, as for any brepjs code:

```ts
import { OcctWasmAdapter, registerKernel } from 'brepjs';
import { OcctKernel } from 'occt-wasm';

registerKernel('occt-wasm', OcctWasmAdapter.fromKernel(await OcctKernel.init()));
```

## A frame

```ts
import { rigframe } from 'rigframe';

const frame = rigframe({ boxWidth: 300, postsAlongWidth: 1, postFastening: 'through' });
```

`rigframe(params)` takes any subset of the [parameters](parameters.md), fills in the rest, and
validates them, throwing a `DesignError` that names the first problem — before any geometry is
built. Nothing is built until a part is asked for, and each part is built once per frame.

| Member | What it is |
| --- | --- |
| `params` | Every parameter, the optional ones settled to the values the geometry reads (an ISO or insert lookup, a clearance from `baseTolerance`, a thin post's depth from the corner) |
| `dims` | Values derived from them: `bayHeights`, `postHeight`, `boltHoleD`, `nutPocketAf`, `joinerHexAf`, `barrelHoleD`, `postBoreD`, `columnPlateHoleD`, … |
| `flags` | The switches the geometry reads: `throughMode`, `chicagoMode`, `tied`, `thinIntermediates`, `hasRebate`, `hasRidge`, `joinedSplitPosts`, … |
| `layout` | The post layout, as every function in [`layout.ts`](../src/layout.ts) takes it |
| `fastenerCenters` | Every fastening column, `[x, y]` |
| `placements` | Every post part and where it stands, a joined pair as one |
| `regions` | The sub-plate grid, `[x0, y0, x1, y1]` each |
| `wallRects`, `wallBodyRects`, `wallLipRects` | The wall panels' footprints, their flush bodies, and the lip recesses at their ends |
| `ridges` | With `postRebateStyle: 'ridge'`, each ridge beside a post: its foot in plan, and the way its slope falls |
| `plateZ(i)`, `tierZ(k)` | Where plate `i` and post tier `k` stand |

## Parts

Each part is a brepjs `ValidSolid`, built as it prints.

| Method | Part |
| --- | --- |
| `plate(role, index?)` | A plate by its place in the stack — `'bottom'`, `'top'` or `'middle'` — and sub-plate `index` of a split |
| `post(h?)` | A corner post in the active style, its rounded corner at the origin |
| `thinPost(h?)` | A thin post, as on a front or back edge |
| `joinedPost(h?)` | The part a joined split pair becomes |
| `placedPost(placement, h?)` | The post a placement stands, in plate coordinates, the panel grooves cut into it |
| `bayPanels(level?)`, `panelPart(panel)` | A bay's panels, and one panel built centred on the origin, its flush body or lips fused on |

`h` is a clear bay height, defaulting to the frame's own: pass another to stand the same posts in
a second frame of the same layout (a lid, say).

A part module in your project:

```ts
// src/frame-plate.brep.ts
import { rigframe } from 'rigframe';

export const defaults = { width: 300, depth: 200, height: 150 } as const;

export function design(params = defaults) {
  const frame = rigframe({ boxWidth: params.width, boxDepth: params.depth, boxHeight: params.height });
  const model = () => frame.plate('bottom');
  const expected = {
    bounds: { xMin: 0, xMax: params.width, yMin: 0, yMax: params.depth, zMin: 0, zMax: frame.params.plateThickness },
    tolerancePct: 0.1,
  };
  return { model, expected, frame };
}

const standard = design();
export default standard.model;
export const { expected } = standard;
```

## Assemblies

| Method | What it places |
| --- | --- |
| `placePlates(gap?)` | Every plate in the stack, every sub-plate |
| `placePosts(z, h?, tier?)` | A tier of posts standing on `z` |
| `placePanels(gap?)` | Every panel, bay by bay |
| `assembly(gap?)` | All of it: the plates, each tier of posts and (with `showPanels`) the panels |
| `assemblyShape(gap?)` | The assembly as one compound, for the `brep` CLI |

Each placed part is `{ name, kind, shape }`, `kind` being `'plate'`, `'post'` or `'panel'` — what to
colour it by, or name it in an assembly STEP file:

```ts
import { exportAssemblySTEP } from 'brepjs';
import { partColours } from 'rigframe';

const step = exportAssemblySTEP(
  frame.assembly().map((p) => ({ shape: p.shape, name: p.name, color: partColours[p.kind] })),
);
```

A `gap` spreads the stack for an exploded view: plate `i` rises `2i` gaps, tier `k` `2k + 1`, so
each tier floats between its plates. `frame.params.explodeGap` is the default view's.

## Bill of materials and export

```ts
import { bom, printableParts } from 'rigframe';

for (const row of bom(frame)) console.log(row.qty, row.part, row.note);
for (const part of printableParts(frame)) console.log(part.count, part.name);
```

`bom()` counts every printed part and the hardware that fastens them, from the same layout the
geometry is built from, and works out each screw's length from the recess depths and part
thicknesses: the longest standard socket cap screw each blind bore takes, the length a pass-through
rod spans, or the lengths that reach a Chicago bolt's barrel without bottoming out in it.

`printableParts()` builds every distinct part as it prints — plates and sub-plates as modelled,
posts standing on an end, panels laid flat — with the grooves the panels cut into the posts it
stands next to. Congruent parts are listed once with their count; parts that differ (a front corner
post grooved for a panel, a back one not) are listed apart. So are mirror images, as neither can be
turned into the other: the top and bottom plates are a pair of them when only two adjacent edges are
panelled. `congruent()` compares two parts measured by `measurePart()`.

The `rigframe` command does both for any parameters, and writes each part as STEP and STL:

```bash
npx rigframe bom --set postFastening=through --set levels=2
```

```bash
npx rigframe export --config frame.json --out export
```

`export` writes every distinct printable part as STEP and STL, each in its print orientation, with a
`parts.json` of what to print and how many. Parts are taken from the placed geometry, so a post
grooved for a panel is exported grooved.

`--config` reads parameters from a JSON file, such as the one the [configurator](configurator.md)
saves; each `--set` overrides one, its value read as JSON
where it parses. A list can leave its brackets off (`--set splitWidths=1,2`). `export` into a folder
that holds another frame's export removes the parts its `parts.json` lists, and leaves any other file.

`rigframe calibrate` takes the same, and writes the ladders to [calibrate the
dovetail](calibration.md) with. `ladders(params)` builds them, each a run of `rungs` with their
`value`, `marks` and two `halves`, and the rungs left off as `omitted`; `ladderParts(ladder)` lays
one out on the bed.

## Custom parts

Every plate is built from a `PlateSpec` — the slab and where its edge is left square, the columns,
the recess at each, the grooves, the rebates or ridges and the sub-plate clip — so a custom plate starts from
the stock one's:

```ts
import { cutTools, plate } from 'rigframe';

const spec = frame.plateSpec('top');
const deck = cutTools(plate(spec), myCutouts);
```

Change any field before building: `{ ...spec, bridgeLayers: 2 }` bridges a plate's recesses (deepen
its `recess` by the steps to keep its seat);
`{ ...spec, recess: undefined }` leaves the holes plain.

**A plate of another size.** Give `plateSpec` a footprint, and the plate is that size, the frame's
columns, grooves, rebates, ridges and split seams moved onto it where the frame stands — centred by
default:

```ts
const spec = frame.plateSpec('top', 0, { width: 384, depth: 267, cornerRadius: 30 });
const [ox, oy] = [(384 - frame.params.boxWidth) / 2, (267 - frame.params.boxDepth) / 2];
const deck = translate(plate(spec), [-ox, -oy, 0]); // back over the frame
```

[`examples/custom-deck/`](../examples/custom-deck/) is the whole pattern;
[Rigframe twin](https://github.com/macropin/rigframe-twin), a radio go box, takes it the whole way
— the parts that bolt to the deck and the floor, a second frame in the case lid, and a bill of
materials of its own.

**A post of your own.** `placedPost(placement, h)` is any post as it stands; build a variant from
the builders below with `frame.bore` for its column, so it is bored as the frame's own are.

## The layout

The layout functions are pure arithmetic and take the same `LayoutSpec` (`frame.layout`):
`postLayout`, `postPlacements`, `postCenters`, `splitXCoords`, `splitYCoords`, `plateRegions`,
`wallPanelRects`, `wallPanelBodyRects`, `wallLipRects`, `panelBoxes`, `wallBodyBoxes`, `lipBoxes`, and the region filters
`centersInRect` and `rectsInRect`. They are the single source of truth for positions: place your own
cutouts against them, and check them clear, rather than measuring.

```ts
const keepOut = frame.dims.columnPlateHoleD / 2 + 3;
for (const [x, y] of frame.fastenerCenters) {
  if (Math.hypot(x - at[0], y - at[1]) < keepOut + holeRadius) throw new Error('too close to a column');
}
```

## Checks

Three whole-frame checks, each a volume that should be zero (or exact):

| Method | Volume of |
| --- | --- |
| `rodClearance()` | Frame material a rod of the nominal bolt diameter meets on any column, full height — 0 when one rod per column passes clean through (through, Chicago and joiner modes) |
| `postSeating()` | Material any post shares with any plate — 0 when no post fouls a plate |
| `rebateEngagement()` | Post inside the plates — each pocketed end's section times `postRebateDepth`; 0 between ridges |

## Recipes

**Unequal bays.** `bayHeights` gives each bay its own clear height, bottom up, and sets `levels`
and `boxHeight` to match:

```ts
rigframe({ bayHeights: [130, 50], postFastening: 'through' }); // a tall bay under a short shelf
```

**A lid.** A second frame of the same layout at another height: the same plates, and the same
posts at the lid's bay height.

```ts
const lidPosts = frame.placePosts(lidZ + frame.params.plateThickness, lidBay);
```

Prefix everything a second frame owns (`lid-top-plate`, `lid-post`), so a part name never says
which of two frames it belongs to by accident.

**A hollowed plate.** Cut a window from the stock plate, keeping a brim round the columns:

```ts
const hollow = cutTools(frame.plate('bottom'), [boxBetween(30, 30, -1, w - 30, d - 30, t + 1)]);
```

## Lower-level builders

Everything the frame is built from is exported, for parts the frame doesn't make:

| Builder | What it makes |
| --- | --- |
| `chamferedSlab(spec)` | The plate blank: rounded corners, the outer-edge chamfer per face, left square under any outlines (`squareUnder`) |
| `plate(spec)`, `plateTools(spec)` | A plate from its specification, or just the negatives it is cut with |
| `platePocket(spec)` | One plate fastener: the through hole and a counterbore or nut pocket, optionally bridged |
| `bridgedRecess(spec)` | Any recess with bridging steps in its roof |
| `postPocket(h, bore)` | A post column: blind holes, for a bolt or an insert, a through hole, or a hex joiner cut |
| `blockPost`, `cornerPost` | The posts, in their footprint frame: a block, narrowed for a thin post, and a corner |
| `panel(size)` | A panel, centred |
| `Outline`, `cornerPostProfile`, `centredRect`, `placeProfile` | Exact 2D profiles: area, bounds, rigid moves, the mitred offset a rebate is cut to |
| `cutTools`, `fuseSolids`, `common`, `prism`, `boxBetween`, `single` | Boolean and solid helpers |
| `isoScrew`, `isoNut` | The ISO 4762 screw and ISO 4032 nut figures for a size |
| `heatSetInsert`, `chicagoBarrel` | A common insert's and Chicago bolt barrel's figures for a size |

## Coordinates

Millimetres. The frame's origin is its bottom outer corner: the box occupies x in [0, `boxWidth`],
y in [0, `boxDepth`], z in [0, `boxHeight`]. Every plate is built upright, z in [0,
`plateThickness`], whatever its role: its outer face is z = 0 for the bottom plate and z =
`plateThickness` for the top. A post is built in its footprint frame, the square
[0, `postSize`]² with its column at the centre, standing on z = 0; a corner post has its rounded
corner at the origin.
