# Development

[← README](../README.md)

Built on [brepjs](https://github.com/andymai/brepjs), code-first B-rep CAD in TypeScript with
OpenCascade compiled to WebAssembly as the kernel. Requires Node 24+ (`brew install node`) and, for
the previews, ImageMagick (`brew install imagemagick`).

```bash
make install
```

## Make targets

```bash
make             # list the targets and models
make test        # every test layer; K=<pattern> runs only matching tests
make verify      # each model is a valid solid matching its expected block
make typecheck   # the library, tests, models and examples
make build       # compile src/ into dist/, as published
make render      # the previews into media/
make bom         # the bill of materials (SET="key=value ...", CONFIG=frame.json)
make export      # every printable part as STEP + STL into out/export
make examples    # build, then verify and test the examples against dist/
make preview MODEL=plate   # live viewer, re-evaluating on save
make all         # typecheck, test, verify, build and the examples
```

Model targets act on every model, or on one with `MODEL=<name>`.

## Layout

| Path | Contents |
| --- | --- |
| `src/` | The library, one file per concern: see the [plan](reimplementation-plan.md#source-layout) |
| `src/cli.ts` | The `rigframe` command (`bom`, `export`, `params`) |
| `models/` | The stock parts and showcase views, as `.brep.ts` modules with `expected` blocks |
| `tests/` | The test layers, golden baselines and the OpenSCAD parity figures |
| `scripts/` | `render.mjs` (previews), `kernel.mjs` (kernel registration), `ts-hooks.mjs` |
| `examples/` | Consumers of the built package |
| `media/` | The committed previews |
| `out/` | Generated output (git-ignored) |

Parts import each other as `./x.js`, as brepjs and a bundler expect, while the files are `.ts`:
Node strips the types itself, and [`scripts/ts-hooks.mjs`](../scripts/ts-hooks.mjs) maps the
extension for anything run outside the `brep` CLI. Only erasable TypeScript is allowed
(`erasableSyntaxOnly`), and type-only imports are marked as such.

## Tests

`make test` runs every layer with Node's test runner, each file in its own process:

| Layer | File | Checks |
| --- | --- | --- |
| render | `tests/render.test.ts` | Every case in `tests/cases.ts` (the OpenSCAD model's render cases, by the same names) builds valid solids, and its volume, area and bounds match `tests/golden/` — tightly, since the geometry is exact — and the OpenSCAD model's own baselines within its faceting error |
| validate | `tests/validate.test.ts` | Every parameter check passes for valid input and fails, with its message, for invalid input |
| layout | `tests/layout.test.ts`, `tests/outline.test.ts` | Post counts, spacing, splits, clusters, the sub-plate grid, panel runs; profile areas and offsets. No kernel |
| fit | `tests/fit.test.ts` | Mating features fit, by intersection: panels in their grooves, posts in the plate corners, rods, joiners, nuts and heads in their cuts, bridging steps, chamfer faces, a plate of another footprint, and the frame-wide checks |
| tooling | `tests/tooling.test.ts` | The bill of materials, the printable parts and their agreement, and the `rigframe` command end to end |

**Coverage ships with the change that needs it.** A new option defaults to today's behaviour, so
every existing case builds identically; a new part or config adds a render case; a new check adds a
passing and a failing case; a new mating feature adds a fit case built from the real geometry.

**Golden baselines** are regenerated only for an intended geometry change:

```bash
make test-update
```

Review the diff in `tests/golden/` and say what moved. An unexpected change is a regression.

**Parity.** `tests/parity/openscad-goldens.json` holds the OpenSCAD model's baselines. Every case
with a counterpart agrees with it to within 0.2% of volume and 0.05 mm of bounds — the OpenSCAD
model facets each arc at `$fn = 64`, which is all the difference.

## Models and previews

Each `models/<name>.brep.ts` default-exports its shape and exports the `expected` block
`brep verify --check` asserts: bounds always, and an analytic volume where the part's cuts don't
overlap (the stock plate and post). A model that exports `parts` is drawn by kind.

`make render` draws each model with [`scripts/render.mjs`](../scripts/render.mjs): brepjs
tessellates each part and three.js renders it in headless Chrome, plates grey, posts steel blue,
panels tan, and a bolt-on part shown fitted tomato, through one camera fitted to the model; a model
that exports `view` is seen from that direction instead. The brep viewer draws every body in one
grey, so it can't colour them. A new model ships with its preview, referenced from the docs.

## Conventions

- **The project's vocabulary**, carried over from the OpenSCAD model: an edge is *chamfered*, a
  post end *rebated*, a plate *split*; a hole that passes right through is a *through hole*, one
  that stops is a *bore*; a fit allowance is a *clearance*.
- **Names**: parameters are the OpenSCAD names in camelCase. `D` ends a diameter (`boltHoleD`), a
  depth is `Depth`, a height `H`/`Height`, across the flats `Af`. Prefix a name with the feature it
  belongs to.
- **Name the parameter, don't restate its value**, in comments and docs: a number written in prose
  is only right on the day it is written.
- **British spelling**: colour, centre, behaviour.
- **Every part is one valid solid** (`single()`); a boolean that fragments it fails loudly.
