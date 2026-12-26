# Rigframe for brepjs

**The parametric frame system for 3D-printed enclosures, as a brepjs library. For go-boxes,
battery boxes and black-box builds.**

![The stock frame: two rounded-corner plates joined by four bolted corner posts whose rounded outer faces follow the plate corners](media/assembled.png)

Rigframe generates the structural skeleton of a rigid enclosure — two horizontal plates joined by
bolted vertical posts — together with optional panels that close the frame into a box. It is a
library for [brepjs](https://github.com/andymai/brepjs) projects, and every part it builds is exact
B-rep geometry.

The system is frame-first: the load-bearing structure (plates and posts) is independent of the skin
(panels), so one set of parameters builds a bare open frame, a partly clad one, or a closed box.

<details>
<summary><b>Contents</b></summary>

- [Quick start](#quick-start)
- [What you can build](#what-you-can-build)
- [Features](#features)
- [Bill of materials and export](#bill-of-materials-and-export)
- [Configurator](#configurator)
- [This repository](#this-repository)
- [Further reading](#further-reading)

</details>

## Quick start

In a brepjs project:

```bash
npm install github:macropin/rigframe brepjs occt-wasm brepjs-cad
```

A part module the `brep` CLI, from `brepjs-cad`, verifies and exports:

```ts
// src/frame.brep.ts
import { rigframe } from 'rigframe';

const frame = rigframe({ boxWidth: 300, boxDepth: 200, boxHeight: 150, postsAlongWidth: 1 });

export default () => frame.plate('bottom');
```

```bash
npx brep export src/frame.brep.ts --step --stl
```

`rigframe(params)` takes any of the [parameters](docs/parameters.md), validates them, and returns
the frame: its layout, every part (`plate`, `post`, …), the parts placed in the assembly
(`assembly()`), the bill of materials and the checks that the parts fit. See the
[library guide](docs/library.md).

## What you can build

| Fully enclosed | Stacked levels | A custom deck |
| --- | --- | --- |
| ![A panel seated in every edge](media/flush-enclosed.png) | ![Two bays with a middle shelf and per-bay panels](media/multilevel-shelf.png) | ![An oversized deck with device windows and vents on a split frame](examples/custom-deck/media/assembled.png) |
| Any subset of the four walls, the panels seated in the posts | `levels` equal bays, or `bayHeights` unequal ones, on one tie-rod per column | Your own top plate, carrying the frame's columns, rebates and seams — [example](examples/custom-deck/) |

The motivating uses are ham radio go-boxes, black boxes and hard-case builds, LiFePO4 battery
boxes, and the small project enclosure a one-off electronics build ends up in; nothing in the
geometry is specific to any of them. Two whole builds use it as a library:

- [Rigframe twin](https://github.com/macropin/rigframe-twin): a radio go box, with two transceivers
  in the deck, a battery tray, a second frame in the case lid and a bill of materials.
- [Rigframe LF280K battery](https://github.com/macropin/rigframe-lf280k-battery): a rugged 4S
  LiFePO4 battery, its four cells clamped into a pack seated in pockets in a two-bay box, the BMS
  in the bay above and an Anderson SB175 under the lid.

## Features

Every feature is optional and parametric; [features.md](docs/features.md) has each in detail, with
renders.

- **Plates** with rounded corners and an outer-edge chamfer on either face, counterbored bolt holes
  or hex nut pockets, panel grooves and post rebates.
- **Corner posts** rounded to follow the plate, with a chamfered inner corner and columns that can
  move outboard (`cornerPostOutset`).
- **Intermediate posts** along any edge: thin, reaching in no further than the corners so the box
  holds more, and still seating its panels; or stiffer blocks.
- **Fasteners** sized together from ISO tables for `boltDiameter`: blind bolts, one pass-through
  tie-rod per column (optionally inverted), or two cap bolts meeting a hex joiner; optionally a
  washer under every head.
- **Multiple levels**: N+1 plates and N tiers, in equal bays or `bayHeights` of your own.
- **Post rebates**: each post end seated in a pocket cut to its own outline, or held between thin
  ridges that stop it turning.
- **Split plates** for small print beds, the seam post joined into one part spanning the seam or
  doubled into a touching pair, the seam butted or dovetailed.
- **Calibration ladders** for the dovetail's press fit, cut from your frame's own seam:
  [calibrate it](docs/calibration.md) before printing plates.
- **A calibration frame**: a frame in miniature, at the default fits, to
  [try them all](docs/calibration.md#the-calibration-frame) before a full-size one.
- **Bridging** of the unsupported roof of every recess that prints facing the bed.
- **Wall panels** seated in full grooves in the posts and plates, sized from the groove, optionally
  flush with the edge, or locked into the posts by a lip at each end.
- **Validation** that fails loudly, naming the parameter, before anything is built.
- **A bill of materials and per-part export**, computed from the same layout as the geometry.

## Bill of materials and export

```bash
npx rigframe bom --set postFastening=through --set levels=2
```

```
Bill of materials:
  Qty  Part   Notes
    3  plate  bottom + 1 middle + top
    8  post   rounded corners
    4  rod    M5 long bolt or threaded rod, 1 per column, at least 165 mm under the head (to the nut's outer face)
    4  nut    M5 hex nut, 1 per column
```

`rigframe export` writes every distinct printable part as STEP and STL, each in its print
orientation, with a `parts.json` of what to print and how many. Parts are taken from the placed
geometry, so a post grooved for a panel is exported grooved. Exporting another frame into the same
folder removes the last one's parts.

`rigframe calibrate` writes the test pieces to [calibrate a dovetail seam](docs/calibration.md) with.

## Configurator

A page that designs a frame in the browser, in [web/](web/): a form for every parameter, grouped as
in [parameters.md](docs/parameters.md) and showing only those that apply; a 3D preview of the
assembly, together or exploded; and every printable part to download as STL or STEP, with the bill
of materials. A parameter combination that fails a check shows its message by the form instead of
a preview. The frame is built in the browser, by this library, so nothing is uploaded. The
parameters ride in the link, and *Save frame.json* writes them for `rigframe export --config`.

```bash
make web
```

`make web-build` type-checks it and builds a static site into `web/dist`. See
[development.md](docs/development.md#configurator).

## This repository

```bash
make install
```

```bash
make test
```

```bash
make
```

`make` lists every target: the tests, `verify` (the [models](models/) against their declared
dimensions), `render` (the previews in [media/](media/)), `bom`, `export` and `calibrate` for any
parameters, the [examples](examples/) and the [configurator](#configurator). See
[development.md](docs/development.md).

The test suite runs in layers — render, validate, layout, fit, tooling and web — each described in
[development.md](docs/development.md#tests).

| Path | Contents |
| --- | --- |
| `src/` | The library |
| `models/` | The stock parts, the calibration frame and showcase views, for the `brep` CLI |
| `tests/` | The test suite and its baselines |
| `examples/` | Consumers of the built package: [minimal](examples/minimal/minimal.brep.ts) and a [custom deck](examples/custom-deck/) |
| `web/` | The [configurator](#configurator) |
| `docs/` | [Features](docs/features.md), the [library guide](docs/library.md), [parameters](docs/parameters.md), [calibration](docs/calibration.md), [development](docs/development.md) |

## Further reading

- [docs/features.md](docs/features.md) — each feature, with its parameters and renders.
- [docs/library.md](docs/library.md) — the API, custom parts, recipes.
- [docs/parameters.md](docs/parameters.md) — every parameter and its default.
- [docs/calibration.md](docs/calibration.md) — finding the fits on your printer.
- [docs/development.md](docs/development.md) — the toolchain, the tests, the conventions.
- [examples/README.md](examples/README.md) — Rigframe used as a library.
- [Rigframe twin](https://github.com/macropin/rigframe-twin) — a whole build: a radio go box.
- [Rigframe LF280K battery](https://github.com/macropin/rigframe-lf280k-battery) — a whole build: a
  4S LiFePO4 battery.
- [LICENSE](LICENSE) — BSD 3-Clause.
