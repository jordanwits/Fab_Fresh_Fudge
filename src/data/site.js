// Shows, gift tiers, reviews and contact details as PUBLISHED from the
// dashboard (the CONTENT snapshot). The page's components read the same
// content through data/live.js so the visual editor can preview a draft;
// these static exports are for code outside the page (the quote form's
// fallback email, anything server-side).

import CONTENT from './generated/content.js'

export const REVIEWS = CONTENT.site.reviews.items

// Shows and gift tiers are published from the dashboard (see flavors.js).
export const EVENTS = CONTENT.events


export const CORPORATE_TIERS = CONTENT.packages

// The shop's email and social links, edited in the dashboard like the rest.
export const CONTACT = CONTENT.site.contact
