/**
 * What the visual editor edits and how each piece is named and edited.
 *
 * The page marks editable things with `data-cms="<doc>.<dot path>"` (see
 * src/lib/cms.js). This file turns those values back into a document + path,
 * names them for the hover label and the side panels, and decides how a click
 * edits them. Pure: no DOM, no backend.
 *
 * Four documents make up the draft:
 *   site        the page's wording and photos   (src/data/siteDefaults.js)
 *   events      { items: ShowEvent[] }          shows; the page sorts by date
 *   packages    { items: CorporatePackage[] }   gift packages, in page order
 *   comingSoon  { flavors: string[] }
 * Flavors and prices are NOT here on purpose: each has its own dashboard tab,
 * and the page marks them locked (cmsLock) so a click points there instead.
 */
import { getAt, humanize, isImage, isPlainObject, patternOf } from './paths.js'

export const DOC_KEYS = ['site', 'events', 'packages', 'comingSoon']

const DOC_LABELS = {
  site: 'Words and photos',
  events: 'Shows',
  packages: 'Gift packages',
  comingSoon: 'Coming soon list',
}

export const docLabel = (key) => DOC_LABELS[key] || humanize(key)

const MENU_HELP = 'Used in the top bar, the phone menu and the bottom of the page.'
const RICH_HELP = 'Put *stars* around words for italics. [words](link) makes a link.'

/**
 * Per document, by path pattern (list positions written as []):
 *   label      the field's or section's name
 *   help       a line under the field in forms
 *   type       'long' | 'rich' | 'date' | 'email' | 'url' | 'stars' | 'hidden'
 *   itemNoun   what one item of a list is called
 *   itemLabel  which of an item's fields names it
 *   template   a new item for "Add another"
 *   sorted     the page orders this list itself, so no move up/down
 *   pinned     (item) => true for an item the page places itself wherever it
 *              sits in the list, so moving it would do nothing
 *   drag       rearranged on the page by dragging a handle, not with arrows
 *   pinField   the yes/no field behind `pinned`; dragging onto (or away from)
 *              the pinned item hands that spot over
 *   plainPhoto a photo that is decoration: no description to write
 */
const HINTS = {
  site: {
    nav: { label: 'Menu' },
    'nav.shop': { label: 'Shop link', help: MENU_HELP },
    'nav.build': { label: 'Build a Box link', help: MENU_HELP },
    'nav.story': { label: 'Our Story link', help: MENU_HELP },
    'nav.reviews': { label: 'Reviews link', help: MENU_HELP },
    'nav.events': { label: 'Events link', help: MENU_HELP },
    'nav.corporate': { label: 'Corporate Gifts link', help: MENU_HELP },

    header: { label: 'Top bar' },
    'header.cta': { label: 'Button' },
    'header.menuCta': { label: 'Phone menu button' },

    hero: { label: 'Top of the page' },
    'hero.heading': { label: 'Headline' },
    'hero.lede': { label: 'Intro', type: 'long' },
    'hero.primaryButton': { label: 'First button' },
    'hero.secondaryButton': { label: 'Second button' },
    'hero.scrollLabel': { label: 'Scroll note' },
    'hero.image': { label: 'Background photo', plainPhoto: true },

    shop: { label: 'Flavor case' },
    'shop.heading': { label: 'Heading' },
    'shop.intro': { label: 'Intro', type: 'rich' },
    'shop.comingSoonHeading': { label: 'Coming soon heading' },
    'shop.comingSoonNote': { label: 'Coming soon note', type: 'rich' },

    banner: { label: 'Single squares banner' },
    'banner.heading': { label: 'Heading' },
    'banner.text': {
      label: 'Text',
      type: 'rich',
      help: '{squarePrice} is replaced with the price of one square.',
    },
    'banner.button': { label: 'Button' },

    build: { label: 'Build a Box' },
    'build.heading': { label: 'Heading' },
    'build.lede': { label: 'Intro', type: 'rich' },
    'build.pickerTitle': { label: 'Flavor list heading' },
    'build.finePrint': {
      label: 'Fine print',
      type: 'rich',
      help: '{shippingSeason} is replaced with the months you ship.',
    },

    story: { label: 'Our story' },
    'story.kicker': { label: 'Small heading' },
    'story.heading': { label: 'Heading', type: 'rich' },
    'story.photo': { label: 'Photo' },
    'story.badge': { label: 'Badge on the photo' },
    'story.quote': { label: 'Quote', type: 'long' },
    'story.sign': { label: 'Who said it' },
    'story.paragraphs': { label: 'Story', itemNoun: 'paragraph', template: '' },
    'story.paragraphs[]': { type: 'rich' },

    reviews: { label: 'Reviews' },
    'reviews.items': {
      label: 'Reviews',
      itemNoun: 'review',
      itemLabel: 'quote',
      template: { quote: '', stars: 5, featured: false },
      // The big review is shown first wherever it is in the list.
      pinned: (review) => Boolean(review?.featured),
      pinField: 'featured',
      drag: true,
    },
    'reviews.items[].quote': { label: 'What they said', type: 'long' },
    'reviews.items[].stars': { label: 'Stars', type: 'stars' },
    'reviews.items[].featured': {
      label: 'Show as the big review',
      help: 'One review is shown large above the others. If none is picked, the first one is.',
    },

    events: { label: 'Shows section' },
    'events.heading': { label: 'Heading' },
    'events.intro': { label: 'Intro', type: 'rich' },
    'events.empty': { label: 'When no shows are coming up', type: 'rich' },
    'events.note': { label: 'Note under the list', type: 'rich' },

    corporate: { label: 'Corporate gifts' },
    'corporate.heading': { label: 'Heading' },
    'corporate.lede': { label: 'Intro', type: 'rich' },
    'corporate.button': { label: 'Button' },
    'corporate.footnote': { label: 'Note beside the button' },
    'corporate.photo': { label: 'Photo' },

    footer: { label: 'Bottom of the page' },
    'footer.blurb': { label: 'About line', type: 'rich' },
    'footer.contactHeading': { label: 'Contact heading' },
    'footer.contactNote': { label: 'Contact note', type: 'rich' },

    contact: { label: 'Contact details' },
    'contact.email': {
      label: 'Email',
      type: 'email',
      help: 'Shown at the bottom of the page and used by the email links.',
    },
    'contact.instagram': { label: 'Instagram link', type: 'url' },
    'contact.facebook': { label: 'Facebook link', type: 'url' },
  },

  events: {
    items: {
      label: 'Shows',
      itemNoun: 'show',
      itemLabel: 'name',
      sorted: true,
      template: { name: 'New show', place: '', detail: '', tag: '', startDate: '', endDate: '' },
      help: 'The website lists shows by date and drops each one the day after it ends.',
    },
    'items[].name': { label: 'Show name' },
    'items[].place': { label: 'Where' },
    'items[].detail': { label: 'Details', type: 'long' },
    'items[].tag': { label: 'Tag', help: 'A small label, such as Free samples. Leave empty for none.' },
    'items[].startDate': { label: 'First day', type: 'date' },
    'items[].endDate': { label: 'Last day', type: 'date', help: 'Leave empty for a one-day show.' },
    'items[].id': { type: 'hidden' },
    'items[].month': { type: 'hidden' },
    'items[].day': { type: 'hidden' },
  },

  packages: {
    items: {
      label: 'Gift packages',
      itemNoun: 'package',
      itemLabel: 'name',
      template: { name: 'New package', size: '', blurb: '', price: '' },
    },
    'items[].name': { label: 'Name' },
    'items[].size': { label: 'What is in it', help: 'Printed as typed, such as 6 squares.' },
    'items[].blurb': { label: 'Description', type: 'long', help: 'Optional.' },
    'items[].price': { label: 'Price', help: 'Printed as typed, such as from $40.' },
    'items[].id': { type: 'hidden' },
  },

  comingSoon: {
    flavors: {
      label: 'Coming soon flavors',
      itemNoun: 'flavor',
      template: '',
      help: 'Shown under the flavor case. With none, the note comes off the page.',
    },
  },
}

/** What the "More to edit" menu opens: things that aren't all visible on the page. */
export const PANELS = [
  { key: 'events', path: ['items'], label: 'Shows' },
  { key: 'packages', path: ['items'], label: 'Gift packages' },
  { key: 'comingSoon', path: ['flavors'], label: 'Coming soon flavors' },
  { key: 'site', path: ['reviews', 'items'], label: 'Reviews' },
  { key: 'site', path: ['nav'], label: 'Menu links' },
  { key: 'site', path: ['contact'], label: 'Contact details' },
]

/* ---------- reading the page's annotations ---------- */

/** 'site.hero.heading' -> { key: 'site', path: ['hero', 'heading'] }. */
export function parseCmsPath(raw) {
  if (!raw) return null
  const segs = raw.trim().split('.')
  const key = segs.shift()
  if (!DOC_KEYS.includes(key)) return null
  if (segs.some((s) => s === '')) return null
  return { key, path: segs.map((s) => (/^\d+$/.test(s) ? Number(s) : s)) }
}

export const cmsPathString = (ref) => [ref.key, ...ref.path].join('.')

export const hintAt = (key, path) => HINTS[key]?.[patternOf(path)] ?? {}

/* ---------- names ---------- */

const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1)

function itemName(item, itemLabel) {
  const text = isPlainObject(item) && itemLabel ? item[itemLabel] : typeof item === 'string' ? item : ''
  if (typeof text !== 'string') return ''
  const clean = text.replace(/[*[\]]/g, '').replace(/\s+/g, ' ').trim()
  return clean.length > 32 ? `${clean.slice(0, 31).trimEnd()}…` : clean
}

/** The field's own name: its label, else the key made readable; a list item by its noun and words. */
export function fieldLabel(key, path, value) {
  const hint = hintAt(key, path)
  if (hint.label) return hint.label
  const last = path[path.length - 1]
  if (last === undefined) return docLabel(key)
  if (typeof last === 'string') return humanize(last)
  const list = hintAt(key, path.slice(0, -1))
  const noun = capital(list.itemNoun || 'item')
  const name = itemName(value, list.itemLabel)
  return name ? `${noun} “${name}”` : `${noun} ${last + 1}`
}

/** The section a field belongs to, named after what it is on the page. */
export function blockLabel(key, path) {
  if (key !== 'site') return path.length ? docLabel(key) : ''
  if (path.length < 2 || typeof path[0] !== 'string') return ''
  return hintAt(key, [path[0]]).label ?? humanize(path[0])
}

/** 'Top of the page · Headline' for the hover label and popover titles. */
export function chipLabel(key, path, value) {
  const block = blockLabel(key, path)
  const field = fieldLabel(key, path, value)
  return block && block !== field ? `${block} · ${field}` : field
}

/* ---------- how a click edits ---------- */

/**
 * In place only when it is safe: one element on the page shows this field,
 * the text is a single line, it isn't inside a link or button (whose own click
 * and layout we'd fight), and it's free text rather than a date or an address.
 */
export function chooseEditor({ value, hint, sameCount, insideInteractive }) {
  if (hint.type === 'hidden') return 'none'
  if (isImage(value)) return 'photo'
  if (typeof value === 'number' || typeof value === 'boolean') return 'popover'
  if (typeof value !== 'string') return 'none'
  if (['date', 'email', 'url'].includes(hint.type)) return 'popover'
  if (sameCount !== 1 || insideInteractive || value.includes('\n')) return 'popover'
  return 'inline'
}

/** Whether items of this list can be added, moved and removed from the page. */
export const listIsEditable = (key, listPath, doc) =>
  hintAt(key, listPath).type !== 'hidden' && Array.isArray(getAt(doc, listPath))

/** A new item for a list, from its template. */
export function newItem(key, listPath) {
  const template = hintAt(key, listPath).template
  const item = isPlainObject(template) ? { ...template } : (template ?? '')
  // Shows and packages are records of their own: a temporary id until saved.
  if (isPlainObject(item) && (key === 'events' || key === 'packages')) {
    item.id = `new_${Math.random().toString(36).slice(2, 10)}`
  }
  return item
}

/** The nearest object around a field, for "All fields here"; the list for a list item. */
export function enclosingObject(doc, path) {
  let p = path.slice(0, -1)
  while (p.length > 0) {
    const v = getAt(doc, p)
    if ((isPlainObject(v) && !isImage(v)) || Array.isArray(v)) return p
    p = p.slice(0, -1)
  }
  return []
}

export const RICH_TIP = RICH_HELP
