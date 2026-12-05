import { useReveal } from '../hooks/useReveal.js'
import { useContent } from '../data/live.js'
import { cms, cmsItem } from '../lib/cms.js'
import RichText from './RichText.jsx'

export default function Corporate() {
  const ref = useReveal()
  const content = useContent()
  const copy = content.site.corporate

  return (
    <section className="corporate" id="corporate" ref={ref}>
      <div className="container corporate-grid">
        <div className="corporate-copy" data-reveal>
          <h2 {...cms('site.corporate.heading')}>{copy.heading}</h2>
          <p className="corporate-lede" {...cms('site.corporate.lede')}>
            <RichText text={copy.lede} />
          </p>

          <ul className="tier-list">
            {content.packages.map((t, i) => (
              // Edited in the dashboard, so two tiers can share a name and the
              // description is optional -- key off the record's id where there
              // is one, and skip the blurb rather than printing an empty
              // paragraph into the ladder.
              <li className="tier-row" key={t.id || t.name} {...cmsItem(`packages.items.${i}`)}>
                <div className="tier-head">
                  <h3 {...cms(`packages.items.${i}.name`)}>{t.name}</h3>
                  <span className="tier-price" {...cms(`packages.items.${i}.price`)}>
                    {t.price}
                  </span>
                </div>
                <p className="tier-size" {...cms(`packages.items.${i}.size`)}>
                  {t.size}
                </p>
                {t.blurb ? (
                  <p className="tier-blurb" {...cms(`packages.items.${i}.blurb`)}>
                    {t.blurb}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>

          <div className="corporate-actions">
            <a
              className="btn btn-butter btn-lg"
              href={`mailto:${content.site.contact.email}?subject=Corporate%20gift%20quote`}
              {...cms('site.corporate.button')}
            >
              {copy.button}
            </a>
            <p {...cms('site.corporate.footnote')}>{copy.footnote}</p>
          </div>
        </div>

        <figure className="corporate-photo" data-reveal>
          <img
            src={copy.photo.src}
            alt={copy.photo.alt}
            loading="lazy"
            width="900"
            height="900"
            {...cms('site.corporate.photo')}
          />
        </figure>
      </div>
    </section>
  )
}
