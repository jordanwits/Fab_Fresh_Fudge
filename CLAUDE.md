# Fab Fresh Fudge (v1)

Single-page React landing-site redesign of fabfreshfudge.com for Fab Fresh Fudge (site copy still says
"Fabulous Fudge") — the Ragle family's small-batch fudge business near Mt. Shasta, Northern California.
Built by West Wave Creative. Static Vite 5 + React 18, plain JSX (no TypeScript), plus ONE serverless
function (`api/checkout.js`) that turns the cart into a Square hosted-checkout payment link. Hosting is
Vercel (decided 2026-09-16; not yet deployed).

**This is the OLDER v1 iteration; `..\Fab Fresh Fudge 2` is the active/newer build** (Vite 6 + TS,
rebuilt 2026-06-15 as a deliberately different "editorial counter" design). Same brand and flavor data
in both; this repo keeps the original "corner fudge shop" design.

## Commands

- `npm run dev` — Vite dev server (port = `PORT` env or 5173; `.claude/launch.json` config: `fudge-dev`).
  Public site at `/`, staff dashboard at `/admin/`. `predev` snapshots Firestore first
  (see "Publishing" below); restart, or run `node scripts/build-content.mjs --dev`, to see
  newer dashboard edits on the local public site.
- `npm run build` — production build to `dist/` (`prebuild` snapshots Firestore first)
- `npm run preview` — serve the production build

## Layout

- `index.html` — Google Fonts (Young Serif display, Figtree body), meta
- `src/App.jsx` — section order: Header → Hero → Shop → BuildABox → Story → Reviews →
  Events → Corporate → Footer, plus a floating BoxPill, the CartDrawer and the OrderPlaced dialog.
  The in-progress box (six flavor ids) lives here; the cart lives in `useCart`
- `src/components/*.jsx` — one component per section; `src/hooks/useReveal.js` = scroll-reveal
- `src/data/flavors.js` — the PUBLISHED flavor case + `SQUARE_PRICE` / `BOX_PRICE` (from the
  snapshot, see "Publishing") and the fixed `BOX_SIZE`, `CATEGORIES`, `flavorById`, `stockFirst`
- `src/data/site.js` — static exports of the published reviews, contact, `EVENTS`,
  `CORPORATE_TIERS`; the page itself reads `src/data/live.js` (see "Visual editor")
- `src/data/siteDefaults.js` — the built-in wording and photos behind `content/site`
- `src/data/builtin.js` — the original hard-coded catalog, shows, tiers and prices. Seeds the
  dashboard and is what previews/fresh clones publish; the live site does NOT read it
- `scripts/build-content.mjs` + `src/data/generated/content.js` (gitignored) — see "Publishing"
- Cart & checkout (added 2026-09-16; README "Cart & checkout" has the setup steps):
  - `src/data/checkout.js` — `SHIPPING_FEE` (published, $12 placeholder), Nov–Apr
    `SHIPPING_SEASON`, `checkoutSeason()`, quantity limits
  - `src/lib/cart.js` — pure cart rules (line keys, totals in cents, `parseLines`, `findProblems`).
    Imported by BOTH the browser and the server, so displayed and charged totals can't drift
  - `src/hooks/useCart.js` — cart state, persisted to localStorage `fff-cart/v1`, synced across tabs
  - `src/components/CartDrawer.jsx`, `OrderPlaced.jsx`, `Overlay.jsx` (native `<dialog>` wrapper,
    the public-site twin of the admin's `ui/Dialog.jsx`, kept separate so no admin code ships)
  - `server/checkout.js` — host-agnostic Request→Response handler that calls Square
    `CreatePaymentLink`; `api/checkout.js` is the thin Vercel wrapper; `vite.config.js`'s
    `apiDev` plugin mounts every handler in `DEV_API` during `npm run dev`
  - `src/components/QuoteForm.jsx` + `server/quote.js` + `api/quote.js` — the out-of-season
    shipping quote form, emailed to the shop via Web3Forms (`WEB3FORMS_ACCESS_KEY`)
- Vercel Web Analytics (added 2026-12-03): `<Analytics />` from `@vercel/analytics/react`,
  mounted in `src/main.jsx` for the PUBLIC site only (the admin entry doesn't load it).
  Cookieless, so no consent banner. It only records once Web Analytics is enabled on the
  Vercel project; in dev it logs to the console and sends nothing. The old Square Online
  site had no analytics or pixels configured, so nothing else needed carrying over.
- `src/styles.css` — ALL styling and the design tokens for the PUBLIC SITE in this one file
  (no CSS Modules). The admin has its own stylesheet; see below.
- `admin/index.html` + `src/admin/` — the staff dashboard, a second Vite entry (added
  2026-09-04). Vite serves it at `/admin/` in dev and builds it to `dist/admin/index.html`,
  so the URL is a real file on any static host — no SPA rewrite rule needed — and the
  marketing bundle never ships admin code. Inside `/admin/`, sections ride on the hash
  (`/admin/#/events`) for the same reason. Structure:
  - `backend/adapter.js` — THE SEAM. Every screen talks to `backend` and nothing else.
    The contract is documented there. It picks `firebaseAdapter` when
    `VITE_FIREBASE_API_KEY` is set, else `localAdapter`
  - `backend/firebaseAdapter.js` — the real backend (2026-10-06): Firebase Auth +
    Firestore, free plan, photos stored IN Firestore. Header documents the layout
  - `backend/localAdapter.js` — the sample-data demo: localStorage, with deliberate
    latency so loading/error states are real code paths. Still used by Vercel previews
    and any checkout without Firebase env vars
  - `backend/seed.js` — starting content built from `src/data/builtin.js`, shared by both
    adapters and by the build script's no-Firebase fallback
  - `state/` — AuthContext (session gate), DataContext (all CRUD), PublishContext (when to
    rebuild the site), ToastContext
  - `ui/` — the shared vocabulary: Button, Field, Dialog (native `<dialog>`), Drawer,
    ConfirmDialog, Toaster, Icon (one hand-rolled SVG set), States (empty/error/skeleton)
  - `lib/` — `useDragSort` (reorder-by-drag, no library), `eventDate`, `slug`, `image`,
    `router`, `useClosing`, `price` (parse/validate money, used by the screen AND the adapter)
  - `screens/` — Login, Shell, FlavorsScreen + FlavorEditor, PricingScreen, ImageField
  - `visual/` — the visual editor (see "Visual editor" below)
  - `admin.css` — ALL admin styling and its own token set (prefixed `--a-*`)
- `public/favicon-32.png`, `favicon-192.png`, `apple-touch-icon.png` (180px, logo on white because iOS
  fills transparency with black) — generated 2026-10-06 from `public/images/Logos/Fab Fresh Color.png`
  (padded square, Lanczos downscale). Regenerate from that logo if it changes. Both
  `index.html` and `admin/index.html` link them.
- Link previews (2026-12-03): `index.html` carries the description, canonical, Open Graph and
  `twitter:card` tags. `public/og-image.jpg` (1200x630) is the logo badge on night navy beside the
  client's own chocolate, mint chocolate and penuchi pecan photos; composed with PIL, so rebuild it
  the same way if the logo or photos change. The tags need full addresses, so they use
  `%SITE_URL%`, which the `seo()` plugin (`scripts/seo.mjs`) fills from Vercel's
  `VERCEL_PROJECT_PRODUCTION_URL` (www.fabfreshfudge.com since 2026-12-05). That value is read at
  BUILD time, so any change of production domain needs a redeploy. The client asked for plain
  copy with no em dashes.
- SEO (2026-12-03), all in `scripts/seo.mjs`, built from the published snapshot so it
  can't drift from the page: a JSON-LD `@graph` in the public page head (Organization with an
  OfferCatalog of every flavor at the current square price and stock, plus WebSite), and
  `robots.txt` + `sitemap.xml` emitted into `dist/`. robots blocks `/admin/` and `/api/` but
  ALLOWS `/api/photo`, because dashboard-uploaded flavor photos are served from there. The
  sitemap is one URL (the site is one page) with every flavor photo as an image entry.
  Deliberately NOT marked up: per-flavor `Product` rich results (Google wants one product per
  page) and `Event` for shows (the family attends them as a vendor, they don't run them).
  The page is still rendered in the browser, so its text isn't in the initial HTML: Google
  renders it, other crawlers may not. Prerendering would fix that; not done.
- `public/images/` — self-hosted photos: `flavors/` (19 original jpegs) plus
  `flavors/FlavorImages/` (client's 2026-08-10 reshoot — 10 flavors now point here), hero/story/
  corporate shots, client logo in `Logos/Fab Fresh Color.png`
- `originals/images/flavors/` — the uncompressed camera masters (51 MB), moved out of `public/` on
  2026-08-10 so they're preserved but never shipped. Re-run compression from here, not from `public/`.
- `research/` — raw harvest of the old Square site (sitemap, og-meta descriptions, reference photos)
- `PRODUCT.md` / `DESIGN.md` — brief + design-system docs; DESIGN.md matches the current tokens

## Deployment

LIVE on Vercel since 2026-09-28: project `fab-fresh-fudge`, auto-deploying from `main` of jordanwits/Fab_Fresh_Fudge. The Vite preset builds `dist/` and
`api/checkout.js` becomes the function. `vercel.json` holds ONLY redirects (added 2026-12-03): 301s
from the old Square Online paths (`/product/…`, `/shop/…`, `/about-us`, `/contact-us`, `/home`, all
59 in `research/fff-sitemap.xml`) to the matching section anchor, so search results and old links
survive the domain move. Rules are first-match, so the specific `/shop/<category>` ones sit above the
`/shop/:path*` catch-all. `/contact-us` lands on the footer's `id="contact"`. A hash in the URL on
first load (`/#shop`) only works because `App.jsx` jumps to it after React renders; the browser's
own fragment scroll runs before the sections exist. Test that in real Chrome: the Claude desktop
app's browser pane resets scroll to the top after navigating, so the jump looks broken there. Keep build settings
out of that file so the preset stays in charge.

DOMAIN (moved 2026-12-05): the site is https://www.fabfreshfudge.com. The bare fabfreshfudge.com
308-redirects to www (Vercel domain setting). The fab-fresh-fudge.vercel.app domain was REMOVED
from the project on purpose (Jordan: use the real domain only), so it answers 404; never point
anything at it. The domain is registered THROUGH SQUARE ONLINE (renews 2027-12-06; registrant
Bryan Ragle) and its DNS is edited in Square Online -> Website -> Domains -> Manage domain
(nameservers are register.com's). Records now: A `@` 216.198.79.1, CNAME `www`
78d3dda36504127d.vercel-dns-017.com (both from Vercel's Domains page), HTTP302 `mail` -> Gmail,
and the five Google MX records (untouched; keep them). The old wildcard `A *` to the Square Online
server (199.34.228.191) was deleted. Rolling back = A `@` and A `www` to 199.34.228.191.
The client's Square Online PLUS plan ($348/yr) was downgraded to FREE on 2026-12-05 (Jordan's
go-ahead); it takes effect 2026-12-06, when Square disconnects the domain from the old Square
Online site (it moves to fabfreshfudge-6b1463184378d.square.site; online ordering was already
off). The domain registration is billed separately ($19.95/yr, "Custom Domain with Whois
Protect", paid through 2027-12-06) and must be KEPT. If Square ever rewrites the DNS records
after that disconnect, put back the records above. Moving the domain to an independent
registrar would end the dependence on Square Online; not done.

Production environment variables (see `.env.example`): `SQUARE_ACCESS_TOKEN` (Secret type, the
client's production token, entered by Jordan — Claude never handles Square tokens),
`SQUARE_LOCATION_ID` = `LVDVGM2FJK8K4` (Churn Creek, the fudge kitchen; the client wants to switch to
Redding Mall `L9NRMTK7SGZAH` for December at the mall, which is this variable plus a redeploy), and
`SQUARE_ENVIRONMENT` = `production`. Preview/Development have NO variables, so checkout there answers
503 rather than touching the real account. `VITE_CHECKOUT_SEASON` is absent on purpose: it was added
as `open` only to test before the season starts, then deleted.

Other production location IDs: Fabulous Fudge (Main) `L3ANY0KMHNWMF` (what the old Square Online
store ships from), Redding Mall `L9NRMTK7SGZAH`.

## Conventions / gotchas

- Palette is "Mt. Shasta alpine" BLUE (2026-10-06): the client asked to lean into blue and okayed
  dropping brown, so the UI has no cocoa/cream at all — night-navy ink and footer, ice-blue
  `--surface` (cards, Build a Box, scrolled header, phone menu, drawers), a deep Fresh Blue drench on
  Reviews + Corporate (`--blue-drench`: the client rejected a much lighter #85C6E9, then asked for
  a touch softer/less vibrant — now oklch(0.46 0.085 243). It still carries snow text, and
  `--snow-muted` is down to 4.6:1 on it, so it can't get much lighter), and Buttercream #F3D9A4 as the ONE warm accent (stars, badges, prices and the
  quote button on blue). The fudge photos supply the chocolate. Filled buttons/links use a deepened
  `--blue` because literal Fresh Blue #2B99D1 fails white-text AA; the literal swatch lives in
  `--sky` and `--sky-light` is the lifted blue for small text on navy. The header is transparent
  over the hero and ice once scrolled; `Header.jsx` adds `is-menu-open` so its text flips to navy
  while the phone menu is open even at the top of the page. The footer's Mt. Shasta ridge is two
  masked pseudo-elements (`.site-footer::before/::after`) sitting in Corporate's bottom padding —
  shrink that padding and the ridge will overlap content. The admin dashboard has its own palette
  in `admin.css` and was NOT changed. Don't reintroduce the earlier pistachio palette.
- Client hard constraints: clean but never empty (no big white space), no clutter, no flowery/script
  fonts, lean nav, no clashing brights.
- The company name is FAB FRESH FUDGE (Jordan, 2026-12-03). The footer was the last place
  the site said "Fabulous Fudge"; the structured data keeps it only as `alternateName`, since
  the Square account and older listings still use it.
- README's "hot-linked from the Square CDN" note is stale — flavor photos are self-hosted in
  `public/images/flavors/`.
- All 30 flavor photos were compressed on 2026-08-10: long edge 1400px, mozjpeg q80 (51.2 MB -> 5.6 MB).
  1400px is ~4x the largest on-screen render — `.flavor-photo` caps at 349x261 CSS px even at a 1920
  viewport. Re-compressing an already-compressed file will visibly degrade it; start from `originals/`.
- The camera files carry EXIF orientation, so the "4000x3000" masters actually display portrait.
  Compression baked the rotation in (browsers already applied it, so nothing changed on screen) —
  the served files are genuinely 1050x1400. Don't "fix" the apparent rotation.
- `FlavorImages/Orange Cream.jpg` has no matching entry in `flavors.js` — the catalog has no orange
  flavor. Unused until the client confirms whether it's a new flavor.
- The `img: null` path in Shop/BuildABox still renders a styled "fresh off the slab" tile, but no
  flavor uses it now (Butterfinger got a photo in the reshoot).
- Stock is each flavor's `soldOut` flag, toggled in the dashboard (seeded 2026-08-10 from the
  client's in-stock list). Sold-out flavors stay visible but greyed and unselectable, sorted to
  the end via `stockFirst()`; `addToBox` in App.jsx rejects them as a backstop.
- A flavor can be marked SEASONAL (added 2026-12-05, Jordan): the `seasonal` flag ("On the
  card" in the flavor editor) adds a white Seasonal badge. Absent = not seasonal, so no
  migration. It is only a badge: it does not hide the flavor or change its stock. The card's
  badges now sit in a row (`.badge-row`), because Fan favorite and New used to overlap.
- A flavor can also be HIDDEN (added 2026-12-05): its `hidden` flag ("Show on the website" in the
  editor, the eye button on each row) keeps it in the dashboard but `build-content.mjs` leaves it
  out of the snapshot, so the case, Build-a-Box, JSON-LD, sitemap and checkout all lose it, and a
  saved cart holding it gets the existing "no longer on the menu" problem. Takes effect on
  publish like any edit. Absent = shown, so older docs needed no migration and the rules didn't
  change. The dashboard's header counts (on the site / sold out / no photo) skip hidden flavors.
- There is NO inventory sync with Square: website orders are ad hoc lines, so they don't lower
  Square counts, and reader sales don't touch the site. A Square-linked count was asked for
  2026-12-05 and put on hold pending the client; the one decision made was that website stock
  should follow the checkout location (`SQUARE_LOCATION_ID`).
- The live client site is client-rendered Square Online — curl gets no page content; product data comes
  from `sitemap.xml` + per-product `og:` meta (how `research/` was collected).
- Reviews, events, specials, corporate tiers, Our Story copy, and contact details are
  placeholders awaiting client confirmation. PRICES ARE NOT: the client raised them 2026-12-01
  (from $7/$35) to $8 per approximately-quarter-pound square and $40 for the six-pack, so the box
  still saves exactly one square. Set on the dashboard's Pricing screen, not in code.
- Client launch edits (2026-12-01): shows, the two corporate tiers (Half-Pound from $15, Six-Pack
  $40), the 16 launch flavors and prices were entered in the DASHBOARD; the hero lede, the
  Corporate heading/footnote, the "Want fewer than six?" banner at the top of `BuildABox.jsx`
  (inside the section, not above it, so `#build-a-box` jumps land on it) are CODE.
- The "Coming soon" note under the case is the DASHBOARD's Coming Soon screen (2026-12-05):
  `settings/comingSoon` `{ flavors: string[] }`, one name per line, limits in
  `src/admin/lib/comingSoon.js`, published like any edit (`COMING_SOON` in `flavors.js`). Plain
  text on purpose: it names flavors not in the catalog (Maple Pecan), so it is not derived from
  `soldOut`/`hidden`. Empty list = no note. Until the doc is first saved the built-in list in
  `builtin.js` stands in. Only the names are editable; heading, "and more" and the Facebook line
  are code. A 403 on that doc (console rules older than the repo file) makes the build warn and
  use the built-in list rather than fail.
- Launch menu (Jordan, 2026-12-05): 16 flavors shown; the other 9 (Dark Chocolate Raspberry,
  Salted Caramel, Dark Chocolate, Mint Chocolate, Caramel Macchiato, Coffee & Cream, Lemon &
  Dark Chocolate, Mint Mocha, Penuchi & Pecan) are HIDDEN in the dashboard, not deleted.
  Four launch flavors (Divinity with Pecans, Peppermint Candy Cane, Egg Nog, Egg Nog Divinity)
  have no photo yet and descriptions Claude wrote; the client said they'd add photos themselves.
- Shipping season is NOVEMBER 1 - April 30 (client, 2026-09-28; their Square store's own policy said
  Oct-April). They CAN ship in summer but have to add ice packs and charge more, so May-Oct orders
  go through the quote form (cart's closed-season panel, plus a footer link that only appears
  out of season). It POSTs to `/api/quote`, which emails the shop through Web3Forms with the
  customer's cart written out and priced. The key is held SERVER-side on purpose: Web3Forms
  says it is safe in a browser, but a key in the bundle is a key bots can scrape and use to
  flood the inbox. With no key the endpoint answers 503 `not_configured` and the form offers a
  prefilled mailto instead, so it degrades rather than breaks.
- Git repo on `main`, pushed to https://github.com/jordanwits/Fab_Fresh_Fudge — a PUBLIC repo, so
  anything committed (including the admin demo credentials) is world-readable. `.gitignore` keeps
  `node_modules/`, `dist/`, and the 51 MB `originals/` tree out of version control.
- Both entries (`dist/index.html` and `dist/admin/index.html`) come out of one `npm run build`.

### Publishing (how dashboard edits reach the site) — built 2026-10-06

- The site is a SNAPSHOT. `scripts/build-content.mjs` (the `prebuild`/`predev` script) reads
  flavors, shows, packages and pricing from Firestore over public REST and writes
  `src/data/generated/content.js` + `public/content-version.json` (both gitignored).
  `flavors.js`/`site.js`/`checkout.js` export from it, and so does the checkout function,
  through `src/lib/cart.js`. Vercel's log order is install → `npm run build` → bundle
  functions (checked 2026-10-06), so page and charge come from ONE snapshot. If the file
  were ever missing at function-bundle time the import fails the deploy, loudly.
- No `VITE_FIREBASE_PROJECT_ID` (previews, fresh clone) or no `settings/pricing` yet →
  it publishes the built-in content (`seed.js`). A PRODUCTION build (`VERCEL_ENV=production`)
  that can't read Firestore exits 1, so the last good deploy stays live. It must only use
  PUBLIC-read docs: `settings/meta` is admin-only, and checking it 403'd every build.
- PUBLISHING IS A BUTTON (Jordan, 2026-10-06), not automatic: a batch of edits must go
  live in one piece, not half-way through. (A first version auto-published 30 s after the
  last save; it was replaced the same day.) Saving only changes Firestore; every save also
  stamps `settings/edits.lastEditAt` (admin-only doc). "Unpublished changes" =
  `lastEditAt` newer than the live `/content-version.json` `builtAt` -- decided from the
  server, so it shows on any device and for either login, and survives sign-out.
- Sidebar: "Unpublished changes" + a full-width "Publish changes" button; on phones the
  top-bar pill IS a "Publish" button (she updates stock at markets). Pressing it →
  `POST /api/publish` with her ID token → `server/publish.js` proves she's an admin by
  reading `admins/{uid}` through Firestore REST WITH that token (Firestore verifies it; no
  service account) → hits `DEPLOY_HOOK_URL` (secret, Production only) → "Publishing…" →
  polls `/content-version.json` until `builtAt` passes the request → "Website is up to
  date", then re-checks in case something was saved mid-build. Measured live: ~1.5 min.
  Re-checks on load and when the tab becomes visible. Hobby allows 100 deployments/day.
- ANY deploy publishes: a git push runs the same snapshot step, so it puts whatever is in
  Firestore at that moment on the site, including a batch she hasn't published yet. Check
  the dashboard for "Unpublished changes" before pushing code mid-week. (Building from a
  copy taken at publish time would fix it; not done.)
- After a publish lands, the status re-check reuses the build time it already saw: a second
  fetch of `/content-version.json` mid-swap once read stale/failed and flipped a finished
  publish back to "Unpublished changes". A check that can't read either side changes nothing.
- Without `DEPLOY_HOOK_URL` (local dev) `/api/publish` answers 503 `not_configured` and the
  sidebar says "Publishing is off here". Keep it out of `.env.local`: dev uses the REAL
  Firestore, so local edits are real edits (and stamp `settings/edits`, so the LIVE
  dashboard will then show unpublished changes), but they shouldn't rebuild the live site.
- The Claude desktop app's browser pane never fires `visibilitychange`/`pagehide`/`blur`
  when switching its tabs, so anything keyed on those can't be tested there.
- Stale tabs: the drawer sends `expectedTotal`; if the server's total differs (prices
  republished since the page loaded) checkout answers 409 `prices_changed` and the drawer
  offers "Refresh prices". Stock changes were already caught by `findProblems`.
- Shows: the snapshot is date-sorted; `Events.jsx` hides shows whose last day is before
  today on LA time at render (the site only rebuilds on save), renders each show's own
  `tag`, and has an empty state.
- Photos (free plan, no Cloud Storage): uploads are squeezed in the browser
  (`lib/image.js` photoBlobs: full JPEG ≤ 800 KB stepping 1400px q0.8 down, plus a 360px
  thumb) and stored as bytes in `photos/{id}`. A flavor's `img` is `/api/photo?id=…`;
  `server/photo.js` reads the doc over REST and answers with `s-maxage` a year, so Vercel's
  CDN serves repeat views and Firestore's free download allowance isn't spent per visitor.
  Works in the dashboard the moment the upload finishes, before any publish. The library
  lists uploads (REST `runQuery` projection, no bytes) ahead of the committed photos.
  Unused uploads older than a day are deleted on sign-in (`sweepPhotos`) — never sooner,
  because a replaced photo stays on the live site until the next publish lands.

### Visual editor (built 2026-12-05, ported from the Kids & Me dashboard)

- The dashboard is THREE tabs: Edit Website (`#/site`, `src/admin/visual/`), Flavors, Pricing.
  Shows, gift packages, the coming-soon list and every word and photo on the page are edited
  by clicking them on the real page; their old screens (Events, Packages, Coming Soon) were
  deleted and old hashes land on `#/site`. Flavors and prices are deliberately NOT editable
  there (Jordan): the page marks them `cmsLock('flavors')` / `cmsLock('pricing')` and a click
  shows a note with a button to that tab. Flavors is still the landing tab (stock from a phone).
- How it works: the page is framed at `/?editor=1` (same origin). Components read content
  through `useContent()` in `src/data/live.js`; `main.jsx` exposes `window.__fffSetContent`
  ONLY when framed with `?editor`, and the editor calls it with its unsaved draft. Nothing is
  written anywhere until Save. The cart and the checkout function still read the static
  exports (`flavors.js`, `checkout.js`), so a charge only ever comes from the published snapshot.
- Markup annotations are `src/lib/cms.js` (`cms`, `cmsItem`, `cmsGroup`, `cmsLock`); its header
  has the rules. `visual/frame/` is plain DOM code run inside the frame (hover outline, in-place
  typing on a hidden-original + editable copy, item toolbar); `visual/schema.js` names every
  field and decides inline vs popover vs side panel; `visual/draft.js` is the undo/redo store.
- The page wording is ONE Firestore doc, `content/site`, shaped like
  `src/data/siteDefaults.js`. `mergeSite` lays the stored doc over those defaults in the
  build, in both adapters and when loading history, so a missing field falls back. To add an
  editable field: defaults file, render with `cms('site.…')`, label in `schema.js`.
- Editable sentences go through `components/RichText.jsx`: `*words*` italics,
  `[words](link)` links (only #, /, http(s), mailto, tel), and tokens `{squarePrice}`
  `{boxPrice}` `{shippingSeason}` `{email}` `{instagram}` `{facebook}`.
- The draft lives in the module `visual/editorData.js`, not the screen, so switching tabs
  keeps it (the nav shows "Unsaved", and the browser warns on leaving). Sign-out drops it.
- "Save & publish" is ONE button (Jordan): it writes only the changed docs (shows and
  packages by diff through the existing adapter CRUD), stores a copy in `revisions/` (history,
  newest 30, admins only), stamps the edit and calls the same publish as the sidebar button.
  So it also takes any unpublished flavor/price edits live, as every rebuild does. If one doc
  fails to save, nothing is published.
- History loads an old version into the DRAFT only. Shows/packages in it whose ids no longer
  exist are re-created. `sweepPhotos` treats photos used by `content/site` and by any kept
  revision as in use.
- Shows in the draft are in stored order; `Events.jsx` sorts by date itself and carries each
  show's stored index for the annotations. The date chip (`month`/`day`) is derived on save and
  in the preview. Past shows are hidden on the page: reach them through "More to edit" → Shows.
- Testing without the real login: `fudge-demo` in `.claude/launch.json` runs Vite in `demo`
  mode on port 5199; a gitignored `.env.demo` containing `VITE_FIREBASE_API_KEY=` (empty)
  overrides `.env.local`, so the dashboard uses the sample-data adapter and its demo sign-in.
- The menu's six labels are `site.nav` (keys in `src/data/nav.js`, which also fixes where
  each link goes). Header, phone menu and footer all render that one list, so they cannot
  disagree; only the words are editable.
- Reviews are rearranged by DRAGGING (Jordan): a grip appears in the hovered review's
  top-left corner instead of the toolbar's arrows (`drag: true` on the list in `schema.js`).
  Dropping a review on the big review's spot, or the big one on another, swaps which is big
  (`pinField: 'featured'`) and trades their places. Other lists keep the arrows.
- Verified 2026-12-05 in sample-data mode (in-place edit, popovers, panels, both locks,
  add/remove/undo/redo, validation, save, history, tab switch, phone width, review drag) and
  against REAL Firestore from local dev with Jordan signed in: edits to wording, a menu label,
  a show, a new gift package and the coming-soon list were saved, read back over REST and
  through the publish step's snapshot, then reverted and re-checked. That test left
  `content/site` and `settings/comingSoon` in existence (equal to the built-in content) and
  three test entries in `revisions/`. NOT exercised: the publish itself (local dev answers
  503 by design), so the first Save & publish on the live site is the first real one.
- `admin.css` still carries the styles of the three deleted screens (sections 8 and 9 and the
  coming-soon rules); unused, not yet pruned.

### Order emails (added 2026-12-03)

- `server/orderEmail.js` + `api/square-webhook.js`: Square's webhook calls
  `POST /api/square-webhook` for EVERY payment on the account (market and mall sales too).
  It verifies Square's signature, keeps payments whose `note` is checkout's
  `PAYMENT_NOTE` and whose status is APPROVED/COMPLETED/PENDING, reads the order, and emails
  the shop through RESEND (not Web3Forms: its free plan refuses server-side calls, and
  Vercel has no fixed IP to allow-list). Setup and variables are in `.env.example`.
- One email per order is enforced by CLAIMING the Square order: a metadata write
  (`website_order_emailed`) carrying the order's `version`, so of two simultaneous events
  only one wins (the other gets VERSION_MISMATCH). Both payment.created and payment.updated
  are handled because the Sandbox panel only reported payment.updated for a payment-link
  checkout, and payment.updated repeats later for fees and refunds. A failed send sets the
  flag to `retry` (clearing it with `fields_to_clear` gave Square INTERNAL_SERVER_ERROR) and
  answers 502 so Square redelivers. If the order can't be read, the email still goes out
  from the payment alone, unclaimed.
- Set up 2026-12-04: Resend account owned by fabfreshfudge@gmail.com (so the shared
  `onboarding@resend.dev` sender works; no domain verified, `ORDER_EMAIL_TO/FROM` unset), send-only
  key "Fab Fresh Fudge website" in Vercel Production as `RESEND_API_KEY`. Square Production webhook
  "Website order emails" on the Fab Fresh Fudge Website app -> `https://www.fabfreshfudge.com/api/square-webhook`
  (moved from vercel.app 2026-12-05; it MUST be www, because the bare domain redirects and Square
  signs URL + body), payment.created + payment.updated, API version 2026-09-16.
  `SQUARE_WEBHOOK_URL` is unset, so the handler checks against the address it was called on. Checked 2026-12-04:
  an unsigned POST gets 401 `bad_signature`, and the console's "Send test event" got 200 (signature
  accepted, ignored as not a website order).
- Verified 2026-12-03 against a real Sandbox payment (claim, release, two-at-once, late
  event) with the email step stubbed. NOT yet exercised: a real Resend send, a real Square
  webhook delivery, and a production order (which also shows whether the address comes
  through; the Sandbox panel collects none and sends display_name as " ").

### Checkout gotchas

- The browser sends ONLY `{ type, flavorId | flavors, qty }` lines. `server/checkout.js` re-parses
  them, re-checks stock/limits with `findProblems`, recomputes prices from `flavors.js` and the fee
  from `checkout.js`, and enforces the season. Never accept a price from the request.
- Line items are AD HOC (name + price), not Square catalog ids. So Square inventory is NOT
  decremented and item reports group by name; prices and stock come from this repo. Squares are named
  `1/4 lb square - <Flavor>` to match the client's existing Square items. A box is one
  `Six-Pack Box` line with a $0 modifier per flavor named `3 x Classic Chocolate` (ASCII x on purpose:
  receipt printers).
- No sales tax is added anywhere. If the client needs tax, add it to the order in
  `buildPaymentLinkRequest`, and the drawer's totals will need the same number.
- Checkout prices and stock come from the published snapshot bundled into the function, the same
  one the page was built from (see "Publishing"). A dashboard edit changes checkout only once
  its publish has deployed.
- Season is decided on `America/Los_Angeles` time. The browser evaluates it at BUILD time for
  `VITE_CHECKOUT_SEASON`, the function at request time, so changing that variable needs a redeploy.
  In September you must set it to `open` to test checkout at all.
- Square appends its own query params to the redirect, so App matches `?order=` by prefix
  (`placed…`) and then strips the query with `history.replaceState`. Landing on `/?order=placed`
  clears the cart by design.
- Payment links are pinned to `Square-Version: 2026-08-19` (`SQUARE_VERSION` in `server/checkout.js`).
- PRODUCTION verified 2026-09-28: the deployed function created a real payment link on the client's
  account (merchant MLF48BP5G30BZ) for a $7 square + $35 box + $12 shipping = $54.00, with the
  shipping address form, card, Google Pay and Cash App Pay. Nobody paid it, so an unpaid DRAFT order
  sits in their Square account from that test. The season gate was briefly opened to run it and is
  closed again; checkout opens by itself on Nov 1 with no redeploy, because only the override is
  build-time.
- Verified end to end against Square SANDBOX on 2026-09-16: Square accepted the payment link
  (including the $0 box modifiers), recorded the exact totals the drawer shows, no tax, a SHIPMENT
  fulfillment, and after a simulated payment the order went OPEN, the receipt email was sent, and the
  return to `/?order=placed` showed the thank-you and emptied the cart. In Sandbox, payment links open
  Square's "Checkout API Sandbox Testing Panel" (a Test Payment button, no card form) rather than the
  real checkout page. Production has NOT been exercised.
- Square developer app: "Fab Fresh Fudge Website", created under the Fabulous Fudge account. That
  account has THREE locations (Churn Creek, Fabulous Fudge, Redding Mall); the production location ID
  for web orders is still undecided. Jordan's team-member login can see Sandbox but gets "You do not
  have the permissions required" on Production, so the owner has to grant developer access or supply
  the production values.
- `Overlay.jsx` handles Escape on `keydown` as well as `cancel`, and resyncs on `close`: in the Claude
  desktop app's embedded Chrome the `<dialog>` never fired `cancel` for a trusted Escape, and real
  Chrome can skip `cancel` under its close-watcher abuse rule. Don't reduce it to `cancel` alone.
- The header now holds wordmark + cart button + toggle. Below 420px the toggle's "Menu" word is
  visually hidden; between 1021 and 1100px the nav/header gaps tighten, or the nav links wrap.
### Admin dashboard gotchas

- FIREBASE (wired 2026-10-06). Project `fab-fresh-site` ("Fab Fresh site"), owned by the
  client's Google account; Jordan is a project Owner. Spark (free) plan. Firestore is
  Standard edition in `us-west1` (permanent). Web app "Fab Fresh Fudge Website". Config is
  the `VITE_FIREBASE_*` vars (`.env.example`) — public by design. Locally they live in
  `.env.local`; Vercel Production needs the same six; Preview deliberately has none, so
  previews run the sample-data demo and can't touch real data.
- SECURITY IS `firestore.rules`, published in the console (current version 2026-12-05,
  second publish that day: adds `content/site` (with `nav`) and `revisions/`; checked after publishing
  with anonymous REST: content/site read allowed, write 403, revisions read 403) — the adapter's checks are courtesy only. Public read on
  flavors/events/packages/pricing/comingSoon/content/photos;
  writes only for uids with a doc in `admins/{uid}` (`{ email, name }`), which only the
  console can write. Verified 2026-10-06 with anonymous REST calls (read 200, every write
  403). Edit the repo file first, then paste it into Firestore -> Rules and Publish; the
  editor is CodeMirror 6 and can be filled via `.cm-content`.cmView.view.dispatch.
- Logins are FIXED and made by hand: Authentication -> Users -> Add user, then a matching
  `admins/{uid}` doc. Self sign-up is OFF in Auth settings (User actions), and the
  dashboard has no sign-up or forgot-password flow — Jordan's call: it's an internal tool.
  A login missing from `admins/` is signed straight back out ("doesn't have access").
  Logins (2026-10-06): Jordan, and the client's `fabfreshfudge@gmail.com` ("Ragle Family").
- First admin sign-in IMPORTS `seed.js` into Firestore once, inside a transaction keyed on
  `settings/meta` — the marker, not an empty collection, decides, so deleting every
  flavor on purpose doesn't bring them back. Done 2026-10-06.
- Lists are sorted in JS by `sortOrder`, not `orderBy()`: Firestore's orderBy silently
  drops docs missing the field, so a doc added by hand in the console would vanish.
  `ignoreUndefinedProperties` is on because editors hand over drafts with undefined fields.
- Pricing rules accept cents with a tolerance (`7.95 * 100` isn't exactly 795 in floating
  point); verified by saving $7.95 and back.
- Demo sign-in (sample-data mode only): `owner@fabfreshfudge.com` / `fudge2026`, shown
  behind `backend.isMock`. The adapter choice is a bare `import.meta.env` test so Rollup
  drops the unused adapter — a Firebase build does NOT contain these credentials (checked
  by grepping `dist/`). The demo's edits live in localStorage `fff-admin/v1`.
- `backend.feedsSite` is true for Firebase (the site is rebuilt from it); the sample-data
  demo keeps its "saved in this browser only" notices.
- `FlavorEditor`'s `set()` uses a functional state update. It used to build from the
  render's `values`, and an upload's back-to-back `img` then `focal` writes dropped the
  photo — uploads never attached, in the demo too, until 2026-10-06.
- A flavor's `id` is write-once: generated from the name on create, locked afterwards.
  It is surfaced as "Reference ID", NOT as a web address — the site is one page with
  anchor nav, so no per-flavor URL exists and calling it one misleads.
  Build-a-Box stores ids in customer state and photo filenames follow them, so renaming
  one would empty boxes. The display name stays freely editable.
- Events are edited as real ISO dates (`startDate`/`endDate`); the site's `month`/`day`
  chip strings are DERIVED on save by `lib/eventDate.js`, so records stay drop-in
  compatible with `src/components/Events.jsx`. `parseISO` splits the string by hand
  rather than using `new Date('YYYY-MM-DD')`, which parses as UTC and lands a day early
  in California.
- The four seeded events carry no year in `site.js` and the site calls them "upcoming",
  so `seed.js` puts them in 2027. Nothing lands in the Past group until the
  client enters their real schedule.
- Flavor order is changed by dragging a row's grip handle (`lib/useDragSort.js`),
  hand-rolled on pointer events rather than pulling in dnd-kit for one list. Drag is
  unreachable by keyboard, so the same handle doubles as a keyboard control: space to
  pick up, arrows to move, space to drop, escape to cancel, every step announced through
  a live region. Reordering is disabled unless the table is unfiltered and in "Site
  order", because an index in a filtered slice is not a catalog index. There is no
  visible how-to under the table; the handles carry an off-screen `#dragsort-help`
  description instead, since a grip icon tells a keyboard user nothing about space.
- "Site order" shows `stockFirst(flavors)` — the exact list `Shop.jsx` renders, in-stock
  group then sold-out group, with a heading over each. Dragging is penned inside a group
  (`bounds` in `useDragSort`) because the site re-sorts across that line anyway, so
  letting a row cross it would promise an order the site cannot produce. This made the
  old "In stock first" sort option a duplicate of "Site order"; it was removed.
- `reorderFlavors` maps that grouped display order back onto the catalog WITHOUT
  flattening it: it walks the stored array and refills each in-stock slot from the new
  in-stock sequence and each sold-out slot from the new sold-out sequence, leaving the
  interleaving intact. That interleaving is what returns a flavor to its old
  neighbourhood when it comes back in stock — normalise the catalog into two blocks and
  every returning flavor reappears at the end of the in-stock run instead.
- Below 700px the flavors table stops being a table: `thead` is dropped, each row becomes
  its own card (`tr:not(.group-row)` — grid, border, radius, shadow, gap) and the
  `.table-wrap` container goes transparent, so the phone shows a stack of cards rather
  than one tall card full of hairline-separated rows. The stock-group headings become
  plain labels on the canvas between the stacks. Left as a scrolling table, the stock
  toggle and the edit/delete buttons sat off the right edge — which is what the client
  came to a phone to do.
- On phones reordering is a MODE, not an always-live affordance: a "Reorder" button above
  the list toggles `.table-wrap.is-reordering`, which is what reveals the handles. A grip
  that is always live on a list you scroll with your thumb collects grabs you didn't
  mean. Entering the mode also drops the stock toggle and the row actions, which removes
  the mis-tap targets a drag crosses and roughly halves the card (about 160px to 74px),
  so far more of the list is reachable without scrolling mid-drag; the flavor name goes
  `pointer-events: none` for the same reason. `useEffect` clears the mode whenever
  `canReorder` goes false, so filtering can't strand a "Done" button over a list that no
  longer drags. Desktop ignores all of it and shows the handles permanently — every
  `.is-reordering` rule lives inside the 700px media query.
- The handle is 40x48 in that mode, and `touch-action: none` is scoped to the handle
  alone, so a drag starting on it moves the row while every other part of the card still
  scrolls the page.
- Overlay scroll-lock is reference-counted in `ui/Dialog.jsx`. It has to be: the delete
  confirm opens on top of the editor drawer, and per-instance save/restore stranded
  `<html>` at `overflow: hidden` with no dialog open, depending on teardown order.
- Uploaded photos: see "Publishing" (stored in Firestore). The demo instead keeps a 1000px
  data URL in its ~5 MB localStorage. If the client ever moves to Blaze, Cloud Storage
  would be the conventional home, but nothing needs it at ~30 flavors.
- The Corporate Gifts screen (added 2026-09-08) edits `CORPORATE_TIERS` — the gift
  package ladder in `src/components/Corporate.jsx`. Records are
  `{ id, name, size, blurb, price }`; `size` and `price` stay FREE TEXT ("from $42")
  because the site prints them verbatim and real corporate jobs are quoted by email.
  Only the packages are editable — the section's heading, lede, footnote and photo are
  still hard-coded in the component.
- Packages reorder with the same `useDragSort` handle the flavors table uses, including
  the phone-only "Reorder" mode and the keyboard fallback. What does NOT carry over is
  grouping: `Corporate.jsx` prints the tiers in plain array order, so there is no
  boundary for a drag to promise across and `bounds` is left unset. `reorderPackages` is
  correspondingly plain — the dragged order IS the stored order, with none of the
  slot-refilling `reorderFlavors` needs.
- Shows are deliberately NOT drag-reorderable (asked and confirmed 2026-09-08). They have
  no stored manual order at all: `events.list()` sorts by date on read and DataContext
  re-sorts on create/update. Adding drag would mean introducing a manual order that
  competes with the date sort; the published snapshot is date-sorted too.
- `localAdapter.load()` BACKFILLS a stored blob that predates a collection instead of
  discarding it. The shape guard only checks `flavors`/`events`, so a browser holding a
  pre-packages `fff-admin/v1` blob passes it and would then hand the screen an undefined
  array. Any future collection has to be added to that backfill list too — `pricing` is
  there already but checked separately, since it is an object and `Array.isArray` would
  call a perfectly good record missing.
- The Pricing screen (added 2026-09-28) edits `{ squarePrice, boxPrice, shippingFee }` —
  plain dollars, matching `SQUARE_PRICE`/`BOX_PRICE` in `flavors.js` and `SHIPPING_FEE` in
  `checkout.js`. LIVE since 2026-10-06: a save is published like any other edit and then
  drives both the page and the charge. Rules shape-check it, `validatePricing` runs again in
  the build, and a page left open across a change is stopped at checkout (`expectedTotal`).
- Prices are deliberately GLOBAL, not per-flavor: every square sells for the same price,
  and a mixed six-pack would need a pricing rule (flat? cheapest free? sum minus one?) that
  nobody has decided. Don't add a per-flavor price field without settling that first.
