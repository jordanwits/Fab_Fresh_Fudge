import { useEffect, useState } from 'react'
import { backend } from '../backend/adapter.js'
import Button from '../ui/Button.jsx'
import Drawer from '../ui/Drawer.jsx'

const when = (iso) =>
  iso
    ? new Date(iso).toLocaleString([], {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      })
    : 'Just now'

/**
 * Earlier saves of everything the visual editor edits. Loading one only
 * changes the draft: the page shows it, and nothing reaches the website until
 * Save & publish is pressed.
 */
export default function HistoryDrawer({ open, onClose, onRestore, onRestoreOriginal }) {
  const [list, setList] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return undefined
    let cancelled = false
    setList(null)
    setError('')
    backend.revisions
      .list()
      .then((rows) => !cancelled && setList(rows))
      .catch((err) => !cancelled && setError(err?.message || "Couldn't load the history."))
    return () => {
      cancelled = true
    }
  }, [open])

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="History"
      subtitle="Each time you save, a copy is kept. Load one to go back to it."
      width="sm"
    >
      {error ? <p className="field__error">{error}</p> : null}
      {!error && list === null ? <p className="field__hint">Loading…</p> : null}
      {list && list.length === 0 ? (
        <p className="field__hint">Nothing saved from the visual editor yet. Your first save starts the history.</p>
      ) : null}

      <ul className="ve-history">
        {(list || []).map((rev, i) => (
          <li key={rev.id}>
            <div>
              <p className="ve-history__when">
                {when(rev.savedAt)}
                {i === 0 ? <span className="ve-history__tag">Latest</span> : null}
              </p>
              {rev.by ? <p className="ve-history__by">{rev.by}</p> : null}
            </div>
            <Button size="sm" onClick={() => onRestore(rev)}>
              Load
            </Button>
          </li>
        ))}
      </ul>

      <div className="ve-history__original">
        <p className="field__hint">
          Or put back the words and photos the website was built with. Shows, gift packages and
          prices stay as they are.
        </p>
        <Button size="sm" variant="quiet" icon="refresh" onClick={onRestoreOriginal}>
          Load the original wording
        </Button>
      </div>
    </Drawer>
  )
}
