// Vercel function: POST /api/square-webhook, Square's payment notifications.
// Emails the shop when a website order is paid. All of the work lives in
// server/orderEmail.js; see .env.example for the variables it needs.

import { handleSquareWebhook } from '../server/orderEmail.js'

export const config = { maxDuration: 30 }

export default {
  fetch(request) {
    return handleSquareWebhook(request, process.env)
  },
}
