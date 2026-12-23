import { Bars } from './Charts.jsx'
import { dishName, dishTone } from './dishes.js'
import { useApi } from './useApi.js'

/** The last seven days: which dishes sell, and who serves the most. */
export default function BestSellers({ lang, t, request }) {
  const [figures] = useApi(request, 'owner/summary')
  if (!figures) return <p role="status">{t.loading}</p>
  const money = (value) => `${value} ${t.dh}`
  const [first] = figures.members

  return (
    <>
      {first && (
        <div className="star tone-1">
          <span>{t.bestMember}</span>
          <b>{first.name}</b>
          <small>{t.servedCount.replace('{n}', first.orders)} · {money(first.amount)}</small>
        </div>
      )}
      <div className="charts">
        <Bars t={t} title={t.bestWeek} data={figures.best.map((d) => ({ key: d.key, name: dishName(d.key, lang), value: d.qty, text: `${d.qty} · ${money(d.amount)}`, tone: dishTone(d.key) }))} />
        <Bars t={t} title={t.bestTeam} data={figures.members.map((m) => ({ key: m.name, name: m.name, value: m.orders, text: `${m.orders} · ${money(m.amount)}`, tone: 'tone-2' }))} />
      </div>
    </>
  )
}
