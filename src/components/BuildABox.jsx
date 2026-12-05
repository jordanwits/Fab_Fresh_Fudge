import { useReveal } from '../hooks/useReveal.js'
import { BOX_SIZE, stockFirst } from '../data/flavors.js'
import { money, useContent } from '../data/live.js'
import { cms, cmsLock } from '../lib/cms.js'
import RichText from './RichText.jsx'

export default function BuildABox({ box, onAdd, onRemove, onClear, onAddToCart }) {
  const ref = useReveal()
  const full = box.length >= BOX_SIZE
  const remaining = BOX_SIZE - box.length
  const content = useContent()
  const { banner, build: copy } = content.site
  const { squarePrice: SQUARE_PRICE, boxPrice: BOX_PRICE } = content.pricing
  const PICKER_FLAVORS = stockFirst(content.flavors)
  const flavorById = (id) => content.flavors.find((f) => f.id === id)
  const savings = (SQUARE_PRICE * BOX_SIZE - BOX_PRICE).toFixed(2)

  const counts = box.reduce((acc, id) => {
    acc[id] = (acc[id] || 0) + 1
    return acc
  }, {})

  return (
    <section className="build" id="build-a-box" ref={ref}>
      {/* Client request (2026-12-01): a banner between the flavor case and
          the box, for shoppers who want fewer than six. It lives inside this
          section rather than above it so the "Build a Box" nav link and the
          hero button, which jump to #build-a-box, land on it too. */}
      <div className="container">
        <aside className="singles-banner" aria-labelledby="singles-banner-title" data-reveal>
          <div className="singles-banner-copy">
            <h3 id="singles-banner-title" {...cms('site.banner.heading')}>
              {banner.heading}
            </h3>
            <p {...cms('site.banner.text')}>
              <RichText text={banner.text} />
            </p>
          </div>
          <a className="btn btn-butter" href="#shop">
            <span {...cms('site.banner.button')}>{banner.button}</span>
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
              <path
                d="M8 13.5v-11M3.5 7 8 2.5 12.5 7"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </a>
        </aside>
      </div>

      <div className="container build-grid">
        <div className="build-intro" data-reveal>
          <h2 {...cms('site.build.heading')}>{copy.heading}</h2>
          <p className="build-lede" {...cms('site.build.lede')}>
            <RichText text={copy.lede} />
          </p>

          <div className="build-box-visual" role="status" aria-live="polite">
            <p className="build-count">
              {full ? (
                <>Your box is full. Nicely done.</>
              ) : (
                <>
                  <strong>{box.length}</strong> of {BOX_SIZE} squares picked
                  {box.length > 0 && (
                    <>, room for {remaining} more</>
                  )}
                </>
              )}
            </p>
            <div className="box-slots">
              {Array.from({ length: BOX_SIZE }).map((_, i) => {
                const id = box[i]
                const flavor = id ? flavorById(id) : null
                return (
                  <div key={i} className={`box-slot${flavor ? ' is-filled' : ''}`}>
                    {flavor ? (
                      <button
                        className="slot-content"
                        onClick={() => onRemove(i)}
                        aria-label={`Remove ${flavor.name} from slot ${i + 1}`}
                        title="Click to remove"
                      >
                        {flavor.img ? (
                          <img
                            src={flavor.img}
                            alt=""
                            loading="lazy"
                            style={{ '--focal': flavor.focal }}
                          />
                        ) : (
                          <span className="slot-new" aria-hidden="true">
                            NEW
                          </span>
                        )}
                        <span className="slot-name">{flavor.name}</span>
                        <span className="slot-x" aria-hidden="true">
                          ×
                        </span>
                      </button>
                    ) : (
                      <span className="slot-empty" aria-hidden="true">
                        {i + 1}
                      </span>
                    )}
                  </div>
                )
              })}
            </div>

            <div className="build-foot">
              <div className="build-price" {...cmsLock('pricing')}>
                <strong>{money(BOX_PRICE)}</strong>
                <span>six-pack box · save ${savings}</span>
              </div>
              <div className="build-actions">
                {box.length > 0 && (
                  <button className="btn-text" onClick={onClear}>
                    Start over
                  </button>
                )}
                <button
                  className="btn btn-primary"
                  disabled={!full}
                  onClick={onAddToCart}
                >
                  {full ? 'Add box to cart' : `Pick ${remaining} more`}
                </button>
              </div>
            </div>
          </div>
          <p className="build-finePrint" {...cms('site.build.finePrint')}>
            <RichText text={copy.finePrint} />
          </p>
        </div>

        <div className="build-picker" data-reveal>
          <h3 className="picker-title" {...cms('site.build.pickerTitle')}>
            {copy.pickerTitle}
          </h3>
          <ul className="picker-list" {...cmsLock('flavors')}>
            {PICKER_FLAVORS.map((f) => {
              const count = counts[f.id] || 0
              const soldOut = Boolean(f.soldOut)
              return (
                <li key={f.id}>
                  <button
                    className={`picker-item${count ? ' has-some' : ''}${soldOut ? ' is-soldout' : ''}`}
                    onClick={() => onAdd(f.id)}
                    disabled={full || soldOut}
                    aria-label={
                      soldOut
                        ? `${f.name} is sold out`
                        : `Add ${f.name} to box${count ? ` (${count} in box)` : ''}`
                    }
                  >
                    <span className="picker-thumb" aria-hidden="true">
                      {f.img ? (
                        <img
                          src={f.img}
                          alt=""
                          loading="lazy"
                          style={{ '--focal': f.focal }}
                        />
                      ) : (
                        <span className="picker-thumb-new">NEW</span>
                      )}
                    </span>
                    <span className="picker-name">{f.name}</span>
                    {count > 0 && (
                      <span className="picker-count" aria-hidden="true">
                        ×{count}
                      </span>
                    )}
                    <span
                      className={soldOut ? 'picker-sold' : 'picker-plus'}
                      aria-hidden="true"
                    >
                      {soldOut ? 'Sold out' : '+'}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      </div>
    </section>
  )
}
