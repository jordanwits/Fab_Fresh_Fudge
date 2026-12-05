/**
 * The editor's own drawing surface inside the previewed page: hover outline,
 * label chip, the floating list-item toolbar and the formatting tip. It lives
 * in a shadow root on an element appended to <body>, so the page's CSS can't
 * reach it and it never touches React-owned nodes.
 *
 * Everything here belongs to the frame's window, so `instanceof` checks
 * against this window's classes would fail; nothing below uses them.
 */
import { layerCss } from './frameCss.js'

const ACTIONS = ['up', 'down', 'add', 'remove']

const ICONS = {
  up: '<path d="M12 19V5M5 12l7-7 7 7"/>',
  down: '<path d="M12 5v14M19 12l-7 7-7-7"/>',
  add: '<path d="M12 5v14M5 12h14"/>',
  remove:
    '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>',
}

const LABELS = { up: 'Move earlier', down: 'Move later', add: 'Add another', remove: 'Remove' }

const overlaps = (a, b) =>
  a.left < b.left + b.width &&
  b.left < a.left + a.width &&
  a.top < b.top + b.height &&
  b.top < a.top + a.height

export class Layer {
  constructor(doc) {
    this.doc = doc
    this.onAction = null
    this.buttons = {}

    this.host = doc.createElement('cms-editor-layer')
    this.host.style.cssText =
      'position:absolute;left:0;top:0;width:0;height:0;margin:0;padding:0;border:0;z-index:2147483646;pointer-events:none;'
    const root = this.host.attachShadow({ mode: 'open' })
    const style = doc.createElement('style')
    style.textContent = layerCss
    root.append(style)
    const make = (cls) => {
      const el = doc.createElement('div')
      el.className = cls
      root.append(el)
      return el
    }
    this.outline = make('outline')
    this.chip = make('chip')
    this.tip = make('tip')
    // The drag handle for lists that are rearranged by dragging (reviews).
    this.grip = make('grip')
    this.grip.setAttribute('role', 'button')
    this.grip.setAttribute('aria-label', 'Drag to move')
    this.grip.title = 'Drag to move'
    this.grip.innerHTML =
      '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg>'
    this.onGrip = null
    this.grip.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return
      e.preventDefault()
      e.stopPropagation()
      this.onGrip?.(e)
    })
    this.grip.addEventListener('click', (e) => {
      e.preventDefault()
      e.stopPropagation()
    })
    this.bar = make('bar')
    this.bar.setAttribute('role', 'toolbar')
    this.bar.setAttribute('aria-label', 'Change this item')

    this.barLabel = doc.createElement('span')
    this.barLabel.className = 'bar-label'
    this.bar.append(this.barLabel)

    for (const a of ACTIONS) {
      const b = doc.createElement('button')
      b.type = 'button'
      b.title = LABELS[a]
      b.setAttribute('aria-label', LABELS[a])
      b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[a]}</svg>${
        a === 'add' ? '<span>Add another</span>' : ''
      }`
      if (a === 'remove') b.className = 'danger'
      // Keep focus (and any in-place edit) where it is until the click lands.
      b.addEventListener('pointerdown', (e) => e.preventDefault())
      b.addEventListener('click', (e) => {
        e.preventDefault()
        e.stopPropagation()
        if (!b.disabled) this.onAction?.(a)
      })
      this.buttons[a] = b
      this.bar.append(b)
    }
  }

  /** (Re)attach after the page replaced <body> content. */
  mount() {
    if (!this.host.isConnected && this.doc.body) this.doc.body.append(this.host)
  }

  remove() {
    this.host.remove()
  }

  /** True for events that happened on our own controls. */
  owns(e) {
    return e.composedPath().includes(this.host)
  }

  /** An element's box in the layer's coordinates (robust to a positioned <body>). */
  boxOf(el) {
    if (!el.isConnected) return null
    const r = el.getBoundingClientRect()
    if (r.width === 0 && r.height === 0) return null
    const origin = this.host.getBoundingClientRect()
    return { left: r.left - origin.left, top: r.top - origin.top, width: r.width, height: r.height }
  }

  /** The visible part of the page, in the layer's coordinates. */
  view() {
    const o = this.host.getBoundingClientRect()
    const de = this.doc.documentElement
    return { left: -o.left, top: -o.top, right: de.clientWidth - o.left, bottom: de.clientHeight - o.top }
  }

  /** Puts `el` above or below box `b` (`prefer` first), inside the visible page. */
  placeBeside(el, b, left, prefer, gap) {
    const v = this.view()
    const w = el.offsetWidth
    const h = el.offsetHeight
    const above = b.top - gap - h
    const below = b.top + b.height + gap
    const fitsAbove = above >= v.top + 2
    const fitsBelow = below + h <= v.bottom - 2
    let top
    if (prefer === 'above') top = fitsAbove || !fitsBelow ? above : below
    else top = fitsBelow || !fitsAbove ? below : above
    top = Math.max(v.top + 2, Math.min(top, v.bottom - h - 2))
    left = Math.max(v.left + 4, Math.min(left, v.right - w - 6))
    el.style.left = `${left}px`
    el.style.top = `${top}px`
  }

  rectOf(el) {
    if (el.style.display === 'none' || el.style.display === '') return null
    return { left: el.offsetLeft, top: el.offsetTop, width: el.offsetWidth, height: el.offsetHeight }
  }

  /** Would a label at `r` sit on another editable thing than `target`, or on the item toolbar? */
  collides(r, target) {
    const bar = this.rectOf(this.bar)
    if (bar && overlaps(r, bar)) return true
    const o = this.host.getBoundingClientRect()
    const y = o.top + r.top + r.height / 2
    for (const x of [o.left + r.left + 4, o.left + r.left + r.width - 4]) {
      const hit = this.doc.elementFromPoint(x, y)
      if (!hit || hit === this.host) continue
      const region = hit.closest('[data-cms], [data-cms-item], [data-cms-group]')
      if (region && !region.contains(target) && !target.contains(region)) return true
    }
    return false
  }

  /**
   * Outline `target`; with `chip`, name it in a label placed OUTSIDE the
   * outline (above, else below, else to a side), preferring free space over
   * neighbours. `tone`: 'field' | 'group' | 'busy' | 'lock'.
   */
  showOutline(target, label, tone, chip = true) {
    const b = this.boxOf(target)
    if (!b) return this.hideOutline()
    const pad = 4
    const o = { left: b.left - pad, top: b.top - pad, width: b.width + pad * 2, height: b.height + pad * 2 }
    Object.assign(this.outline.style, {
      display: 'block',
      left: `${o.left}px`,
      top: `${o.top}px`,
      width: `${o.width}px`,
      height: `${o.height}px`,
    })
    this.outline.className = `outline ${tone === 'field' ? '' : tone}`
    if (!chip) {
      this.chip.style.display = 'none'
      return
    }
    this.chip.textContent = label
    this.chip.className = `chip ${tone === 'busy' || tone === 'lock' ? tone : ''}`
    this.chip.style.display = 'block'
    this.placeChip(o, target)
  }

  placeChip(o, target) {
    const v = this.view()
    const w = this.chip.offsetWidth
    const h = this.chip.offsetHeight
    const gap = 3
    const hx = Math.max(v.left + 4, Math.min(o.left, v.right - w - 6))
    const candidates = [
      { left: hx, top: o.top - gap - h, width: w, height: h },
      { left: hx, top: o.top + o.height + gap, width: w, height: h },
      { left: o.left - gap - w, top: o.top, width: w, height: h },
      { left: o.left + o.width + gap, top: o.top, width: w, height: h },
    ]
    const inView = (c) =>
      c.left >= v.left + 2 &&
      c.top >= v.top + 2 &&
      c.left + c.width <= v.right - 2 &&
      c.top + c.height <= v.bottom - 2
    const fits = candidates.filter((c) => inView(c) && !overlaps(c, o))
    const pick = fits.find((c) => !this.collides(c, target)) ??
      fits[0] ?? {
        // The target fills the view: its top-left corner is all that's left.
        left: Math.max(v.left + 4, o.left + 4),
        top: Math.max(v.top + 4, o.top + 4),
      }
    this.chip.style.left = `${pick.left}px`
    this.chip.style.top = `${pick.top}px`
  }

  hideOutline() {
    this.outline.style.display = 'none'
    this.chip.style.display = 'none'
  }

  /** `opts`: { first, last, label, movable } (`movable`: show the move arrows). */
  showBar(item, opts, onAction) {
    const b = this.boxOf(item)
    if (!b) return this.hideBar()
    this.onAction = onAction
    this.barLabel.textContent = opts.label
    this.buttons.up.hidden = this.buttons.down.hidden = !opts.movable
    this.buttons.up.disabled = opts.first
    this.buttons.down.disabled = opts.last
    this.bar.style.display = 'inline-flex'
    // Outside the item, over its top-right corner (under it if there's no
    // room), so it never covers the item's own content.
    this.placeBeside(this.bar, b, b.left + b.width - this.bar.offsetWidth, 'above', 2)
  }

  /** The toolbar's box in the frame's viewport, or null when hidden. */
  barViewRect() {
    return this.barShown ? this.bar.getBoundingClientRect() : null
  }

  hideBar() {
    this.bar.style.display = 'none'
    this.onAction = null
    this.hideGrip()
  }

  /** The drag handle, just inside the item's top-left corner. */
  showGrip(item, onGrip) {
    const b = this.boxOf(item)
    if (!b) return this.hideGrip()
    this.onGrip = onGrip
    this.grip.style.display = 'flex'
    this.grip.style.left = `${b.left + 6}px`
    this.grip.style.top = `${b.top + 6}px`
  }

  hideGrip() {
    if (this.grip.classList.contains('dragging')) return
    this.grip.style.display = 'none'
    this.onGrip = null
  }

  /** While dragging, the handle rides under the pointer (viewport coordinates). */
  dragGrip(x, y) {
    const o = this.host.getBoundingClientRect()
    this.grip.classList.add('dragging')
    this.grip.style.left = `${x - o.left - 16}px`
    this.grip.style.top = `${y - o.top - 16}px`
  }

  endDrag() {
    this.grip.classList.remove('dragging')
    this.hideGrip()
  }

  get barShown() {
    return this.bar.style.display !== 'none' && this.bar.style.display !== ''
  }

  showTip(target, text) {
    const b = this.boxOf(target)
    if (!b) return this.hideTip()
    this.tip.textContent = text
    this.tip.style.display = 'block'
    this.placeBeside(this.tip, b, b.left, 'below', 10)
  }

  hideTip() {
    this.tip.style.display = 'none'
  }

  hideAll() {
    this.hideOutline()
    this.hideBar()
    this.hideTip()
  }
}
