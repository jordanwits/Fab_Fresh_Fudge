import Button from '../ui/Button.jsx'

/**
 * Fields beside the page, for things that can't be typed in place: a show's
 * dates, the prices, a whole list. Not a modal: the page stays live next to
 * it and shows each change as it is made. It sits under the toolbar, so Save
 * stays reachable.
 */
export default function SidePanel({ title, subtitle, onClose, children }) {
  return (
    <aside className="ve-panel" aria-label={title}>
      <header className="ve-panel__head">
        <div>
          <h2>{title}</h2>
          {subtitle ? <p>{subtitle}</p> : null}
        </div>
        <Button variant="quiet" icon="close" aria-label="Close" onClick={onClose} />
      </header>
      <div className="ve-panel__body">{children}</div>
    </aside>
  )
}
