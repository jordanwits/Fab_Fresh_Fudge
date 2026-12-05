import { useReveal } from '../hooks/useReveal.js'
import { useContent } from '../data/live.js'
import { cms, cmsGroup, cmsItem } from '../lib/cms.js'
import RichText from './RichText.jsx'
import { SHOP_TIME_ZONE } from '../data/checkout.js'

/** Today as 'YYYY-MM-DD' on the shop's clock, comparable with the ISO dates. */
const todayISO = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: SHOP_TIME_ZONE }).format(new Date())

// Soonest first; undated shows sink to the bottom. ISO dates sort as text.
const byDate = (a, b) =>
  (a.event.startDate || '9999').localeCompare(b.event.startDate || '9999')

export default function Events() {
  const ref = useReveal()
  const content = useContent()
  const copy = content.site.events
  // The site is only republished when something is saved, so a show drops off
  // here on the day after it ends rather than waiting for the next publish.
  // Undated entries stay. `i` is the show's position in the published list,
  // which the dashboard's editor needs; the published list is already in date
  // order, the sort only matters for the editor's unsaved draft.
  const today = todayISO()
  const upcoming = content.events
    .map((event, i) => ({ event, i }))
    .filter(({ event }) => {
      const last = event.endDate || event.startDate
      return !last || last >= today
    })
    .sort(byDate)

  return (
    <section className="events" id="events" ref={ref}>
      <div className="container">
        <div className="section-head" data-reveal>
          <h2 {...cms('site.events.heading')}>{copy.heading}</h2>
          <p {...cms('site.events.intro')}>
            <RichText text={copy.intro} />
          </p>
        </div>

        {upcoming.length === 0 ? (
          <p className="events-empty" data-reveal {...cms('site.events.empty')}>
            <RichText text={copy.empty} />
          </p>
        ) : (
          <ol className="event-list">
            {upcoming.map(({ event: e, i }, n) => (
              <li
                className="event-row"
                key={e.id || e.name}
                data-reveal
                style={{ '--stagger': `${n * 60}ms` }}
                {...cmsItem(`events.items.${i}`)}
              >
                <div className="event-date" aria-hidden="true" {...cmsGroup(`events.items.${i}`)}>
                  <span className="event-month">{e.month}</span>
                  <span className="event-day">{e.day}</span>
                </div>
                <div className="event-info">
                  <h3 {...cms(`events.items.${i}.name`)}>{e.name}</h3>
                  <p className="event-place" {...cms(`events.items.${i}.place`)}>
                    {e.place}
                  </p>
                  <p className="event-detail" {...cms(`events.items.${i}.detail`)}>
                    {e.detail}
                  </p>
                </div>
                {e.tag ? (
                  <span className="event-tag" {...cms(`events.items.${i}.tag`)}>
                    {e.tag}
                  </span>
                ) : null}
              </li>
            ))}
          </ol>
        )}

        <p className="events-note" data-reveal {...cms('site.events.note')}>
          <RichText text={copy.note} />
        </p>
      </div>
    </section>
  )
}
