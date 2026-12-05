import { useReveal } from '../hooks/useReveal.js'
import { useContent } from '../data/live.js'
import { cms, cmsItem } from '../lib/cms.js'
import RichText from './RichText.jsx'

export default function Story() {
  const ref = useReveal()
  const { story } = useContent().site

  return (
    <section className="story" id="our-story" ref={ref}>
      <div className="container">
        <div className="story-head" data-reveal>
          <p className="story-kicker" {...cms('site.story.kicker')}>
            {story.kicker}
          </p>
          <h2 {...cms('site.story.heading')}>
            <RichText text={story.heading} />
          </h2>
        </div>

        <figure className="story-figure" data-reveal>
          <img
            className="story-photo"
            src={story.photo.src}
            alt={story.photo.alt}
            loading="lazy"
            width="940"
            height="1052"
            {...cms('site.story.photo')}
          />
          <figcaption className="story-caption">
            <span className="story-est" {...cms('site.story.badge')}>
              {story.badge}
            </span>
          </figcaption>
        </figure>

        <div className="story-body">
          <aside className="story-aside" data-reveal>
            <blockquote className="story-quote">
              “<span {...cms('site.story.quote')}>{story.quote}</span>”
            </blockquote>
            <p className="story-sign" {...cms('site.story.sign')}>
              {story.sign}
            </p>
          </aside>

          <div className="story-prose" data-reveal>
            {story.paragraphs.map((text, i) => (
              // Edited as a list in the dashboard, so the position is the key.
              <p
                key={i}
                {...cms(`site.story.paragraphs.${i}`)}
                {...cmsItem(`site.story.paragraphs.${i}`)}
              >
                <RichText text={text} />
              </p>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
