import { useEffect, useRef, useState } from 'react'
import { useReveal } from '../hooks/useReveal.js'
import { CATEGORIES, stockFirst } from '../data/flavors.js'
import { money, useContent } from '../data/live.js'
import { cms, cmsGroup, cmsLock } from '../lib/cms.js'
import RichText from './RichText.jsx'

const INITIAL_COUNT = 8

function Check() {
  return (
    <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">
      <path
        d="m2.5 8.5 3.5 3.5 7.5-8"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/** True for a moment after `flash()`; the timer dies with the card. */
function useFlash(ms = 1100) {
  const [on, setOn] = useState(false)
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])
  const flash = () => {
    clearTimeout(timer.current)
    setOn(true)
    timer.current = setTimeout(() => setOn(false), ms)
  }
  return [on, flash]
}

function FlavorCard({ flavor, price, onAddToBox, onAddToCart, boxFull, index }) {
  const [inCart, flashCart] = useFlash()
  const [inBox, flashBox] = useFlash()
  const soldOut = Boolean(flavor.soldOut)

  const addToCart = () => {
    if (onAddToCart(flavor.id)) flashCart()
  }

  const addToBox = () => {
    onAddToBox(flavor.id)
    if (!boxFull) flashBox()
  }

  return (
    <article
      className={`flavor-card${soldOut ? ' is-soldout' : ''}`}
      data-reveal
      style={{ '--stagger': `${(index % 4) * 60}ms` }}
    >
      <div className="flavor-photo">
        {flavor.img ? (
          <img
            src={`${flavor.img}`}
            alt={`${flavor.name} fudge, cut into thick squares`}
            loading="lazy"
            width="600"
            height="450"
            style={{ '--focal': flavor.focal }}
          />
        ) : (
          <div className="flavor-photo-new" aria-hidden="true">
            <span>fresh off the slab</span>
          </div>
        )}
        {/* One badge slot, so sold-out takes the corner from the others. */}
        {soldOut ? (
          <span className="badge badge-sold">Sold out</span>
        ) : (
          // A flavor can carry more than one of these, so they sit in a row
          // rather than on top of each other.
          <div className="badge-row">
            {flavor.popular && <span className="badge badge-butter">Fan favorite</span>}
            {flavor.isNew && <span className="badge badge-blue">New flavor</span>}
            {flavor.seasonal && <span className="badge badge-snow">Seasonal</span>}
          </div>
        )}
      </div>
      <div className="flavor-body">
        <h3>{flavor.name}</h3>
        <p>{flavor.desc}</p>
        {flavor.note && <p className="flavor-note">{flavor.note}</p>}
      </div>
      <div className="flavor-foot">
        <div className="flavor-price" {...cmsLock('pricing')}>
          <strong>{money(price)}</strong>
          <span>{soldOut ? 'back in the next batch' : '¼ lb square'}</span>
        </div>
        <div className="flavor-actions">
          {soldOut ? (
            <span className="btn-add is-soldout" aria-hidden="true">
              Sold out
            </span>
          ) : (
            <>
              <button
                className={`btn-add${inCart ? ' is-added' : ''}`}
                onClick={addToCart}
                aria-label={`Add one ${flavor.name} square to your cart`}
              >
                {inCart ? (
                  <>
                    <Check />
                    <span>Added</span>
                  </>
                ) : (
                  'Add to cart'
                )}
              </button>
              <button
                className={`btn-add${inBox ? ' is-added' : ''}`}
                onClick={addToBox}
                disabled={boxFull && !inBox}
                aria-label={
                  boxFull
                    ? `Box is full, ${flavor.name} not added`
                    : `Add ${flavor.name} to your six-pack box`
                }
              >
                {inBox ? (
                  <>
                    <Check />
                    <span>In box</span>
                  </>
                ) : (
                  'Add to box'
                )}
              </button>
            </>
          )}
        </div>
      </div>
    </article>
  )
}

export default function Shop({ onAddToBox, onAddToCart, boxFull }) {
  const [cat, setCat] = useState('all')
  const [showAll, setShowAll] = useState(false)
  const ref = useReveal()
  const content = useContent()
  const copy = content.site.shop
  const FLAVORS = content.flavors
  const COMING_SOON = content.comingSoon ?? []

  const filtered = stockFirst(
    cat === 'all' ? FLAVORS : FLAVORS.filter((f) => f.cats.includes(cat))
  )
  const visible = cat === 'all' && !showAll ? filtered.slice(0, INITIAL_COUNT) : filtered
  const hiddenCount = filtered.length - visible.length

  return (
    <section className="shop" id="shop" ref={ref}>
      <div className="container">
        <div className="section-head" data-reveal>
          <h2 {...cms('site.shop.heading')}>{copy.heading}</h2>
          <p {...cms('site.shop.intro')}>
            <RichText text={copy.intro} />
          </p>
        </div>

        <div className="filter-row" role="group" aria-label="Filter flavors" data-reveal>
          {CATEGORIES.map((c) => (
            <button
              key={c.key}
              className={`chip${cat === c.key ? ' is-active' : ''}`}
              aria-pressed={cat === c.key}
              onClick={() => {
                setCat(c.key)
                setShowAll(true)
              }}
            >
              {c.label}
            </button>
          ))}
        </div>

        {/* Flavors are edited on the dashboard's Flavors tab and prices on its
            Pricing tab, never in the visual editor: the locks make a click
            there say so. */}
        <div className="flavor-grid" {...cmsLock('flavors')}>
          {visible.map((f, i) => (
            <FlavorCard
              key={f.id}
              flavor={f}
              price={content.pricing.squarePrice}
              onAddToBox={onAddToBox}
              onAddToCart={onAddToCart}
              boxFull={boxFull}
              index={i}
            />
          ))}
        </div>

        {hiddenCount > 0 && (
          <div className="shop-more" data-reveal {...cmsLock('flavors')}>
            <button className="btn btn-outline" onClick={() => setShowAll(true)}>
              Show all {FLAVORS.length} flavors
            </button>
          </div>
        )}

        {/* The names are edited in the dashboard's visual editor; an empty
            list takes the whole note off the page. */}
        {COMING_SOON.length > 0 && (
          <aside className="coming-soon" aria-labelledby="coming-soon-title" data-reveal>
            <h3 id="coming-soon-title" {...cms('site.shop.comingSoonHeading')}>
              {copy.comingSoonHeading}
            </h3>
            <p className="coming-soon-list" {...cmsGroup('comingSoon')}>
              {/* Non-breaking spaces inside each name, so a line only ever
                  wraps between flavors, never through one. */}
              {COMING_SOON.map((name) => name.replace(/ /g, '\u00a0')).join(' · ')}, and more.
            </p>
            <p className="coming-soon-cta" {...cms('site.shop.comingSoonNote')}>
              <RichText text={copy.comingSoonNote} />
            </p>
          </aside>
        )}
      </div>
    </section>
  )
}
