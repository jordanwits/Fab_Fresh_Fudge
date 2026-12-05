/*
 * Styles the visual editor puts into the previewed page. Everything is keyed
 * on our own attributes, never on React-owned classes, so a re-render of the
 * page can't strip them.
 */

export const HIDDEN_ATTR = 'data-cms-x-hidden'
export const CLONE_ATTR = 'data-cms-x-clone'
/** Set (and left) on an element we hid for in-place editing, so showing it again can't replay its entrance animation. */
export const SHOWN_ATTR = 'data-cms-x-shown'
export const STYLE_ID = 'cms-x-style'

const BLUE = '#1b6aa5'
const AMBER = '#a8731a'

/*
 * Entrance animations (.hero-rise, the scroll reveals) replay whenever an
 * element is inserted or goes from display:none back to visible, which made
 * edited text vanish for a moment. They finish instantly at their end state
 * instead, as the site does for reduced motion.
 */
const settle =
  'animation-duration: 0s !important; animation-delay: 0s !important; animation-iteration-count: 1 !important; transition: none !important;'

/** Always present: the in-place editor's hide-and-copy mechanics. */
const base = `
[${HIDDEN_ATTR}] { display: none !important; }
[${CLONE_ATTR}], [${CLONE_ATTR}] *, [${SHOWN_ATTR}], [${SHOWN_ATTR}] * { ${settle} }
[${CLONE_ATTR}] {
  outline: 2px solid ${BLUE} !important;
  outline-offset: 3px;
  border-radius: 3px;
  min-width: 2ch;
  white-space: pre-wrap;
  cursor: text;
}
[${CLONE_ATTR}]:empty { display: inline-block; min-width: 6ch; min-height: 1.2em; }
[${CLONE_ATTR}="pending"] { outline-style: dashed !important; cursor: progress; }
`

/** Edit mode only: empty fields stay clickable, editable things say so and hold still. */
const edit = `
[data-cms], [data-cms] *, [data-reveal] { ${settle} }
[data-cms]:not(img):empty {
  display: inline-block;
  min-width: 9em;
  min-height: 1.3em;
  outline: 1.5px dashed ${AMBER};
  outline-offset: 2px;
  border-radius: 3px;
}
[data-cms]:not(img):empty::before {
  content: "Click to add text";
  font: italic 500 14px/1.3 system-ui, sans-serif;
  color: ${AMBER};
}
[data-cms], [data-cms-group], [data-cms-item] { cursor: pointer; }
[data-cms-lock], [data-cms-lock] * { cursor: not-allowed !important; }
`

export const frameCss = (mode) => base + (mode === 'edit' ? edit : '')

/** Inside the overlay's shadow root: outline, label chip, item toolbar, tip. */
export const layerCss = `
:host { all: initial; }
* { box-sizing: border-box; }
.outline {
  position: absolute; pointer-events: none; display: none;
  border: 2px solid ${BLUE}; border-radius: 6px;
  box-shadow: 0 0 0 3px rgb(255 255 255 / .7);
}
.outline.group { border-style: dashed; }
.outline.busy, .outline.lock { border-color: ${AMBER}; border-style: dashed; }
.chip {
  position: absolute; pointer-events: none; display: none; width: max-content; max-width: 340px;
  padding: 3px 9px; border-radius: 999px;
  background: ${BLUE}; color: #fff;
  font: 600 12.5px/1.35 system-ui, -apple-system, "Segoe UI", sans-serif;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  box-shadow: 0 2px 8px rgb(0 0 0 / .18);
}
.chip.busy, .chip.lock { background: ${AMBER}; }
.bar {
  position: absolute; display: none; pointer-events: auto; width: max-content;
  gap: 2px; padding: 3px; border-radius: 999px;
  background: #fff; border: 1px solid #d5dee8;
  box-shadow: 0 4px 14px rgb(20 40 70 / .22);
}
.bar-label {
  align-self: center; max-width: 220px; padding: 0 6px 0 10px;
  color: ${BLUE}; font: 600 12.5px/1.2 system-ui, -apple-system, "Segoe UI", sans-serif;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.bar-label:empty { display: none; }
.bar button {
  all: unset; box-sizing: border-box; cursor: pointer;
  display: inline-flex; align-items: center; justify-content: center; gap: 4px;
  min-width: 36px; height: 36px; padding: 0 8px; border-radius: 999px;
  color: #1d2b3a; font: 600 13px/1 system-ui, -apple-system, "Segoe UI", sans-serif;
}
.bar button:hover { background: #e9f1f8; }
.bar button:focus-visible { outline: 2px solid ${BLUE}; outline-offset: 1px; }
.bar button[disabled] { opacity: .35; cursor: default; background: none; }
.bar button[hidden] { display: none; }
.bar button.danger:hover { background: #fbe1d8; color: #a8462a; }
.bar svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.grip {
  position: absolute; display: none; pointer-events: auto; touch-action: none;
  align-items: center; justify-content: center;
  width: 32px; height: 32px; border-radius: 8px;
  background: #fff; border: 1px solid #d5dee8; color: #1d2b3a;
  box-shadow: 0 4px 14px rgb(20 40 70 / .22);
  cursor: grab;
}
.grip:hover { background: #e9f1f8; }
.grip.dragging { cursor: grabbing; background: ${BLUE}; border-color: ${BLUE}; color: #fff; }
.grip svg { width: 18px; height: 18px; fill: currentColor; }
.tip {
  position: absolute; pointer-events: none; display: none; width: max-content; max-width: min(360px, 90vw);
  padding: 5px 10px; border-radius: 8px;
  background: #1d2b3a; color: #fff;
  font: 500 13px/1.35 system-ui, -apple-system, "Segoe UI", sans-serif;
  box-shadow: 0 2px 10px rgb(0 0 0 / .2);
}
`
