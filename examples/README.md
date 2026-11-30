# Examples — Rigframe as a library

[← README](../README.md)

Each example is what a project of your own would contain: a `.brep.ts` module that imports
`brepjs-rigframe` by name, builds a frame from its own parameters, and adds geometry of its own.
Nothing here changes the library.

| Example | What it shows |
| --- | --- |
| [`minimal/`](minimal/minimal.brep.ts) | The smallest use: parameters in, the stock assembly out. |
| [`custom-deck/`](custom-deck/) | A real build's pattern: an oversized top plate with your own cutouts, carrying the frame's columns, rebates and split seam. |
| [`radio-go-box/`](radio-go-box/) | The whole build that pattern comes from: two radios face up in the deck, their retainers and mounts, a battery tray and strap, a second frame in the case lid, and a bill of materials with every screw length worked out. |

The examples import the **built** package, as a consumer does, so build it first. From the repo
root:

```bash
make examples
```

That builds `dist/`, verifies every example model against its `expected` block and runs the
examples' own tests. The examples have their own Makefile for the rest:

```bash
make -C examples verify
```

```bash
make -C examples render
```

```bash
make -C examples export
```

## `minimal/` — parameters in, assembly out

A bigger box than the defaults, an extra post mid-span on the front and back edges, and every post
end keyed into its plate (`postRebate: 'both'`): each end seats in a shallow pocket cut to its own
outline, and the post grows a spigot to fill it, so the box is still exactly `boxHeight` tall.

![Exploded view of a larger keyed box: two plates lift off four rounded corner posts and two mid-span block posts, a shallow rebate pocket cut to each post's outline in the bottom plate](minimal/media/minimal.png)

```ts
import { rigframe } from 'brepjs-rigframe';

const frame = rigframe({ boxWidth: 320, boxDepth: 240, boxHeight: 200, postsAlongWidth: 1, postRebate: 'both' });

export default () => frame.assemblyShape(frame.params.explodeGap);
```

## `custom-deck/` — your own top plate

See [custom-deck/README.md](custom-deck/README.md).

![The custom deck box: an oversized deck split at mid-width, carrying two device windows with counterbored ear holes and a vent grid behind each, on a floor-sized frame of rounded corner posts and joined mid-span blades](custom-deck/media/assembled.png)

## `radio-go-box/` — a whole build

See [radio-go-box/README.md](radio-go-box/README.md).

![The radio go box assembled: a hollowed floor in two halves, six posts, and an oversized deck carrying two radio windows with a vent grid behind each](radio-go-box/media/assembled.png)

## The pattern

1. **Build the frame** with `rigframe(params)`. It validates the parameters first and throws a
   `DesignError` naming the first problem.
2. **Take the stock parts you keep**: `frame.plate('bottom', i)`, `frame.placePosts(z)`, and so on.
3. **Start a custom part from the stock one's specification**: `frame.plateSpec('top', i)`, given its
   own footprint where it is bigger than the frame. Build it with `plate()` and cut your own
   geometry from it with `cutTools()`.
4. **Place your cutouts against the frame's own layout** — `frame.fastenerCenters`, `frame.regions`,
   `frame.wallRects`, `frame.dims` — and check them clear of it, so the two can't fight.
5. **Declare `expected`** for each model, so `brep verify --check` catches a change of size.

The kernel is your project's to register, as for any brepjs part; the brep CLI does it for you.
