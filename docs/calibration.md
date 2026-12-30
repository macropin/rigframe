# Calibration

[← README](../README.md)

A dovetail seam (`splitJoint: 'dovetail'`) is a press fit, far closer than Rigframe's other fits,
and how close a printer comes to the drawing depends on the printer, the filament and the slicer.
The defaults come from one printer's test prints. **Calibrate the dovetail on yours before printing
plates**, and expect your values to differ. Then print the
[calibration frame](#the-calibration-frame), a frame in miniature, to try every fit at once.

Three parameters set the fit, and each has a *ladder* to find it with:

| Print | Ladder | Marks | Sets | Too loose | Too tight |
| --- | --- | --- | --- | --- | --- |
| 1st | `ladder-clearance` | dots | `dovetailClearance`: the gap between the tabs | the seam rocks and parts under load | the halves won't press home |
| 2nd | `ladder-snap` | squares | `dovetailSnap`: how hard the ridges on the tabs' ends snap in | the halves lift apart | tabs crack, or the ridges shave off |
| 3rd | `ladder-pin` | bars | `dovetailPinClearance`: the room round each pin | the seam folds before the pins bear | the pins won't push through |

![The three ladders as they lie on the bed: pairs of short seam pieces, each pair marked with one more dot, square or bar than the last](../media/ladders.png)

A ladder is a run of pairs, its *rungs*: short lengths of the frame's own seam, alike but for that
one parameter. A rung's marks count from the loosest fit, on both halves. Print the ladders one at a
time, in order, as each is cut at the values the ones before it gave.

## Before you start

- Have the printer in tune first: flow, first layer and belts. Calibration measures what is left.
- Slice the ladders as you will slice the plates: the same filament, nozzle, layer height, walls and
  size compensation. Changing any of them afterwards changes the fit.
- Print them as they are exported, marks up: don't scale, turn or support them.
- Let the pieces cool before trying them.

## 1. Clearance

Write the ladders for your frame, from the same `CONFIG` or `SET` as you will export it with:

```bash
make calibrate CONFIG=frame.json
```

It writes each ladder to `out/calibration/` as STEP and STL, and prints the value each rung stands
for, the ones your frame already has marked *as set*. Without this repository:

```bash
npx rigframe calibrate --config frame.json
```

A rung your plate has no room for is left off, and the list says why.

Print `ladder-clearance` and press each pair together by hand. These have no ridges and no pins, so
the tabs are all you feel. Take **the most dots that still press fully home by hand**, the faces
flush.

## 2. Snap

Write the ladders again with the clearance you found:

```bash
make calibrate CONFIG=frame.json SET="dovetailClearance=0.05"
```

Print `ladder-snap`. Press each pair home until the ridges click, then push it back out and do it
again, two or three times. Take **the most squares that click home by hand and stay sound**: no
cracks, no whitened corners, no ridge shaved flat.

The ridges are cut taller for a looser clearance, so if you change the clearance later, print this
ladder again.

## 3. Pins

Write them once more, with both:

```bash
make calibrate CONFIG=frame.json SET="dovetailClearance=0.05 dovetailSnap=0.3"
```

Print `ladder-pin` and press each pair home. Straighten a length of the filament or rod you will
use, trim its end to a point, and push it through both holes. Take **the most bars it still pushes
right through by hand**.

## Use what you found

Put the three values in your `frame.json`, so every export has them:

```json
{
  "splitJoint": "dovetail",
  "dovetailClearance": 0.05,
  "dovetailSnap": 0.3,
  "dovetailPinClearance": 0.15
}
```

The values here are examples: use yours. The [configurator](configurator.md) has a field
for each.

A frame's seam has more tabs than a rung, and its pins run further, so it takes more force than the
ladder did. Between two rungs, take the looser. Start at one end of the seam and work along it.

## The calibration frame

The ladders cover the dovetail only. The calibration frame tries the fits together, on a whole frame
in miniature: posts bolted into their rebates, each plate split in a dovetail seam, and a panel in
one edge. Its config, [calibration.json](../models/calibration.json), sets its size and
turns on the split and the panel; everything else is the default.

![The calibration frame, exploded: two small plates, each in two dovetailed halves, lift off four corner posts and two joined posts, a panel standing between two of the corners](../media/calibration.png)

Write its parts with the values the ladders gave (these are examples), and any others your frame
sets:

```bash
make export CONFIG=models/calibration.json SET="dovetailClearance=0.05 dovetailSnap=0.3 dovetailPinClearance=0.15"
```

It writes them to `out/export/` and lists how many of each to print. `make bom`, given the same,
lists the screws and pins. Without this repository, save the config and give it to
`npx rigframe export --config`.

Bolt it together and try each fit:

| Fit | Sets | Too loose | Too tight |
| --- | --- | --- | --- |
| A post's end in its rebate | `postRebateClearance` | the post turns on its bolt | the post stands off the plate |
| The panel in its grooves | `panelGrooveClearance` | the panel rattles | it won't slide in, or holds the plates apart |
| A bolt through the plate | `boltClearance` | the plate shifts before the bolts are tight | the bolt has to be screwed through |
| A bolt's head in its counterbore | `counterboreClearance` | | the head won't sit flush |
| A bolt in the post | `postHoleDiameter` | the thread strips | the bolt binds, or the post splits |
| An insert in the post | `insertHoleDiameter` | the insert turns with the bolt | the plastic wells up round it, or the post bulges |

The first two take `baseTolerance` unless they are set, so if both are out the same way, change that.
`dovetailPinClearance` follows it too, unless you set it as the ladder gave it.

The last is for `postFastening: 'insert'`. To try another in place of the blind bolts, set
`postFastening`: see [parameters.md](parameters.md) for their clearances. A Chicago bolt takes a
larger `postThin` as well.

## When no rung is right

- **Even the loosest clearance won't press home.** The pieces print oversize. Look to the first
  layer, the flow and the slicer's horizontal size compensation, then print the ladder again.
  Failing that, raise `dovetailClearance` past the ladder.
- **The tightest clearance is still loose.** The pieces print undersize, and `dovetailClearance`
  can't go below zero. Correct it with the slicer's size compensation, then print the ladder again.
- **The strongest snap is still weak.** Raise `dovetailSnap` past the ladder. A check refuses a
  ridge the plate has no room for.
- **No pin goes through.** Clear the holes with a drill of the pins' size, or raise
  `dovetailPinClearance`.

## When to do it again

After changing the printer, nozzle, filament, slicer profile or pins, and after changing
`plateThickness`, `dovetailDepth`, `dovetailNeckWidth`, `dovetailAngle` or `dovetailCornerRadius`.
Halves printed at different values may not fit each other, so print both halves of a plate at the
same ones.
