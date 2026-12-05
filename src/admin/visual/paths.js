/**
 * Path helpers for the visual editor's draft. A path is the list of keys and
 * positions from a document's root to one value, e.g.
 * ['reviews', 'items', 2, 'quote']. Every update copies only the containers
 * along the path, so an undo step can simply keep the previous object.
 *
 * List items need stable React keys while they are added, removed and moved,
 * but those ids must never be stored in the content. So each list's item ids
 * live in a WeakMap keyed by the array itself: setAt carries them over when it
 * copies an array, and the list operations below permute them with the items.
 */

export const isPlainObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v)

/** A photo: a plain object whose keys are exactly src and alt. */
export function isImage(v) {
  if (!isPlainObject(v)) return false
  const keys = Object.keys(v)
  return keys.length === 2 && keys.includes('src') && keys.includes('alt')
}

/* ---------- stable item ids ---------- */

const itemIds = new WeakMap()
let counter = 0
/** A fresh item id. Make it outside a state updater, which may run twice. */
export const newId = () => `i${++counter}`

/** Ids for a list's items, created on first sight. */
export function idsOf(arr) {
  let ids = itemIds.get(arr)
  if (!ids || ids.length !== arr.length) {
    ids = arr.map(() => newId())
    itemIds.set(arr, ids)
  }
  return ids
}

function withIds(arr, ids) {
  itemIds.set(arr, ids)
  return arr
}

/* ---------- read / write ---------- */

export function getAt(root, path) {
  let cur = root
  for (const seg of path) {
    if (cur === null || typeof cur !== 'object') return undefined
    cur = cur[seg]
  }
  return cur
}

export function setAt(root, path, value) {
  if (path.length === 0) return value
  const [seg, ...rest] = path
  if (Array.isArray(root)) {
    const copy = root.slice()
    copy[seg] = setAt(root[seg], rest, value)
    return withIds(copy, idsOf(root).slice())
  }
  const obj = isPlainObject(root) ? root : {}
  return { ...obj, [seg]: setAt(obj[seg], rest, value) }
}

function updateList(root, path, fn) {
  const arr = getAt(root, path)
  if (!Array.isArray(arr)) return root
  const [next, ids] = fn(arr.slice(), idsOf(arr).slice())
  return setAt(root, path, withIds(next, ids))
}

export const insertItem = (root, path, index, item, id) =>
  updateList(root, path, (arr, ids) => {
    arr.splice(index, 0, item)
    ids.splice(index, 0, id)
    return [arr, ids]
  })

export const removeItem = (root, path, index) =>
  updateList(root, path, (arr, ids) => {
    arr.splice(index, 1)
    ids.splice(index, 1)
    return [arr, ids]
  })

export const moveItem = (root, path, from, to) =>
  updateList(root, path, (arr, ids) => {
    if (to < 0 || to >= arr.length) return [arr, ids]
    const [item] = arr.splice(from, 1)
    const [id] = ids.splice(from, 1)
    arr.splice(to, 0, item)
    ids.splice(to, 0, id)
    return [arr, ids]
  })

/**
 * Drops empty lines from every list of plain text, at any depth: "Add" starts
 * a line as '', and one left empty would publish as an empty paragraph.
 * Returns the same object when nothing was dropped.
 */
export function dropBlankListLines(v) {
  if (Array.isArray(v)) {
    if (v.length && v.every((x) => typeof x === 'string')) {
      const keep = v.map((s) => s.trim() !== '')
      if (keep.every(Boolean)) return v
      const ids = idsOf(v)
      return withIds(
        v.filter((_, i) => keep[i]),
        ids.filter((_, i) => keep[i])
      )
    }
    const out = v.map(dropBlankListLines)
    return out.some((x, i) => x !== v[i]) ? withIds(out, idsOf(v)) : v
  }
  if (isPlainObject(v)) {
    let changed = false
    const out = {}
    for (const [k, x] of Object.entries(v)) {
      out[k] = dropBlankListLines(x)
      if (out[k] !== x) changed = true
    }
    return changed ? out : v
  }
  return v
}

/* ---------- labels ---------- */

/** ['reviews', 'items', 2, 'quote'] -> 'reviews.items[].quote' */
export function patternOf(path) {
  let out = ''
  for (const seg of path) {
    if (typeof seg === 'number') out += '[]'
    else out += out ? `.${seg}` : seg
  }
  return out
}

/** 'contactHeading' -> 'Contact heading'. */
export function humanize(key) {
  const words = String(key)
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .trim()
    .toLowerCase()
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** Deep copy of plain JSON (content is always plain JSON). */
export const cloneJson = (v) => JSON.parse(JSON.stringify(v))
