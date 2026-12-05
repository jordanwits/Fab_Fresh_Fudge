/**
 * Where a popover goes, in window coordinates: next to `anchor` and always
 * inside `bounds` (the visible part of the page frame, so never over the
 * editor's toolbar or off screen). Below if it fits, else above, else
 * whichever side has more room, else over the element itself (it's huge).
 */

const GAP = 8
/** Room that counts as "fits" on one side; a side with less than SMALL_H isn't used. */
const MIN_H = 260
const SMALL_H = 180
const MAX_H = 600

export function placePopover(anchor, bounds, viewportHeight) {
  const width = Math.max(0, Math.min(420, bounds.width - GAP * 2))
  const left = Math.max(bounds.left + GAP, Math.min(anchor.left, bounds.right - width - GAP))
  const below = bounds.bottom - anchor.bottom - GAP * 2
  const above = anchor.top - bounds.top - GAP * 2
  const cap = (h) => Math.min(MAX_H, h)
  if (below >= MIN_H || (below >= above && below >= SMALL_H)) {
    return { left, width, top: anchor.bottom + GAP, maxHeight: cap(below) }
  }
  if (above >= SMALL_H) {
    return { left, width, bottom: viewportHeight - anchor.top + GAP, maxHeight: cap(above) }
  }
  return { left, width, top: bounds.top + GAP, maxHeight: cap(bounds.height - GAP * 2) }
}
