# Custom deck

[← Examples](../README.md)

A frame whose top plate is not the stock one. It follows the pattern of the radio go box in
[Rigframe twin](https://github.com/macropin/rigframe-twin): a case that is wider at its rim than
at its floor, so the frame stands on the floor and the deck spans the rim, carrying a window and
four counterbored ear holes for each device face, and a vent grid behind each.

![The assembled deck box: the stock bottom plates and posts, and the oversized deck with its windows and vents](media/assembled.png)

| Model | What it is |
| --- | --- |
| [`assembled.brep.ts`](assembled.brep.ts) | The box: stock bottom plates and posts, the deck on top |
| [`deck-0.brep.ts`](deck-0.brep.ts) | The deck's first sub-plate, as it is built |
| [`deck-1.brep.ts`](deck-1.brep.ts) | The second: its dovetails are the first's turned round but its cutouts the first's mirrored, so it is a part of its own |

The build is in [`deck.ts`](deck.ts).

| `deck-0` | `deck-1` |
| --- | --- |
| ![The deck's first sub-plate on its own: rounded outer corners, dovetail tabs along the seam, a device window ringed by four counterbored ear holes, and a vent grid behind it](media/deck-0.png) | ![The deck's second sub-plate: its tabs fill the first's sockets, its window, ear holes and vents mirror the first's](media/deck-1.png) |

## The frame

Sized to the case floor, and the deck to its rim, so the posts' columns land inset from the deck's
edge. Both plates are wider than a print bed, so every plate splits across the width
(`splitWidths: [1]`). The halves meet in a dovetail seam (`splitJoint: 'dovetail'`), its tabs
snapping together from above and a pair of pins along the seam locking them, and the doubled mid-span post
is joined back into one part spanning the seam (`splitPostsJoined: true`). The columns are pass-through and
inverted (`throughBoltInverted: true`): every bolt drops in from the deck, its nut in the bottom
plate. Every post end is rebated into its plate.

## The deck

```ts
const spec = frame.plateSpec('top', index, { width: 384, depth: 267, cornerRadius: 30 });
const { joint } = spec;
const blank = plate({ ...spec, bridgeLayers: p.bridgeLayers, joint: joint && { ...joint, pins: [] } });
const pinned = joint ? cutTools(blank, pinChannels(joint)) : blank;
return cutTools(translate(pinned, [-ox, -oy, 0]), cutouts());
```

`plateSpec` with a footprint gives the stock top plate's specification on the deck's own size: the
frame's columns, the post rebates and the split seam move onto it where the frame stands, so the
deck stays one end of every fastening column and splits where the bottom plate does. Moving it by
minus the offset stands it over the frame.

The deck prints **face down**, so the bed finishes the operating surface. Its recesses on that face
— the column counterbores and the ear counterbores — are then the ones whose roofs span open air,
so both take the bridging steps (`bridgeLayers`), with one layer scheme for the whole part. The
ear counterbores are the library's own `platePocket`.

The seam's pins run along it at mid-thickness in teardrop holes, which `plate` points at z = t, up
as the stock plates print. Face down, that point would hang under each hole, so the deck takes its
joint without the pin channels and cuts its own: `teardropHole` mirrored through mid-thickness to
point at z = 0. The channels run the deck's full depth, so its pins are longer than the bottom plate's:
pushed in from the deck's front edge, they run to the back.

## Keeping clear of the frame

Every cutout is placed against the frame's own layout and checked before anything is built: each
window, ear hole and vent clear of every column's widest cut (`frame.dims.columnPlateHoleD`) and of
the dovetails along the split seam, and inside the deck. A cutout that would break into a column fails with a
`DesignError` naming it.
