/**
 * Editing one line of text right on the page, without touching React's DOM:
 * the original element is hidden (our attribute + injected CSS) and a shallow
 * copy of it (same tag and classes, so it looks the same) is put right after
 * it as the editable box. It holds the RAW stored text, so *stars*, [links]
 * and {tokens} show while editing.
 *
 * After a commit the copy stays, read-only, until the page has re-rendered
 * with the new text (the controller calls `finish`); then the copy goes and
 * the original, now showing the result, comes back.
 */
import { CLONE_ATTR, HIDDEN_ATTR, SHOWN_ATTR } from './frameCss.js'

/** Typed text as a single stored line: no line breaks, no non-breaking spaces from the editor. */
export const cleanLine = (s) => s.replace(/ /g, ' ').replace(/[\r\n]+/g, ' ')

export class InlineEdit {
  constructor(orig, raw, handlers) {
    this.orig = orig
    this.handlers = handlers
    /** Latest text, kept even if the page throws the copy away mid-edit. */
    this.text = raw
    this.done = false

    const doc = orig.ownerDocument
    const clone = doc.createElement(orig.tagName.toLowerCase())
    const cls = orig.getAttribute('class')
    if (cls) clone.setAttribute('class', cls)
    const style = orig.getAttribute('style')
    if (style) clone.setAttribute('style', style)
    clone.setAttribute(CLONE_ATTR, 'editing')
    clone.setAttribute('role', 'textbox')
    clone.setAttribute('aria-label', 'Edit text. Enter to save, Escape to cancel.')
    clone.spellcheck = true
    // "plaintext-only" keeps pasted formatting out; older browsers get "true"
    // plus the guards below.
    try {
      clone.contentEditable = 'plaintext-only'
    } catch {
      /* unsupported value */
    }
    this.plainOnly = clone.contentEditable === 'plaintext-only'
    if (!this.plainOnly) clone.contentEditable = 'true'
    clone.textContent = raw
    this.clone = clone

    clone.addEventListener('keydown', this.onKey)
    clone.addEventListener('input', this.onInput)
    clone.addEventListener('blur', this.onBlur)
    clone.addEventListener('paste', this.onPaste)
    clone.addEventListener('drop', this.onDrop)

    orig.setAttribute(SHOWN_ATTR, '')
    orig.setAttribute(HIDDEN_ATTR, '')
    orig.insertAdjacentElement('afterend', clone)
    clone.focus({ preventScroll: true })
    // Caret at the end of the text.
    const sel = doc.getSelection()
    if (sel) {
      const range = doc.createRange()
      range.selectNodeContents(clone)
      range.collapse(false)
      sel.removeAllRanges()
      sel.addRange(range)
    }
  }

  read() {
    if (this.clone.isConnected) this.text = cleanLine(this.clone.textContent ?? '')
    return this.text
  }

  onInput = () => {
    this.read()
  }

  onKey = (e) => {
    // Keep page shortcuts (and our own frame-wide keys) out of the box.
    e.stopPropagation()
    if (e.key === 'Enter') {
      e.preventDefault()
      this.commit()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      this.cancel()
    } else if (
      !this.plainOnly &&
      (e.ctrlKey || e.metaKey) &&
      ['b', 'i', 'u'].includes(e.key.toLowerCase())
    ) {
      e.preventDefault() // no bold/italic markup in a plain-text field
    }
  }

  /**
   * Focus left the box: commit, unless the whole browser window lost focus
   * (switching apps to copy something); focus comes back to the box then.
   */
  onBlur = () => {
    setTimeout(() => {
      if (this.done) return
      if (!document.hasFocus()) return
      const doc = this.clone.ownerDocument
      if (doc.hasFocus() && doc.activeElement === this.clone) return
      this.commit()
    }, 0)
  }

  onPaste = (e) => {
    if (this.plainOnly) return
    e.preventDefault()
    const text = cleanLine(e.clipboardData?.getData('text/plain') ?? '')
    const doc = this.clone.ownerDocument
    const sel = doc.getSelection()
    if (!sel || !sel.rangeCount) return
    const range = sel.getRangeAt(0)
    range.deleteContents()
    const node = doc.createTextNode(text)
    range.insertNode(node)
    range.setStartAfter(node)
    range.collapse(true)
    sel.removeAllRanges()
    sel.addRange(range)
    this.read()
  }

  onDrop = (e) => {
    if (!this.plainOnly) e.preventDefault()
  }

  detach() {
    const c = this.clone
    c.removeEventListener('keydown', this.onKey)
    c.removeEventListener('input', this.onInput)
    c.removeEventListener('blur', this.onBlur)
    c.removeEventListener('paste', this.onPaste)
    c.removeEventListener('drop', this.onDrop)
  }

  /** Stop typing and hand the text over; the copy stays until `finish`. */
  commit() {
    if (this.done) return
    const text = this.read()
    this.done = true
    this.detach()
    this.clone.contentEditable = 'false'
    this.clone.setAttribute(CLONE_ATTR, 'pending')
    this.clone.removeAttribute('role')
    if (this.clone.ownerDocument.activeElement === this.clone) this.clone.blur()
    this.handlers.onCommit(text)
  }

  cancel() {
    if (this.done) return
    this.done = true
    this.detach()
    this.finish()
    this.handlers.onCancel()
  }

  /** Remove the copy and show the original again. */
  finish() {
    this.clone.remove()
    this.orig.removeAttribute(HIDDEN_ATTR)
  }
}
