/**
 * Every editable word and photo on the page that isn't a flavor, a show, a
 * gift package or a price, as the site reads with nothing saved.
 *
 * The dashboard's visual editor stores edits in Firestore `content/site`;
 * scripts/build-content.mjs lays that document over these defaults and
 * publishes the result as `CONTENT.site`. To add an editable field: add its key
 * and current wording here, render it from `useContent().site` in the
 * component with `cms('site.<path>')` on its element (src/lib/cms.js), and give
 * it a label in src/admin/visual/schema.js.
 *
 * Text that goes through <RichText> understands three things:
 *   *words*          italics
 *   [words](link)    a link; the link may be a {token}
 *   {token}          {squarePrice} {boxPrice} {shippingSeason} {email}
 *                    {instagram} {facebook}
 *
 * Plain ESM with no imports: Node (the build script) loads this file too.
 */

export const SITE_DEFAULTS = {
  // The menu's six links, in page order. The top bar, the phone menu and the
  // footer all print these, so they can never disagree. Where each one goes
  // is fixed in code (src/data/nav.js); only the words are editable.
  nav: {
    shop: 'Shop',
    build: 'Build a Box',
    story: 'Our Story',
    reviews: 'Reviews',
    events: 'Events',
    corporate: 'Corporate Gifts',
  },
  header: {
    cta: 'Order fudge',
    menuCta: 'Build your six-pack',
  },
  hero: {
    heading: 'Real fudge, shipped straight to your door.',
    lede:
      'Real butter, real cream, real Mexican vanilla, and a huge variety of flavors, ' +
      'crafted in our commercial kitchen, cut thick off the slab and shipped fresh to your door.',
    primaryButton: 'Shop the flavor case',
    secondaryButton: 'Build your six-pack',
    scrollLabel: 'Cut fresh, every batch',
    image: { src: '/images/hero-shasta.jpg', alt: '' },
  },
  shop: {
    heading: 'The flavor case',
    intro:
      'Every square is cut from a slab we stirred ourselves. Add your favorites to the cart ' +
      'one at a time, or drop six into a [Build-a-Box](#build-a-box) and save.',
    comingSoonHeading: 'Coming soon',
    comingSoonNote:
      'Stay tuned, and comment on [our Facebook page]({facebook}) with your suggestions and favorites.',
  },
  banner: {
    heading: 'Want fewer than six?',
    text:
      'Single squares are {squarePrice} each. Scroll up to the flavor case and add as many ' +
      'as you like to your cart.',
    button: 'Shop single squares',
  },
  build: {
    heading: 'Build a Box',
    lede:
      'Six thick-cut squares, any flavors you like, even six of the same one. Each square is ' +
      'approximately a quarter pound of fudge. We cut them fresh, tuck them in parchment, and ' +
      'ship them in our signature box.',
    pickerTitle: 'Tap a flavor to drop it in',
    finePrint:
      'Mint flavors are bold, so we ship them in their own box to keep the others true. ' +
      'We ship {shippingSeason}, while the weather is kind to fudge.',
  },
  story: {
    kicker: 'Our story · Est. 2022',
    heading: 'Meet the Ragles, *your fudge family*',
    photo: {
      src: '/images/OurStory.webp',
      alt: 'Bryan and Becca Ragle, the family behind Fab Fresh Fudge',
    },
    badge: 'Est. 2022',
    quote: 'We love what we do and enjoy sharing our quality products with all of you.',
    sign: '— Team Ragle',
    paragraphs: [
      'Fab Fresh Fudge is the Ragle family’s fourth act. Bryan & Becca took it on in 2022, ' +
        'rolled up their sleeves, and haven’t looked back since.',
      'You may already know us. Over the years we’ve sold Cutco cutlery and doTERRA oils, and ' +
        'we still run Best Tutors Ever. Some folks call us “seasoned entrepreneurs.” Mostly we ' +
        'just love good work and good people, which these days means stirring small batches of ' +
        'fudge and packing up for fairs and markets across Northern California, Southern Oregon ' +
        '& Northern Nevada.',
      'Every batch is cut fresh, never mass-produced, and made the way fudge should be: by ' +
        'hand, with real ingredients, by folks who will probably hand it to you themselves. We ' +
        'can’t wait to share it with you.',
    ],
  },
  // Real quotes the client supplied; they came without names.
  reviews: {
    items: [
      {
        quote:
          'Very nice fresh fudge. I love going to the trade show, everyone is always so very helpful.',
        stars: 5,
        featured: true,
      },
      {
        quote: "Fudge is delish! It's one of the stops my granddaughter and I always make.",
        stars: 5,
        featured: false,
      },
      { quote: 'Terrific fudge. My whole group bought one square each!!!', stars: 5, featured: false },
      { quote: 'Great service and great fudge. Thank you.', stars: 5, featured: false },
    ],
  },
  events: {
    heading: 'Upcoming shows',
    intro:
      'The fudge tastes best with a paper bag and a sunny afternoon. Come say hi, samples are always free.',
    empty:
      'No shows on the calendar right now. New dates go up here first, and on [Instagram]({instagram}).',
    note:
      'Booking us for your festival or market? [Get in touch](mailto:{email}?subject=Event%20inquiry).',
  },
  corporate: {
    heading: 'Corporate gifts that are actually eaten & enjoyed',
    lede:
      'Skip the branded water bottle. Send clients and teams a box of hand-stirred fudge with ' +
      'your logo on the ribbon. We handle the packing and the shipping list.',
    button: 'Request a quote',
    footnote: 'Volume pricing from 10+ boxes · nationwide shipping',
    photo: {
      src: '/images/corporate.jpg',
      alt: 'Dark gift boxes tied with gold ribbon, ready to ship',
    },
  },
  footer: {
    blurb:
      'Small-batch fudge, hand-stirred and shipped fresh. Find us online or under the striped ' +
      'tent at a fair near you.',
    contactHeading: 'Say hello',
    contactNote: 'Questions about an order, an event, or a flavor idea? We read everything.',
  },
  // Harvested from the client's old Square store (their own contact + socials).
  contact: {
    email: 'fabfreshfudge@gmail.com',
    instagram: 'https://www.instagram.com/fabfreshfudge',
    facebook: 'https://www.facebook.com/fabfreshfudge',
  },
}

/** The top-level keys of the site document; firestore.rules lists the same ones. */
export const SITE_KEYS = Object.keys(SITE_DEFAULTS)

const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v)

/**
 * `stored` laid over `def`, keeping the defaults' shape: a missing or
 * wrong-typed value falls back to the default, unknown keys are dropped, and a
 * stored list replaces the default list whole (each item shaped like the
 * default list's first item). So a half-written or older document can never
 * hand a component something it can't render.
 */
export function mergeOver(def, stored) {
  if (Array.isArray(def)) {
    if (!Array.isArray(stored)) return def
    const template = def[0]
    if (isObject(template)) {
      return stored.filter(isObject).map((item) => mergeOver(template, item))
    }
    return stored.filter((item) => typeof item === typeof (template ?? ''))
  }
  if (isObject(def)) {
    if (!isObject(stored)) return def
    const out = {}
    for (const key of Object.keys(def)) out[key] = mergeOver(def[key], stored[key])
    return out
  }
  return typeof stored === typeof def ? stored : def
}

export const mergeSite = (stored) => mergeOver(SITE_DEFAULTS, stored)
