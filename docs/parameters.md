# Parameters

[← README](../README.md)

Every parameter `rigframe()` takes, with its default. Pass any subset; the rest take these values.
The source of truth is [`src/config.ts`](../src/config.ts), which carries the same descriptions.

Units are millimetres. A dimension marked *ISO* is optional: leave it unset to take the ISO figure
for `boltDiameter`. So is one marked *common*, which no standard sets: unset, it takes a common
insert's or Chicago bolt's. A clearance marked *base* takes `baseTolerance` when unset.

`frame.params` holds every parameter with these defaults filled in, and `rigframe` throws a
`DesignError` naming the first one out of range: the checks are listed in
[`src/validate.ts`](../src/validate.ts).

## Overall size

| Parameter | Default | Meaning |
| --- | --- | --- |
| `boxWidth` | 240 | External width (X). |
| `boxDepth` | 165 | External depth (Y). |
| `boxHeight` | 170 | External height (Z), outer face to outer face. |

## Levels

| Parameter | Default | Meaning |
| --- | --- | --- |
| `levels` | 1 | Stacked bays: N+1 plates and N tiers of posts, dividing `boxHeight` into N equal bays, tied by one rod per column. More than one needs `postFastening: 'through'` or `'chicago'`. |
| `bayHeights` | `[]` | Unequal bays: each bay's clear height between its plates, bottom up. Sets `levels` and `boxHeight` to match; given as well, they must agree. Empty: `levels` equal bays. |

## Plates

| Parameter | Default | Meaning |
| --- | --- | --- |
| `plateThickness` | 8 | Plate thickness. |
| `plateCornerRadius` | 12 | Rounded corner radius, in plan. Also the rounded corner posts' outer radius. |
| `plateEdgeChamfer` | 1.5 | Chamfer on the outermost edges (0 = none). |
| `plateChamferTop` | `true` | Chamfer the upper outer edge (z = t) of every plate. |
| `plateChamferBottom` | `true` | Chamfer the lower outer edge (z = 0) of every plate. |
| `plateChamferAtPosts` | `true` | Chamfer the edge where a post stands on the plate too. Off, the edge is left square under each post's foot, so the post seats on the full face out to its edge. |

## Corner posts

| Parameter | Default | Meaning |
| --- | --- | --- |
| `postSize` | 20 | Post cross-section: the side of its square footprint. |
| `cornerInnerChamfer` | 10 | Chamfer across the inner corner of a corner post. |
| `cornerPostOutset` | 0 | Move each corner fastening column diagonally outboard by this much on each axis; the bore and its plate hole move together. |

## Intermediate posts

| Parameter | Default | Meaning |
| --- | --- | --- |
| `postsAlongWidth` | 0 | Posts evenly spaced along each width edge (front and back). |
| `postsAlongDepth` | 0 | Posts evenly spaced along each depth edge (left and right). |
| `intermediatePostStyle` | `'thin'` | `'thin'`: a block only `postThin` deep, flush with the plate edge, its column moved out to its middle. `'block'`: a square block flush with the plate edge, stiffer across the wall. |
| `postThin` | *`postSize - cornerInnerChamfer / 2`* | Thin style: how far the post reaches into the box from the plate edge. Left unset, as far as a corner post's chamfer face at its middle: a thin post then reaches in as far as the corners and no further. |

## Fit

| Parameter | Default | Meaning |
| --- | --- | --- |
| `baseTolerance` | 0.2 | Master fit clearance per side: every clearance left unset takes it. [Try it](calibration.md#the-calibration-frame) in miniature. |

## Post rebates

| Parameter | Default | Meaning |
| --- | --- | --- |
| `postRebate` | `'both'` | Which post ends the plates hold, so the bolt isn't left to locate them alone: `'none'`, `'bottom'`, `'top'` or `'both'`. |
| `postRebateStyle` | `'pocket'` | `'pocket'`: a rebated end seats in a pocket cut to its outline in the plate face, and grows a spigot of the same depth, so `boxHeight` is unchanged. `'ridge'`: a thin ridge stands on the plate along each side of the post, not its inner face, and stops it turning, a wedge upright toward the post and sloped at 45° away from it; the post is flat-ended and the plate keeps its full thickness. |
| `postRebateDepth` | 1.5 | Pocket style: depth into the plate face. |
| `postRebateRidgeHeight` | 1.5 | Ridge style: height above the plate face. |
| `postRebateRidgeWidth` | 0.8 | Ridge style: thickness at the crest, out from the post. The foot is wider by the height. |
| `postRebateClearance` | *base* | Fit clearance between the post and its pocket or ridges, per side. |
| `postRebatePosts` | `'all'` | `'corners'`: only the posts built to the corner profile are rebated. |

## Fasteners

| Parameter | Default | Meaning |
| --- | --- | --- |
| `boltDiameter` | 5 | Bolt nominal diameter (5 = M5). |
| `boltClearance` | 0.3 | Clearance added to the plate holes, across the diameter. |
| `postHoleDiameter` | *ISO* | Pilot hole in blind post ends: the tapping drill, nominal less the coarse pitch. |
| `boltEngagement` | 16 | How deep each post end is bored: for a blind bolt, or for an insert and the bolt's end past it. |
| `boltCounterbore` | `true` | Counterbore the plate outer face for the bolt head, or a Chicago bolt's. |
| `counterboreDiameter` | *ISO* | The ISO 4762 socket cap head, or the washer under it, plus `counterboreClearance`. |
| `counterboreClearance` | 1 | Clearance round the head or its washer, across the diameter, when the counterbore is looked up; and round a barrel's head. |
| `counterboreDepth` | *ISO* | Depth to the roof: the ISO 4762 head height, plus the washer and the bridging steps where it has them, so the head seats flush. |
| `boltWasher` | `false` | Seat a plain washer under each bolt head, to spread its clamp over more of the plate. |
| `washerDiameter` | *ISO* | The ISO 7089 washer's outside diameter. |
| `washerThickness` | *ISO* | The ISO 7089 washer's thickness. |

## Post fastening

| Parameter | Default | Meaning |
| --- | --- | --- |
| `postFastening` | `'blind'` | `'blind'`: a bolt through each plate into a blind hole in each post end. `'insert'`: the same, into a threaded insert heat-set in each post end. `'through'`: one rod per column, head in one plate, nut in the other. `'chicago'`: one Chicago bolt per column, its barrel in one plate and its bolt in the other. `'joiner'`: two cap bolts per column meeting a hex joiner captured in a hex cut through the post. See [Fasteners](features.md#fasteners). |
| `insertHoleDiameter` | *common* | Insert mode: the hole in each post end that the insert is pressed into. |
| `insertLength` | *common* | Insert mode: the insert's length. `boltEngagement` must be at least 1 mm more, for the plastic it displaces. |
| `tieRodClearance` | *base* | Through mode: clearance on the post through hole, per side. |
| `nutPocket` | `true` | Through mode: recess a hex nut pocket in the captured-nut plate. |
| `nutAcrossFlats` | *ISO* | Through mode: the ISO 4032 nut across the flats. The pocket is this plus `boltClearance`. |
| `nutPocketDepth` | *ISO* | Through mode: depth to the roof: the ISO 4032 nut thickness, plus the bridging steps where it has them, so the nut seats flush. |
| `throughBoltInverted` | `false` | Through and Chicago modes: the bolt drops in from above — head in the top plate, nut or barrel in the bottom. No effect with `barrelExtension`. |
| `barrelExtension` | `false` | Chicago mode: a barrel in both plates, joined by a length of threaded rod, for a column no bolt is the length for. Off: one barrel, and a bolt that reaches it. |
| `barrelDiameter` | *common* | Chicago mode: the barrel's outside diameter. The plate's hole is this plus `boltClearance`. |
| `barrelLength` | 20 | Chicago mode: the barrel's length under its head. |
| `barrelHeadDiameter` | *common* | Chicago mode: the barrel's head, flat underneath. Its counterbore is this plus `counterboreClearance`. |
| `barrelHeadHeight` | *common* | Chicago mode: the head's height. Its counterbore is this deep, plus the bridging steps where it has them, so the head seats flush. |
| `barrelClearance` | *base* | Chicago mode: clearance between the barrel and the post's bore, per side. |
| `joinerAcrossFlats` | *ISO* | Joiner mode: the joiner across the flats; a coupling nut matches the plain nut. |
| `joinerClearance` | *base* | Joiner mode: clearance on the hex cut, per side. |

The ISO tables cover M1.6 to M24 ([`src/iso.ts`](../src/iso.ts)). Any other size builds when every
*ISO* dimension is given, the washer's only with `boltWasher`. The *common* ones cover M2 to M10 for
inserts and M4 to M8 for Chicago bolts ([`src/hardware.ts`](../src/hardware.ts)), and only their own
mode needs them.

## 3D printing

| Parameter | Default | Meaning |
| --- | --- | --- |
| `bridgeLayers` | 2 | Bridging steps in the roof of each recess that prints facing the bed: a slot, a square, then a doubling n-gon. 0 = off. See [Bridged unsupported holes](features.md#bridged-unsupported-holes). |
| `bridgeLayerHeight` | 0.3 | Height of each step: at least the layer height you print at. |
| `minWeb` | 0 | The thinnest web allowed: the material left between two cuts, or a cut and a face, in the plates and posts. A frame with a thinner one is refused. 0 = any. See [Validation](features.md#validation). |

## Panels

| Parameter | Default | Meaning |
| --- | --- | --- |
| `grooveFront`, `grooveBack`, `grooveLeft`, `grooveRight` | `false` | A wall panel on that edge. Needs `panelSeatsInPosts`. |
| `showPanels` | `false` | Place the panels in the assembly. |
| `panelSeatsInPosts` | `false` | Wall panels seat in full grooves in the posts as well as the plates. |
| `panelGrooveWidth` | 3 | Groove width, across the edge: the panel slides into this. |
| `panelGrooveDepth` | 4 | Groove depth into the plate face and the post side faces. |
| `panelGrooveClearance` | *base* | Fit clearance between panel and groove, per side. |
| `panelCover` | 2 | Post and plate material left outboard of a wall panel. |
| `panelFlush` | `false` | Thicken each panel so its outer face sits flush with the plate edge. |
| `panelLip` | `false` | Lock each panel into its posts: every post groove is L-shaped, a recess at its floor opening off it toward the inside of the box, and each panel carries a lip down each end, standing off its inner face, that drops into the recess. Slid down into place, a panel can't pull out of its grooves along its length. Not with `panelFlush`. |
| `panelLipSize` | *half `panelGrooveDepth`* | The lip recess, square: how far along the groove from its floor, and how far off it toward the inside. The rest of the groove's depth is the shoulder that catches the lip. |

## Plate splits

The dovetail is a press fit, so its three fits, `dovetailClearance`, `dovetailSnap` and
`dovetailPinClearance`, depend on the printer and the filament: [calibrate them](calibration.md)
before printing plates.

| Parameter | Default | Meaning |
| --- | --- | --- |
| `splitWidths` | `[]` | Split every plate at these width-edge posts (1-based), cutting across X. Each split doubles its post's column, one under each sub-plate (see `splitPostsJoined`). |
| `splitDepths` | `[]` | As `splitWidths`, at the depth-edge posts, cutting across Y. |
| `splitPostsJoined` | `true` | Join each doubled pair into one post spanning both columns, which ties the sub-plates together across a butt seam. `false`: a touching pair, one post under each sub-plate. |
| `splitJoint` | `'butt'` | How sub-plates meet. `'butt'`: square, edge to edge. `'dovetail'`: between the post pairs, a strip of rounded dovetail tabs through the full thickness, alternating sub-plate to sub-plate, that press together from above; a pair of pins along the seam locks them vertically. See [Split plates](features.md#split-plates). |
| `dovetailDepth` | `16` | How far the tabs interlock across the seam. |
| `dovetailNeckWidth` | `4` | A tab's width at its root, the narrowest. The tabs are widened to fill the seam's run between its posts. |
| `dovetailAngle` | `20` | The flank angle from the pull direction, in degrees, 45 at most. The steeper it is, the less the halves part before the tabs lock, and the wider the tabs. |
| `dovetailCornerRadius` | `2` | The radius every corner of the tabs is rounded to, before the clearance: a tab's head ends up smaller by `dovetailClearance`, its socket larger. |
| `dovetailClearance` | `0.0125` | Fit clearance per side, along the whole seam. A close fit, so the tabs lock within the slack of the seam posts' bolts. 0 is line to line. [Calibrate it](calibration.md). |
| `dovetailChamfer` | `0.5` | 45° chamfer on the seam's edges on both faces: on the bed face against the first layers' spread, on the top a lead-in. Both, so a joined pair serves either way up. 0 for none. |
| `dovetailPinD` | `1.75` | The pins' diameter: filament or rod, each in a teardrop hole along the seam at mid-thickness, pushed in from the plate edge. 0 for no pins. |
| `dovetailPinClearance` | *half of `baseTolerance`* | Clearance round each pin, per side. The closer it is, the sooner the pins stop the seam folding. [Calibrate it](calibration.md). |
| `dovetailPinOffset` | *beside the bolts* | How far the pair of pins lies either side of the seam line, to keep the seam from folding. Unset, as far as the seam posts' bolts and the tabs' rounded corners leave room for, or 0 where a pair doesn't fit. 0 for one pin, on the line. |
| `dovetailSnap` | `0.4` | A ridge along each tab's end snaps into a groove in its socket as the halves press together. This is how far the ridge must spring past the socket's wall, once the tabs have locked; the ridge is as much taller as `dovetailClearance` needs. The force to press the halves together rises with it. 0 for no ridges. [Calibrate it](calibration.md). |

## Display

| Parameter | Default | Meaning |
| --- | --- | --- |
| `explodeGap` | 45 | Vertical gap between parts in the exploded view. |
