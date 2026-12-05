import { useContent } from '../data/live.js'
import { cms } from '../lib/cms.js'

// Keep the last word from sitting alone on its own line.
const noWidow = (text) => String(text).replace(/ (\S+)$/, '\u00a0$1')

export default function Hero() {
  const { hero } = useContent().site

  return (
    <section className="hero" id="top">
      <div className="hero-media" aria-hidden="true">
        <img
          src={hero.image.src}
          alt={hero.image.alt}
          {...cms('site.hero.image')}
          width="1080"
          height="672"
          fetchpriority="high"
          decoding="async"
        />
      </div>
      <div className="hero-scrim" aria-hidden="true" />

      <div className="hero-inner">
        <div className="hero-copy">
          <h1 className="hero-rise" style={{ '--d': '120ms' }} {...cms('site.hero.heading')}>
            {noWidow(hero.heading)}
          </h1>

          <p
            className="hero-lede hero-rise"
            style={{ '--d': '200ms' }}
            {...cms('site.hero.lede')}
          >
            {hero.lede}
          </p>

          <div className="hero-actions hero-rise" style={{ '--d': '280ms' }}>
            <a className="btn btn-primary btn-lg" href="#shop" {...cms('site.hero.primaryButton')}>
              {hero.primaryButton}
            </a>
            <a className="btn btn-ghost btn-lg" href="#build-a-box">
              <span {...cms('site.hero.secondaryButton')}>{hero.secondaryButton}</span>
              <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                <path
                  d="M2 8h11M9 3.5 13.5 8 9 12.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </a>
          </div>
        </div>

        <a className="hero-scroll" href="#shop">
          <span className="hero-scroll-label" {...cms('site.hero.scrollLabel')}>
            {hero.scrollLabel}
          </span>
          <span className="hero-scroll-dot" aria-hidden="true">
            <svg viewBox="0 0 16 16" width="13" height="13">
              <path
                d="M8 2.5v11M3.5 9 8 13.5 12.5 9"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
        </a>
      </div>
    </section>
  )
}
