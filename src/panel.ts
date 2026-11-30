/**
 * A wall panel: a flat sheet, centred on the origin.
 *
 * Its size comes from `panelBoxes` (or `wallBodyBoxes` for a flush body), which
 * derive it from the groove and a single fit clearance, so a panel and its groove
 * can never disagree.
 */
import { box, type ValidSolid } from 'brepjs';

/** A panel `size` = [x, y, z], centred on the origin. */
export function panel(size: readonly [number, number, number]): ValidSolid {
  return box(size[0], size[1], size[2], { centered: true });
}
