# Features

[← README](../README.md)

Every feature is optional and parametric. All but the [post rebates](#post-rebates) and the
[bridging](#bridged-unsupported-holes) are off by default: the defaults build a bare frame of two
plates on four bolted corner posts. Parameters are listed in full in
[parameters.md](parameters.md).

![The stock frame: two rounded-corner plates joined by four bolted corner posts whose rounded outer faces follow the plate corners](../media/assembled.png)

The system is frame-first: the load-bearing structure, the plates and posts, is independent of the
skin, the panels. One set of parameters builds a bare open frame, a partly clad one or a closed box.

<details>
<summary><b>Contents</b></summary>

- [At a glance](#at-a-glance)
- [Plates](#plates)
- [Corner posts](#corner-posts)
- [Intermediate posts](#intermediate-posts)
- [Fasteners](#fasteners)
- [Threaded inserts](#threaded-inserts)
- [Pass-through fasteners](#pass-through-fasteners)
- [Chicago bolts](#chicago-bolts)
- [Joiner fasteners](#joiner-fasteners)
- [Multiple levels](#multiple-levels)
- [Post rebates](#post-rebates)
- [Split plates](#split-plates)
- [Bridged unsupported holes](#bridged-unsupported-holes)
- [Wall panels](#wall-panels)
- [Validation](#validation)

</details>

## At a glance

- **[Plates](#plates)** with rounded corners and an outer-edge chamfer on either face, counterbored
  bolt holes or hex nut pockets, panel grooves and post rebates.
- **[Corner posts](#corner-posts)** rounded to follow the plate, with a chamfered inner corner and
  columns that can move outboard (`cornerPostOutset`).
- **[Intermediate posts](#intermediate-posts)** along any edge: thin, reaching in no further than
  the corners so the box holds more, and still seating its panels; or stiffer blocks.
- **[Fasteners](#fasteners)** sized together for `boltDiameter`: blind bolts, on their own or into
  [threaded inserts](#threaded-inserts); one [pass-through](#pass-through-fasteners) tie-rod or
  [Chicago bolt](#chicago-bolts) per column (optionally inverted); or two cap bolts meeting a
  [hex joiner](#joiner-fasteners); optionally a washer under every head.
- **[Multiple levels](#multiple-levels)**: N+1 plates and N tiers, in equal bays or `bayHeights` of
  your own.
- **[Post rebates](#post-rebates)**: each post end seated in a pocket cut to its own outline, or held
  between thin ridges that stop it turning.
- **[Split plates](#split-plates)** for small print beds, the seam post joined into one part spanning
  the seam or doubled into a touching pair, the seam butted or dovetailed.
- **[Calibration ladders](calibration.md)** for the dovetail's press fit, cut from your frame's own
  seam, and a [calibration frame](calibration.md#the-calibration-frame), a frame in miniature at the
  default fits, to try them all before a full-size one.
- **[Bridging](#bridged-unsupported-holes)** of the unsupported roof of every recess that prints
  facing the bed.
- **[Wall panels](#wall-panels)** seated in full grooves in the posts and plates, sized from the
  groove, optionally flush with the edge, or locked into the posts by a lip at each end.
- **[Validation](#validation)** that fails loudly, naming the parameter, before anything is built.
- **[A bill of materials and per-part export](library.md#bill-of-materials-and-export)**, computed
  from the same layout as the geometry.

## Plates

Flat plates with rounded corners (`plateCornerRadius`) and a small chamfer on the outer edge
(`plateEdgeChamfer`), on the upper face, the lower face or both (`plateChamferTop` /
`plateChamferBottom`), and optionally left square under each post's foot, so the post seats on the
full face out to its edge (`plateChamferAtPosts`). They carry the fastener holes, and optionally the
panel grooves and the post rebates. Every plate is built upright: a top plate is not a turned-over bottom plate, so each
per-edge groove lands on its own edge.

| One plate | The frame exploded |
| --- | --- |
| ![A single plate: rounded corners, the edge chamfer, and at each corner a bolt hole in a shallow rebate for its post](../media/plate.png) | ![The stock frame exploded: the two plates lift off the four corner posts](../media/exploded.png) |

## Corner posts

All posts sit flush with the plate edge. A corner post's outer corner is rounded at
`plateCornerRadius`, concentric with the plate's own corner, so its face follows the plate edge
exactly; its inner corner is chamfered by `cornerInnerChamfer`, leaving the two inner faces
parallel to the walls. Each corner post turns to face its own corner.

![A corner post: the outer corner rounded, the inner corner chamfered, a pilot hole in each end](../media/post.png)

Its fastening column sits at the centre of the footprint; `cornerPostOutset` moves all four
diagonally outboard, the bore and its plate hole together, to free plate inboard of the corners —
checked to stay on the post and inside the rounded plate corner.

## Intermediate posts

`postsAlongWidth` and `postsAlongDepth` add posts evenly spaced along the front and back, and the
left and right edges. The plate holes follow from the same layout, so they can't drift.

| One per width edge | Two per width, one per depth edge | Three per width, two per depth edge |
| --- | --- | --- |
| ![Six posts: one extra mid-span on the front and back edges](../media/posts-1w0d.png) | ![Ten posts: two per width edge and one per depth edge](../media/posts-2w1d.png) | ![Fourteen posts: three per width edge and two per depth edge](../media/posts-3w2d.png) |

In the default **thin** style each is a block cut back to `postThin` deep, flush with the edge, its
column moved out to the middle of the post and its plate holes with it. A corner post's chamfer face
is `postSize - cornerInnerChamfer / 2` in from each edge at its middle, and `postThin` takes that
depth unless it is set: a box then holds a payload that touches the corner posts and the thin posts
at once, the intermediates taking no room the corners have not already taken. The **block** style
(`intermediatePostStyle: 'block'`) is a square block, reaching `postSize` in, so the box holds less.

| Block intermediates | Thin intermediates |
| --- | --- |
| ![A panelled box of block intermediates, its lid off, holding the largest payload that clears its posts: the blocks stop it short of the corners' reach](../media/room-block.png) | ![The same box of thin intermediates: the payload reaches as far as the corners allow](../media/room-thin.png) |

A thin post seats a wall panel, and a locked panel's lip, as a block does. Its column is nearer the
edge, so `postThin` must exceed the widest cut at the column in the plate — the counterbore, or the
nut pocket across its corners — and the plate's edge chamfer each side. A block is stiffer across
the wall: choose it for an open frame, with no panels to brace its posts.

| Thin posts on every edge | One thin post |
| --- | --- |
| ![Thin intermediates on every edge, flush with the plate edge, between rounded corner posts](../media/thin-assembled.png) | ![A thin post: a block cut back to postThin deep, a pilot hole in each end](../media/post-thin.png) |

## Fasteners

`postFastening` is how each post is held between its plates:

| `postFastening` | In each column | The post | Good for |
| --- | --- | --- | --- |
| `'blind'`, the default | A bolt through each plate, threaded into the post | A pilot hole in each end | The least hardware |
| [`'insert'`](#threaded-inserts) | A bolt through each plate, into a threaded insert | The insert's hole in each end | A frame that comes apart often: the threads are metal |
| [`'through'`](#pass-through-fasteners) | One long bolt or rod, and a nut | Bored end to end | [Multiple levels](#multiple-levels); a post only ever in compression |
| [`'chicago'`](#chicago-bolts) | A Chicago bolt's barrel and a bolt, or two barrels and a rod | Bored end to end for the barrel | As `'through'`, with a head at both ends and no nut |
| [`'joiner'`](#joiner-fasteners) | Two bolts and a hex joiner inside the post | A hex cut end to end | Metal threads with no heat-setting |

![Six short columns in section, each a post between two plates: a blind bolt in each end; the same bolts in threaded inserts; one long bolt and a nut; a bolt into a Chicago bolt's barrel; two barrels joined by a length of rod; and two bolts meeting a hex joiner](../media/fastenings.png)

The column of each, cut in half, in the table's order, the Chicago bolt without its thread extension
and then with it. Bolts and rods are grey, and what they thread into red.

**Blind** bolting: a bolt through each plate threads into a pilot hole `boltEngagement` deep in each
post end, its head in a counterbore (`boltCounterbore`).

Every fastener dimension is looked up for `boltDiameter`, so changing the bolt resizes the pilot
hole, the counterbore, the nut pocket and the joiner cut together. These come from the ISO tables;
inserts and Chicago bolts, which no standard sizes, have tables of their own below:

| Dimension | Taken from | M5 | M6 |
| --- | --- | --- | --- |
| `postHoleDiameter` | tapping drill: nominal less the ISO 261 coarse pitch | 4.2 | 5.0 |
| `counterboreDiameter` | ISO 4762 socket cap head, plus `counterboreClearance` | 9.5 | 11.0 |
| `counterboreDepth` | ISO 4762 head height: the head seats flush | 5.0 | 6.0 |
| `washerDiameter` | ISO 7089 plain washer, with `boltWasher` | 10.0 | 12.0 |
| `washerThickness` | ISO 7089 plain washer, with `boltWasher` | 1.0 | 1.6 |
| `nutAcrossFlats` | ISO 4032 hex nut width | 8.0 | 10.0 |
| `nutPocketDepth` | ISO 4032 nut thickness: the nut seats flush | 4.7 | 5.2 |
| `joinerAcrossFlats` | ISO 4032 nut width: a coupling nut matches it | 8.0 | 10.0 |

The recess depths are deepened by the [bridging steps](#bridged-unsupported-holes) where a recess has
them, and the counterbore by its washer, so the head or nut still seats flush.

Give any of them to pin it and leave the rest looked up. Give them all to build a size the tables
don't carry.

`boltWasher` seats a plain washer under every bolt head, in each fastening. A printed plate creeps
under a tight head and the bolt loses its clamp; a washer spreads the same clamp over more of the
plate. The counterbore is widened to take the washer and deepened by it, so the head still seats
flush, with that much less plate under it: thicken the plate by `washerThickness` to keep what was
there. A nut in its pocket takes none, as the washer is wider than the pocket that stops the nut
turning.

![Two M5 columns in section, each through a top plate: on the left the bolt head seats straight on the plate, on the right on a washer in a wider, deeper counterbore](../media/washer-seat.png)

## Threaded inserts

`postFastening: 'insert'`: the blind bolts, each into a brass insert set in the post's end with a
soldering iron. The plates and the bolts are the blind ones, so only the posts are printed again to
change over.

Each end has one straight hole, `insertHoleDiameter` across and `boltEngagement` deep: the insert's
length, room below it for the plastic it displaces, and the rest for the bolt's end. The plate's
hole is narrower than the insert, so a tightened bolt draws the insert against the plate, not out of
the post. Set it flush with the post's end or a touch below, as one left proud holds the post off
the plate.

| Bolt | `insertHoleDiameter` | `insertLength` | Insert diameter | Wall |
| --- | --- | --- | --- | --- |
| M2 | 3.2 | 3.0 | 3.6 | 1.3 |
| M2.5 | 4.0 | 4.0 | 4.6 | 1.6 |
| M3 | 4.0 | 5.7 | 4.6 | 1.6 |
| M4 | 5.7 | 8.1 | 6.3 | 2.1 |
| M5 | 6.5 | 9.5 | 7.1 | 2.6 |
| M6 | 8.1 | 12.7 | 8.7 | 3.3 |
| M8 | 9.7 | 12.7 | 10.2 | 4.5 |
| M10 | 12.0 | 12.7 | 12.6 | 6.0 |

These are one maker's
([CNC Kitchen](https://www.cnckitchen.com/s/CNCKitchen_Heat-Set-Insert-Dimensions-and-Design-Guidelines.pdf));
for another's, give the hole and length it asks for. The wall is the least to leave round the hole,
so the post doesn't bulge or split as the insert goes in. It isn't checked: the default corner post
leaves it up to M5, and a larger insert wants a larger `postSize` or a smaller `cornerInnerChamfer`.

## Pass-through fasteners

`postFastening: 'through'`: each post is bored end to end, and one long bolt or threaded rod runs
the full height of its column, captured only at the two plates — its head in the bottom plate's
counterbore and a nut in a hex pocket in the top plate (`nutPocket`). The post becomes a pure
compression spacer.

The through hole clears the rod by `tieRodClearance` per side; the nut pocket is the nut across the
flats plus `boltClearance`. The top plate is then its own part.

| Exploded, bored end to end | The captured-nut top plate |
| --- | --- |
| ![Exploded frame with every post bored end to end for one rod per column](../media/through-exploded.png) | ![The top plate with a hex nut pocket at each corner column](../media/through-nut-plate.png) |

`throughBoltInverted` turns the column over: the bolt drops in from above, its head in the top
plate and the nut in the bottom plate's underside, so every column is done up from the top.

## Chicago bolts

`postFastening: 'chicago'`: a Chicago bolt (a sex bolt, barrel nut or binding post) is a headed
barrel threaded inside, and the screw that meets it. One per column clamps the whole stack, as a
pass-through bolt does, with a head at each end in place of a nut: the barrel comes down through the
top plate into the post, and an ordinary socket cap bolt comes up through the bottom one to meet it.
The post is bored end to end to pass the barrel, `barrelClearance` per side, so it goes in either
way up. `throughBoltInverted` swaps the ends.

**Without a thread extension** (the default) the bolt spans from its own plate to the barrel, so it
must be the right length to within the thread in the barrel: `bom()` gives the range, and the
standard screw in it. The screw a Chicago bolt is sold with is short, so buy the bolt to suit the
frame.

**With one**, `barrelExtension: true`, there is a barrel in both plates and a length of threaded rod
joins them. The rod is cut to length, so it suits a frame of any height, and the plates are cut
alike, usually one part to print. In a frame of one level the bore also passes the screw-on
extension posts sold for binding posts, no wider than the barrel; a middle plate passes only the
bolt or the rod.

Cut the rod, or choose the bolt, inside the range: shorter, it has less than its own diameter of
thread in a barrel, and longer, it bottoms out before the plates are clamped. The range takes the
barrel to be threaded right up to its head. Many aren't, so check yours, and stop short by what it
lacks. Both heads need a driver, to hold one while the other turns.

| Bolt | `barrelDiameter` | `barrelHeadDiameter` | `barrelHeadHeight` |
| --- | --- | --- | --- |
| M4 | 5.0 | 10.0 | 3.0 |
| M5 | 6.5 | 12.0 | 4.0 |
| M6 | 7.5 | 14.0 | 4.2 |
| M8 | 10.0 | 17.5 | 4.4 |

No standard sizes them, and these are one maker's (Accu's slotted pan heads), so measure yours and
give these and `barrelLength`, its length under the head. The head must be flat underneath: a
countersunk one has no seat here. Its counterbore is the head plus `counterboreClearance` across, and
as deep as the head is high, so it seats flush; `boltCounterbore: false` leaves both heads proud. The
plate's hole is the barrel plus `boltClearance`.

The head is wider than a cap bolt's, so it asks for more post:

- An M5 head is too wide for a [thin post](#intermediate-posts) of the default depth: raise
  `postThin`, or choose blocks. With panels as well, a thin post that deep needs a shallower
  `panelGrooveDepth`.
- An M6 head or larger needs a larger `postSize` or a smaller `cornerInnerChamfer`, and a plate
  thicker than the default.
- A smaller head saves both: give its `barrelHeadDiameter`.

## Joiner fasteners

`postFastening: 'joiner'`: two cap bolts per column, one through each plate's counterbore, meet a
long hex joiner (a coupling nut) inside the post. Each post is cut with a hexagonal void its full
height, `joinerAcrossFlats` plus `joinerClearance` per side, which admits the joiner and stops it
turning while either bolt is tightened. Both plates keep the counterbore, so one plate part serves
both.

## Multiple levels

`levels: N` stacks the box: N+1 plates and N tiers of posts, dividing `boxHeight` into N equal
bays, tied by one rod per column, so it needs the [pass-through](#pass-through-fasteners) or
[Chicago](#chicago-bolts) mode. Each middle plate is clamped
between the posts above and below it: a plain through hole at each column, and grooves on both
faces.

`bayHeights` builds **unequal** bays: each bay's clear height, bottom up, setting `levels` and
`boxHeight` to match. Each bay's posts and panels take its own height.

| Three levels, exploded | Two bays, a middle shelf | Unequal bays |
| --- | --- | --- |
| ![A three-level stack exploded: four plates and three tiers of posts](../media/multilevel-exploded.png) | ![Two bays with a middle shelf and panels on the left and back of each](../media/multilevel-shelf.png) | ![A tall main bay under a short shelf, panelled on the left and back](../media/unequal-bays.png) |

## Post rebates

A bolt alone lets a post turn on it. `postRebate` has the plates hold the post ends: `'both'` (the
default), `'bottom'` the base of every post, `'top'` its upper end, or `'none'`.
`postRebatePosts: 'corners'` rebates only the posts built to the corner profile. `postRebateStyle`
is how they are held.

**Pocket** (the default): the end sinks into a shallow pocket cut to its own outline in the plate
face, `postRebateDepth` deep. A rebated end grows the post by a spigot of the same depth, so `boxHeight`, the plates and the
clear height between them are unchanged. Every post style is cut its own pocket — the rounded
corner, a block, a thin post — grown by `postRebateClearance`. A post flush
with the plate edge has no wall outboard of it, so its pocket opens out of that edge. The pocket
leaves less plate under the bolt head: an M6 head or a washer needs a plate thicker than the
default, or ridges.

**Ridge**: a thin ridge stands on the plate along each side of the post, `postRebateRidgeHeight` high
and `postRebateClearance` off it. It is a wedge: upright toward the post, and sloped at 45° away from
it from a crest `postRebateRidgeWidth` thick, so its foot is widest where the post bears on it. The post is flat-ended and the plate
keeps its full thickness. No ridge stands on a post's inner face, so the box holds as much, nor on
its outer one, flush with the plate edge. Beside a wall panel the ridge starts at the panel's inner
face. The posts of a split pair left unjoined, and of a crossing, stand face to face, which stops
them turning there.

A plate prints with its ridges up, so a middle plate can carry them on one face only: a frame of
several levels takes `postRebate: 'bottom'` or `'top'`. The top plate prints turned over, in either
style, which puts a pass-through frame's upper recesses on the bed, so they are
[bridged](#bridged-unsupported-holes). A middle plate rebated in both faces prints with one set of
pockets on the bed, their roofs unsupported: `'bottom'` or `'top'` avoids it.

![The bottom plate with a rebate at each corner: a shallow pocket cut to the corner post's outline, open at the plate edge](../media/post-rebate.png)

![A bottom plate with its posts cut off short: a wedge-shaped ridge stands on the plate along each side face of every post, sloping away from it, and none on the faces toward the inside of the box](../media/post-ridge.png)

## Split plates

For plates larger than the print bed, `splitWidths` and `splitDepths` (1-based indices into the
intermediate posts) cut every plate into sub-plates along those posts' lines. Each split doubles
its post's column, one under each sub-plate, and the post spans both, bored on each, so it ties the
sub-plates together across the seam: a bolted butt joint, or a dovetail (below). Splitting both
axes makes a grid, with a 2×2 cluster of corner-profile posts at each interior crossing; the
cluster stays four posts. `frame.plate(role, index)` builds sub-plate `index`.

`splitPostsJoined: false` leaves each doubled post a touching pair, one under each sub-plate. A
butt seam is then tied by nothing.

![Exploded split frame: each plate in two sub-plates, the mid-span post joined across the seam](../media/split-exploded.png)

`splitJoint: 'dovetail'` interlocks the sub-plates. Between the post pairs, each seam becomes a
strip of dovetail tabs `dovetailDepth` across, the full plate thickness, alternating from one
sub-plate to the other. Every wall is vertical, so the plates print flat with no support, and the
halves press together from above. The flanks lean at `dovetailAngle`, so the tabs lock against being
pulled apart, once the halves have parted by `2 × dovetailClearance / sin(dovetailAngle)`. A close
fit keeps that within the slack of the seam posts' bolts, so the tabs share the pull with them.
Every corner is rounded tangent to its neighbours (`dovetailCornerRadius`), with no kink to
concentrate stress: the sockets are larger by the clearance and the heads smaller, for a gap of
twice `dovetailClearance` all along the seam. The tabs are widened from `dovetailNeckWidth` to fill
the seam, an even count of them, so the two halves of a centred split are still one part turned
round. The top plate's tabs run in the other order from the bottom's turned over, so its halves are
listed as their own part; where the plates are otherwise alike, a second bottom pair, joined and
turned over, serves as the top. Under the posts the seam stays a straight butt joint.

That close, the fit depends on the printer and the filament: [calibrate it](calibration.md) before
printing plates. `make calibrate` writes the ladders to do it with, short lengths of the frame's own
seam at a run of values.

A small ridge along each tab's end, at mid-thickness, snaps into a groove in the end wall of its
socket and keeps the halves from lifting apart. It leaves them the clearance to shift in, so it is
the bolts and the pins that hold them level. `dovetailSnap` is the interference: how far each ridge
must spring past the wall on its way in. The ridges push the halves apart, so they bear only once
the tabs have locked, and stand that much taller. Start at one end of the seam and work along it. A
seam that prints looser than it is drawn loses the snap quickly, as the halves can part further.
`dovetailSnap: 0` leaves the ends plain, and the halves drop together.

A pair of pins, `dovetailPinD` filament or rod, locks the halves vertically. They run along the seam
at mid-thickness, through every tab, pushed in from the plate edge, in teardrop holes that print
point up. One pin on the seam line would be a hinge's: the pair lies `dovetailPinOffset` either side
of it, so to fold, the seam has to push one pin up and the other down. Unset, they lie as far apart
as the seam posts' bolts and the tabs' rounded corners leave room for, with a wall left beside each
hole; where a pair doesn't fit, one pin runs on the line. `dovetailPinClearance` is the room round
each pin; above `dovetailClearance / sin(dovetailAngle)`, the flanks meet before the pins are
pinched. Where seams cross, the pins stop short of the crossing's posts, and a seam between two
crossings takes none. `dovetailChamfer` breaks the seam's edges on both faces, against the first
layers' spread on the bed and as a lead-in on top.

The pins resist folding only once their clearance is taken up, and they are thinner than the plate:
between its posts, a loaded seam still bends more than a plate in one piece.

![A dovetailed split plate going together: the high sub-plate held above the low one, its tabs over their sockets](../media/split-dovetail.png)

## Bridged unsupported holes

A recess that prints facing the bed — the head counterbore, a barrel's, or with an inverted
pass-through column the nut pocket — has a roof pierced only by the narrower bolt hole, over open air. `bridgeLayers`
steps the last print layers of the recess back to shapes a slicer can bridge: a slot the width of
the hole, then a square on it, then a doubling n-gon. Every step circumscribes the hole, so each
lands on the ring below it and none intrudes on the bolt.

Which recess needs it is a question of how the part prints. The bottom plate prints as modelled, so
its recess is bridged. The top plate prints turned over where it holds the post tops
([post rebates](#post-rebates)), so its own is too; without, a pass-through frame's prints as
modelled, its recess facing up, and has none, as does a Chicago frame's without its thread extension.
In any other the top plate is the bottom plate turned over, usually one part to print, so it is always
bridged. A plate you print face down asks for its own (see
[`examples/custom-deck/`](../examples/custom-deck/)). `bridgeLayerHeight` should be at least the
layer height you print at.

The head or nut seats on the first step, `bridgeLayers × bridgeLayerHeight` short of the roof. A
looked-up `counterboreDepth` or `nutPocketDepth` is deepened by that, so it still seats flush; one
you give is the depth to the roof, so allow for the steps. A barrel's counterbore is always deepened,
as `barrelHeadHeight` is the head's own. The approach follows
[BOSL2 issue #1467](https://github.com/BelfrySCAD/BOSL2/issues/1467).

![In section, seen from below: an M5 head counterbore and an M5 nut pocket, each cut in half through its column, the slot and then the square stepping their roofs onto the bolt hole as two fine ledges](../media/bridged-recesses.png)

## Wall panels

Choose the edges with `grooveFront` / `grooveBack` / `grooveLeft` / `grooveRight`, with
`panelSeatsInPosts` and `showPanels`. Each wall panel seats `panelGrooveDepth` into a full groove in
the side of every post it meets as well as into the plates, `panelCover` of material outboard of
it. An intermediate post divides a wall into separate panels; a split seam carries none. Each panel
is sized from its groove — `panelGrooveWidth` less twice `panelGrooveClearance` thick, the
clearance at every edge — so a panel and its groove can't disagree. `panelFlush` thickens each
panel so its outer face sits flush with the plate edge; the posts and plates are unchanged.

`panelLip` locks each panel into its posts. Every post groove is L-shaped: at its floor, a recess
`panelLipSize` square opens off it toward the inside of the box, and the rest of the groove's depth
is a shoulder in front of the recess. Each panel carries a lip down each end, standing off its inner
face, sized to the recess with the clearance all round, and spanning the bay between the plates.
The panel slides down into its posts' grooves, its lips into the recesses, and the shoulders then
stop it pulling out along its length. A locked panel prints on its outer face, its lips up; the
plates are unchanged.

| Partly clad, the front open | Fully enclosed | Exploded, showing the post grooves |
| --- | --- | --- |
| ![Intermediate posts on every edge, panels on the left, right and back](../media/edge-panels.png) | ![A panel on every edge, seated in the posts and plates](../media/flush-enclosed.png) | ![The enclosure exploded without its panels, the grooves cut in the posts](../media/flush-exploded.png) |

| Locked panels, close up |
| --- |
| ![A corner post seen from above with the ends of two panels: each groove in the post is L-shaped, and each panel's lip sits in the recess at the groove's floor, behind a shoulder](../media/locked-panels.png) |

## Validation

`rigframe()` checks the parameters before it builds anything and throws a `DesignError` naming the
first problem: a groove that would reach the bolt, a nut pocket that would meet a groove through the
plate, a counterbore deeper than the plate, posts that would collide, a split index
with no post, bridging steps deeper than their recess, and the rest in
[`src/validate.ts`](../src/validate.ts).

Those checks keep the cuts from meeting. `minWeb` asks for more: the thinnest web allowed, the
material left between two cuts, or a cut and a face. It covers the plate under a bolt head, a nut
and a panel groove, and between a column and the plate edge or a groove; a middle plate between the
cuts in its two faces; a post between its bore, its faces and its grooves; and the lip and shoulder
that hold a panel. The error names the thinnest web and the parameters that set it. A web is
measured clear of the plate's edge chamfer, which thins a panel's lip further at its edge, and the
dovetail seams aren't covered.
