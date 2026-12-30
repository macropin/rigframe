# Rigframe

**Design a 3D-printed enclosure in a few lines of code. Print it without supports, then bolt it
together.**

[![CI](https://github.com/macropin/rigframe/actions/workflows/ci.yml/badge.svg)](https://github.com/macropin/rigframe/actions/workflows/ci.yml)
[![Licence: BSD 3-Clause](https://img.shields.io/badge/licence-BSD--3--Clause-4682b4)](LICENSE)
[![Built on brepjs](https://img.shields.io/badge/built%20on-brepjs-4682b4)](https://github.com/andymai/brepjs)

**[Design your box in the browser →](https://macropin.github.io/rigframe/)** Nothing to install.

![Three boxes on a bench, each of charcoal plates on blue posts: a long one closed with grey panels, a tall one with a shelf, and in front a low one whose oversized deck carries two device windows and vent grids, its two halves joined by a dovetail seam](media/hero.png)

Rigframe is a parametric frame system: plates held apart by bolted posts, with panels wherever you
want a wall. Give it a size, and it works out the rest, down to the counterbores, the panel grooves
and the length of every screw. It is made for radio go-boxes, battery boxes and black-box builds,
and just as happy to house a one-off electronics project.

**[Quick start](#quick-start)** · **[Configurator](#design-it-in-the-browser)** ·
**[Features](docs/features.md)** · **[Documentation](#documentation)**

## One system, many boxes

All four come from the same library, each built by the code below it.

<table>
<tr>
<td width="50%" valign="top">

![The stock frame: two plates on four rounded corner posts, a screw head flush in each corner of the top plate](media/hero-open.png)

**An open frame**, to mount things in and reach them from any side.

```ts
rigframe()
```

</td>
<td width="50%" valign="top">

![A low frame under an oversized deck with rounded corners, two device windows and a vent grid behind each, split at mid-width in a dovetail seam](media/hero-deck.png)

**Your own deck**, with windows, vents and mounts cut where you want them, and split to fit the
print bed. [See its code →](examples/custom-deck/)

</td>
</tr>
<tr>
<td width="50%" valign="top">

![A tall bay under a short one, a shelf between them, with panels on the left and back](media/hero-shelves.png)

**Shelves**, evenly spaced or each bay to its own height.

```ts
rigframe({
  bayHeights: [130, 60],
  postFastening: 'through',
  postRebate: 'bottom',
  showPanels: true,
  panelSeatsInPosts: true,
  panelGrooveDepth: 3,
  grooveLeft: true,
  grooveBack: true,
})
```

</td>
<td width="50%" valign="top">

![A long box closed on every side by grey panels, with an extra post halfway along the front](media/hero-enclosed.png)

**A closed box**, panelled on as many sides as you like.

```ts
rigframe({
  boxWidth: 320,
  boxDepth: 200,
  boxHeight: 140,
  postsAlongWidth: 1,
  showPanels: true,
  panelSeatsInPosts: true,
  grooveFront: true,
  grooveBack: true,
  grooveLeft: true,
  grooveRight: true,
})
```

</td>
</tr>
</table>

## How it goes together

![The closed box pulled apart: the top plate lifted off six grooved posts, six grey panels slid out from between them, the bottom plate with a shallow pocket for each post, and a socket cap screw above and below every post](media/hero-exploded.png)

The frame carries the load, and the panels are only skin. Each post seats in a shallow pocket that
stops it turning, and takes a screw through each plate. The panels are held in grooves all round,
so they need no fasteners of their own.

| To | Set |
| --- | --- |
| Wall in any side | `panelSeatsInPosts`, with `grooveFront`, `grooveBack`, `grooveLeft` or `grooveRight` ([panels](docs/features.md#wall-panels)) |
| Stiffen a long side | `postsAlongWidth`, `postsAlongDepth` ([posts](docs/features.md#intermediate-posts)) |
| Clamp it top to bottom, one rod per column | `postFastening: 'through'` ([fasteners](docs/features.md#pass-through-fasteners)) |
| Add shelves, on those rods | `levels` or `bayHeights` ([levels](docs/features.md#multiple-levels)) |
| Give the screws metal threads | `postFastening: 'insert'` ([threaded inserts](docs/features.md#threaded-inserts)) |
| Clamp it with a head at both ends, no nuts | `postFastening: 'chicago'` ([Chicago bolts](docs/features.md#chicago-bolts)) |
| Change the screw size | `boltDiameter` ([fasteners](docs/features.md#fasteners)) |
| Fit a smaller print bed | `splitWidths`, `splitDepths`, `splitJoint: 'dovetail'` ([split plates](docs/features.md#split-plates)) |

There is plenty more, all optional: see [every feature](docs/features.md) and
[every parameter](docs/parameters.md).

## Why Rigframe

- **Designed to print without supports.** Every part has a flat face for the bed, and the roof of a
  recess that prints face down is stepped so that a slicer can bridge it.
- **Bigger than your printer.** Split a plate, and its halves press together along a dovetail seam,
  locked by pins and tied by the posts. [Test pieces](docs/calibration.md) find the fit on your
  printer first.
- **Standard metric hardware.** Holes, counterbores and nut pockets come from the ISO tables, and
  the bill of materials says which screws to buy.
- **Mistakes caught before they are plastic.** A groove that would break into a bolt hole is refused
  before anything is built, with the parameter to change named.
- **Real CAD geometry.** Every part is an exact solid: STEP for your CAD program, STL for your
  slicer.
- **Yours to build on.** It is a library, not a template. Swap a plate for your own, and place your
  cutouts [against the frame's own layout](docs/library.md#custom-parts).

## Quick start

You need [Node](https://nodejs.org) 24 or newer.

```bash
npm install github:macropin/rigframe brepjs occt-wasm brepjs-cad
```

**Export a frame**, every part as STEP and STL, turned the way it prints:

```bash
npx rigframe export --set boxWidth=300 --set boxDepth=200 --set boxHeight=150 --out parts
```

**Get the shopping list** for it:

```bash
npx rigframe bom --set boxWidth=300 --set boxDepth=200 --set boxHeight=150
```

```
Bill of materials:
  Qty  Part   Notes
    2  plate  top & bottom
    4  post   rounded corners
    8  bolt   M5 × 16 socket cap screw, 2 per column (the bore takes up to 17.5 mm under the head)
```

**Or build on it in code**, in a [brepjs](https://github.com/andymai/brepjs) part:

```ts
// src/frame.brep.ts
import { rigframe } from 'rigframe';

const frame = rigframe({ boxWidth: 300, boxDepth: 200, boxHeight: 150, postsAlongWidth: 1 });

export default () => frame.plate('bottom');
```

```bash
npx brep export src/frame.brep.ts --step --stl
```

The [library guide](docs/library.md) goes on from here.

## Design it in the browser

[![The configurator: a form of sliders for the box's size and levels beside a 3D preview of a closed box](media/configurator.png)](https://macropin.github.io/rigframe/)

Rather not write code? **[Open the configurator](https://macropin.github.io/rigframe/)**. It has a field
for every parameter, a live 3D preview, the bill of materials, and an STL and STEP download for each
part. Nothing is uploaded: the frame is built in your browser. A design rides in its link, so you can
bookmark it or send it to someone. [More about it](docs/configurator.md).

## Projects using Rigframe

Whole designs, each with Rigframe as a library:

<table>
<tr>
<td width="50%" valign="top">

[![A closed charcoal box with grey panels, a red Anderson connector and a rating plate reading 12.8 V, 280 Ah, and hand grabs in its sides](https://raw.githubusercontent.com/macropin/rigframe-lf280k-battery/main/media/hero.png)](https://github.com/macropin/rigframe-lf280k-battery)

**[Rigframe LF280K battery](https://github.com/macropin/rigframe-lf280k-battery)**, a rugged 4S
LiFePO4 battery: the cells clamped in the lower bay, the BMS above.
[Explore it in 3D →](https://macropin.github.io/rigframe-lf280k-battery/)

</td>
<td width="50%" valign="top">

[![A radio go box with its lid frame closed over the deck, a duct rising from each radio window](https://raw.githubusercontent.com/macropin/rigframe-twin/main/media/case-assembled.png)](https://github.com/macropin/rigframe-twin)

**[Rigframe twin](https://github.com/macropin/rigframe-twin)**, a radio go box: two transceivers
face up in the deck, and a second frame in the case lid.
[Explore it in 3D →](https://macropin.github.io/rigframe-twin/)

</td>
</tr>
</table>

Made something with it? [Open an issue](https://github.com/macropin/rigframe/issues) and share it.

## Documentation

| Guide | What it covers |
| --- | --- |
| [Features](docs/features.md) | What each feature does, with pictures |
| [Parameters](docs/parameters.md) | Every parameter and its default |
| [Library guide](docs/library.md) | The API, custom parts and recipes |
| [Configurator](docs/configurator.md) | Designing a frame in the browser |
| [Calibration](docs/calibration.md) | Finding the fits on your printer |
| [Examples](examples/README.md) | Small projects to copy from |
| [Development](docs/development.md) | The toolchain, tests and conventions |

## Contributing

Bug reports, ideas and pull requests are welcome. `make install` sets up the toolchain, `make test`
runs the tests, and `make` lists everything else. Start with
[development.md](docs/development.md).

## Licence

[BSD 3-Clause](LICENSE). Built on [brepjs](https://github.com/andymai/brepjs) and OpenCascade.
