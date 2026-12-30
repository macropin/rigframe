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
make hero        # the README's pictures into media/ (PICTURE=<name>, FRAMES=<n> for a draft)
make web-picture # the configurator into media/configurator.png
make bom         # the bill of materials (SET="key=value ...", CONFIG=frame.json)
make export      # every printable part as STEP + STL into out/export
make calibrate   # the dovetail's calibration ladders into out/calibration
make examples    # build, then verify the examples against dist/
make preview MODEL=plate   # live viewer, re-evaluating on save
make web         # the configurator, served locally, reloading on save
make web-build   # type-check the configurator and build it into web/dist
make all         # typecheck, test, verify, build, the examples and the configurator
```

Model targets act on every model, or on one with `MODEL=<name>`.

## Layout

| Path | Contents |
| --- | --- |
| `src/` | The library, one file per concern: see [Source](#source) |
| `src/cli.ts` | The `rigframe` command (`bom`, `export`, `calibrate`, `params`) |
| `models/` | The stock parts, the [calibration frame](calibration.md#the-calibration-frame) and showcase views, as `.brep.ts` modules with `expected` blocks |
| `tests/` | The test layers and the golden baselines |
| `scripts/` | `render.mjs` (previews), `hero.ts` (the README's pictures), `pictures.ts` (what they show), `frames.ts` (the frames in them), `web-picture.ts` (the configurator's), `headless.ts` (the tessellation and headless Chrome the previews and pictures share), `kernel.mjs` (kernel registration), `ts-hooks.mjs` |
| `examples/` | Consumers of the built package |
| `web/` | The [configurator](#configurator): a static site that builds the frame in the browser |
| `media/` | The committed previews and pictures |
| `out/` | Generated output (git-ignored) |

Parts import each other as `./x.js`, as brepjs and a bundler expect, while the files are `.ts`:
Node strips the types itself, and [`scripts/ts-hooks.mjs`](../scripts/ts-hooks.mjs) maps the
extension for anything run outside the `brep` CLI. Only erasable TypeScript is allowed
(`erasableSyntaxOnly`), and type-only imports are marked as such.

### Source

One file per concern. The first nine are arithmetic and need no kernel.

| File | Contents |
| --- | --- |
| `params.ts` | `DesignError` and `check()` |
| `config.ts` | `RigframeParams`, `defaults` and the option unions; the settled parameters, derived dimensions and flags |
| `iso.ts` | The ISO 261 coarse pitch, ISO 4762 socket cap head, ISO 4032 hex nut and ISO 7089 washer tables |
| `hardware.ts` | The heat-set insert and Chicago bolt tables, which no standard sets |
| `outline.ts` | Closed 2D outlines of lines and arcs: exact area, rigid moves, the mitred offset, the brepjs drawing |
| `layout.ts` | Post layout and placement, the columns, the seams, the sub-plate grid, the wall panels |
| `ridges.ts` | Where the ridges beside the posts stand (`postRebateStyle: 'ridge'`) |
| `dovetail.ts` | The dovetail split joint in plan: the tabs along each seam, a sub-plate's outline, the pin channels |
| `profiles.ts` | Post outlines — rounded corner, rectangle — placed in plate coordinates |
| `validate.ts` | The checks, in order |
| `webs.ts` | The material left between the cuts, for `minWeb`. No kernel |
| `solid.ts` | `single()` and the boolean helpers |
| `slab.ts` | The plate blank, `chamferedSlab()` |
| `fasteners.ts` | `platePocket()`, `bridgedRecess()`, `postPocket()`, `teardropHole()` |
| `plate.ts`, `post.ts`, `panel.ts` | The part builders, each from its specification |
| `frame.ts` | `rigframe(params)`: the frame's layout, parts, placement, assembly and checks |
| `ladder.ts` | The ladders the dovetail is [calibrated](calibration.md) with |
| `congruent.ts` | Whether two parts are one part to print, mirror images apart |
| `bom.ts` | The bill of materials, and the printable parts |
| `cli.ts` | The `rigframe` command |
| `index.ts` | The public API |

## Tests

`make test` runs every layer with Node's test runner, each file in its own process:

| Layer | File | Checks |
| --- | --- | --- |
| render | `tests/render.test.ts` | Every case in `tests/cases.ts` builds valid solids, and its volume, area and bounds match `tests/golden/` — tightly, since the geometry is exact |
| validate | `tests/validate.test.ts` | Every parameter check passes for valid input and fails, with its message, naming a parameter, for invalid input |
| layout | `tests/layout.test.ts`, `tests/outline.test.ts` | Post counts, spacing, splits, clusters, the sub-plate grid, panel runs; profile areas and offsets. No kernel |
| fit | `tests/fit.test.ts`, `tests/fit-*.test.ts` | Mating features fit, by intersection: panels in their grooves, posts in the plate corners and between their ridges, rods, joiners, nuts, inserts, barrels, heads and washers in their cuts and flush on their seats, bridging steps, chamfer faces, dovetailed seams and their pins, the calibration ladders and frame, a plate of another footprint, and the frame-wide checks |
| tooling | `tests/tooling.test.ts` | The bill of materials, the printable parts and their agreement, and the `rigframe` command end to end; the commands and sample output in the README and the library guide, and the code beside the README's pictures |
| web | `tests/web.test.ts` | The configurator's form has a field for every parameter, starting at the library's default, but with the panels shown, and within its range, grouped as [parameters.md](parameters.md) groups them; its links round-trip; only the parameters that apply are built and linked; the preview refits to a frame that outgrows its view. No kernel |

**Coverage ships with the change that needs it.** A new option defaults to today's behaviour, so
every existing case builds identically; a new part or config adds a render case; a new check adds a
passing and a failing case; a new mating feature adds a fit case built from the real geometry.

**Golden baselines** are regenerated only for an intended geometry change:

```bash
make test-update
```

Review the diff in `tests/golden/` and say what moved. An unexpected change is a regression.

## Models and previews

Each `models/<name>.brep.ts` default-exports its shape and exports the `expected` block
`brep verify --check` asserts: bounds always, and an analytic volume where the part's cuts don't
overlap (the stock plate and post). A model that exports `parts` is drawn by kind.

`make render` draws each model with [`scripts/render.mjs`](../scripts/render.mjs): brepjs
tessellates each part and three.js renders it in headless Chrome, plates grey, posts steel blue,
panels tan, and a bolt-on part shown fitted tomato, through one camera fitted to the model; a model
that exports `view` is seen from that direction instead. The brep viewer draws every body in one
grey, so it can't colour them. A new model ships with its preview, referenced from the docs.

### The README's pictures

`make hero` draws the README's pictures, `media/hero*.png`, with
[`scripts/hero.ts`](../scripts/hero.ts). They are drawn as the previews are, but to look made rather
than drawn: each kind of part in a finish of its own, no edges, standing on a bench under a key
light and a sky, the screws and nuts in. A picture is the average of many frames, each with the key
light moved within its disc, the sky's light from another direction and the camera shifted by under a
pixel; together they give soft shadows, the shade in every groove and smooth edges. The directions
are a fixed sequence, so an unchanged frame gives a byte-identical picture.

```bash
make hero PICTURE=hero-open FRAMES=8   # one picture, as a quick draft
```

[`scripts/pictures.ts`](../scripts/pictures.ts) says what each shows, and
[`scripts/frames.ts`](../scripts/frames.ts) holds the parameters of the frames in them. The README
prints those beside each picture, and `make test-tooling` fails if the two part. Draw them again
when the look of a frame changes, and `make web-picture` when the configurator's does.

## Configurator

[`web/`](../web/) is a static site, built with Vite, that builds the frame in the browser with this
library. [configurator.md](configurator.md) is how to use it; this is how it works.

| File | Contents |
| --- | --- |
| `web/src/schema.ts` | The form: every parameter as a field, with its group, control, range, help and when it applies |
| `web/src/state.ts` | The changes from the defaults, which of them apply, and the link that carries them |
| `web/src/worker.ts` | Registers the kernel and builds the frame, off the page's main thread |
| `web/src/viewer.ts` | The three.js preview |
| `web/src/framing.ts` | When the preview's camera moves to suit the frame |
| `web/src/main.ts` | The page: the form, the parts list, the bill of materials and the downloads |

The worker loads occt-wasm, kept in the browser's Cache Storage between visits, and registers it, as
the library leaves that to its caller. A build reports in stages: `rigframe(params)` and `bom(frame)`
first, which need no kernel, so a `DesignError` shows by the form at once; then `frame.assembly()`,
tessellated as `scripts/render.mjs` tessellates it and coloured by `partColours`; then
`printableParts(frame)`, each written as STL or STEP when it is downloaded. A newer build drops an
older one between stages. Each placed part rises by the multiple of `explodeGap` that
`frame.assembly(gap)` lifts it by, so the exploded view, and a change of gap, need no rebuild.

A field that doesn't apply to the frame as it stands — a nut pocket with blind bolts, a split at a
post no longer there — is hidden, and its value is neither built nor linked; the page keeps it in
case it applies again. Bay heights set the levels and the height, which then show but can't be
changed.

The parameters that apply ride in the link, in the form's order:
`#boxWidth=300&postFastening=through&splitWidths=1,2`. A link edited by hand is tidied: names and
values the form doesn't take are dropped, and numbers are brought into their field's range.

**A new parameter needs a field** in `web/src/schema.ts`, in its group: `make test-web` fails until
it has one.

Every push to `main` publishes the configurator to
[macropin.github.io/rigframe](https://macropin.github.io/rigframe/), with
[`pages.yml`](../.github/workflows/pages.yml). It needs Pages turned on once, with GitHub Actions as
its source.

Asset URLs in the build are relative, so `web/dist` serves from any path; `BASE_PATH` sets an
absolute base instead. [`.claude/launch.json`](../.claude/launch.json) runs the dev server (`web`)
and the built site (`web-dist`, after `make web-build`) in the desktop app's browser pane.

## Design considerations

**Printability comes first.** Every part prints in its ideal orientation, on a flat face, without
supports. A feature that would need support is redesigned until it doesn't; it is never left to the
slicer.

- **One print orientation per part, chosen for the part**: the face that must be flat or finished
  goes on the bed, and loads run along the layers where they can, as a print is weakest across
  them. Plates print as modelled, z = 0 down, or turned over where only the underside holds posts
  (`printsTurned`); posts stand on an end; panels lie on a broad face, a
  locked panel on its outer face with its lips up. `printableParts()` exports each part so, and a
  new part declares its own.
- **A flat face on the bed**, covering the part's footprint. An option that would take it away is
  refused by a check, as `panelLip` with `panelFlush` is.
- **No overhang past 45° from vertical.** Where a face would stand out over air, it is chamfered at
  45° or steeper, as a plate's edge chamfer is, rather than stepped.
- **A roof spans only as a bridge**, wall to wall. A recess that opens on the bed face has a roof
  over air: `bridgeLayers` steps it onto the hole. A hole that runs along the bed is a teardrop,
  its point up.
- **Clearances allow for the process.** Every fit takes a clearance, from `baseTolerance` unless
  set. The first layers spread on the bed, so an edge on the bed face that meets another part is
  chamfered or set back.
- **Calibrate a press fit.** One closer than a printer can be trusted to hold has a ladder to
  [calibrate it](calibration.md) with, cut from the part's own geometry (`ladders()`).
- **Split rather than support.** A part that can't print in one orientation, or is too big for the
  bed, is split into parts that each print flat, joined by fasteners or adhesive.

A combination that can't print fails validation, naming the parameter, like any other.

## Conventions

- **The project's vocabulary**: an edge is *chamfered*, a post end *rebated* (in a *pocket*, or between *ridges*), a plate *split*; a
  hole that passes right through is a *through hole*, one that stops is a *bore*; a fit allowance
  is a *clearance*.
- **Names**: parameters are camelCase. `D` ends a diameter (`boltHoleD`), a depth is `Depth`, a
  height `H`/`Height`, across the flats `Af`. Prefix a name with the feature it belongs to.
- **Name the parameter, don't restate its value**, in comments and docs: a number written in prose
  is only right on the day it is written.
- **British spelling**: colour, centre, behaviour.
- **Every part is one valid solid** (`single()`); a boolean that fragments it fails loudly.
