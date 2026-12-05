/**
 * Visual-editor annotations. Spread these onto rendered elements so the
 * dashboard's click-on-the-page editor (src/admin/visual/) can map what was
 * clicked back to the content it came from. Pure and always emitted: the
 * attributes are inert for visitors.
 *
 * Paths are `<doc>.<segments joined by dots>`, list positions as plain
 * numbers. The docs are the editor's four: `site` (src/data/siteDefaults.js),
 * `events.items`, `packages.items`, `comingSoon.flavors`.
 *
 * - cms(path)      on the innermost element whose ENTIRE visible text is one
 *                  string or number field (or on the <img> of a photo field).
 *                  Wrap the text in a <span> where no element fits.
 * - cmsItem(path)  on the root element of each rendered list item. The last
 *                  segment is the item's position IN THE STORED LIST, so carry
 *                  the original index through any filter or sort.
 * - cmsGroup(path) on something that can't be typed into in place (icon
 *                  links, a date chip, a joined-up list): a click
 *                  opens that object's fields in the side panel.
 * - cmsLock(name)  on content the visual editor must NOT edit. A click there
 *                  points the editor at the right dashboard tab instead.
 *                  `flavors` and `pricing` exist.
 *
 * Never annotate the same field twice on one ancestor chain.
 */
export const cms = (path) => ({ 'data-cms': path })
export const cmsItem = (path) => ({ 'data-cms-item': path })
export const cmsGroup = (path) => ({ 'data-cms-group': path })
export const cmsLock = (name) => ({ 'data-cms-lock': name })
