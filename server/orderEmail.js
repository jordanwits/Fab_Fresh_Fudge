/**
 * New-order email: Square tells us a website order was paid, we email the shop.
 *
 * Square calls POST /api/square-webhook for every payment on the account,
 * including sales rung up at markets and the mall. This handler:
 *   1. checks Square's signature, so nobody else can make it send email;
 *   2. keeps only payment events for website payments (the payment note
 *      checkout puts on every payment link, PAYMENT_NOTE) that went through;
 *   3. fetches the order from Square for the items, the box flavors, shipping
 *      and the ship-to address;
 *   4. claims the order, so it is emailed once (see claimOrder);
 *   5. emails it to the shop through Resend.
 *
 * Both payment.created and payment.updated are handled. Square's Sandbox
 * panel reports only payment.updated for a payment-link checkout, and
 * payment.updated also fires again later (fee details, refunds), so neither
 * event alone means "one per order". The claim is what does.
 *
 * Why not Web3Forms (used by the quote form): its free plan only accepts
 * messages sent from a visitor's browser. Sending from a server needs a paid
 * plan and a fixed server IP, which Vercel functions don't have, and a
 * notification has to come from the server because the buyer may never come
 * back to the site after paying.
 *
 * Same shape as server/checkout.js: web-standard Request in, Response out.
 * Square retries a delivery that doesn't get a 2xx, so a failed email answers
 * 5xx to get another try, and anything deliberately ignored answers 200.
 *
 * Environment:
 *   SQUARE_WEBHOOK_SIGNATURE_KEY  from the webhook subscription in Square's
 *                                 Developer Console; secret
 *   SQUARE_WEBHOOK_URL            optional; the exact notification URL entered
 *                                 there. Square signs URL + body, so it must
 *                                 match character for character. Defaults to
 *                                 this request's own address.
 *   SQUARE_ACCESS_TOKEN,
 *   SQUARE_LOCATION_ID,
 *   SQUARE_ENVIRONMENT            the same ones checkout uses, to read the order
 *   RESEND_API_KEY                secret; from the Resend account
 *   ORDER_EMAIL_TO                optional; defaults to the shop's inbox
 *   ORDER_EMAIL_FROM              optional; defaults to Resend's shared sender,
 *                                 which can only deliver to the address that
 *                                 owns the Resend account. Set it to an address
 *                                 on a domain verified in Resend to use any
 *                                 other recipient.
 */

import { createHmac, timingSafeEqual } from 'node:crypto'
import { PAYMENT_NOTE, SQUARE_VERSION, readConfig } from './checkout.js'

const RESEND_ENDPOINT = 'https://api.resend.com/emails'
const DEFAULT_TO = 'fabfreshfudge@gmail.com'
const DEFAULT_FROM = 'Fab Fresh Fudge website <onboarding@resend.dev>'
const MAX_BODY_CHARS = 256_000
const TIMEOUT_MS = 10_000

// A card that's approved or charged is an order to fill. PENDING covers
// methods that settle later (bank transfers); FAILED and CANCELED never ship.
const SHIPPABLE = new Set(['APPROVED', 'COMPLETED', 'PENDING'])
const PAYMENT_EVENTS = new Set(['payment.created', 'payment.updated'])

function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  })
}

/** Square signs `notification URL + raw body` with HMAC-SHA256, base64. */
export function signatureIsValid({ body, signature, url, key }) {
  if (!signature || !key) return false
  const expected = createHmac('sha256', key).update(url + body).digest()
  let given
  try {
    given = Buffer.from(signature, 'base64')
  } catch {
    return false
  }
  return given.length === expected.length && timingSafeEqual(given, expected)
}

const dollars = (m) => (m && typeof m.amount === 'number' ? `$${(m.amount / 100).toFixed(2)}` : '')

function describeAddress(a) {
  if (!a) return []
  const cityLine = [a.locality, a.administrative_district_level_1].filter(Boolean).join(', ')
  return [
    a.address_line_1,
    a.address_line_2,
    a.address_line_3,
    [cityLine, a.postal_code].filter(Boolean).join(' '),
    a.country && a.country !== 'US' ? a.country : '',
  ].filter(Boolean)
}

/** Everything the email needs, pulled from the order with the payment as backup. */
export function summarize(order, payment) {
  const shipment = order?.fulfillments?.find((f) => f.type === 'SHIPMENT')?.shipment_details
  const recipient = shipment?.recipient ?? {}
  const address = recipient.address ?? payment?.shipping_address

  const fromAddress = [address?.first_name, address?.last_name].filter(Boolean).join(' ')

  return {
    // Sandbox has sent display_name as a single space, so blank counts as absent.
    name: recipient.display_name?.trim() || fromAddress || 'Website customer',
    email: recipient.email_address || payment?.buyer_email_address || '',
    phone: recipient.phone_number || '',
    address: describeAddress(address),
    items: (order?.line_items ?? []).map((li) => ({
      qty: li.quantity,
      name: li.name,
      total: dollars(li.total_money ?? li.gross_sales_money),
      flavors: (li.modifiers ?? []).map((m) => m.name),
    })),
    charges: (order?.service_charges ?? []).map((sc) => ({
      name: sc.name || 'Shipping',
      total: dollars(sc.total_money ?? sc.applied_money),
    })),
    total: dollars(order?.total_money ?? payment?.total_money),
    status: payment?.status,
    orderId: order?.id ?? payment?.order_id ?? '',
    receiptUrl: payment?.receipt_url ?? '',
  }
}

export function buildEmail(s) {
  const lines = [
    s.status === 'PENDING'
      ? `New website order for ${s.total}. The payment is still PENDING, so wait for it to clear in Square before shipping.`
      : `New website order, paid ${s.total}.`,
    '',
    'Ship to:',
    `  ${s.name}`,
    ...s.address.map((l) => `  ${l}`),
  ]
  if (s.phone) lines.push(`  Phone: ${s.phone}`)
  if (s.email) lines.push(`  Email: ${s.email}`)

  lines.push('', 'Order:')
  if (s.items.length === 0) {
    lines.push("  Square didn't send the item list this time. Open the order in Square to see what to pack.")
  }
  for (const item of s.items) {
    lines.push(`  ${item.qty} x ${item.name}${item.total ? `   ${item.total}` : ''}`)
    if (item.flavors.length) lines.push(`      ${item.flavors.join(', ')}`)
  }
  for (const c of s.charges) lines.push(`  ${c.name}: ${c.total}`)
  lines.push(`  Total: ${s.total}`, '')

  if (s.receiptUrl) lines.push(`Receipt: ${s.receiptUrl}`)
  if (s.orderId) lines.push(`Square order ID: ${s.orderId}`)
  lines.push(
    '',
    'To fill it, open Square Dashboard > Orders. Mark it shipped there and add the tracking number.',
    s.email ? 'Replying to this email goes to the customer.' : ''
  )

  return {
    subject: `New website order: ${s.name}, ${s.total}`,
    text: lines.join('\n').trim() + '\n',
  }
}

async function fetchOrder(config, orderId) {
  const { response, data } = await squareRequest(config, 'GET', `/v2/orders/${encodeURIComponent(orderId)}`)
  if (!response.ok || !data?.order) {
    throw new Error(`Square order lookup HTTP ${response.status}: ${JSON.stringify(data?.errors ?? data)}`)
  }
  return data.order
}

/**
 * The order metadata key that says the shop has been emailed: a timestamp once
 * sent, or RETRY when a send failed and the next delivery should try again.
 */
export const EMAILED_FLAG = 'website_order_emailed'
const RETRY = 'retry'

async function squareRequest(config, method, path, body) {
  const response = await fetch(`${config.host}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${config.token}`,
      'square-version': SQUARE_VERSION,
      ...(body && { 'content-type': 'application/json' }),
    },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  return { response, data: await response.json().catch(() => null) }
}

/**
 * Marks the order as emailed and reports whether THIS delivery won it.
 *
 * The write carries the order's version, so when two payment events arrive
 * together only one update succeeds; the other gets VERSION_MISMATCH and
 * stands down. Returns the updated order (for its new version), or null when
 * the order was already claimed.
 */
async function claimOrder(config, order) {
  const flag = order.metadata?.[EMAILED_FLAG]
  if (flag && flag !== RETRY) return null
  const { response, data } = await squareRequest(config, 'PUT', `/v2/orders/${encodeURIComponent(order.id)}`, {
    order: {
      location_id: order.location_id,
      version: order.version,
      metadata: { [EMAILED_FLAG]: new Date().toISOString() },
    },
    idempotency_key: crypto.randomUUID(),
  })
  if (response.ok && data?.order) return data.order
  if (data?.errors?.some((e) => e.code === 'VERSION_MISMATCH')) return null
  throw new Error(`Square order update HTTP ${response.status}: ${JSON.stringify(data?.errors ?? data)}`)
}

/**
 * Hands the claim back when the email failed, so Square's retry can send it.
 * Sets the flag to RETRY rather than clearing it: clearing a metadata key
 * through fields_to_clear made Square answer INTERNAL_SERVER_ERROR in
 * Sandbox (2026-12-03), while an ordinary metadata update works.
 */
async function releaseOrder(config, order) {
  const { response, data } = await squareRequest(config, 'PUT', `/v2/orders/${encodeURIComponent(order.id)}`, {
    order: {
      location_id: order.location_id,
      version: order.version,
      metadata: { [EMAILED_FLAG]: RETRY },
    },
    idempotency_key: crypto.randomUUID(),
  })
  if (!response.ok) {
    console.error(
      `[order-email] Could not release order ${order.id}; it will not be emailed again:`,
      JSON.stringify(data?.errors ?? data)
    )
  }
}

async function sendEmail(env, { subject, text, replyTo }) {
  const response = await fetch(RESEND_ENDPOINT, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${env.RESEND_API_KEY.trim()}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      from: env.ORDER_EMAIL_FROM?.trim() || DEFAULT_FROM,
      to: (env.ORDER_EMAIL_TO?.trim() || DEFAULT_TO).split(',').map((a) => a.trim()),
      subject,
      text,
      ...(replyTo && { reply_to: replyTo }),
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })
  const data = await response.json().catch(() => null)
  if (!response.ok || !data?.id) {
    throw new Error(`Resend HTTP ${response.status}: ${JSON.stringify(data)}`)
  }
  return data.id
}

export async function handleSquareWebhook(request, env = {}) {
  if (request.method !== 'POST') {
    return json(405, { code: 'method_not_allowed' })
  }

  const key = env.SQUARE_WEBHOOK_SIGNATURE_KEY?.trim()
  if (!key) {
    console.error('[order-email] SQUARE_WEBHOOK_SIGNATURE_KEY is not set.')
    return json(503, { code: 'not_configured' })
  }

  const body = await request.text()
  if (body.length > MAX_BODY_CHARS) return json(413, { code: 'too_large' })

  const requestUrl = new URL(request.url)
  const url = env.SQUARE_WEBHOOK_URL?.trim() || `${requestUrl.origin}${requestUrl.pathname}`
  if (!signatureIsValid({ body, signature: request.headers.get('x-square-hmacsha256-signature'), url, key })) {
    console.error(`[order-email] Bad signature (checked against ${url}).`)
    return json(401, { code: 'bad_signature' })
  }

  let event
  try {
    event = JSON.parse(body)
  } catch {
    return json(400, { code: 'bad_request' })
  }

  const payment = event?.data?.object?.payment
  if (!PAYMENT_EVENTS.has(event?.type) || !payment) return json(200, { ignored: 'event type' })
  if (payment.note !== PAYMENT_NOTE) return json(200, { ignored: 'not a website order' })
  if (!SHIPPABLE.has(payment.status)) return json(200, { ignored: `status ${payment.status}` })

  if (!env.RESEND_API_KEY?.trim()) {
    console.error('[order-email] RESEND_API_KEY is not set; order', payment.order_id, 'was not emailed.')
    return json(503, { code: 'not_configured' })
  }

  // Without the order the email still goes out, from the payment alone, rather
  // than leaving the shop with nothing. It can't be claimed then, so a later
  // event for the same payment may send a second copy: better than none.
  let order = null
  let claimed = null
  const config = readConfig(env)
  if (config && payment.order_id) {
    try {
      order = await fetchOrder(config, payment.order_id)
      claimed = await claimOrder(config, order)
      if (!claimed) return json(200, { ignored: 'already emailed' })
    } catch (err) {
      console.error('[order-email]', err.message)
    }
  }

  const summary = summarize(order, payment)
  const email = buildEmail(summary)
  try {
    const id = await sendEmail(env, { ...email, replyTo: summary.email })
    console.log(`[order-email] Emailed order ${summary.orderId} (Resend ${id}).`)
  } catch (err) {
    console.error('[order-email] Could not send:', err.message)
    if (claimed) await releaseOrder(config, claimed)
    return json(502, { code: 'send_failed' })
  }

  return json(200, { ok: true })
}
