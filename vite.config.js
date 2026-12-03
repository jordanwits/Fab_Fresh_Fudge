import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * Dev-only stand-in for the Vercel functions in api/.
 *
 * Mounts the same host-agnostic handlers at the same paths, so `npm run dev`
 * runs the real flows (Square Sandbox checkout, Web3Forms quote requests,
 * uploaded photos from Firestore) without the Vercel CLI. /api/publish answers
 * 503 here unless DEPLOY_HOOK_URL is in .env.local -- leave it out, or every
 * local edit would rebuild the live site. Each handler loads through Vite's SSR loader on
 * every request, so edits to prices or stock in src/data/ apply without a
 * restart, and .env.local is re-read for the same reason.
 */
const DEV_API = [
  { path: '/api/checkout', module: '/server/checkout.js', handler: 'handleCheckout' },
  { path: '/api/quote', module: '/server/quote.js', handler: 'handleQuote' },
  { path: '/api/photo', module: '/server/photo.js', handler: 'handlePhoto' },
  { path: '/api/publish', module: '/server/publish.js', handler: 'handlePublish' },
]

function apiDev() {
  return {
    name: 'api-dev',
    apply: 'serve',
    configureServer(server) {
      for (const route of DEV_API) {
        server.middlewares.use(route.path, async (req, res) => {
          try {
            const handle = (await server.ssrLoadModule(route.module))[route.handler]
            const env = loadEnv(server.config.mode, server.config.envDir, '')

            const chunks = []
            for await (const chunk of req) chunks.push(chunk)
            const hasBody = req.method !== 'GET' && req.method !== 'HEAD'
            const request = new Request(`http://${req.headers.host}${req.originalUrl}`, {
              method: req.method,
              headers: {
                'content-type': req.headers['content-type'] || '',
                authorization: req.headers.authorization || '',
              },
              body: hasBody ? Buffer.concat(chunks) : undefined,
            })

            const response = await handle(request, env)
            res.statusCode = response.status
            response.headers.forEach((value, name) => res.setHeader(name, value))
            // Bytes, not text: /api/photo answers with a JPEG.
            res.end(Buffer.from(await response.arrayBuffer()))
          } catch (err) {
            server.config.logger.error(`[api-dev ${route.path}] ${err.stack || err}`)
            res.statusCode = 500
            res.setHeader('content-type', 'application/json')
            res.end(JSON.stringify({ code: 'dev_error', message: String(err) }))
          }
        })
      }
    },
  }
}

/**
 * Dev-only endpoint backing src/FocalTool.jsx — remove alongside it.
 *
 * Rewrites the `focal:` line of each flavor in src/data/builtin.js (the
 * built-in catalog; published flavors set their focal point in the dashboard). `apply:
 * 'serve'` keeps it out of the production build entirely. This project has no
 * git history, so it keeps a .bak of the previous contents on every write.
 */
function focalBake() {
  return {
    name: 'focal-bake',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__focal-bake', (req, res, next) => {
        if (req.method !== 'POST') return next()

        let body = ''
        req.on('data', (chunk) => (body += chunk))
        req.on('end', () => {
          const send = (code, obj) => {
            res.statusCode = code
            res.setHeader('content-type', 'application/json')
            res.end(JSON.stringify(obj))
          }

          try {
            const { focal } = JSON.parse(body || '{}')
            if (!focal || typeof focal !== 'object') {
              return send(400, { error: 'missing focal map' })
            }

            // This string is written into source — accept nothing but "N% N%".
            const bad = Object.entries(focal).filter(
              ([id, v]) =>
                !/^[a-z0-9-]+$/.test(id) ||
                typeof v !== 'string' ||
                !/^\d{1,3}% \d{1,3}%$/.test(v)
            )
            if (bad.length) {
              return send(400, {
                error: `rejected malformed entries: ${bad.map(([id]) => id).join(', ')}`,
              })
            }

            const file = path.resolve(__dirname, 'src/data/builtin.js')
            const src = fs.readFileSync(file, 'utf8')
            fs.writeFileSync(`${file}.bak`, src, 'utf8')

            let current = null
            let updated = 0
            const out = src.split(/(?<=\n)/).map((line) => {
              const id = /^\s*id:\s*'([^']+)'/.exec(line)
              if (id) current = id[1]
              const f = /^(\s*)focal:\s*'[^']*',/.exec(line)
              if (f && current && focal[current]) {
                const next = `${f[1]}focal: '${focal[current]}',\n`
                if (next !== line) updated++
                return next
              }
              return line
            })

            fs.writeFileSync(file, out.join(''), 'utf8')
            send(200, {
              message: `${updated} updated in builtin.js (previous contents kept as builtin.js.bak)`,
            })
          } catch (err) {
            send(500, { error: String(err) })
          }
        })
      })
    },
  }
}

/**
 * Fills `%SITE_URL%` in index.html with the site's full address (no trailing
 * slash) for the canonical link and the link-preview tags, which need full
 * addresses. On Vercel that is VERCEL_PROJECT_PRODUCTION_URL, a system variable
 * set on every build: fab-fresh-fudge.vercel.app until a custom domain is
 * attached, then that domain, with no code change. Anywhere else (local
 * builds, dev) it falls back to the real domain.
 */
function siteUrl() {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL || 'fabfreshfudge.com'
  const url = `https://${host.replace(/^https?:\/\//, '').replace(/\/+$/, '')}`
  return {
    name: 'site-url',
    // 'pre': Vite parses <link href> during its own HTML step and throws on a
    // bare `%SITE_URL%`, so the address has to be in place before that.
    transformIndexHtml: {
      order: 'pre',
      handler: (html) => html.replaceAll('%SITE_URL%', url),
    },
  }
}

export default defineConfig({
  plugins: [react(), focalBake(), apiDev(), siteUrl()],
  server: {
    port: Number(process.env.PORT) || 5173,
  },
  build: {
    rollupOptions: {
      // Two entry points. The public landing page is index.html; the staff
      // dashboard is admin/index.html, which Vite serves at /admin/ in dev and
      // builds to dist/admin/index.html. Keeping them separate means the
      // marketing bundle never ships a byte of admin code, and /admin/ resolves
      // to a real file on any static host -- no SPA rewrite rule required.
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        admin: fileURLToPath(new URL('./admin/index.html', import.meta.url)),
      },
    },
  },
})
