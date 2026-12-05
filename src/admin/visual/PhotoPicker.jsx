import { useEffect, useId, useRef, useState } from 'react'
import { backend } from '../backend/adapter.js'
import { photoIdFrom, thumbSrc } from '../lib/photo.js'
import Button from '../ui/Button.jsx'
import Dialog from '../ui/Dialog.jsx'
import Icon from '../ui/Icon.jsx'

/** The page's own photos, offered first so a swapped photo can be put back. */
const SITE_PHOTOS = ['/images/hero-shasta.jpg', '/images/OurStory.webp', '/images/corporate.jpg']

/**
 * Pick the photo for a spot on the page: upload a new one or reuse one
 * already on the site. The same upload path as the flavor photos
 * (backend.media), so it is squeezed in the browser the same way.
 */
export default function PhotoPicker({ open, currentSrc, onPick, onClose }) {
  const titleId = useId()
  const fileRef = useRef(null)
  const [library, setLibrary] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return undefined
    let cancelled = false
    setError('')
    backend.media
      .library()
      .then((list) => !cancelled && setLibrary(list))
      .catch(() => !cancelled && setLibrary([]))
    return () => {
      cancelled = true
    }
  }, [open])

  const upload = async (files) => {
    const file = files?.[0]
    if (!file) return
    setError('')
    setUploading(true)
    try {
      const { url } = await backend.media.upload(file)
      onPick(url)
    } catch (err) {
      setError(err?.message || "That photo couldn't be uploaded.")
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const photos = [...new Set([...(library || []), ...SITE_PHOTOS])]

  return (
    <Dialog open={open} onClose={() => !uploading && onClose()} variant="center" labelledBy={titleId}>
      <div className="ve-picker">
        <header className="ve-picker__head">
          <h2 id={titleId}>Choose a photo</h2>
          <Button variant="quiet" icon="close" aria-label="Close" onClick={onClose} disabled={uploading} />
        </header>

        <div className="ve-picker__upload">
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/avif"
            className="visually-hidden"
            onChange={(e) => upload(e.target.files)}
          />
          <Button variant="primary" icon="upload" loading={uploading} onClick={() => fileRef.current?.click()}>
            {uploading ? 'Adding photo…' : 'Upload a new photo'}
          </Button>
          <p className="field__hint">A wide photo around 1400px across works well.</p>
        </div>

        {error ? (
          <p className="field__error" role="alert">
            <Icon name="alert" size={15} />
            {error}
          </p>
        ) : null}

        <p className="library__note">
          {library ? 'Or use one that is already on the site.' : 'Loading photos…'}
        </p>
        <ul className="library__grid ve-picker__grid">
          {photos.map((src) => {
            const selected = src === currentSrc
            return (
              <li key={src}>
                <button
                  type="button"
                  className={`library__item${selected ? ' is-selected' : ''}`}
                  aria-pressed={selected}
                  disabled={uploading}
                  onClick={() => onPick(src)}
                  title={photoIdFrom(src) ? 'Uploaded photo' : decodeURIComponent(src.split('/').pop())}
                >
                  <img src={thumbSrc(src)} alt="" loading="lazy" width="160" height="120" />
                  {selected ? (
                    <span className="library__check" aria-hidden="true">
                      <Icon name="check" size={14} strokeWidth={2.5} />
                    </span>
                  ) : null}
                  <span className="visually-hidden">{decodeURIComponent(src.split('/').pop())}</span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </Dialog>
  )
}
