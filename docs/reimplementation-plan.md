# Rigframe for brepjs — reimplementation plan

A plan for porting [Rigframe](../context/openscad-rigframe/README.md) from OpenSCAD + BOSL2 to a
[brepjs](https://github.com/andymai/brepjs) library, laid out the way
[gorillacart](../context/gorillacart/README.md) lays out a brepjs project. The aim is the same
capability or better, not a line-by-line port.

## What carries over

Every feature in the OpenSCAD README, under the same names (camelCase for TypeScript):

| Area | Features |
| --- | --- |
| Plates | Rounded corners, outer-edge chamfer per face (`plateChamferTop` / `plateChamferBottom`), bolt holes, head counterbores, hex nut pockets, panel grooves, post rebates, split sub-plates |
| Corner posts | Rounded style (outer round, inner chamfer), thin "L" style, `auto`; `cornerPostOutset` |
| Intermediate posts | Block or thin blade with flared feet, `intermediatePostsFlush`, doubled at a split, 2×2 clusters at a grid crossing, `splitPostsJoined` |
| Fasteners | `blind`, `through` (nut pocket, `throughBoltInverted`), `joiner` (hex cut); every dimension looked up from ISO tables for `boltDiameter`, each with its own override |
| Printing | Gradual bridging of a down-facing recess roof (`bridgeLayers` / `bridgeLayerHeight`) |
| Post rebates | `none` / `bottom` / `top` / `both`, `all` / `corners`, spigots that keep `boxHeight` unchanged |
| Panels | Grooves per edge, full grooves in the posts, `panelFlush` flange, panels sized from their groove |
| Levels | `levels = N`: N+1 plates, N tiers, middle plates grooved and rebated on both faces |
| Validation | Every `assert()` in `validate()`, same order, same messages (camelCase names) |
| Tooling | Bill of materials and per-part export computed from the same layout as the geometry; assembled and exploded views |
| Library use | Layout functions and part builders exported, so a consumer can build a custom plate (other footprint, cutouts), reuse the posts at another bay height, and stay clear of the frame's own holes |

## Where it improves on the original

- **Exact geometry.** B-rep arcs instead of `$fn = 64` facets, so volumes are exact and the fit
  checks need no faceting arithmetic.
- **Declared intent.** Parts report analytic bounds and, where the cuts don't overlap, analytic
  volumes, which `brep verify --check` asserts — the gorillacart `expected` pattern.
- **Export what is printed.** The OpenSCAD export emits one bare `post.stl`, without the panel
  grooves that are cut into it in the assembly, and no block intermediate. Here every distinct
  printed part is exported from the placed geometry, grooves included, with its count.
- **Typed options.** String unions, booleans and arrays rather than Customizer-friendly numbers;
  an override is an optional field (unset = looked up), not a `*_override = 0` sentinel.

## Package shape

- An ESM TypeScript package, `brepjs-rigframe`, Node 24+.
- `brepjs` is a **peer dependency**: the consumer registers the kernel on its own copy, and a second
  copy would have none. Dev dependencies match gorillacart's pins (brepjs 20.13.2, occt-wasm 5.11.0,
  brepjs-cad 0.178, TypeScript 6.0.3), so the library drops into a project like it unchanged.
- Ships compiled `dist/` (JS + `.d.ts`): Node will not strip types inside `node_modules`, and the
  `brep` CLI runs consumers' parts under Node. `prepare` builds it, so a git dependency works before
  any npm release.
- The library never initialises the kernel; consumers (and this repo's tests and scripts) do.

## Source layout

Flat `src/`, one file per concern, mirroring `lib/*.scad`:

| File | Kernel? | Contents |
| --- | --- | --- |
| `params.ts` | no | `DesignError`, small check helpers |
| `config.ts` | no | `RigframeParams`, `defaults`, the option unions, `resolve()` → derived dimensions and flags |
| `iso.ts` | no | ISO 261 coarse pitch, ISO 4762 socket cap head, ISO 4032 hex nut tables |
| `outline.ts` | no | Closed 2D loops of lines and arcs: area, transforms, mitred offset (`offset(delta)`), brepjs `Drawing` |
| `layout.ts` | no | `postLayout`, `postPlacements`, `postCenters`, seams, `plateRegions`, region filters, `wallPanelRects`, `wallPanelBodyRects`, `panelBoxes`, `wallBodyBoxes` |
| `profiles.ts` | no | Post outlines: rounded corner, thin L, rectangles, flared blade foot; placed in plate coordinates |
| `validate.ts` | no | The ordered checks |
| `solid.ts` | yes | `single()`, batched cut / fuse helpers (gorillacart's `solid.ts`) |
| `slab.ts` | yes | `chamferedSlab()` |
| `fasteners.ts` | yes | `platePocket()`, `bridgedRecess()`, `postPocket()`, hex prism |
| `plate.ts`, `post.ts`, `panel.ts` | yes | The part builders, each with explicit arguments, as in `lib/` |
| `frame.ts` | yes | `rigframe(params)`: the resolved frame with its layout, part builders, placement, assembly and checks |
| `bom.ts` | no / yes | Bill of materials rows; the printable-part manifest |
| `index.ts` | — | Public API |

## Repository layout

Following gorillacart: Make drives everything, `## target: description` help, Node scripts in
`scripts/`, rendered output in `out/`, committed previews in `media/`, docs in `docs/`.

- `models/*.brep.ts` — the stock parts and showcase views at their defaults, for the `brep` CLI
  (`make verify`, `make render`, `make export`), each with an `expected` block.
- `tests/*.test.ts` — `node --test`, run through gorillacart's `ts-hooks.mjs`. The OpenSCAD layers
  carry over: smoke (every part/config builds one valid solid), golden (bounds + volume against
  `tests/golden/`), assert (each check passes and fails with its message), fit (mating features via
  brepjs booleans), tooling (BOM counts and the export set).
- `scripts/rigframe.mjs` — `bom` and `export` for any config (`--set key=value`, `--config file.json`).
- `examples/` — consumers importing the package by name: `minimal/`, a custom-plate build in
  the spirit of the radio go box, and the radio go box itself.

## Phases

1. **Scaffold** — package, tsconfigs, Makefile, `ts-hooks`, CI workflow, README stub.
2. **Pure core** — `iso`, `config`/`resolve`, `outline`, `layout`, `profiles`, `validate`, with
   unit tests (the layout and assert layers need no kernel).
3. **Geometry** — slab, fasteners (bridging included), plate, posts, panel; fit tests per feature.
4. **Frame** — `rigframe()`: plates by role and region, post placement (grooves, rebates, joined
   pairs), panels per bay, levels, assembled / exploded views, the three test checks
   (`rodClearance`, `postSeating`, `rebateEngagement`).
5. **BOM and export** — rows, printable-part manifest with counts, `scripts/rigframe.mjs`.
6. **Models, goldens and previews** — `models/*.brep.ts`, the golden case table (the OpenSCAD
   `RENDER_CASES`), `make render` into `media/`.
7. **Docs and examples** — README, `docs/` feature pages and a library guide, the two examples.
8. **The radio go box** — the OpenSCAD model's worked example, ported whole as a consumer.
9. **Later** — a browser configurator (the Customizer's replacement, as gorillacart's STL
   generator).

Each phase lands with its tests; nothing changes geometry without a test that pins it.

## Status

Phases 1–8 are done:

- Every OpenSCAD feature is in the library, with its validation (the same checks, order and
  messages).
- The OpenSCAD test layers are carried over — every render case, with exact golden baselines, every
  assert case, the fit and tooling cases — plus a parity layer: each render case agrees with the
  OpenSCAD model's own baseline to within its `$fn = 64` faceting (0.07% at most).
- Beyond the original: unequal bays (`bayHeights`), plates of another footprint
  (`plateSpec(role, index, footprint)`), screw lengths in the bill of materials, an export of every
  distinct printed part with the grooves cut into it, and coloured previews.
- `models/` covers each OpenSCAD README preview; `examples/` holds a minimal consumer, a custom
  deck in the pattern of the radio go box, and the radio go box ported whole: every part with its
  preview, its placement checks, its fit cases and its bill of materials, built on the library as
  a consumer.

Left for later:

- A browser configurator, the Customizer's replacement, as gorillacart's STL generator.
