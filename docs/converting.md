# Converting from OpenSCAD

[← README](../README.md)

A project built on [Rigframe for OpenSCAD](https://github.com/macropin/openscad-rigframe) converts
to this library one for one: the same parameters in camelCase, the same parts as methods on the
frame, and the same coordinates, so a cutout's numbers carry over unchanged.
[Rigframe twin](https://github.com/macropin/rigframe-twin), a radio go box, is a whole project
converted this way.

<details>
<summary><b>Contents</b></summary>

- [The pattern](#the-pattern)
- [Parameters](#parameters)
- [Parts](#parts)
- [Modules and functions](#modules-and-functions)
- [What changes](#what-changes)

</details>

## The pattern

| OpenSCAD | brepjs |
| --- | --- |
| `include <rigframe.scad>` | `import { rigframe } from 'rigframe'` |
| A parameter reassigned after the include | Passed in: `rigframe({ boxWidth: 280 })` |
| `part = "none"`, then a switch of your own | One `.brep.ts` module per part, default-exporting it |
| `difference() { the_plate("top"); cutouts(); }` | `cutTools(frame.plate('top'), cutouts)` |
| `union()`, `intersection()` | `fuseSolids([a, b])`, `common(a, b)` |
| `validate()` | Run by `rigframe()`, which throws a `DesignError` naming the first problem |
| `openscad -o part.stl part.scad` | `npx brep export src/part.brep.ts --stl` |
| `make bom`, `make export` | `npx rigframe bom`, `npx rigframe export` |

The [library guide](library.md) has the part module pattern in full.

## Parameters

Each parameter keeps its value and type: `post_fastening = "through"` is
`postFastening: 'through'`, and `split_widths = [1]` is `splitWidths: [1]`. Three differences:

- An `*_override` that is 0 to look the figure up is an optional parameter without the suffix,
  left unset to look it up: `counterbore_depth_override = 5.1` is `counterboreDepth: 5.1`.
- `part` and `plate_index` are not parameters: see [Parts](#parts).
- Unequal bays, composed in OpenSCAD from renders at several `box_height`s, are one parameter,
  `bayHeights` ([parameters](parameters.md#levels)).

A derived value is on the frame: `post_height` is `frame.dims.postHeight`, `bolt_hole_diameter` is
`frame.dims.boltHoleD`, and a looked-up figure such as `counterbore_depth` is
`frame.params.counterboreDepth`.

| OpenSCAD | brepjs |
| --- | --- |
| `box_width` | `boxWidth` |
| `box_depth` | `boxDepth` |
| `box_height` | `boxHeight` |
| `levels` | `levels` |
| `plate_thickness` | `plateThickness` |
| `plate_corner_radius` | `plateCornerRadius` |
| `plate_edge_chamfer` | `plateEdgeChamfer` |
| `plate_chamfer_top` | `plateChamferTop` |
| `plate_chamfer_bottom` | `plateChamferBottom` |
| `post_size` | `postSize` |
| `corner_inner_chamfer` | `cornerInnerChamfer` |
| `corner_post_style` | — ([thin posts](#what-changes)) |
| `corner_thin_chamfer` | — ([thin posts](#what-changes)) |
| `corner_post_outset` | `cornerPostOutset` |
| `posts_along_width` | `postsAlongWidth` |
| `posts_along_depth` | `postsAlongDepth` |
| `intermediate_post_style` | `intermediatePostStyle` |
| `post_thin` | `postThin` |
| `intermediate_posts_flush` | — ([thin posts](#what-changes)) |
| `foot_height` | — ([thin posts](#what-changes)) |
| `foot_flare` | — ([thin posts](#what-changes)) |
| `base_tolerance` | `baseTolerance` |
| `post_rebate` | `postRebate` |
| `post_rebate_depth` | `postRebateDepth` |
| `post_rebate_clearance` | `postRebateClearance` |
| `post_rebate_posts` | `postRebatePosts` |
| `bolt_diameter` | `boltDiameter` |
| `bolt_clearance` | `boltClearance` |
| `post_hole_diameter_override` | `postHoleDiameter` |
| `bolt_engagement` | `boltEngagement` |
| `bolt_counterbore` | `boltCounterbore` |
| `counterbore_diameter_override` | `counterboreDiameter` |
| `counterbore_clearance` | `counterboreClearance` |
| `counterbore_depth_override` | `counterboreDepth` |
| `post_fastening` | `postFastening` |
| `tie_rod_clearance` | `tieRodClearance` |
| `nut_pocket` | `nutPocket` |
| `nut_across_flats_override` | `nutAcrossFlats` |
| `nut_pocket_depth_override` | `nutPocketDepth` |
| `through_bolt_inverted` | `throughBoltInverted` |
| `joiner_across_flats_override` | `joinerAcrossFlats` |
| `joiner_clearance` | `joinerClearance` |
| `bridge_layers` | `bridgeLayers` |
| `bridge_layer_height` | `bridgeLayerHeight` |
| `groove_front` | `grooveFront` |
| `groove_back` | `grooveBack` |
| `groove_left` | `grooveLeft` |
| `groove_right` | `grooveRight` |
| `show_panels` | `showPanels` |
| `panel_seats_in_posts` | `panelSeatsInPosts` |
| `panel_groove_width` | `panelGrooveWidth` |
| `panel_groove_depth` | `panelGrooveDepth` |
| `panel_groove_clearance` | `panelGrooveClearance` |
| `panel_cover` | `panelCover` |
| `panel_flush` | `panelFlush` |
| `split_widths` | `splitWidths` |
| `split_depths` | `splitDepths` |
| `split_posts_joined` | `splitPostsJoined` |
| `explode_gap` | `explodeGap` |

## Parts

Each value of the `part` switch is a method, `plate_index` the sub-plate argument:

| `part` | brepjs |
| --- | --- |
| `assembled` | `frame.assemblyShape()` |
| `exploded` | `frame.assemblyShape(frame.params.explodeGap)` |
| `plate` | `frame.plate('bottom', plateIndex)` |
| `nut_plate` | `frame.plate('top', plateIndex)` |
| `middle_plate` | `frame.plate('middle', plateIndex)` |
| `post` | `frame.post()` |
| `thin_post` | `frame.thinPost()` |
| `joined_post` | `frame.joinedPost()` |
| `panel` | `frame.placePanels()` |
| `bom` | `bom(frame)` |
| `rod_clearance`, `post_seating`, `rebate_engagement` | `frame.rodClearance()`, `frame.postSeating()`, `frame.rebateEngagement()`: the volume, where OpenSCAD drew the shape |

`frame.assembly(gap)` lists the same parts placed, each with its name and kind; `assemblyShape` is
that list as one compound, for the `brep` CLI.

## Modules and functions

| OpenSCAD | brepjs |
| --- | --- |
| `the_plate(role, idx)` | `frame.plate(role, index)`, or `plate(frame.plateSpec(role, index))` to change the specification first |
| `the_post(h)`, `the_thin_post()`, `the_joined_post(h)` | `frame.post(h)`, `frame.thinPost()`, `frame.joinedPost(h)` |
| `place_posts(z, h)` | `frame.placePosts(z, h)` |
| `place_plates(gap)`, `place_panels(gap)`, `frame_assembly(gap)` | `frame.placePlates(gap)`, `frame.placePanels(gap)`, `frame.assembly(gap)` |
| `plate_z(i)`, `tier_z(k)` | `frame.plateZ(i)`, `frame.tierZ(k)` |
| `all_fastener_centers()` | `frame.fastenerCenters` |
| `post_layout`, `post_centers`, `post_placements`, `plate_regions`, `split_x_coords`, `wall_panel_rects`, `panel_boxes`, `centers_in_rect`, `rects_in_rect`, … | The same names in camelCase. Where OpenSCAD passes the layout's parameters (`w, d, inset, size, …`), pass `frame.layout` |
| `chamfered_slab`, `plate`, `plate_pocket`, `bridged_recess`, `post_pocket`, `post`, `corner_post`, `panel` | The same builders in camelCase, `post` being `blockPost`; most take their arguments as one specification: see [lower-level builders](library.md#lower-level-builders). `thin_post` is a `blockPost` narrowed to `postThin`; `thin_corner_post` has no counterpart |

## What changes

- **Geometry is exact.** Arcs are arcs, not `$fn = 64` facets, so a converted part's volume differs
  from its OpenSCAD render by the faceting, a fraction of a percent, and fits are exact.
- **Validation** runs the same checks in the same order, and a few more; the messages name the
  camelCase parameters.
- **Thin posts are flush and footless, between rounded corners.** A thin post is a block
  `postThin` deep, flush with the plate edge, as OpenSCAD builds one with
  `intermediate_posts_flush = true` and `foot_height = 0`, and the corners are always rounded, so
  `corner_post_style`, `corner_thin_chamfer`, `intermediate_posts_flush`, `foot_height` and
  `foot_flare` have no counterpart. A thin post also seats a wall panel. Carry `post_thin` over
  as `postThin`: left unset, it follows the corner post (`postSize - cornerInnerChamfer / 2`).
- **Thin is the default intermediate style**, where OpenSCAD's is `block`: a project that left
  `intermediate_post_style` unset sets `intermediatePostStyle: 'block'` to keep its posts.
- **Export** writes every distinct printed part with the grooves cut into it where it stands, so a
  post grooved for a panel is listed apart from a plain one.
