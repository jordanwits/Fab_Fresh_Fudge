/**
 * The visual editor's draft: each document's saved value and the value being
 * edited, plus undo/redo. Values are immutable (every change goes through the
 * copy-on-write helpers in paths.js), so an undo step is just the previous map
 * of document values.
 *
 * Pure functions over a plain state object, with a tiny subscribe/getState
 * store around them for React (useSyncExternalStore) and the in-page code.
 */
import { getAt, insertItem, moveItem, removeItem, setAt } from './paths.js'

/** Typing pauses longer than this start a new undo step. */
export const COALESCE_MS = 2000
const UNDO_LIMIT = 200

export function initDraft(saved) {
  return {
    saved,
    value: saved,
    past: [],
    future: [],
    /** Consecutive edits with the same tag (typing in one field) share one undo step. */
    lastTag: null,
    lastAt: 0,
    /** Bumps on every change of `value`; the preview reports which version it shows. */
    version: 0,
    /**
     * Version of the last change that can move things on the page (list
     * add/move/remove, undo, discard, restore). Until the preview has caught
     * up with it, list positions in the page markup may point at the wrong item.
     */
    structural: 0,
  }
}

/* ---------- dirty tracking ---------- */

const jsonCache = new WeakMap()
function jsonOf(v) {
  if (typeof v !== 'object' || v === null) return JSON.stringify(v)
  let s = jsonCache.get(v)
  if (s === undefined) {
    s = JSON.stringify(v)
    jsonCache.set(v, s)
  }
  return s
}

/** Changed from what's saved (by content, so typing a change and typing it back counts as clean). */
export const isDocDirty = (s, key) =>
  s.value[key] !== s.saved[key] && jsonOf(s.value[key]) !== jsonOf(s.saved[key])

export const dirtyKeys = (s) => Object.keys(s.value).filter((k) => isDocDirty(s, k))

/* ---------- edits ---------- */

/** Replaces one document with `fn(current)`. A no-op change leaves the state as it was. */
export function editDoc(s, key, fn, opts = {}) {
  const next = fn(s.value[key])
  if (next === s.value[key]) return s
  const now = opts.now ?? Date.now()
  const coalesce =
    !!opts.tag && opts.tag === s.lastTag && now - s.lastAt < COALESCE_MS && s.past.length > 0
  const version = s.version + 1
  return {
    ...s,
    value: { ...s.value, [key]: next },
    past: coalesce ? s.past : [...s.past, s.value].slice(-UNDO_LIMIT),
    future: [],
    lastTag: opts.tag ?? null,
    lastAt: now,
    version,
    structural: opts.structural ? version : s.structural,
  }
}

export const setField = (s, key, path, next, opts = {}) =>
  editDoc(
    s,
    key,
    (doc) => {
      const v = typeof next === 'function' ? next(getAt(doc, path)) : next
      return Object.is(getAt(doc, path), v) ? doc : setAt(doc, path, v)
    },
    { tag: `${key}.${path.join('.')}`, ...opts }
  )

export const insertAt = (s, key, listPath, index, item, id) =>
  editDoc(s, key, (doc) => insertItem(doc, listPath, index, item, id), { structural: true })

export const removeAt = (s, key, listPath, index) =>
  editDoc(s, key, (doc) => removeItem(doc, listPath, index), { structural: true })

export function moveAt(s, key, listPath, from, to) {
  const list = getAt(s.value[key], listPath)
  if (!Array.isArray(list) || to < 0 || to >= list.length || from === to) return s
  return editDoc(s, key, (doc) => moveItem(doc, listPath, from, to), { structural: true })
}

/* ---------- undo / redo ---------- */

export const canUndo = (s) => s.past.length > 0
export const canRedo = (s) => s.future.length > 0

function jump(s, value, past, future) {
  const version = s.version + 1
  return { ...s, value, past, future, lastTag: null, version, structural: version }
}

export const undo = (s) =>
  s.past.length
    ? jump(s, s.past[s.past.length - 1], s.past.slice(0, -1), [...s.future, s.value])
    : s

export const redo = (s) =>
  s.future.length
    ? jump(s, s.future[s.future.length - 1], [...s.past, s.value], s.future.slice(0, -1))
    : s

/** Every document at once (discard, a restored version); undoable like any change. */
export function replaceAll(s, value) {
  if (Object.keys(value).every((k) => jsonOf(value[k]) === jsonOf(s.value[k]))) return s
  return jump(s, { ...s.value, ...value }, [...s.past, s.value].slice(-UNDO_LIMIT), [])
}

/** Back to what's saved, everywhere. */
export const discardAll = (s) => (dirtyKeys(s).length ? replaceAll(s, s.saved) : s)

/**
 * After a save: `stored` is what the database now holds. It becomes the saved
 * value, and the draft too unless editing went on while the save ran (`sent`
 * is the value the save was given).
 */
export function markSaved(s, sent, stored) {
  if (s.value !== sent) return { ...s, saved: stored }
  const version = s.version + 1
  return { ...s, saved: stored, value: stored, lastTag: null, version, structural: version }
}

/* ---------- store ---------- */

export function createDraftStore(initial) {
  let state = initial
  const listeners = new Set()
  return {
    getState: () => state,
    subscribe: (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    /** Applies a pure transition; listeners run only when the state object changed. */
    update: (fn) => {
      const next = fn(state)
      if (next !== state) {
        state = next
        listeners.forEach((l) => l())
      }
      return state
    },
  }
}
