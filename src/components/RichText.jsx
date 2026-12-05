import { useContent, tokensFor } from '../data/live.js'

/**
 * An editable sentence, rendered: {tokens} filled in, *words* in italics and
 * [words](link) as a link. Anything that doesn't parse is printed as typed, so
 * a stray star or bracket in the dashboard can't break the page.
 */

const PARTS = /(\[[^\]\n]+\]\([^)\s]+\)|\*[^*\n]+\*)/g
// A link typed in the dashboard may only go somewhere ordinary.
const SAFE_LINK = /^(#|\/|https?:\/\/|mailto:|tel:)/i

export function fillTokens(text, tokens) {
  return String(text ?? '').replace(/\{(\w+)\}/g, (whole, key) =>
    Object.prototype.hasOwnProperty.call(tokens, key) ? tokens[key] : whole
  )
}

export default function RichText({ text }) {
  const tokens = tokensFor(useContent())
  // Tokens inside a link's address are filled before the pieces are split, so
  // [our Facebook page]({facebook}) works.
  const filled = fillTokens(text, tokens)

  return filled.split(PARTS).map((part, i) => {
    const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(part)
    if (link && SAFE_LINK.test(link[2])) {
      return (
        <a key={i} href={link[2]}>
          {link[1]}
        </a>
      )
    }
    if (/^\*[^*]+\*$/.test(part)) return <em key={i}>{part.slice(1, -1)}</em>
    return part
  })
}
