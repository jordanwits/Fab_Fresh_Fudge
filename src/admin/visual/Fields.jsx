import { useState, useSyncExternalStore } from 'react'
import Button from '../ui/Button.jsx'
import Icon from '../ui/Icon.jsx'
import { Switch, TextArea, TextInput } from '../ui/Field.jsx'
import { thumbSrc } from '../lib/photo.js'
import { insertAt, moveAt, removeAt, setField } from './draft.js'
import { getAt, idsOf, isImage, isPlainObject, newId } from './paths.js'
import { RICH_TIP, fieldLabel, hintAt, newItem } from './schema.js'

/**
 * Form fields for any part of the draft, built from its shape: the value at
 * `path` in document `docKey` decides the control (text, long text, date,
 * stars, switch, photo, a group of fields, a list). Names and help come
 * from schema.js. Used by the popover (one field) and the side panels (a
 * section, a list, a whole document). Every change goes straight into the
 * draft, so the page shows it as it is typed.
 */

export const useDraft = (store) => useSyncExternalStore(store.subscribe, store.getState)

export default function Fields({ store, docKey, path, pickPhoto, bare = false }) {
  const state = useDraft(store)
  const value = getAt(state.value[docKey], path)
  if (value === undefined) return null
  return (
    <div className="ve-fields">
      <Node store={store} docKey={docKey} path={path} value={value} pickPhoto={pickPhoto} top bare={bare} />
    </div>
  )
}

function Node({ store, docKey, path, value, pickPhoto, top = false, bare = false }) {
  const hint = hintAt(docKey, path)
  if (hint.type === 'hidden') return null
  const label = fieldLabel(docKey, path, value)
  const set = (next) => store.update((s) => setField(s, docKey, path, next))
  const shared = { store, docKey, pickPhoto }

  if (isImage(value)) {
    return (
      <PhotoField
        label={label}
        value={value}
        plain={hint.plainPhoto}
        onPick={() => pickPhoto(docKey, path)}
        onAlt={(alt) => store.update((s) => setField(s, docKey, [...path, 'alt'], alt))}
      />
    )
  }

  if (Array.isArray(value)) {
    return <ListField {...shared} path={path} value={value} label={label} hint={hint} showLabel={!top} />
  }

  if (isPlainObject(value)) {
    const children = Object.keys(value).map((key) => (
      <Node key={key} {...shared} path={[...path, key]} value={value[key]} />
    ))
    if (top) return children
    return (
      <fieldset className="ve-group">
        <legend>{label}</legend>
        {children}
      </fieldset>
    )
  }

  if (typeof value === 'boolean') {
    return <Switch checked={value} onChange={set} label={label} description={hint.help} />
  }

  if (hint.type === 'stars') {
    return (
      <div className="field">
        <div className="field__top">
          <span className="field__label">{label}</span>
        </div>
        <div className="ve-stars" role="group" aria-label={label}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              className={`ve-star${n <= value ? ' is-on' : ''}`}
              aria-pressed={n === value}
              aria-label={`${n} ${n === 1 ? 'star' : 'stars'}`}
              onClick={() => set(n)}
            >
              ★
            </button>
          ))}
        </div>
      </div>
    )
  }

  if (typeof value === 'number') {
    return (
      <TextInput
        label={label}
        hint={hint.help}
        type="number"
        value={String(value)}
        onChange={(e) => set(Number(e.target.value) || 0)}
      />
    )
  }

  // text
  const help = hint.type === 'rich' ? [hint.help, RICH_TIP].filter(Boolean).join(' ') : hint.help
  // A one-field popover names itself in its title bar; no second label needed.
  const shownLabel = bare ? <span className="visually-hidden">{label}</span> : label
  if (hint.type === 'long' || hint.type === 'rich' || value.length > 70 || value.includes('\n')) {
    return (
      <TextArea
        label={shownLabel}
        hint={help}
        value={value}
        rows={Math.min(8, Math.max(3, Math.ceil(value.length / 44)))}
        onChange={(e) => set(e.target.value)}
      />
    )
  }
  return (
    <TextInput
      label={shownLabel}
      hint={help}
      type={hint.type === 'date' ? 'date' : hint.type === 'email' ? 'email' : hint.type === 'url' ? 'url' : 'text'}
      value={value}
      onChange={(e) => set(e.target.value)}
    />
  )
}

function PhotoField({ label, value, plain, onPick, onAlt }) {
  return (
    <div className="ve-photo">
      <div className="field__top">
        <span className="field__label">{label}</span>
      </div>
      <div className="ve-photo__row">
        <img src={thumbSrc(value.src)} alt="" />
        <Button size="sm" icon="image" onClick={onPick}>
          Change photo
        </Button>
      </div>
      {plain ? null : (
        <TextInput
          label="Describe the photo"
          hint="Read aloud to people who can't see it, and shown if it doesn't load."
          value={value.alt}
          onChange={(e) => onAlt(e.target.value)}
        />
      )}
    </div>
  )
}

function ListField({ store, docKey, path, value, label, hint, pickPhoto, showLabel }) {
  const ids = idsOf(value)
  const noun = hint.itemNoun || 'item'
  const texts = value.every((v) => typeof v === 'string')
  const [open, setOpen] = useState(null)

  const add = () => {
    const id = newId()
    store.update((s) => insertAt(s, docKey, path, value.length, newItem(docKey, path), id))
    setOpen(id)
  }

  return (
    <div className="ve-list">
      {showLabel ? <p className="field__label">{label}</p> : null}
      {hint.help ? <p className="field__hint">{hint.help}</p> : null}

      {value.length === 0 ? <p className="ve-list__empty">None yet.</p> : null}

      <ul className="ve-list__items">
        {value.map((item, i) => {
          const itemPath = [...path, i]
          const tools = (
            <span className="ve-list__tools">
              {hint.sorted || hint.pinned?.(item) ? null : (
                <>
                  <Button
                    variant="quiet"
                    size="sm"
                    icon="chevronUp"
                    aria-label={`Move this ${noun} earlier`}
                    disabled={i === 0}
                    onClick={() => store.update((s) => moveAt(s, docKey, path, i, i - 1))}
                  />
                  <Button
                    variant="quiet"
                    size="sm"
                    icon="chevronDown"
                    aria-label={`Move this ${noun} later`}
                    disabled={i === value.length - 1}
                    onClick={() => store.update((s) => moveAt(s, docKey, path, i, i + 1))}
                  />
                </>
              )}
              <Button
                variant="quiet"
                size="sm"
                icon="trash"
                aria-label={`Remove this ${noun}`}
                onClick={() => store.update((s) => removeAt(s, docKey, path, i))}
              />
            </span>
          )

          if (texts) {
            return (
              <li key={ids[i]} className="ve-list__line">
                <input
                  className="input"
                  aria-label={`${noun} ${i + 1}`}
                  value={item}
                  onChange={(e) => store.update((s) => setField(s, docKey, itemPath, e.target.value))}
                />
                {tools}
              </li>
            )
          }

          const isOpen = open === ids[i]
          return (
            <li key={ids[i]} className={`ve-list__card${isOpen ? ' is-open' : ''}`}>
              <div className="ve-list__head">
                <button
                  type="button"
                  className="ve-list__toggle"
                  aria-expanded={isOpen}
                  onClick={() => setOpen(isOpen ? null : ids[i])}
                >
                  <Icon name={isOpen ? 'chevronDown' : 'chevronRight'} size={16} />
                  <span>{fieldLabel(docKey, itemPath, item)}</span>
                </button>
                {tools}
              </div>
              {isOpen ? (
                <div className="ve-list__body">
                  <Node store={store} docKey={docKey} path={itemPath} value={item} pickPhoto={pickPhoto} top />
                </div>
              ) : null}
            </li>
          )
        })}
      </ul>

      <Button size="sm" icon="plus" onClick={add}>
        Add a {noun}
      </Button>
    </div>
  )
}
