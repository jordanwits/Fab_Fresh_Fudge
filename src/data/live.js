// What the page renders from. For visitors that is always the published
// snapshot. Inside the dashboard's visual editor (the page framed at
// /?editor) the editor swaps in its unsaved draft through setPreviewContent,
// and every component that reads useContent() re-renders with it.
//
// Components read content from here. The cart and the checkout function keep
// reading the static exports in flavors.js / checkout.js: what a customer is
// charged only ever comes from the published snapshot.

import { useSyncExternalStore } from 'react'
import CONTENT from './generated/content.js'
import { SHIPPING_SEASON_LABEL } from './checkout.js'

let current = CONTENT
const listeners = new Set()

const subscribe = (fn) => {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
const snapshot = () => current

/** Editor only: show `next` (same shape as the snapshot) instead of what's published. */
export function setPreviewContent(next) {
  current = { ...CONTENT, ...next }
  listeners.forEach((fn) => fn())
}

export function useContent() {
  return useSyncExternalStore(subscribe, snapshot, snapshot)
}

export const money = (value) => `$${Number(value || 0).toFixed(2)}`

/** The {tokens} editable sentences can use (see siteDefaults.js). */
export function tokensFor(content) {
  return {
    squarePrice: money(content.pricing.squarePrice),
    boxPrice: money(content.pricing.boxPrice),
    shippingSeason: SHIPPING_SEASON_LABEL,
    email: content.site.contact.email,
    instagram: content.site.contact.instagram,
    facebook: content.site.contact.facebook,
  }
}
