import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import Button from '../ui/Button.jsx'
import Fields, { useDraft } from './Fields.jsx'
import { getAt } from './paths.js'
import { placePopover } from './place.js'
import { chipLabel, enclosingObject } from './schema.js'

/**
 * A small panel next to the clicked element with that field's form control,
 * for what can't be typed in place (text inside a link or button, stars, a
 * date, a photo). Typing here updates the page as you go. Phones get it as a
 * sheet along the bottom of the screen.
 */
export default function FieldPopover({ store, target, anchorRect, bounds, tick, onClose, onShowAll, pickPhoto }) {
  const state = useDraft(store)
  const root = useRef(null)
  const [pos, setPos] = useState(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose

  const doc = state.value[target.key]
  const value = getAt(doc, target.path)
  const title = chipLabel(target.key, target.path, value)
  const section = enclosingObject(doc, target.path)

  useLayoutEffect(() => {
    const r = anchorRect()
    if (!r) return // keep the last spot while the page re-renders
    const vw = window.innerWidth
    const vh = window.innerHeight
    if (vw < 640) {
      setPos({ left: 0, width: vw, bottom: 0, maxHeight: Math.round(vh * 0.6), sheet: true })
      return
    }
    setPos({ ...placePopover(r, bounds(), vh), sheet: false })
  }, [tick, target, anchorRect, bounds])

  // Focus the first control once, when it opens.
  useEffect(() => {
    root.current?.querySelector('input, textarea, select, .ve-pop__body button')?.focus({ preventScroll: true })
  }, [target])

  // A click anywhere else in the dashboard closes it (dialogs opened from it don't count).
  useEffect(() => {
    const onDown = (e) => {
      const t = e.target
      if (!t || root.current?.contains(t) || t.closest?.('dialog')) return
      closeRef.current()
    }
    document.addEventListener('mousedown', onDown, true)
    return () => document.removeEventListener('mousedown', onDown, true)
  }, [])

  // A field that no longer exists (undo removed it): nothing to show.
  useEffect(() => {
    if (value === undefined) closeRef.current()
  }, [value])

  if (value === undefined) return null

  return (
    <div
      ref={root}
      role="dialog"
      aria-label={title}
      className={`ve-pop${pos?.sheet ? ' ve-pop--sheet' : ''}`}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation()
          onClose()
        }
      }}
      style={
        pos
          ? { left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom, maxHeight: pos.maxHeight }
          : { visibility: 'hidden' }
      }
    >
      <div className="ve-pop__head">
        <p>{title}</p>
        <Button variant="quiet" size="sm" icon="close" aria-label="Close" onClick={onClose} />
      </div>
      <div className="ve-pop__body">
        <Fields store={store} docKey={target.key} path={target.path} pickPhoto={pickPhoto} bare />
      </div>
      <div className="ve-pop__foot">
        <p>Changes show on the page as you type.</p>
        <button type="button" className="ve-link" onClick={() => onShowAll(target.key, section)}>
          All fields here
        </button>
      </div>
    </div>
  )
}
