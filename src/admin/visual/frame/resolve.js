/**
 * What did the pointer land on? Maps a target element in the previewed page
 * to the nearest editable region: a field (`data-cms`), a list item
 * (`data-cms-item`), a form-only block (`data-cms-group`), or content the
 * editor must not touch (`data-cms-lock`: the flavors and the prices).
 */
import { getAt } from '../paths.js'
import { hintAt, parseCmsPath } from '../schema.js'
import { CLONE_ATTR } from './frameCss.js'

/** Controls whose own click we must not steal for a photo lying underneath. */
const CONTROL =
  'a[href], button, summary, label, input, select, textarea, [role=button], [role=tab], [role=link]'
/** In-place editing inside these would fight their click, focus and layout. */
export const INTERACTIVE = 'a, button, summary, label'

const sel = (attr, raw) => `[${attr}="${CSS.escape(raw)}"]`

/** Finds an anchor's element in the current page, or null if it's gone. */
export const locate = (doc, a) => doc.querySelectorAll(sel(a.attr, a.raw))[a.index] ?? null

export const sameCount = (doc, attr, raw) => doc.querySelectorAll(sel(attr, raw)).length

function regionOf(el, attr, getDoc) {
  const raw = el.getAttribute(attr) ?? ''
  const ref = parseCmsPath(raw)
  if (!ref) return null
  const doc = getDoc(ref.key)
  if (attr !== 'data-cms-group' && getAt(doc, ref.path) === undefined) return null
  if (attr === 'data-cms' && hintAt(ref.key, ref.path).type === 'hidden') return null
  if (attr === 'data-cms-item' && typeof ref.path[ref.path.length - 1] !== 'number') return null
  const all = Array.from(el.ownerDocument.querySelectorAll(sel(attr, raw)))
  const kind = attr === 'data-cms' ? 'field' : attr === 'data-cms-item' ? 'item' : 'group'
  return { kind, el, ref, anchor: { attr, raw, index: Math.max(0, all.indexOf(el)) } }
}

/**
 * Walks up from `start` to the first element that is a valid region of one of
 * `attrs` (checked in that order on each element: a text-list item carries
 * both data-cms and data-cms-item).
 */
function closestRegion(start, attrs, getDoc) {
  const selector = attrs.map((a) => `[${a}]`).join(', ')
  let el = start?.closest(selector) ?? null
  while (el) {
    for (const attr of attrs) {
      if (!el.hasAttribute(attr)) continue
      const r = regionOf(el, attr, getDoc)
      if (r) return r
    }
    el = el.parentElement?.closest(selector) ?? null
  }
  return null
}

/**
 * The region under the pointer. A field the target sits in wins; then a photo
 * lying under the pointer (scrims and captions often sit on top of the <img>),
 * unless the target is a control of its own; then the nearest list item or
 * form-only block. Locked content only counts when nothing editable sits
 * inside it, nearer the pointer.
 */
export function resolveRegion(target, x, y, getDoc) {
  const clone = target.closest(`[${CLONE_ATTR}]`)
  if (clone) return { kind: 'clone', el: clone }

  const lock = target.closest('[data-cms-lock]')
  const inLock = (r) => !lock || !r || lock.contains(r.el)

  const field = closestRegion(target, ['data-cms'], getDoc)
  const outer = closestRegion(target, ['data-cms-item', 'data-cms-group'], getDoc)
  const nearField = inLock(field) ? field : null
  const nearOuter = inLock(outer) ? outer : null
  if (nearField && (!nearOuter || nearOuter.el.contains(nearField.el))) return nearField
  if (nearOuter) return nearOuter
  if (lock) return { kind: 'lock', el: lock, name: lock.getAttribute('data-cms-lock') }

  const control = target.closest(CONTROL)
  const photo = target.ownerDocument
    .elementsFromPoint(x, y)
    .find((e) => e.tagName === 'IMG' && e.hasAttribute('data-cms') && (!control || control.contains(e)))
  return photo ? regionOf(photo, 'data-cms', getDoc) : null
}

/** List-item region of `el` or its nearest ancestor (for the hover toolbar). */
export const itemAround = (el, getDoc) => closestRegion(el, ['data-cms-item'], getDoc)
