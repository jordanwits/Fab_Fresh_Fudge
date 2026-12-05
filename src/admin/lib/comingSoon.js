/**
 * The "Coming soon" note under the flavor case: a plain list of flavor names.
 *
 * Plain text on purpose, not tied to the catalog: it names flavors that aren't
 * in the dashboard at all yet (Maple Pecan), and hidden or sold-out flavors
 * aren't necessarily coming back soon.
 *
 * Shared by the screen, both adapters and scripts/build-content.mjs, so the
 * same limits apply wherever a list is checked. Plain ESM, no Vite-only
 * imports: Node loads this file too.
 */

export const COMING_SOON_MAX_NAMES = 20
export const COMING_SOON_MAX_LENGTH = 40

/** Textarea text -> names: one per line, trimmed, blank lines dropped. */
export function parseComingSoon(text) {
  return String(text ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/\s+/g, ' '))
    .filter(Boolean)
}

/** The first problem with a list of names, or null if it's fine. */
export function validateComingSoon(names) {
  if (!Array.isArray(names)) return 'The coming-soon list is missing.'
  if (names.length > COMING_SOON_MAX_NAMES) {
    return `Keep it to ${COMING_SOON_MAX_NAMES} flavors or fewer (this has ${names.length}).`
  }
  for (const name of names) {
    if (typeof name !== 'string' || !name.trim()) return 'Every line needs a flavor name.'
    if (name.length > COMING_SOON_MAX_LENGTH) {
      return `“${name.slice(0, 24)}…” is too long. Keep each name to ${COMING_SOON_MAX_LENGTH} characters or fewer.`
    }
  }
  return null
}
