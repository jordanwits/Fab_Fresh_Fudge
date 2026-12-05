/**
 * Everything the visual editor does inside the previewed page: hover
 * outlines, click-to-edit, the in-place text editor and the list-item
 * toolbar. Plain DOM code driven from the dashboard (the frame is same
 * origin); no editor code ships in the public page.
 *
 * Listeners sit on the frame's window in the capture phase, so they run
 * before the page's own handlers (React's included) and can swallow clicks on
 * editable things before a link or button reacts.
 *
 * `host` is what the dashboard gives it:
 *   getDoc(key)                 the draft's current value of a document
 *   open({ kind, ref, anchor, point })   open a popover or side panel
 *   locked(name)                a click on content this editor doesn't edit
 *   closeAll()                  a click on nothing editable
 *   commitInline(ref, text)     store in-place text; the new draft version, or null if unchanged
 *   inlineEnded()               typing on the page stopped: the preview may refresh
 *   itemAction(action, { key, listPath, index })
 *   itemMove({ key, listPath, from, to })   an item dragged onto another's place
 *   shortcut(event)             keys pressed inside the page; true if handled
 *   moved()                     the page scrolled or resized
 */
import { getAt } from '../paths.js'
import { RICH_TIP, chipLabel, chooseEditor, hintAt, listIsEditable } from '../schema.js'
import { HIDDEN_ATTR, STYLE_ID, frameCss } from './frameCss.js'
import { InlineEdit } from './inline.js'
import { Layer } from './layer.js'
import { INTERACTIVE, itemAround, locate, resolveRegion, sameCount } from './resolve.js'

const LOCK_LABELS = {
  flavors: 'Flavors are edited on the Flavors tab',
  pricing: 'Prices are changed on the Pricing tab',
}

const isTextInput = (el) =>
  !!el && (el.matches('input, textarea, select') || el.isContentEditable)

function swallow(e) {
  e.preventDefault()
  e.stopPropagation()
  e.stopImmediatePropagation()
}

export class FrameController {
  constructor(host) {
    this.host = host
    this.doc = null
    this.win = null
    this.layer = null
    this.mode = 'edit'
    /** A list change hasn't reached the page yet: its item positions can't be trusted. */
    this.stale = false
    this.inline = null
    /** Committed in-place edits waiting for the page to show the new text. */
    this.pending = []
    this.pointer = null
    this.raf = 0
    /** An item being dragged by its handle: { key, listPath, index, target }. */
    this.drag = null
  }

  /* ---------- lifecycle ---------- */

  attach(doc) {
    if (this.doc !== doc) {
      this.detach()
      const win = doc.defaultView
      if (!win) return
      this.doc = doc
      this.win = win
      this.layer = new Layer(doc)
      win.addEventListener('click', this.onClick, true)
      win.addEventListener('auxclick', this.onAuxClick, true)
      win.addEventListener('submit', this.onSubmit, true)
      win.addEventListener('keydown', this.onKey, true)
      win.addEventListener('pointermove', this.onPointer, true)
      win.addEventListener('scroll', this.onMoved, true)
      win.addEventListener('resize', this.onMoved)
      doc.addEventListener('mouseout', this.onOut)
    }
    this.ensure()
  }

  detach() {
    this.commitActive()
    this.endDrag(false)
    const { win, doc } = this
    if (win && doc) {
      try {
        win.removeEventListener('click', this.onClick, true)
        win.removeEventListener('auxclick', this.onAuxClick, true)
        win.removeEventListener('submit', this.onSubmit, true)
        win.removeEventListener('keydown', this.onKey, true)
        win.removeEventListener('pointermove', this.onPointer, true)
        win.removeEventListener('scroll', this.onMoved, true)
        win.removeEventListener('resize', this.onMoved)
        doc.removeEventListener('mouseout', this.onOut)
        if (this.raf) win.cancelAnimationFrame(this.raf)
      } catch {
        /* the old page is already gone */
      }
    }
    this.pending.forEach((p) => p.edit.finish())
    this.pending = []
    this.layer?.remove()
    this.layer = null
    this.doc = null
    this.win = null
    this.raf = 0
  }

  /** Our stylesheet and overlay, (re)added if missing. */
  ensure() {
    const doc = this.doc
    if (!doc?.head) return
    let style = doc.getElementById(STYLE_ID)
    if (!style) {
      style = doc.createElement('style')
      style.id = STYLE_ID
      doc.head.append(style)
    }
    const css = frameCss(this.mode)
    if (style.textContent !== css) style.textContent = css
    this.layer?.mount()
  }

  setMode(mode) {
    if (mode === this.mode) return
    this.commitActive()
    this.mode = mode
    this.layer?.hideAll()
    this.ensure()
  }

  setStale(stale) {
    this.stale = stale
    if (stale) this.layer?.hideBar()
  }

  locate(anchor) {
    return this.doc ? locate(this.doc, anchor) : null
  }

  isTyping() {
    return !!this.inline && !this.inline.edit.done
  }

  /** Finish any in-place edit now (before undo, save, or switching mode). */
  commitActive() {
    this.inline?.edit.commit()
  }

  /** The page now shows draft `version`: drop in-place copies it covers. */
  shown(version) {
    const keep = []
    for (const p of this.pending) {
      if (p.version <= version) p.edit.finish()
      else keep.push(p)
    }
    this.pending = keep
    // A re-render may have swapped elements under us; un-hide any orphan.
    const doc = this.doc
    if (doc) {
      const busy = new Set([
        ...keep.map((p) => p.edit.orig),
        ...(this.inline ? [this.inline.edit.orig] : []),
      ])
      doc.querySelectorAll(`[${HIDDEN_ATTR}]`).forEach((el) => {
        if (!busy.has(el)) el.removeAttribute(HIDDEN_ATTR)
      })
    }
    this.ensure()
    this.scheduleHover()
  }

  /* ---------- events ---------- */

  targetOf(e) {
    const t = e.target
    if (!t) return null
    return t.nodeType === 1 ? t : t.parentElement
  }

  onClick = (e) => {
    if (!this.doc || this.layer?.owns(e) || this.drag) return
    const t = this.targetOf(e)
    if (!t) return
    if (this.mode === 'browse') return this.browseClick(e, t)

    if (this.inline && !this.inline.edit.done && this.inline.edit.clone.contains(t)) return
    const r = resolveRegion(t, e.clientX, e.clientY, this.host.getDoc)
    if (r) {
      swallow(e)
      if (r.kind === 'clone') return
      if (r.kind === 'lock') {
        this.commitActive()
        this.host.locked(r.name)
        return
      }
      if (this.stale) return this.layer?.showOutline(r.el, 'Updating the page… try again in a moment', 'busy')
      this.activate(r, { x: e.clientX, y: e.clientY })
      return
    }
    // Links don't navigate while editing (switch to Browse for that).
    if (t.closest('a[href]')) swallow(e)
    this.host.closeAll()
  }

  onAuxClick = (e) => {
    if (this.mode === 'edit' && this.targetOf(e)?.closest('a[href]')) swallow(e)
  }

  onSubmit = (e) => {
    // No real form submissions (the quote form) from the editing view.
    if (this.mode === 'edit') swallow(e)
  }

  /**
   * Browse mode: the page behaves normally, except links that would leave it
   * open in a new tab, so nothing can navigate the frame or the dashboard.
   */
  browseClick(e, t) {
    const a = t.closest('a[href]')
    if (!a || e.defaultPrevented || e.button !== 0) return
    const href = a.getAttribute('href') ?? ''
    if (href.startsWith('#')) return
    swallow(e)
    let url
    try {
      url = new URL(href, this.doc.baseURI)
    } catch {
      return
    }
    if (url.protocol === 'http:' || url.protocol === 'https:') {
      window.open(url.href, '_blank', 'noopener')
    }
  }

  onKey = (e) => {
    if (this.inline && !this.inline.edit.done && this.inline.edit.clone.contains(this.targetOf(e))) return
    if (e.key !== 'Escape' && isTextInput(this.targetOf(e))) return
    if (this.host.shortcut(e)) e.preventDefault()
  }

  onPointer = (e) => {
    this.pointer = { x: e.clientX, y: e.clientY }
    this.scheduleHover()
  }

  onMoved = () => {
    this.scheduleHover()
    if (this.inline && !this.inline.edit.done && this.isRich(this.inline.ref)) {
      this.layer?.showTip(this.inline.edit.clone, RICH_TIP)
    }
    this.host.moved()
  }

  onOut = (e) => {
    if (e.relatedTarget) return
    this.clearHover()
  }

  isRich(ref) {
    return hintAt(ref.key, ref.path).type === 'rich'
  }

  /* ---------- hover ---------- */

  scheduleHover() {
    if (!this.win || this.raf) return
    this.raf = this.win.requestAnimationFrame(() => {
      this.raf = 0
      this.updateHover()
    })
  }

  updateHover() {
    const { doc, layer, pointer } = this
    if (!doc || !layer || this.drag) return
    if (this.mode !== 'edit' || !pointer || this.isTyping()) {
      layer.hideOutline()
      layer.hideBar()
      return
    }
    // On the item toolbar, or in the small gap between it and its item: keep it.
    const bar = layer.barViewRect()
    const near = 8
    if (
      bar &&
      pointer.x >= bar.left - near &&
      pointer.x <= bar.right + near &&
      pointer.y >= bar.top - near &&
      pointer.y <= bar.bottom + near
    ) {
      layer.hideOutline()
      return
    }
    const el = doc.elementFromPoint(pointer.x, pointer.y)
    if (!el) return layer.hideAll()
    if (el === layer.host) return layer.hideOutline()
    const r = resolveRegion(el, pointer.x, pointer.y, this.host.getDoc)
    if (!r || r.kind === 'clone') {
      layer.hideOutline()
      layer.hideBar()
      return
    }
    if (r.kind === 'lock') {
      layer.hideBar()
      layer.showOutline(r.el, LOCK_LABELS[r.name] || 'Not edited here', 'lock')
      return
    }
    if (this.stale) {
      layer.hideBar()
      layer.showOutline(r.el, 'Updating the page…', 'busy')
      return
    }
    const value = getAt(this.host.getDoc(r.ref.key), r.ref.path)
    const label = chipLabel(r.ref.key, r.ref.path, value)
    // In a changeable list the name goes in the item toolbar; elsewhere in a chip.
    const text = r.kind === 'field' ? label : `${label}: click to edit`
    const inBar = this.showItemBar(r, label)
    layer.showOutline(r.el, text, r.kind === 'field' ? 'field' : 'group', !inBar)
  }

  /** The toolbar for the nearest list item around `r` whose list can change. */
  showItemBar(r, label) {
    const layer = this.layer
    let item = r.kind === 'item' ? r : itemAround(r.el, this.host.getDoc)
    while (item && item.kind === 'item') {
      const key = item.ref.key
      const listPath = item.ref.path.slice(0, -1)
      const index = item.ref.path[item.ref.path.length - 1]
      const doc = this.host.getDoc(key)
      if (listIsEditable(key, listPath, doc)) {
        const list = getAt(doc, listPath)
        const len = list.length
        const hint = hintAt(key, listPath)
        layer.showBar(
          item.el,
          {
            first: index === 0,
            last: index >= len - 1,
            label,
            movable: !hint.sorted && !hint.drag && !hint.pinned?.(list[index]),
          },
          (a) => this.host.itemAction(a, { key, listPath, index })
        )
        // Lists rearranged by dragging get a handle in the item's corner.
        if (hint.drag && len > 1) layer.showGrip(item.el, (e) => this.startDrag(e, { key, listPath, index }))
        else layer.hideGrip()
        return true
      }
      item = item.el.parentElement ? itemAround(item.el.parentElement, this.host.getDoc) : null
    }
    layer.hideBar()
    return false
  }

  /* ---------- dragging an item to a new place ---------- */

  startDrag(e, item) {
    if (this.stale || !this.win) return
    this.commitActive()
    // Nothing is closed here: closing a side panel would re-flow the page
    // under the pointer in the middle of the drag.
    this.drag = { ...item, target: null }
    const grip = this.layer.grip
    try {
      grip.setPointerCapture(e.pointerId)
    } catch {
      /* no capture: the window listeners below still see the moves */
    }
    this.win.addEventListener('pointermove', this.onDragMove, true)
    this.win.addEventListener('pointerup', this.onDragUp, true)
    this.win.addEventListener('pointercancel', this.onDragCancel, true)
    this.layer.hideOutline()
    this.layer.bar.style.display = 'none'
    this.layer.dragGrip(e.clientX, e.clientY)
  }

  /** The item of the dragged item's own list under a point, or null. */
  dropTarget(x, y) {
    const { key, listPath } = this.drag
    const prefix = `${[key, ...listPath].join('.')}.`
    for (const el of this.doc.elementsFromPoint(x, y)) {
      const item = el.closest?.('[data-cms-item]')
      const raw = item?.getAttribute('data-cms-item') ?? ''
      if (raw.startsWith(prefix) && /^\d+$/.test(raw.slice(prefix.length))) {
        return { el: item, index: Number(raw.slice(prefix.length)) }
      }
    }
    return null
  }

  onDragMove = (e) => {
    if (!this.drag || !this.layer) return
    e.preventDefault()
    e.stopPropagation()
    // Near the top or bottom edge the page scrolls along.
    const edge = 70
    const h = this.doc.documentElement.clientHeight
    if (e.clientY < edge) this.win.scrollBy(0, -14)
    else if (e.clientY > h - edge) this.win.scrollBy(0, 14)

    this.layer.dragGrip(e.clientX, e.clientY)
    const target = this.dropTarget(e.clientX, e.clientY)
    if (target && target.index !== this.drag.index) {
      this.drag.target = target.index
      this.layer.showOutline(target.el, 'Drop here', 'field')
    } else {
      this.drag.target = null
      this.layer.hideOutline()
    }
  }

  onDragUp = (e) => {
    e.preventDefault()
    e.stopPropagation()
    this.endDrag(true)
  }

  onDragCancel = () => this.endDrag(false)

  endDrag(commit) {
    const drag = this.drag
    if (!drag) return
    this.drag = null
    try {
      this.win.removeEventListener('pointermove', this.onDragMove, true)
      this.win.removeEventListener('pointerup', this.onDragUp, true)
      this.win.removeEventListener('pointercancel', this.onDragCancel, true)
    } catch {
      /* the page is already gone */
    }
    this.layer?.endDrag()
    this.layer?.hideOutline()
    if (commit && drag.target !== null) {
      this.host.itemMove({ key: drag.key, listPath: drag.listPath, from: drag.index, to: drag.target })
    }
    this.scheduleHover()
  }

  /** The pointer left the frame (seen from the dashboard): drop the hover marks. */
  clearHover() {
    this.pointer = null
    this.layer?.hideOutline()
    this.layer?.hideBar()
  }

  /* ---------- editing ---------- */

  activate(r, point) {
    if (r.kind !== 'field') {
      this.host.open({ kind: r.kind, ref: r.ref, anchor: r.anchor, point })
      return
    }
    const value = getAt(this.host.getDoc(r.ref.key), r.ref.path)
    const how = chooseEditor({
      value,
      hint: hintAt(r.ref.key, r.ref.path),
      sameCount: sameCount(this.doc, 'data-cms', r.anchor.raw),
      insideInteractive: !!r.el.closest(INTERACTIVE),
    })
    if (how === 'inline') {
      this.host.closeAll()
      this.startInline(r, value)
    } else if (how === 'popover' || how === 'photo') {
      this.host.open({ kind: how, ref: r.ref, anchor: r.anchor, point })
    }
  }

  startInline(r, raw) {
    this.commitActive()
    const layer = this.layer
    layer?.hideAll()
    const ref = r.ref
    const edit = new InlineEdit(r.el, raw, {
      onCommit: (text) => {
        if (this.inline?.edit === edit) this.inline = null
        layer?.hideTip()
        const version = this.host.commitInline(ref, text)
        if (version === null) edit.finish()
        else this.pending.push({ edit, version })
        this.host.inlineEnded()
      },
      onCancel: () => {
        if (this.inline?.edit === edit) this.inline = null
        layer?.hideTip()
        this.host.inlineEnded()
      },
    })
    this.inline = { edit, ref }
    if (this.isRich(ref)) layer?.showTip(edit.clone, RICH_TIP)
  }
}
