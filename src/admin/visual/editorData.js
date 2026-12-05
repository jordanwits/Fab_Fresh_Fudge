/**
 * The visual editor's reading and writing: load its four documents from the
 * backend, turn the draft into what the page renders, check it, and save it.
 * Everything goes through `backend` (adapter.js), like the rest of the
 * dashboard.
 *
 * The draft lives in this module rather than in the screen, so switching to
 * the Flavors tab and back keeps unsaved changes and their undo history.
 */
import { backend } from '../backend/adapter.js'
import { parsePrice } from '../lib/price.js'
import { validateComingSoon } from '../lib/comingSoon.js'
import { toDateChip } from '../lib/eventDate.js'
import { SITE_DEFAULTS, mergeSite } from '../../data/siteDefaults.js'
import { createDraftStore, dirtyKeys, initDraft, isDocDirty, markSaved } from './draft.js'
import { cloneJson, dropBlankListLines } from './paths.js'
import { DOC_KEYS, docLabel } from './schema.js'

/* ---------- loading ---------- */

/** The four documents as the database holds them now. */
export async function loadDocs() {
  const [site, events, packages, comingSoon] = await Promise.all([
    backend.site.get(),
    backend.events.list(),
    backend.packages.list(),
    backend.comingSoon.get(),
  ])
  return {
    site,
    events: { items: events },
    packages: { items: packages },
    comingSoon: { flavors: [...comingSoon.flavors] },
  }
}

let cached = null
let current = null

/* Whether the draft has unsaved changes, for the menu badge and the browser's
   "leave this page?" warning. Kept here, not in the screen, because the draft
   outlives the screen. */
let dirty = false
const dirtyListeners = new Set()
const warnOnLeave = (e) => {
  e.preventDefault()
  e.returnValue = ''
}

function setDirty(next) {
  if (next === dirty) return
  dirty = next
  if (dirty) window.addEventListener('beforeunload', warnOnLeave)
  else window.removeEventListener('beforeunload', warnOnLeave)
  dirtyListeners.forEach((fn) => fn())
}

export const subscribeDirty = (fn) => {
  dirtyListeners.add(fn)
  return () => dirtyListeners.delete(fn)
}
export const draftIsDirty = () => dirty

/** The one draft store, loaded on first use. */
export function getDraftStore() {
  if (!cached) {
    const mine = loadDocs().then((docs) => {
      const store = createDraftStore(initDraft(docs))
      if (cached === mine) {
        current = store
        store.subscribe(() => {
          if (current === store) setDirty(dirtyKeys(store.getState()).length > 0)
        })
      }
      return store
    })
    cached = mine
    // A failed load isn't kept: the next visit tries again.
    mine.catch(() => {
      if (cached === mine) cached = null
    })
  }
  return cached
}

/** Signing out: the next person starts from the database, not from this draft. */
export function forgetDraft() {
  cached = null
  current = null
  setDirty(false)
}

/* ---------- the page ---------- */

const withChip = (event) => ({ ...event, ...toDateChip(event.startDate, event.endDate) })

/**
 * The draft in the shape the page renders (the published snapshot's shape).
 * `flavors` and `pricing` come from their own tabs as saved (hidden flavors
 * left out), exactly as the next publish would have them.
 */
export function previewContent(value, flavors, pricing) {
  const price = (v) => parsePrice(v) ?? 0
  return {
    flavors: flavors
      .filter((f) => !f.hidden)
      // eslint-disable-next-line no-unused-vars
      .map(({ hidden, ...rest }) => rest),
    // In draft order, not date order: the page sorts them itself, and its
    // annotations must point at each show's position in THIS list.
    events: value.events.items.map(withChip),
    packages: value.packages.items,
    pricing: {
      squarePrice: price(pricing?.squarePrice),
      boxPrice: price(pricing?.boxPrice),
      shippingFee: price(pricing?.shippingFee),
    },
    comingSoon: value.comingSoon.flavors.filter((name) => name.trim()),
    site: value.site,
  }
}

/* ---------- checking ---------- */

/** The first thing wrong with the draft, in words, or null when it can be saved. */
export function findProblem(value) {
  const names = value.comingSoon.flavors.map((n) => n.trim()).filter(Boolean)
  const soon = validateComingSoon(names)
  if (soon) return `Coming soon list: ${soon}`

  for (const [key, noun] of [
    ['events', 'show'],
    ['packages', 'gift package'],
  ]) {
    for (const item of value[key].items) {
      const name = String(item.name ?? '').trim()
      if (!name) return `Every ${noun} needs a name.`
      if (name.length > 120) return `“${name.slice(0, 30)}…” is too long for a ${noun} name.`
    }
  }
  for (const show of value.events.items) {
    if (show.startDate && show.endDate && show.endDate < show.startDate) {
      return `${show.name}: the last day is before the first day.`
    }
  }
  if (!/^\S+@\S+\.\S+$/.test(value.site.contact.email.trim())) {
    return 'Contact details: enter a full email address.'
  }
  return null
}

/* ---------- saving ---------- */

const isNew = (item, savedIds) => !item.id || String(item.id).startsWith('new_') || !savedIds.has(item.id)
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

/**
 * A list of records (shows, gift packages) saved through the backend's
 * create / update / remove: only what changed is written. Returns the ids in
 * the draft's order, new records included, for a reorder.
 */
async function saveRecords(api, saved, next, prepare) {
  const savedById = new Map(saved.map((r) => [r.id, r]))
  const keep = new Set()
  const order = []
  for (const item of next) {
    // eslint-disable-next-line no-unused-vars
    const { id, ...fields } = prepare(item)
    if (isNew(item, savedById)) {
      order.push((await api.create(fields)).id)
    } else {
      keep.add(id)
      order.push(id)
      if (!same(prepare(savedById.get(id)), prepare(item))) await api.update(id, fields)
    }
  }
  for (const record of saved) {
    if (!keep.has(record.id)) await api.remove(record.id)
  }
  return order
}

const trimmed = (record) =>
  Object.fromEntries(
    Object.entries(record).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v])
  )

const SAVERS = {
  site: (value) => backend.site.update(dropBlankListLines(value.site)),

  comingSoon: (value) =>
    backend.comingSoon.update({
      flavors: value.comingSoon.flavors.map((n) => n.trim().replace(/\s+/g, ' ')).filter(Boolean),
    }),

  events: (value, saved) =>
    saveRecords(backend.events, saved.events.items, value.events.items, (e) =>
      withChip(trimmed(e))
    ),

  packages: async (value, saved) => {
    const before = saved.packages.items.map((p) => p.id)
    const order = await saveRecords(backend.packages, saved.packages.items, value.packages.items, trimmed)
    if (!same(order, before)) await backend.packages.reorder(order)
  },
}

/**
 * Save every changed document. One that fails stays unsaved (and so still
 * shows as a change); the rest are stored. Afterwards the draft's "saved" side
 * is re-read from the database, so it is exactly what is stored.
 *
 * @returns {{ saved: string[], failed: { key: string, message: string }[] }}
 */
export async function saveDraft(store) {
  const sent = store.getState()
  const keys = DOC_KEYS.filter((key) => isDocDirty(sent, key))
  const saved = []
  const failed = []
  for (const key of keys) {
    try {
      await SAVERS[key](sent.value, sent.saved)
      saved.push(key)
    } catch (err) {
      failed.push({ key, message: err?.message || 'Something went wrong saving that.' })
    }
  }
  if (saved.length) {
    const stored = await loadDocs()
    if (!failed.length) {
      store.update((s) => markSaved(s, sent.value, stored))
      // History: what the site now reads, so any save can be loaded back.
      backend.revisions
        .add(JSON.stringify(stored))
        .catch((err) => console.warn('[history] could not keep a copy of this save:', err))
    } else {
      // The documents that failed keep their unsaved value.
      store.update((s) => ({ ...s, saved: stored }))
    }
  }
  return { saved, failed }
}

export const labelList = (keys) => keys.map(docLabel).join(', ')

/* ---------- history ---------- */

/**
 * A saved version as draft documents. Anything it lacks (a version from
 * before a document existed) keeps the current value, and the wording is laid
 * over today's defaults so a field added since still has something to show.
 */
export function revisionDocs(json, current) {
  const parsed = JSON.parse(json)
  const out = {}
  for (const key of DOC_KEYS) {
    out[key] = parsed?.[key] && typeof parsed[key] === 'object' ? parsed[key] : current[key]
  }
  out.site = mergeSite(out.site)
  return out
}

/** The wording and photos the website was built with. */
export const originalSite = () => cloneJson(SITE_DEFAULTS)
