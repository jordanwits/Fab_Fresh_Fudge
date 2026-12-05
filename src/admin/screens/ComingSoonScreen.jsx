import { useEffect, useMemo, useState } from 'react'
import { useData } from '../state/DataContext.jsx'
import { useToast } from '../state/ToastContext.jsx'
import {
  COMING_SOON_MAX_NAMES,
  parseComingSoon,
  validateComingSoon,
} from '../lib/comingSoon.js'
import Button from '../ui/Button.jsx'
import Icon from '../ui/Icon.jsx'
import { TextArea } from '../ui/Field.jsx'
import { ErrorState, LoadingRegion, RowSkeleton } from '../ui/States.jsx'

/**
 * The "Coming soon" note under the flavor case on the website.
 *
 * One list of names, typed one per line, because that is how the client
 * thinks of it and it needs no add/remove buttons. The names are free text,
 * not picked from the catalog: the list is mostly flavors that aren't in the
 * dashboard yet. The preview prints exactly what the site will, including the
 * fixed "and more" and the Facebook line, so nothing about the result is a
 * surprise after publishing. An empty list takes the note off the site.
 */

const toText = (record) => (record?.flavors ?? []).join('\n')

function Preview({ names }) {
  if (names.length === 0) {
    return (
      <p className="soon-preview soon-preview--empty">
        <Icon name="slash" size={16} />
        <span>The list is empty, so the website won&rsquo;t show a Coming soon note.</span>
      </p>
    )
  }
  return (
    <div className="soon-preview" aria-label="Preview of the website note">
      <p className="soon-preview__title">Coming soon</p>
      {/* Non-breaking spaces inside each name, as on the site (Shop.jsx). */}
      <p className="soon-preview__list">
        {names.map((name) => name.replace(/ /g, ' ')).join(' · ')}, and more.
      </p>
      <p className="soon-preview__cta">
        Stay tuned, and comment on our Facebook page with your suggestions and favorites.
      </p>
    </div>
  )
}

export default function ComingSoonScreen() {
  const { comingSoon, loading, loadError, refresh, updateComingSoon } = useData()
  const toast = useToast()

  const [text, setText] = useState(null)
  const [error, setError] = useState(null)
  const [saving, setSaving] = useState(false)

  // Fill the box once the record arrives, and again after a save, so it always
  // shows what is actually stored.
  useEffect(() => {
    if (!comingSoon) return
    setText(toText(comingSoon))
    setError(null)
  }, [comingSoon])

  const names = useMemo(() => parseComingSoon(text), [text])
  const stored = comingSoon?.flavors ?? []
  const dirty =
    text !== null &&
    (names.length !== stored.length || names.some((name, i) => name !== stored[i]))

  const save = async () => {
    const problem = validateComingSoon(names)
    setError(problem)
    if (problem) return
    setSaving(true)
    try {
      await updateComingSoon(names)
    } catch (err) {
      toast.error("Couldn't save the list", err?.message || 'Try again in a moment.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <header className="page-head">
        <div className="page-head__text">
          <h1 className="page-head__title">Coming Soon</h1>
          <p className="page-head__meta">
            {loading ? 'Loading…' : 'The note under the flavor case on the website'}
          </p>
        </div>
      </header>

      {loadError ? (
        <ErrorState message={loadError} onRetry={refresh} />
      ) : loading || text === null ? (
        <LoadingRegion label="Loading the coming soon list">
          <RowSkeleton rows={2} />
        </LoadingRegion>
      ) : (
        <div className="soon">
          <div className="soon-card">
            <TextArea
              label="Flavors on the way"
              rows={9}
              value={text}
              onChange={(e) => {
                setText(e.target.value)
                if (error) setError(null)
              }}
              error={error}
              hint={`One flavor per line, in the order you want them shown (up to ${COMING_SOON_MAX_NAMES}). Leave it empty to take the note off the website.`}
              spellCheck
            />
          </div>

          <div className="soon-card">
            <h2 className="soon-card__title">How it will look</h2>
            <Preview names={names} />
          </div>

          <div className="soon-actions">
            <Button variant="primary" icon="check" onClick={save} disabled={!dirty || saving}>
              {saving ? 'Saving…' : 'Save list'}
            </Button>
            {dirty ? (
              <Button
                variant="quiet"
                onClick={() => {
                  setText(toText(comingSoon))
                  setError(null)
                }}
                disabled={saving}
              >
                Discard changes
              </Button>
            ) : (
              <p className="soon-actions__note">Saved. Nothing to update right now.</p>
            )}
          </div>
        </div>
      )}
    </>
  )
}
