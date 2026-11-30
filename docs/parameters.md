# Parameters

[← README](../README.md)

Every parameter `rigframe()` takes, with its default. Pass any subset; the rest take these values.
The source of truth is [`src/config.ts`](../src/config.ts), which carries the same descriptions.

Units are millimetres. Each name is the OpenSCAD model's parameter in camelCase, shown alongside.
Where OpenSCAD has a `*_override` that is 0 for "look it up", the parameter here is optional: leave
it unset to take the ISO figure for `boltDiameter` (*ISO*). A clearance left unset takes
`baseTolerance` (*base*).

`frame.params` holds every parameter with these defaults filled in, and `rigframe` throws a
`DesignError` naming the first one out of range: the checks are listed in
[`src/validate.ts`](../src/validate.ts).

## Overall size

| Parameter | Default | Meaning | OpenSCAD |
| --- | --- | --- | --- |
| `boxWidth` | 240 | External width (X). | `box_width` |
| `boxDepth` | 165 | External depth (Y). | `box_depth` |
| `boxHeight` | 170 | External height (Z), outer face to outer face. | `box_height` |

## Levels

| Parameter | Default | Meaning | OpenSCAD |
| --- | --- | --- | --- |
| `levels` | 1 | Stacked bays: N+1 plates and N tiers of posts, dividing `boxHeight` into N equal bays, tied by one rod per column. More than one needs `postFastening: 'through'`. | `levels` |
| `bayHeights` | `[]` | Unequal bays: each bay's clear height between its plates, bottom up. Sets `levels` and `boxHeight` to match; given as well, they must agree. Empty: `levels` equal bays. | — |

## Plates

| Parameter | Default | Meaning | OpenSCAD |
| --- | --- | --- | --- |
| `plateThickness` | 8 | Plate thickness. | `plate_thickness` |
| `plateCornerRadius` | 12 | Rounded corner radius, in plan. Also the rounded corner posts' outer radius. | `plate_corner_radius` |
| `plateEdgeChamfer` | 1.5 | Chamfer on the outermost edges (0 = none). | `plate_edge_chamfer` |
| `plateChamferTop` | `true` | Chamfer the upper outer edge (z = t) of every plate. | `plate_chamfer_top` |
| `plateChamferBottom` | `true` | Chamfer the lower outer edge (z = 0) of every plate. | `plate_chamfer_bottom` |

## Corner posts

| Parameter | Default | Meaning | OpenSCAD |
| --- | --- | --- | --- |
| `postSize` | 20 | Post cross-section: the side of its square footprint. | `post_size` |
| `cornerInnerChamfer` | 10 | Chamfer across the inner corner of a rounded corner post. | `corner_inner_chamfer` |
| `cornerPostStyle` | `'auto'` | `'rounded'`: the outer corner rounded to follow the plate. `'thin'`: an L of two `postThin` legs in the plane of the thin intermediates. `'auto'`: thin whenever thin intermediate posts exist. | `corner_post_style` |
| `cornerThinChamfer` | 1.5 | Thin corner style: chamfer on every corner of the L. | `corner_thin_chamfer` |
| `cornerPostOutset` | 0 | Move each corner fastening column diagonally outboard by this much on each axis; the bore and its plate hole move together. Rounded corners only. | `corner_post_outset` |

## Intermediate posts

| Parameter | Default | Meaning | OpenSCAD |
| --- | --- | --- | --- |
| `postsAlongWidth` | 0 | Posts evenly spaced along each width edge (front and back). | `posts_along_width` |
| `postsAlongDepth` | 0 | Posts evenly spaced along each depth edge (left and right). | `posts_along_depth` |
| `intermediatePostStyle` | `'block'` | `'block'`: a square block flush with the plate edge. `'thin'`: a narrowed blade. | `intermediate_post_style` |
| `postThin` | 8 | Thin style: the blade's thickness, facing out. Also the thin corner's leg thickness. | `post_thin` |
| `intermediatePostsFlush` | `false` | Thin style: seat the blade flush with the plate edge instead of centred on its footprint. | `intermediate_posts_flush` |
| `footHeight` | 22 | Thin style: height of the flared foot at each end. | `foot_height` |
| `footFlare` | 8 | Thin style: how far the foot flares per side, on the blade's narrow faces. | `foot_flare` |

## Fit

| Parameter | Default | Meaning | OpenSCAD |
| --- | --- | --- | --- |
| `baseTolerance` | 0.2 | Master fit clearance per side: every clearance left unset takes it. | `base_tolerance` |

## Post rebates

| Parameter | Default | Meaning | OpenSCAD |
| --- | --- | --- | --- |
| `postRebate` | `'none'` | Seat post ends in a pocket cut to their outline in the plate face: `'bottom'`, `'top'` or `'both'` ends. A rebated end grows a spigot of the same depth, so `boxHeight` is unchanged. | `post_rebate` |
| `postRebateDepth` | 1.5 | Rebate depth into the plate face. | `post_rebate_depth` |
| `postRebateClearance` | *base* | Fit clearance round the post outline, per side. | `post_rebate_clearance` |
| `postRebatePosts` | `'all'` | `'corners'`: only the posts built to the corner profile are rebated. | `post_rebate_posts` |

## Fasteners

| Parameter | Default | Meaning | OpenSCAD |
| --- | --- | --- | --- |
| `boltDiameter` | 5 | Bolt nominal diameter (5 = M5). | `bolt_diameter` |
| `boltClearance` | 0.3 | Clearance added to the plate holes, across the diameter. | `bolt_clearance` |
| `postHoleDiameter` | *ISO* | Pilot hole in blind post ends: the tapping drill, nominal less the coarse pitch. | `post_hole_diameter_override` |
| `boltEngagement` | 16 | How deep a blind bolt engages each post end. | `bolt_engagement` |
| `boltCounterbore` | `true` | Counterbore the plate outer face for the bolt head. | `bolt_counterbore` |
| `counterboreDiameter` | *ISO* | The ISO 4762 socket cap head, plus `counterboreClearance`. | `counterbore_diameter_override` |
| `counterboreClearance` | 1 | Clearance round the head, across the diameter, when the counterbore is looked up. | `counterbore_clearance` |
| `counterboreDepth` | *ISO* | The ISO 4762 head height, so the head seats flush. | `counterbore_depth_override` |

## Pass-through and joiner fasteners

| Parameter | Default | Meaning | OpenSCAD |
| --- | --- | --- | --- |
| `postFastening` | `'blind'` | `'blind'`: a bolt through each plate into a blind hole in each post end. `'through'`: one rod per column, head in one plate, nut in the other. `'joiner'`: two cap bolts per column meeting a hex joiner captured in a hex cut through the post. | `post_fastening` |
| `tieRodClearance` | *base* | Through mode: clearance on the post through hole, per side. | `tie_rod_clearance` |
| `nutPocket` | `true` | Through mode: recess a hex nut pocket in the captured-nut plate. | `nut_pocket` |
| `nutAcrossFlats` | *ISO* | Through mode: the ISO 4032 nut across the flats. The pocket is this plus `boltClearance`. | `nut_across_flats_override` |
| `nutPocketDepth` | *ISO* | Through mode: the ISO 4032 nut thickness, so the nut seats flush. | `nut_pocket_depth_override` |
| `throughBoltInverted` | `false` | Through mode: the bolt drops in from above — head in the top plate, nut in the bottom. | `through_bolt_inverted` |
| `joinerAcrossFlats` | *ISO* | Joiner mode: the joiner across the flats; a coupling nut matches the plain nut. | `joiner_across_flats_override` |
| `joinerClearance` | *base* | Joiner mode: clearance on the hex cut, per side. | `joiner_clearance` |

The ISO tables cover M1.6 to M24 ([`src/iso.ts`](../src/iso.ts)). Any other size builds when every
*ISO* dimension is given.

## 3D printing

| Parameter | Default | Meaning | OpenSCAD |
| --- | --- | --- | --- |
| `bridgeLayers` | 0 | Bridging steps in the roof of the recess on each plate's underside: a slot, a square, then a doubling n-gon. 0 = off. | `bridge_layers` |
| `bridgeLayerHeight` | 0.3 | Height of each step: at least the layer height you print at. | `bridge_layer_height` |

## Panels

| Parameter | Default | Meaning | OpenSCAD |
| --- | --- | --- | --- |
| `grooveFront`, `grooveBack`, `grooveLeft`, `grooveRight` | `false` | A wall panel on that edge. Needs `panelSeatsInPosts`. | `groove_front`, … |
| `showPanels` | `false` | Place the panels in the assembly. | `show_panels` |
| `panelSeatsInPosts` | `false` | Wall panels seat in full grooves in the posts as well as the plates. | `panel_seats_in_posts` |
| `panelGrooveWidth` | 3 | Groove width, across the edge: the panel slides into this. | `panel_groove_width` |
| `panelGrooveDepth` | 4 | Groove depth into the plate face and the post side faces. | `panel_groove_depth` |
| `panelGrooveClearance` | *base* | Fit clearance between panel and groove, per side. | `panel_groove_clearance` |
| `panelCover` | 2 | Post and plate material left outboard of a wall panel. | `panel_cover` |
| `panelFlush` | `false` | Thicken each panel so its outer face sits flush with the plate edge. | `panel_flush` |

## Plate splits

| Parameter | Default | Meaning | OpenSCAD |
| --- | --- | --- | --- |
| `splitWidths` | `[]` | Split every plate at these width-edge posts (1-based), cutting across X. Each split doubles its post into a touching pair, one under each sub-plate. | `split_widths` |
| `splitDepths` | `[]` | As `splitWidths`, at the depth-edge posts, cutting across Y. | `split_depths` |
| `splitPostsJoined` | `false` | Join each doubled pair into one post spanning both columns. | `split_posts_joined` |

## Display

| Parameter | Default | Meaning | OpenSCAD |
| --- | --- | --- | --- |
| `explodeGap` | 45 | Vertical gap between parts in the exploded view. | `explode_gap` |

The OpenSCAD model's `part` and `plate_index` switches have no parameter here: each part is a
method on the frame (`frame.plate('top', 1)`, `frame.post()`, …). See the
[library guide](library.md).
