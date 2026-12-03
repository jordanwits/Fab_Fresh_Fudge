/**
 * Search-engine files, built from the same published snapshot as the page.
 *
 * - `%SITE_URL%` in index.html becomes the site's full address. Link previews
 *   and the canonical link need full addresses.
 * - A JSON-LD block (schema.org) goes into the page head. It describes the
 *   business, the website and the flavor list with the current square price
 *   and stock, so it can't drift from what the page shows.
 * - robots.txt and sitemap.xml are emitted into dist/ on build.
 *
 * The address comes from Vercel's VERCEL_PROJECT_PRODUCTION_URL, a system
 * variable on every Vercel build: fab-fresh-fudge.vercel.app until a custom
 * domain is attached, then that domain. It is read at BUILD time, so after
 * attaching fabfreshfudge.com the site needs a redeploy. Local builds fall
 * back to the real domain.
 */
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const CONTENT_FILE = 'src/data/generated/content.js'

// Kept in step with CONTACT in src/data/site.js. Not imported from there
// because that module imports the generated snapshot through Vite's resolver.
const EMAIL = 'fabfreshfudge@gmail.com'
const SOCIAL = [
  'https://www.instagram.com/fabfreshfudge',
  'https://www.facebook.com/fabfreshfudge',
]

function siteUrlFromEnv() {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL || 'fabfreshfudge.com'
  return `https://${host.replace(/^https?:\/\//, '').replace(/\/+$/, '')}`
}

async function loadContent(root) {
  const file = path.resolve(root, CONTENT_FILE)
  if (!fs.existsSync(file)) return null
  // The query defeats Node's module cache, so a dev server picks up a fresh
  // snapshot after `node scripts/build-content.mjs --dev`.
  const mod = await import(`${pathToFileURL(file).href}?t=${fs.statSync(file).mtimeMs}`)
  return mod.default
}

// Flavor images are site paths (/images/..., /api/photo?id=...). encodeURI
// handles the spaces in a few file names without touching the query string.
const absolute = (site, p) => (p ? site + encodeURI(p) : undefined)

function structuredData(site, content) {
  const org = {
    '@type': 'Organization',
    '@id': `${site}/#business`,
    name: 'Fab Fresh Fudge',
    alternateName: 'Fabulous Fudge',
    url: `${site}/`,
    logo: absolute(site, '/images/Logos/Fab Fresh Color.png'),
    image: `${site}/og-image.jpg`,
    email: EMAIL,
    foundingDate: '2022',
    description:
      'Handmade fudge from the Ragle family in Northern California, made with real butter, real cream and real Mexican vanilla.',
    sameAs: SOCIAL,
  }

  if (content) {
    const price = String(content.pricing.squarePrice)
    org.hasOfferCatalog = {
      '@type': 'OfferCatalog',
      name: 'Fudge flavors',
      itemListElement: content.flavors.map((f) => ({
        '@type': 'Offer',
        price,
        priceCurrency: 'USD',
        availability: f.soldOut ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock',
        url: `${site}/#shop`,
        itemOffered: {
          '@type': 'Product',
          name: `${f.name} Fudge`,
          description: f.desc || undefined,
          image: absolute(site, f.img),
          brand: { '@id': `${site}/#business` },
        },
      })),
    }
  }

  const website = {
    '@type': 'WebSite',
    '@id': `${site}/#website`,
    name: 'Fab Fresh Fudge',
    url: `${site}/`,
    publisher: { '@id': `${site}/#business` },
  }

  // `<` is escaped so no string in the data can close the script tag early.
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': [org, website] }).replace(
    /</g,
    '\\u003c'
  )
}

function robots(site) {
  return [
    'User-agent: *',
    'Disallow: /admin/',
    'Disallow: /api/',
    // Flavor photos uploaded through the dashboard are served from here.
    'Allow: /api/photo',
    '',
    `Sitemap: ${site}/sitemap.xml`,
    '',
  ].join('\n')
}

const xml = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

function sitemap(site, content) {
  const images = [
    { loc: `${site}/og-image.jpg`, title: 'Fab Fresh Fudge' },
    ...(content?.flavors ?? [])
      .filter((f) => f.img)
      .map((f) => ({ loc: absolute(site, f.img), title: `${f.name} fudge` })),
  ]
  const lastmod = content?.builtAt ? content.builtAt.slice(0, 10) : new Date().toISOString().slice(0, 10)
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
  <url>
    <loc>${xml(`${site}/`)}</loc>
    <lastmod>${lastmod}</lastmod>
${images.map((i) => `    <image:image><image:loc>${xml(i.loc)}</image:loc></image:image>`).join('\n')}
  </url>
</urlset>
`
}

export default function seo() {
  const site = siteUrlFromEnv()
  let root = process.cwd()
  return {
    name: 'seo',
    configResolved(config) {
      root = config.root
    },
    // 'pre': Vite parses <link href> in its own HTML step and throws on a bare
    // `%SITE_URL%`, so the address has to be in place before that.
    transformIndexHtml: {
      order: 'pre',
      async handler(html, ctx) {
        let out = html.replaceAll('%SITE_URL%', site)
        // The staff dashboard is noindex and gets no structured data.
        // Matched on the file, not ctx.path: dev reports `/` where build says `/index.html`.
        if (!/[\\/]admin[\\/]index\.html$/.test(ctx.filename)) {
          const ld = structuredData(site, await loadContent(root))
          // The LAST </head>: a comment earlier in the head may mention the tag,
          // and inserting there once hid the whole block inside that comment.
          const at = out.lastIndexOf('</head>')
          if (at === -1) throw new Error('seo: index.html has no </head>')
          out =
            out.slice(0, at) +
            `  <script type="application/ld+json">${ld}</script>\n  ` +
            out.slice(at)
        }
        return out
      },
    },
    async generateBundle() {
      const content = await loadContent(root)
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: robots(site) })
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemap(site, content) })
    },
  }
}
