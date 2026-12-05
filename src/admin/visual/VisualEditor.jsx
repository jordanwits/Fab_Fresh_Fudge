import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { backend } from '../backend/adapter.js'
import { useData } from '../state/DataContext.jsx'
import { usePublish } from '../state/PublishContext.jsx'
import { hrefFor } from '../lib/router.js'
import Button from '../ui/Button.jsx'
import ConfirmDialog from '../ui/ConfirmDialog.jsx'
import Icon from '../ui/Icon.jsx'
import { ErrorState, LoadingRegion, RowSkeleton } from '../ui/States.jsx'
import {
  canRedo,
  canUndo,
  dirtyKeys,
  discardAll,
  insertAt,
  moveAt,
  redo,
  removeAt,
  replaceAll,
  setField,
  undo,
} from './draft.js'
import {
  findProblem,
  getDraftStore,
  labelList,
  originalSite,
  previewContent,
  revisionDocs,
  saveDraft,
} from './editorData.js'
import { getAt, isPlainObject, newId } from './paths.js'
import {
  PANELS,
  blockLabel,
  cmsPathString,
  docLabel,
  fieldLabel,
  hintAt,
  newItem,
} from './schema.js'
import { FrameController } from './frame/controller.js'
import Fields, { useDraft } from './Fields.jsx'
import FieldPopover from './FieldPopover.jsx'
import SidePanel from './SidePanel.jsx'
import PhotoPicker from './PhotoPicker.jsx'
import HistoryDrawer from './HistoryDrawer.jsx'

/**
 * The visual editor: the real website in a frame, where words, photos, shows
 * and gift packages are changed by clicking them. Built the way the
 * Kids & Me dashboard's page editor is, adapted to this site:
 *
 *   - the page is /?editor in a same-origin frame; it reads its content
 *     through src/data/live.js, and this screen hands it the unsaved draft
 *     (window.__fffSetContent), so nothing is written anywhere until Save
 *   - the page's markup says what each element is (src/lib/cms.js); the
 *     in-page code in frame/ turns hovers and clicks into edits
 *   - flavors and prices are deliberately NOT editable here: the page marks
 *     them locked and a click points at the Flavors or Pricing tab
 *   - Save & publish stores every changed document, keeps a copy in the
 *     history, then rebuilds the website (PublishContext)
 */

const FRAME_SRC = '/?editor=1'
const WIDTHS = { desktop: null, tablet: 820, phone: 390 }

export default function VisualEditor() {
  const [load, setLoad] = useState({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    setLoad({ status: 'loading' })
    getDraftStore()
      .then((store) => !cancelled && setLoad({ status: 'ready', store }))
      .catch(
        (err) =>
          !cancelled &&
          setLoad({ status: 'error', message: err?.message || "Couldn't load the website's content." })
      )
    return () => {
      cancelled = true
    }
  }, [attempt])

  if (load.status === 'loading') {
    return (
      <div className="ve-loading">
        <LoadingRegion label="Loading the website editor">
          <RowSkeleton rows={4} />
        </LoadingRegion>
      </div>
    )
  }
  if (load.status === 'error') {
    return (
      <div className="ve-loading">
        <ErrorState message={load.message} onRetry={() => setAttempt((n) => n + 1)} />
      </div>
    )
  }
  return <Workspace store={load.store} />
}

function Workspace({ store }) {
  const state = useDraft(store)
  const dirty = dirtyKeys(state)
  const { flavors, pricing } = useData()
  const publisher = usePublish()

  const [mode, setMode] = useState('edit')
  const [width, setWidth] = useState('desktop')
  const [popover, setPopover] = useState(null)
  const [panel, setPanel] = useState(null)
  const [picker, setPicker] = useState(null)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [confirm, setConfirm] = useState(null)
  const [message, setMessage] = useState(null)
  const [saving, setSaving] = useState(false)
  const [shownVersion, setShownVersion] = useState(-1)
  const [tick, setTick] = useState(0)
  const [frameReady, setFrameReady] = useState(false)

  const iframeRef = useRef(null)
  // Flavors and prices come from their own tabs, as saved there.
  const shopRef = useRef({ flavors, pricing })
  shopRef.current = { flavors, pricing }
  /** After "Add another": open the new item's fields once the page shows it. */
  const openWhenShown = useRef(null)

  /* ---------- the page frame ---------- */

  // The controller calls whatever these are on the latest render.
  const handlers = useRef({})
  const controller = useMemo(
    () =>
      new FrameController({
        getDoc: (key) => store.getState().value[key],
        open: (req) => handlers.current.open(req),
        locked: (name) => handlers.current.locked(name),
        closeAll: () => handlers.current.closeAll(),
        commitInline: (ref, text) => handlers.current.commitInline(ref, text),
        inlineEnded: () => handlers.current.push(),
        itemAction: (action, item) => handlers.current.itemAction(action, item),
        itemMove: (move) => handlers.current.itemMove(move),
        shortcut: (e) => handlers.current.shortcut(e),
        moved: () => handlers.current.moved(),
      }),
    [store]
  )
  useEffect(() => {
    // A controller made after the page already loaded (a remount) picks the
    // page up now; otherwise the frame's load event attaches it.
    const frame = iframeRef.current
    const doc = frame?.contentDocument
    if (doc?.body && frame.contentWindow?.__fffSetContent) {
      controller.attach(doc)
      setFrameReady(true)
    }
    return () => controller.detach()
  }, [controller])

  /** Hand the page the current draft, then tell the in-page code what it now shows. */
  const push = useCallback(() => {
    const win = iframeRef.current?.contentWindow
    if (!win?.__fffSetContent) return
    // Never re-render under someone's caret; their commit pushes again.
    if (controller.isTyping()) return
    const s = store.getState()
    win.__fffSetContent(previewContent(s.value, shopRef.current.flavors, shopRef.current.pricing))
    // The page re-renders synchronously; one beat later its DOM is settled.
    // A timer rather than requestAnimationFrame, which a hidden tab never runs.
    setTimeout(() => {
      controller.shown(s.version)
      setShownVersion(s.version)
      setTick((t) => t + 1)
      const want = openWhenShown.current
      if (want && s.version >= want.version) {
        openWhenShown.current = null
        setPopover(null)
        setPanel(want.panel)
      }
    }, 30)
  }, [controller, store])

  // Every change to the draft (or to the flavors, saved on the Flavors tab)
  // reaches the page after a short pause in typing.
  useEffect(() => {
    let timer = null
    const later = () => {
      clearTimeout(timer)
      timer = setTimeout(push, 120)
    }
    const unsubscribe = store.subscribe(later)
    return () => {
      unsubscribe()
      clearTimeout(timer)
    }
  }, [store, push])
  useEffect(() => {
    if (frameReady) push()
  }, [flavors, pricing, frameReady, push])

  // The page (re)loaded: wait for it to offer its content hook, then attach.
  const onFrameLoad = useCallback(() => {
    setFrameReady(false)
    let tries = 0
    const wait = () => {
      const frame = iframeRef.current
      const doc = frame?.contentDocument
      if (!frame || !doc) return
      if (frame.contentWindow.__fffSetContent && doc.body) {
        controller.attach(doc)
        setFrameReady(true)
      } else if (tries++ < 100) {
        setTimeout(wait, 50)
      }
    }
    wait()
  }, [controller])

  // A list change makes the page's item positions stale until it re-renders.
  const stale = state.structural > shownVersion
  useEffect(() => controller.setStale(stale), [controller, stale])
  useEffect(() => controller.setMode(mode), [controller, mode])

  // Popovers follow their element when the window or the page width changes.
  useEffect(() => {
    const onResize = () => setTick((t) => t + 1)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  useEffect(() => setTick((t) => t + 1), [width, panel])

  // Passing notes fade; errors stay until dismissed or the next change.
  useEffect(() => {
    if (!message || message.tone === 'error' || message.action) return undefined
    const t = setTimeout(() => setMessage((m) => (m === message ? null : m)), 7000)
    return () => clearTimeout(t)
  }, [message])

  /* ---------- what clicks on the page do ---------- */

  // A panel is just where it points (plus a fixed name for the menu's
  // entries); its title is read from the draft on every render, so renaming a
  // show renames the panel that is editing it.
  const panelFor = (key, path, label) => ({ ref: { key, path }, label })

  const closeAnchored = () => {
    setPopover(null)
    setPanel(null)
    setMenuOpen(false)
  }

  const openRegion = (req) => {
    setMessage(null)
    setMenuOpen(false)
    if (req.kind === 'popover' || req.kind === 'photo') {
      setPanel(null)
      const r = controller.locate(req.anchor)?.getBoundingClientRect()
      setPopover({
        ref: req.ref,
        anchor: req.anchor,
        offset: r ? { x: req.point.x - r.left, y: req.point.y - r.top } : undefined,
      })
      return
    }
    setPopover(null)
    setPanel(panelFor(req.ref.key, req.ref.path))
  }

  const itemAction = (action, { key, listPath, index }) => {
    controller.commitActive()
    closeAnchored()
    setMessage(null)
    const list = getAt(store.getState().value[key], listPath)
    if (!Array.isArray(list) || index >= list.length) return
    if (action === 'up' || action === 'down') {
      store.update((s) => moveAt(s, key, listPath, index, action === 'up' ? index - 1 : index + 1))
    } else if (action === 'add') {
      const item = newItem(key, listPath)
      const id = newId()
      const s = store.update((st) => insertAt(st, key, listPath, index + 1, item, id))
      // A record with several fields opens beside the page, ready to fill in.
      if (isPlainObject(item)) {
        openWhenShown.current = { version: s.version, panel: panelFor(key, [...listPath, index + 1]) }
      }
    } else {
      const noun = hintAt(key, listPath).itemNoun || 'item'
      setConfirm({
        title: `Remove this ${noun}?`,
        body: 'It comes off the page now, and off the website when you press Save & publish. Until then, Undo brings it back.',
        confirmLabel: 'Remove',
        run: () => store.update((s) => removeAt(s, key, listPath, index)),
      })
    }
  }

  /**
   * An item dragged onto another one's place. Usually a plain move. Where the
   * page gives one item a spot of its own (the big review), dragging a review
   * onto that spot, or the big one onto another, swaps the two: the other
   * becomes the big review and they trade places in the list. One undo step.
   */
  const itemMove = ({ key, listPath, from, to }) => {
    closeAnchored()
    setMessage(null)
    const list = getAt(store.getState().value[key], listPath)
    if (!Array.isArray(list) || from === to || !list[from] || !list[to]) return
    const { pinField } = hintAt(key, listPath)
    // The item in the special spot: the flagged one, else the first.
    const flagged = pinField ? list.findIndex((item) => item?.[pinField]) : -1
    const pinned = pinField ? (flagged === -1 ? 0 : flagged) : -1
    if (pinned !== from && pinned !== to) {
      store.update((s) => moveAt(s, key, listPath, from, to))
      return
    }
    const other = pinned === from ? to : from
    store.update((s) =>
      setField(
        s,
        key,
        listPath,
        (items) => {
          const next = items.map((item) => ({ ...item, [pinField]: false }))
          next[other] = { ...next[other], [pinField]: true }
          ;[next[from], next[to]] = [next[to], next[from]]
          return next
        },
        { tag: undefined, structural: true }
      )
    )
  }

  const doUndo = () => {
    controller.commitActive()
    store.update(undo)
    closeAnchored()
    setMessage(null)
  }
  const doRedo = () => {
    controller.commitActive()
    store.update(redo)
    closeAnchored()
    setMessage(null)
  }

  const save = async () => {
    controller.commitActive() // text still being typed on the page is part of this save
    const s = store.getState()
    if (saving || !dirtyKeys(s).length) return
    const problem = findProblem(s.value)
    if (problem) {
      setMessage({ tone: 'error', text: problem })
      return
    }
    setSaving(true)
    setMessage(null)
    try {
      const { saved, failed } = await saveDraft(store)
      if (saved.length) publisher.changed()
      if (failed.length) {
        setMessage({
          tone: 'error',
          text: `${saved.length ? `Saved ${labelList(saved)}. ` : ''}Not saved: ${labelList(
            failed.map((f) => f.key)
          )}. ${failed[0].message} Those changes are still here; press Save & publish to try again. Nothing was published.`,
        })
      } else if (publisher.enabled) {
        // One rebuild takes everything saved so far live, in one piece.
        // Whether that rebuild started, and when it lands, is the status line's
        // job (and the sidebar's): it knows, this note would only be guessing.
        publisher.publish()
        setMessage({ tone: 'success', text: 'Saved.' })
      } else {
        setMessage({ tone: 'success', text: 'Saved to the sample data in this browser.' })
      }
    } catch (err) {
      setMessage({ tone: 'error', text: err?.message || "Couldn't save. Your changes are still here." })
    } finally {
      setSaving(false)
    }
  }

  const shortcut = (e) => {
    if (e.key === 'Escape') {
      if (document.querySelector('dialog[open]')) return false
      if (menuOpen) setMenuOpen(false)
      else if (popover) setPopover(null)
      else if (panel) setPanel(null)
      else return false
      return true
    }
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return false
    const k = e.key.toLowerCase()
    if (k === 's') save()
    else if (k === 'z' && !e.shiftKey) doUndo()
    else if ((k === 'z' && e.shiftKey) || k === 'y') doRedo()
    else return false
    return true
  }

  handlers.current = {
    open: openRegion,
    locked: (name) => {
      closeAnchored()
      setMessage(
        name === 'pricing'
          ? {
              tone: 'info',
              text: 'Prices are not changed here. What a square, a six-pack and shipping cost is set on the Pricing tab.',
              action: { label: 'Open the Pricing tab', href: hrefFor('pricing') },
            }
          : {
              tone: 'info',
              text: 'Flavors are not edited here. Names, photos, descriptions, stock and what shows on the website are all on the Flavors tab.',
              action: { label: 'Open the Flavors tab', href: hrefFor('flavors') },
            }
      )
    },
    closeAll: closeAnchored,
    commitInline: (ref, text) => {
      if (getAt(store.getState().value[ref.key], ref.path) === text) return null
      setMessage(null)
      // Its own undo step, never merged with typing elsewhere.
      return store.update((s) => setField(s, ref.key, ref.path, text, { tag: undefined })).version
    },
    push,
    itemAction,
    itemMove,
    shortcut,
    moved: () => setTick((t) => t + 1),
  }

  // The same shortcuts in the dashboard itself (text boxes keep their own undo).
  useEffect(() => {
    const onKey = (e) => {
      if (document.querySelector('dialog[open]')) return
      const t = e.target
      const typing = !!t && (t.matches?.('input, textarea, select') || t.isContentEditable)
      if (typing && e.key !== 'Escape' && e.key.toLowerCase() !== 's') return
      if (handlers.current.shortcut(e)) e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  /* ---------- where popovers go ---------- */

  /** The part of the page frame that's on screen (the frame area scrolls at tablet/phone widths). */
  const frameBounds = useCallback(() => {
    const iframe = iframeRef.current
    const area = iframe?.closest('.ve-stage')
    const f = iframe?.getBoundingClientRect() ?? new DOMRect(0, 0, window.innerWidth, window.innerHeight)
    const a = area?.getBoundingClientRect() ?? f
    const left = Math.max(f.left, a.left, 0)
    const top = Math.max(f.top, a.top, 0)
    const right = Math.min(f.right, a.right, window.innerWidth)
    const bottom = Math.min(f.bottom, a.bottom, window.innerHeight)
    return new DOMRect(left, top, Math.max(0, right - left), Math.max(0, bottom - top))
  }, [])

  /** What the popover sits next to: the element, or for a big one (the hero photo) the spot clicked. */
  const anchorRect = useCallback(() => {
    const iframe = iframeRef.current
    const el = popover ? controller.locate(popover.anchor) : null
    if (!iframe || !el) return null
    const f = iframe.getBoundingClientRect()
    const r = el.getBoundingClientRect()
    let left = f.left + r.left
    let top = f.top + r.top
    let w = r.width
    let h = r.height
    if (popover.offset && h > 160) {
      left += Math.min(popover.offset.x, r.width)
      top += Math.min(popover.offset.y, r.height)
      w = 1
      h = 1
    }
    const b = frameBounds()
    const clampY = (v) => Math.max(b.top, Math.min(b.bottom, v))
    const t = clampY(top)
    return new DOMRect(Math.max(b.left, Math.min(left, b.right)), t, w, clampY(top + h) - t)
  }, [popover, controller, frameBounds])

  /* ---------- render ---------- */

  const publishState = publisher.status.state
  const status = saving
    ? 'Saving…'
    : dirty.length
      ? `Not saved yet: ${labelList(dirty)}`
      : publishState === 'publishing' || publishState === 'slow'
        ? 'Publishing… the website updates in about a minute.'
        : publishState === 'dirty'
          ? 'Saved, but not published yet. Use Publish in the menu.'
          : publishState === 'error'
            ? publisher.status.code === 'not_configured'
              ? 'Saved. This copy of the dashboard can’t publish the live site.'
              : 'Saved, but publishing failed. Use Publish in the menu to try again.'
            : publishState === 'clean'
              ? 'Everything is published.'
              : backend.isMock
                ? 'Sample data: saved in this browser only.'
                : ''

  const widthPx = WIDTHS[width]
  const panelValue = panel ? getAt(state.value[panel.ref.key], panel.ref.path) : undefined
  const panelTitle = panel
    ? panel.label ||
      (panel.ref.path.length
        ? fieldLabel(panel.ref.key, panel.ref.path, panelValue)
        : docLabel(panel.ref.key))
    : ''
  const panelWhere = panel ? blockLabel(panel.ref.key, panel.ref.path) : ''
  // Undo took away what the panel was showing: nothing left to edit there.
  useEffect(() => {
    if (panel && panelValue === undefined) setPanel(null)
  }, [panel, panelValue])
  const pickerValue = picker ? getAt(state.value[picker.key], picker.path) : null

  return (
    <div className="ve">
      <div className="ve-bar">
        <Segmented
          label="What clicks do"
          value={mode}
          onChange={(m) => {
            closeAnchored()
            setMode(m)
          }}
          options={[
            { value: 'edit', label: 'Edit', icon: 'pencil' },
            { value: 'browse', label: 'Browse', icon: 'pointer' },
          ]}
        />
        <Segmented
          label="Page width"
          className="ve-bar__widths"
          iconOnly
          value={width}
          onChange={setWidth}
          options={[
            { value: 'desktop', label: 'Computer width', icon: 'desktop' },
            { value: 'tablet', label: 'Tablet width', icon: 'tablet' },
            { value: 'phone', label: 'Phone width', icon: 'phone' },
          ]}
        />
        <div className="ve-bar__group">
          <Button variant="quiet" icon="undo" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!canUndo(state)} onClick={doUndo} />
          <Button variant="quiet" icon="redo" aria-label="Redo" title="Redo (Ctrl+Y)" disabled={!canRedo(state)} onClick={doRedo} />
        </div>

        <div className="ve-menu">
          <Button
            variant="quiet"
            icon="list"
            iconEnd="chevronDown"
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            onClick={() => setMenuOpen((v) => !v)}
          >
            More to edit
          </Button>
          {menuOpen ? (
            <ul className="ve-menu__list" role="menu">
              {PANELS.map((p) => (
                <li key={cmsPathString(p)} role="none">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      controller.commitActive()
                      setMenuOpen(false)
                      setPopover(null)
                      setPanel(panelFor(p.key, p.path, p.label))
                    }}
                  >
                    {p.label}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        <div className="ve-bar__end">
          <Button variant="quiet" icon="clock" onClick={() => setHistoryOpen(true)}>
            <span className="ve-bar__wide">History</span>
          </Button>
          <Button
            variant="quiet"
            disabled={!dirty.length || saving}
            onClick={() => {
              controller.commitActive()
              setConfirm({
                title: 'Discard your changes?',
                body: 'Everything you haven’t saved goes back to how it was. Undo brings it back if you change your mind.',
                confirmLabel: 'Discard changes',
                run: () => {
                  store.update(discardAll)
                  closeAnchored()
                  setMessage({ tone: 'info', text: 'Changes discarded.' })
                },
              })
            }}
          >
            Discard
          </Button>
          <Button variant="primary" icon="upload" loading={saving} disabled={!dirty.length} onClick={save}>
            Save &amp; publish
          </Button>
        </div>
      </div>

      {/* Everything under the toolbar: side panels open in here, so Save stays reachable. */}
      <div className="ve-body">
        <div className="ve-notes">
          {message ? (
            <div className={`ve-note ve-note--${message.tone}`} role={message.tone === 'error' ? 'alert' : 'status'}>
              <Icon name={message.tone === 'success' ? 'check' : message.tone === 'error' ? 'alert' : 'lock'} size={16} />
              <p>{message.text}</p>
              {message.action ? (
                <a className="btn btn--secondary btn--sm" href={message.action.href}>
                  <span className="btn__label">{message.action.label}</span>
                </a>
              ) : null}
              <button type="button" className="ve-link" onClick={() => setMessage(null)}>
                Dismiss
              </button>
            </div>
          ) : null}
          <div className="ve-status">
            {mode === 'edit' ? (
              <p className="ve-status__hint">
                Click any words or photo on the page to change them. Switch to <strong>Browse</strong> to
                use the page as a visitor would.
              </p>
            ) : (
              <p className="ve-status__hint">Browsing: the page works as it does for a visitor.</p>
            )}
            <p role="status" aria-live="polite" className="ve-status__state">
              {status}
            </p>
          </div>
        </div>

        <div className="ve-main">
          <div className={`ve-stage${widthPx ? ' is-narrow' : ''}`}>
            <div className="ve-stage__page" style={widthPx ? { width: widthPx } : undefined}>
              <iframe
                ref={iframeRef}
                src={FRAME_SRC}
                onLoad={onFrameLoad}
                title="The website, with your unsaved changes"
                onMouseLeave={() => controller.clearHover()}
              />
            </div>
          </div>

          {panel && panelValue !== undefined ? (
            <SidePanel
              title={panelTitle}
              subtitle={panelWhere && panelWhere !== panelTitle ? panelWhere : undefined}
              onClose={() => setPanel(null)}
            >
              <Fields
                store={store}
                docKey={panel.ref.key}
                path={panel.ref.path}
                pickPhoto={(key, path) => setPicker({ key, path })}
              />
            </SidePanel>
          ) : null}
        </div>

        {popover ? (
          <FieldPopover
            store={store}
            target={popover.ref}
            anchorRect={anchorRect}
            bounds={frameBounds}
            tick={tick}
            onClose={() => setPopover(null)}
            onShowAll={(key, path) => {
              setPopover(null)
              setPanel(panelFor(key, path))
            }}
            pickPhoto={(key, path) => setPicker({ key, path })}
          />
        ) : null}
      </div>

      <PhotoPicker
        open={!!picker}
        currentSrc={pickerValue?.src ?? ''}
        onClose={() => setPicker(null)}
        onPick={(src) => {
          const p = picker
          setPicker(null)
          // Keep the photo's own description; only the picture changes.
          if (p) store.update((s) => setField(s, p.key, [...p.path, 'src'], src, { tag: undefined }))
        }}
      />

      <HistoryDrawer
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        onRestore={(rev) => {
          controller.commitActive()
          try {
            const docs = revisionDocs(rev.json, store.getState().value)
            store.update((s) => replaceAll(s, docs))
            setMessage({
              tone: 'info',
              text: 'Loaded that earlier version. Check it over, then press Save & publish to make it live.',
            })
          } catch {
            setMessage({ tone: 'error', text: "That version couldn't be read." })
          }
          setHistoryOpen(false)
          closeAnchored()
        }}
        onRestoreOriginal={() => {
          controller.commitActive()
          store.update((s) => replaceAll(s, { site: originalSite() }))
          setHistoryOpen(false)
          closeAnchored()
          setMessage({
            tone: 'info',
            text: 'Loaded the original wording and photos. Check it over, then press Save & publish to make it live.',
          })
        }}
      />

      <ConfirmDialog
        open={!!confirm}
        tone="warning"
        title={confirm?.title}
        body={<p>{confirm?.body}</p>}
        confirmLabel={confirm?.confirmLabel}
        cancelLabel="Cancel"
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          confirm?.run()
          setConfirm(null)
        }}
      />
    </div>
  )
}

function Segmented({ label, value, onChange, options, iconOnly = false, className = '' }) {
  return (
    <div role="group" aria-label={label} className={`ve-seg ${className}`.trim()}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          title={o.label}
          onClick={() => onChange(o.value)}
        >
          <Icon name={o.icon} size={17} />
          <span className={iconOnly ? 'visually-hidden' : undefined}>{o.label}</span>
        </button>
      ))}
    </div>
  )
}
