import { useReveal } from '../hooks/useReveal.js'
import { useContent } from '../data/live.js'
import { cms, cmsItem } from '../lib/cms.js'

function Stars({ n, path }) {
  const count = Math.min(5, Math.max(1, Math.round(Number(n) || 5)))
  return (
    <span className="stars" role="img" aria-label={`${count} out of 5 stars`} {...cms(path)}>
      {'★'.repeat(count)}
    </span>
  )
}

export default function Reviews() {
  const ref = useReveal()
  // Edited in the dashboard. Each review keeps its position in the stored
  // list (`i`), which is what the editor's annotations point at. The big one
  // is whichever is marked featured, else the first.
  const all = useContent().site.reviews.items.map((review, i) => ({ review, i }))
  const featured = all.find(({ review }) => review.featured) || all[0]
  const rest = all.filter((entry) => entry !== featured)

  return (
    <section className="reviews" id="reviews" ref={ref}>
      <div className="container">
        {featured ? (
          <div
            className="reviews-featured"
            data-reveal
            {...cmsItem(`site.reviews.items.${featured.i}`)}
          >
            <Stars n={featured.review.stars} path={`site.reviews.items.${featured.i}.stars`} />
            <blockquote>
              <p>
                “<span {...cms(`site.reviews.items.${featured.i}.quote`)}>{featured.review.quote}</span>”
              </p>
            </blockquote>
          </div>
        ) : null}

        <div className="reviews-grid">
          {rest.map(({ review, i }, n) => (
            <figure
              className="review-card"
              key={i}
              data-reveal
              style={{ '--stagger': `${n * 70}ms` }}
              {...cmsItem(`site.reviews.items.${i}`)}
            >
              <Stars n={review.stars} path={`site.reviews.items.${i}.stars`} />
              <blockquote>
                <p>
                  “<span {...cms(`site.reviews.items.${i}.quote`)}>{review.quote}</span>”
                </p>
              </blockquote>
            </figure>
          ))}
        </div>
      </div>
    </section>
  )
}
