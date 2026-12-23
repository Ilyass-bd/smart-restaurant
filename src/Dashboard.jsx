import { Bars, Columns } from './Charts.jsx'
import Icon from './Icon.jsx'
import Trend from './Trend.jsx'
import { dishName, dishTone } from './dishes.js'
import { useApi } from './useApi.js'

const locales = { fr: 'fr', en: 'en-GB', ar: 'ar-MA' }
const channels = [['delivery', 'tone-2'], ['pickup', 'tone-3'], ['table', 'tone-4']]

/** The owner's first screen: the day at a glance, then the shortcuts and the details. */
export default function Dashboard({ lang, t, request, shop, save, team, open, badges }) {
  const [figures] = useApi(request, 'owner/summary') // a week of orders: once a minute is enough

  if (!figures) return <p role="status">{t.loading}</p>

  const money = (value) => `${value} ${t.dh}`
  const format = (date, options) => new Intl.DateTimeFormat(locales[lang], { ...options, timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`))
  const [yesterday, today] = figures.days.slice(-2)
  const busiest = figures.hours.reduce((a, b) => (b.orders > a.orders ? b : a))
  const shortcuts = [
    { id: 'notes', title: t.navNotes, hint: t.notesHint, figure: badges.notes, tone: 'tone-4' },
    { id: 'hours', title: t.navHours, hint: t.hoursHint, figure: badges.hours || undefined, tone: 'tone-3' },
    { id: 'menu', title: t.navMenu, hint: t.menuHint, figure: shop?.soldOut.length, tone: 'tone-1' },
    { id: 'team', title: t.navTeam, hint: t.teamHint, figure: team.filter((m) => m.working).length, tone: 'tone-2' },
    { id: 'best', title: t.navBest, hint: t.bestHint, tone: 'tone-3' },
  ]

  return (
    <>
      <section className="banner">
        <div className="banner-head">
          <div>
            <h1>{t.navDashboard}</h1>
            <p>{t.asOf.replace('{d}', format(today.date, { day: 'numeric', month: 'long', year: 'numeric' }))}</p>
          </div>
          {shop && (
            <div className="switch" role="group" aria-label={t.tabOrders}>
              <button aria-pressed={!shop.paused} onClick={() => save({ ...shop, paused: false })}>{t.accepting}</button>
              <button aria-pressed={shop.paused} onClick={() => save({ ...shop, paused: true })}>{t.paused}</button>
            </div>
          )}
        </div>
        <div className="banner-body">
          <div className="headline">
            <p>{t.sales}</p>
            <b>{money(today.sales)}</b>
            <small>{t.yesterday.replace('{n}', money(yesterday.sales))}</small>
            <dl>
              <div><dd>{today.orders}</dd><dt>{t.count}</dt></div>
              <div className="warn"><dd>{figures.waiting}</dd><dt>{t.waiting}</dt></div>
              <div><dd>{money(today.orders ? Math.round(today.sales / today.orders) : 0)}</dd><dt>{t.average}</dt></div>
            </dl>
          </div>
          <Trend t={t} title={t.salesWeek} rtl={lang === 'ar'}
            data={figures.days.map((d) => ({ key: d.date, value: d.sales, label: format(d.date, { weekday: 'short' }), name: format(d.date, { weekday: 'long', day: 'numeric' }), text: money(d.sales) }))} />
        </div>
      </section>

      <ul className="channels">
        {channels.map(([mode, tone]) => {
          const c = figures.channels[mode]
          return (
            <li key={mode} className={`panel ${tone}`}>
              <div className="card-head">
                <span className="tile"><Icon name={mode} /></span>
                <h2>{t[mode]}</h2>
                {c.waiting > 0 && <span className="pill">{t.waitingN.replace('{n}', c.waiting)}</span>}
              </div>
              <p><b>{c.orders}</b> {t.ordersToday}</p>
              <small>{money(c.amount)}</small>
            </li>
          )
        })}
      </ul>

      <h2 className="section-title">{t.manage}</h2>
      <div className="shortcuts">
        {shortcuts.map((s) => (
          <button key={s.id} className={`panel ${s.tone}`} onClick={() => open(s.id)}>
            <span className="tile"><Icon name={s.id} /></span>
            <span className="corner">{s.figure ?? <Icon name="arrow" />}</span>
            <b>{s.title}</b>
            <small>{s.hint}</small>
          </button>
        ))}
      </div>

      <div className="charts">
        <Columns t={t} tone="tone-3" title={t.byHour} head={[t.hourLabel, t.count]} start={busiest.orders ? busiest.hour : undefined}
          data={figures.hours.map((h) => ({ key: h.hour, value: h.orders, label: `${h.hour}h`, name: `${h.hour}h`, text: String(h.orders) }))} />
        <Bars t={t} title={t.bestWeek} data={figures.best.slice(0, 5).map((b) => ({ key: b.key, name: dishName(b.key, lang), value: b.qty, tone: dishTone(b.key) }))} />
      </div>
    </>
  )
}
