# Radio go box

[← Examples](../README.md)

A whole build on Rigframe, used as a library: a frame that drops into a large Tactix touch case
and carries two transceivers — a Retevis RT95 and a Xiegu G90 — face up in its deck. It is the
OpenSCAD model's worked example, ported: every part, every placement check, its fit cases and
its bill of materials.

| Assembled | Closed |
| --- | --- |
| ![The go box assembled: a hollowed floor plate in two halves, four rounded corner posts and two joined mid-span blades, and an oversized deck over them carrying a radio window at the front of each half with a vent grid behind it](media/assembled.png) | ![The box closed: the lid frame turned over onto the deck, a duct rising from each radio window, the switch and both coax bulkheads to the lid's brim plate, its storage opening between them](media/case-assembled.png) |

Everything is built from the parameters in [`go-box.ts`](go-box.ts); the measured radios and
their cuts are in [`radios.ts`](radios.ts), the bolt-on parts in [`mounts.ts`](mounts.ts).

<details>
<summary><b>Contents</b></summary>

- [The parts](#the-parts)
- [Building it](#building-it)
- [The case, and how the frame fits it](#the-case-and-how-the-frame-fits-it)
- [Key dimensions (as built)](#key-dimensions-as-built)
- [Fastening](#fastening)
- [The deck](#the-deck)
- [The floor](#the-floor)
- [The bolt-on parts](#the-bolt-on-parts)
- [The lid frame](#the-lid-frame)
- [The posts](#the-posts)
- [The face coupons](#the-face-coupons)
- [Measure before you print](#measure-before-you-print)
- [Checks and tests](#checks-and-tests)
- [How it is built](#how-it-is-built)

</details>

## The parts

Each printed part is a `.brep.ts` with an `expected` block, verified against it. Its preview
shows it where it goes when that is what matters.

| Model | Qty | What it is |
| --- | ---: | --- |
| [`top-plate-0`](top-plate-0.brep.ts), [`top-plate-1`](top-plate-1.brep.ts) | 1 + 1 | The deck, in its two sub-plates — print face down |
| [`bottom-plate-0`](bottom-plate-0.brep.ts), [`bottom-plate-1`](bottom-plate-1.brep.ts) | 1 + 1 | The floor: a brim, the battery tray, the two cradles |
| [`post`](post.brep.ts), [`joined-post`](joined-post.brep.ts) | 4, 2 | The stock corner post, and the mid-span blade joined across the seam |
| [`lid-top-plate-0`](lid-top-plate-0.brep.ts), [`lid-top-plate-1`](lid-top-plate-1.brep.ts) | 1 + 1 | The lid plate, ducted over the heads — print duct up |
| [`lid-bottom-plate-0`](lid-bottom-plate-0.brep.ts), [`lid-bottom-plate-1`](lid-bottom-plate-1.brep.ts) | 1 + 1 | The lid's brim plate |
| [`lid-post`](lid-post.brep.ts), [`lid-joined-post`](lid-joined-post.brep.ts) | 4, 2 | The two posts again, at the lid's bay height |
| [`lid-storage-bar`](lid-storage-bar.brep.ts) | 2 | A cord bar, either end of the lid's storage opening |
| [`rt95-retainer`](rt95-retainer.brep.ts), [`g90-retainer`](g90-retainer.brep.ts), [`sb50-retainer`](sb50-retainer.brep.ts) | 1 each | The rings that hold each head and the SB50 up under the deck |
| [`battery-strap`](battery-strap.brep.ts) | 1 | Over the cell, bolted to the tray's ribs |
| [`g90-mount`](g90-mount.brep.ts), [`rt95-mount`](rt95-mount.brep.ts) | 1 each | What each radio body stands on, bolted to its cradle |
| [`rt95-face-coupon`](rt95-face-coupon.brep.ts), [`g90-face-coupon`](g90-face-coupon.brep.ts), [`sb50-face-coupon`](sb50-face-coupon.brep.ts) | — | Not part of the box: one face's deck cuts, to test-fit first |
| [`assembled`](assembled.brep.ts), [`lid-assembled`](lid-assembled.brep.ts), [`case-assembled`](case-assembled.brep.ts) | — | Views: the box, the lid frame as modelled, the box closed |

## Building it

The example imports the built package, so build it first (`make examples` at the root does
both). From the repo root:

```bash
make -C examples/radio-go-box verify
```

```bash
make -C examples/radio-go-box render
```

```bash
make -C examples/radio-go-box export
```

```bash
make -C examples/radio-go-box test
```

```bash
make -C examples/radio-go-box bom
```

`MODEL=<name>` picks one part (`make -C examples/radio-go-box export MODEL=top-plate-0`).
`export` writes STEP and STL into `out/examples/radio-go-box/`. The bill of materials counts
every part and fastener from the layout and the patterns the mounts are cut to, and works out
every screw's length from the recess depths and part thicknesses the geometry is cut from —
which is why no screw length is written here.

## The case, and how the frame fits it

The Tactix touch case is a truncated pyramid, wider at its rim than at its floor, so the two
plates are different sizes, each matched to the case at its own height:

| | Floor | Opening |
| --- | ---: | ---: |
| Width | 355 mm | 384 mm |
| Depth | 242 mm | 267 mm |
| Corner filet | 20 mm | 30 mm |

The bottom section is 114 mm deep and the lid 45 mm.

- **The frame stands on the floor footprint**: the bottom plate and the posts. The posts are
  vertical, so as the walls flare out they stay inboard of them.
- **The deck matches the rim**, so it overhangs the posts on every side and its columns land
  inset from its edge. It is the stock top plate's specification on the rim's footprint —
  `frame.plateSpec('top', i, { width, depth, cornerRadius, offset })` — so the frame's columns,
  rebates and split seam move onto it where the posts stand.
- **Only the underside edges are chamfered** (`plateChamferTop: false`): the posts stand flush
  with the floor's edge, and the deck's top face meets the rim at its full thickness.
- **The frame's height is the bottom section's**, so the deck is at the parting line and the
  radios' knobs stand up into the lid.

Both plates are wider than a print bed, so each splits at the mid-span post (`splitWidths`); the
post the split doubles is joined back into one blade spanning the seam (`splitPostsJoined`),
which ties the halves together.

## Key dimensions (as built)

| Parameter | Value | Notes |
| --- | ---: | --- |
| `boxWidth` × `boxDepth` × `boxHeight` | 355 × 242 × 114 mm | the floor footprint and the bottom section |
| `topPlateWidth` × `topPlateDepth`, `topPlateCornerRadius` | 384 × 267 mm, 30 mm | the deck: the case opening |
| `postSize`, `cornerInnerChamfer` | 27 mm, 20 mm | ⚠ 27 rather than 30 for the G90's rear connectors |
| `cornerPostOutset` | 2 mm | balances the corner column between the nut pocket at the plate corner and the counterbore seat at the chamfer facet |
| `postThin`, `intermediatePostsFlush` | 15 mm, true | footless mid-span blades, flush with the edge |
| `postFastening`, `throughBoltInverted` | `'through'`, true | one M5 per column, in from the deck, nut captive under the floor |
| `postRebate`, `postRebatePosts`, `postRebateDepth` | `'both'`, `'all'`, 1.5 mm | every post end keyed into its plate |
| `bridgeLayers`; `counterboreDepth`, `nutPocketDepth` | 2; 5.1 mm, 4.6 mm | each recess deepened by what its bridging steps take |
| `bottomPlateBrim` | 20 mm | the floor hollowed to a brim |
| `batterySize` × `batteryHeight` | 150 × 65 × 94 mm | ⚠ the measured cell (DC House 12 V 10 Ah LiFePO4) |
| `batteryLipWall`, `batteryLipWrap` | 3 mm, 12 mm | the tray wall and the deck's lip: four corner sections each |
| `cradleBoltSpan` × `cradleBoltPitch`, `cradleRowsN` | 130 × 80 mm, 6 | each cradle's pattern, and the rows up each rail |
| `radioHeadFrontY`, `radioHeadOffset` | 35 mm, 105 mm | both heads' front ear row; each head's x from the centreline |
| `rt95Face`, `g90Face` | 121 × 38, 121.5 × 46.5 mm | ⚠ the heads in hand |
| `radioFaceClearance` + `radioFaceExtraClearance` | 0.2 + 1.0 mm | on each face dimension: a head is fed up through its window |
| `g90DeckClearance` | 0.5 mm | the G90's deck window over its ring's opening |
| `radioEarMargin` | 3 mm | ⚠ window edge to ear centre: the ring's pattern, not the radio's |
| `retainerWidth`, `retainerOuterRound` | 8 mm, 4 mm | a head's ring band, and its outer corner |
| `rt95RetainerThickness`, `rt95RebateDepth` | 10 mm, 1.5 mm | the RT95's ring, and its pocket in the deck |
| `g90RetainerThickness`, `g90RebateDepth` | 6 mm, 3 mm | the G90's ring, and its pocket |
| `g90MicWedgeW` × `g90MicWedgeDepth` | 13 × 10 mm | ⚠ the 45° ramp over the G90's mic jack |
| `ventHoleD` / `ventPitch` | 4 mm / 9 mm | the vent grid |
| `switchHoleD`, `so239BoreD` / `so239FlatW` | 12 mm, 16 / 15 mm | the switch, and each coax bulkhead's double-D |
| `sb50Face` | 35.1 × 15.9 mm | ⚠ the SB50 housing's face, measured |
| `sb50RetainerWidth` × `sb50RetainerThickness` | 9 × 41.5 mm | the SB50's ring, deep enough to wrap the housing |
| `sb50ThroughGap` | 19.05 mm | the SB50's own 0.75″ retaining pattern |
| `g90RadioPattern`, `g90RadioOffset` | 96 × 138 mm, [3, -10] mm | ⚠ the G90's own bolt pattern, and where it sits on its mount |
| `rt95Body` | 124 × 39 mm | ⚠ the RT95's published shell, which its mount grips |
| `lidHeight`, `lidFaceClearance`, `lidFaceBorder` | 45 mm, 3 mm, 2 mm | the lid frame, its head windows and their ducts |
| `lidStorageMargin`, `lidStorageBarSize` | 20 mm, 8.5 mm | the storage opening's margin, and the cord bars' section |

## Fastening

**One long bolt per column, right through the post** (`postFastening: 'through'`), dropped in
from the deck (`throughBoltInverted`): its head counterbored into the deck's top face, its nut
captive in the floor's underside, where the tray and the cradles would be in a spanner's way.
Nothing is threaded into plastic, and the stack clamps plate–post–plate.

**Both plates are keyed on every post** (`postRebate: 'both'`, `postRebatePosts: 'all'`): each
post stands `postRebateDepth` into a pocket cut to its own outline at each end, so the frame
stands square before a bolt is turned and the deck cannot pivot on the columns while they are
done up. The mid-span blades straddle the seam, so their pockets are halved, one half in each
sub-plate, which registers the halves where they meet.

**Every down-facing recess is bridged.** The deck prints face down, so its column counterbores
and every ear counterbore have a roof over open air; the floor prints as modelled, so its nut
pockets do. Each is the library's bridged pocket (`platePocket`), deepened by what its steps
take, so the head and the nut still seat where the bolt length is worked out from.

## The deck

| Left sub-plate: the G90 | Right sub-plate: the RT95 |
| --- | --- |
| ![The deck's left half: the G90's window at the front with its notches and the mic wedge's ramp at its inner side, four counterbored ear holes round it, a vent grid behind it, and the switch hole and a double-D coax hole at the back](media/top-plate-0.png) | ![The deck's right half: the RT95's window at the front following the head's humped outline, four counterbored ear holes, a vent grid behind it with the holes dropped round the SB50's window and bolts at the right edge, and a double-D coax hole at the back](media/top-plate-1.png) |

- **The heads** sit at the front, one either side of the seam, each in a window its face comes
  up through and four counterbored M3 ears round it. The ears pull a **retainer ring** up into a
  pocket in the deck's underside. Both heads share one front line, pushed as far outboard as
  the deck allows so the battery has a clear band between them.
- **The RT95's window follows the head's traced outline** — a hump on its top edge, ramped at
  25° — rather than its bounding rectangle. The trace is scaled onto the measured face, so the
  window's bounding box is the rectangle's and everything set out from it stays put.
- **The G90's window** is cut `g90DeckClearance` looser than its ring's opening, which is the fit
  to the face. A 45° **mic wedge** opens the deck's top face over the RJ-45 jack just inside the
  window's inner side, cut right through; and seven square **notches** clear what stands proud
  of the head — one along its rear edge, one at each end of each long side, one in each short
  side. The ring's band stands under every one of them, so none opens into the case.
- **A vent block** sits behind each head, as wide as the head's cut, the battery's band down the
  middle left blank. A hole that would break into a coax bulkhead or the SB50's pocket is
  dropped whole.
- **A panel-mount switch** and **a bulkhead SO-239 per radio** sit on one rear line, each
  bulkhead in a keyed double-D with its shoulder recessed into the underside.
- **The SB50** is turned 90° against the deck's right edge, its ring pocketed into the
  underside like the heads'.
- **The battery lip** hangs off the underside: the tray wall's four corner sections again,
  locating the cell at its top as the tray does at its foot.

## The floor

| Left sub-plate | Right sub-plate |
| --- | --- |
| ![The floor's left half: a perimeter brim, an inboard cradle rail along the battery tray with six tie-down holes, the outboard rail's holes in the brim, half the tray's floor ring and two of its corner sections, and the rib arms out to the brim](media/bottom-plate-0.png) | ![The floor's right half, the mirror of the left: its cradle's two columns of tie-downs, half the tray and its ribs](media/bottom-plate-1.png) |

- **Hollowed to a brim** (`bottomPlateBrim`): the faces are all in the deck, so the floor keeps
  only a ring wide enough for every post footprint and every captive nut.
- **The battery tray** spans the opening: its floor rebated into the slab so the cell drops into
  the plate, hollowed to a ring; its wall four corner sections, the middle of every side open
  for a hand or the strap; ribs fore and aft to the brim, each a pair butted along the seam and
  carrying a tie-down.
- **A cradle either side**: two rails of M3 tie-downs, `cradleBoltSpan` apart, every nut captive
  in the underside. Each radio body stands on a mount bolted to its cradle.
- The post rebates are cut again in the finished plate, since the ribs fill two of them back in.

## The bolt-on parts

| RT95 ring | G90 ring | SB50 ring |
| --- | --- | --- |
| ![The RT95's ring: a deep band whose opening follows the head's humped outline, two round lugs standing off one long inner face, two recessed bores through the other, and an ear hole at each corner](media/rt95-retainer.png) | ![The G90's ring: a shallower band, two recessed M2 bores through each short side, and a block standing off each short inner face, hanging past the ring's free end](media/g90-retainer.png) | ![The SB50's ring: a deep narrow band, two M4 through holes across it, and each corner relieved from the free end](media/sb50-retainer.png) |

- **The RT95's ring** holds its head as the head's own front cradle does: two lugs on one long
  inner face, two recessed M3 bores through the other. Its opening is the traced outline, so it
  carries the strip the traced window leaves beside the hump.
- **The G90's ring** takes four M2s through its short sides — an M3's recess would want a ring
  half again as thick — and a block on each short inner face that the head lands against.
- **The SB50's ring** takes two M4 through bolts across the housing, the head recessed right
  through the near band so it lands on the connector. Each ear is relieved from the free end,
  bringing its nut up to meet the screw.

| Battery strap | G90 mount | RT95 mount |
| --- | --- | --- |
| ![The floor with the cell standing in its tray and the strap over it: a foot on each rib, a leg up each end of the cell and a spine across its top](media/battery-strap.png) | ![The floor with the G90's mount on the left cradle: a slab over both rails, hollowed between four standoffs](media/g90-mount.png) | ![The floor with the RT95's mount on the right cradle: a slab with an upstand at each end, its crown rolled round the pivot bore](media/rt95-mount.png) |

- **The battery strap** wraps the cell lengthways, its legs through the breaks in the tray wall
  and the deck lip, its feet bolted to the rib tie-downs either side of the seam. Print it on its
  side.
- **The G90's mount** is the adapter plate the set bolts straight down to: a slab over both rails,
  bolted to every row, a standoff at each of the set's own four holes, hollowed between them.
  Its nuts go on under the floor, in the open window between the rails.
- **The RT95's mount** is the U-bracket that holds the body by its own side screws, the heads
  recessed into the upstands. It takes the cradle's middle rows, its feet fore and aft of the
  upstands so a driver reaches every bolt from above.

## The lid frame

![The lid frame as modelled: the hollowed brim plate, six short posts, and the lid plate over them with a duct hanging from each opening](media/lid-assembled.png)

| Lid plate, left half, from beneath | Lid plate, right half, from beneath |
| --- | --- |
| ![The lid plate's left half from beneath: the G90's rectangular duct, a rectangular duct for the switch and a round one for the coax bulkhead, a pocket for a cord bar, and its half of the storage opening](media/lid-top-plate-0.png) | ![The lid plate's right half from beneath: the RT95's duct with its humped outline, a round duct for the coax bulkhead, a pocket for a cord bar, and its half of the storage opening](media/lid-top-plate-1.png) |

A second frame of the same layout stands in the case lid, `lidHeight` deep: the same plates and
the same six posts at the lid's bay height. It goes in **turned over**, so its oversized plate
lands on the deck at the parting line. Everything it owns is named `lid…`.

- **The lid plate** is the deck's own slab, cut clear over each head (the deck's window opened out
  by `lidFaceClearance`), the switch and both bulkheads. Being turned over, its cuts are the
  deck's mirrored, so the RT95's hump lines up.
- **Each opening is ducted** the depth of the lid, reserving that column against storage built in
  later. Alongside the far plate a duct wraps round its brim rather than cut it. Print the lid
  plate duct up.
- **The storage opening** takes the middle band, set out from what bounds it; a **cord bar** at
  each narrow end, rebated into the plate, takes elastic cord across it.

![The lid plate from beneath with a cord bar in its pocket at each end of the storage opening](media/lid-storage-bar.png)

| Lid brim plate, left half | Lid brim plate, right half |
| --- | --- |
| ![The lid's brim plate, left half: the floor plate's hollowing and nothing in its window](media/lid-bottom-plate-0.png) | ![The lid's brim plate, right half, the mirror of the left](media/lid-bottom-plate-1.png) |

## The posts

The six posts are the library's own, in two shapes, and the lid takes the same two again at its
own bay height (`frame.post(h)`, `frame.joinedPost(h)`).

| Corner post | Joined mid-span blade | Lid corner post | Lid blade |
| --- | --- | --- | --- |
| ![The corner post: rounded outside, its inner corner chamfered away, bored end to end](media/post.png) | ![The joined mid-span blade: a thin blade two posts long, bored on both columns](media/joined-post.png) | ![The lid's corner post: the same section, shorter](media/lid-post.png) | ![The lid's joined blade: the same section, shorter](media/lid-joined-post.png) |

## The face coupons

Not part of the box: each is one face's deck cuts alone in a slab of the deck's thickness — its
window, its counterbored bolts and its ring's pocket, from the same builders the deck is cut
with. Print one face down and fit the head or the connector, and its ring, before printing a
deck.

| RT95 | G90 | SB50, from beneath |
| --- | --- | --- |
| ![The RT95's coupon: its window on the head's humped outline and four counterbored ears](media/rt95-face-coupon.png) | ![The G90's coupon: its window with its notches, the mic wedge's ramp at its inner side and four counterbored ears](media/g90-face-coupon.png) | ![The SB50's coupon from beneath: its window, four bolts and the pocket its ring drops into](media/sb50-face-coupon.png) |

## Measure before you print

- ⚠ **The radio sizes are the units in hand**, not a specification, and no maker publishes a
  head as a part of its own. Print the face coupon for each head and the SB50 first.
- ⚠ **The ear pattern is the ring's, not the radio's** (`radioEarMargin`): neither head has
  mounting ears.
- ⚠ **The G90's mic jack, notches and side blocks are measured off the set in hand.** A block
  takes `g90SideBlockH` off the ring's opening each side, so the head needs a matching recess
  to pass it.
- ⚠ **The RT95's lugs stand into the head's outline**, to engage the dimples in its sides; for a
  head without them, drop the lugs from `rt95Retainer` in [`mounts.ts`](mounts.ts).
- ⚠ **The G90's bolt pattern** (`g90RadioPattern`) and its offset on the mount are measured, not
  published; the mount has a right way round.
- ⚠ **The RT95 mount's pivot** is specified, not measured; recessing the M5's head sinks it
  further into the set, so check its length against the radio's boss.
- ⚠ **An M3 nut stands a hair proud of a ring's band** at an ear: its corners (ISO 4032, 6.35
  across) want more band than the ear leaves. Use a washer under it.
- ⚠ **The coax bore is a double-D.** A single-flat adapter will not pass it.
- ⚠ **The SB50's through holes are placed off the ring's free end**, so deepening the ring moves
  them off the housing's own holes.

## Checks and tests

`design(overrides)` builds the box from its parameters and checks every placement first, as
the OpenSCAD model's asserts do: each cutout clear of the frame's columns, posts, seam and
edges and of each other, each ring and mount clear of what stands round it, each lid column
clear of the rest. A change that breaks one throws a `DesignError` naming the parameter to
change; a check that belongs to a part (a ring's bores, a mount's slab) throws when the part is
built.

`make -C examples/radio-go-box test` runs the OpenSCAD model's fit cases for the example:

| File | Checks |
| --- | --- |
| [`radio-head.test.ts`](radio-head.test.ts) | The ear counterbores against their cap screws and the library's bridged pocket; each ring in its pocket; the G90's notches and wedge as the prisms they are and covered by the ring; the traced window and ring against the RT95's head; the side and face screws in their recesses |
| [`sb50.test.ts`](sb50.test.ts) | The SB50's ring in its pocket, the seat under each counterbore, the bridged ears |
| [`battery.test.ts`](battery.test.ts) | The cell against the tray, the deck lip, the head windows, the rings, the strap and the mounts |
| [`go-box.test.ts`](go-box.test.ts) | Every placement check, passing as built and failing with its own message; each part's closed form ([`volumes.ts`](volumes.ts)); rods through every column, tie-down and bolt; every post in both plates' rebates; the lid over the deck; the bill of materials |

## How it is built

The pattern is the one [`custom-deck`](../custom-deck/) shows, taken the whole way:

1. **The frame** is `rigframe(frameParams)`, sized to the floor.
2. **Stock parts are kept as they are**: the posts (`frame.post(h)`, `frame.joinedPost(h)` —
   `h` the lid's bay for the lid's), and the floor plate the brim starts from
   (`frame.plate('bottom', i)`).
3. **The deck starts from the stock top plate's specification** on the rim's footprint, bridged
   on its top face; the lid plate starts from the same slab.
4. **Every cut is placed against the frame's own layout** — `frame.fastenerCenters`,
   `frame.postFootprints()`, `frame.regions`, the seam from `splitXCoords(frame.layout)` — and
   checked clear of it before anything is built.
5. **Each part declares `expected`** — its bounds, and its volume in closed form where it has one
   — so `brep verify --check` catches a change.
