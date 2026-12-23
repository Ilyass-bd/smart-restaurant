import { useState } from 'react'
import { asHours, duration, leaveKinds, monthReport, shiftDay, wallClock } from '../shared/people.js'
import Clock from './Clock.jsx'
import { useApi } from './useApi.js'

const locales = { fr: 'fr', en: 'en-GB', ar: 'ar-MA' }

/** Staff: clock in and ask for leave. Owner: also answers requests, reads the month and corrects mistakes. */
export default function Hours({ lang, t, owner, team, hours, request, reload }) {
  const today = shiftDay(Date.now())
  const [month, setMonth] = useState(today.slice(0, 7))
  const [sheet, , reloadMonth] = useApi(request, owner ? `owner/hours?month=${month}` : null, 30_000)
  const [ask, setAsk] = useState({ name: '', from: today, to: today, kind: 'leave' })
  const [fix, setFix] = useState({ name: '', date: today, arrival: '', departure: '', pause: 0 })
  const [message, setMessage] = useState(['', '']) // [where, text key]
  const [removing, setRemoving] = useState(0)

  const format = (date, options) => new Intl.DateTimeFormat(locales[lang], { ...options, timeZone: 'UTC' }).format(new Date(`${date.length === 7 ? `${date}-01` : date}T12:00:00Z`))
  const day = (date) => format(date, { day: 'numeric', month: 'short' })
  const period = (l) => (l.from === l.to ? day(l.from) : `${day(l.from)} → ${day(l.to)}`)
  const shiftMonth = (by) => setMonth(new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)) - 1 + by, 1)).toISOString().slice(0, 7))

  async function send(where, path, method, body, ok) {
    setMessage(['', ''])
    try {
      const response = await request(path, { method, body: body && JSON.stringify(body) })
      if (!response.ok) return setMessage([where, response.status === 429 ? 'errManyLeaves' : response.status === 400 ? 'errCheck' : 'saveFailed'])
      setMessage([where, ok])
      await Promise.all([reload(), reloadMonth()])
    } catch {
      setMessage([where, 'offline'])
    }
  }
  const note = (where) => message[0] === where && message[1] && (
    <p className={['requestSent', 'saved'].includes(message[1]) ? 'success' : 'error'} role="status">{t[message[1]]}</p>
  )
  const members = (value, onPick) => (
    <fieldset>
      <legend>{t.memberName}</legend>
      <div className="chips">{team.map((m) => <button type="button" key={m.name} aria-pressed={value === m.name} onClick={() => onPick(m.name)}>{m.name}</button>)}</div>
    </fieldset>
  )
  const dates = (
    <div className="pair">
      <label>{t.fromDate}<input type="date" value={ask.from} min={owner ? undefined : today} onChange={(e) => setAsk({ ...ask, from: e.target.value, to: e.target.value > ask.to ? e.target.value : ask.to })} required /></label>
      <label>{t.toDate}<input type="date" value={ask.to} min={ask.from} onChange={(e) => setAsk({ ...ask, to: e.target.value })} required /></label>
    </div>
  )

  const waiting = hours?.leaves.filter((l) => l.status === 'asked') ?? []
  const now = Date.now()
  const report = sheet ? monthReport(team.map((m) => m.name), sheet.shifts, sheet.leaves, month, now) : []
  const recorded = sheet?.leaves.filter((l) => l.status === 'accepted') ?? []

  return (
    <>
      {owner && waiting.length > 0 && (
        <section className="panel requests">
          <h2>{t.leaveRequests}</h2>
          <ul>
            {waiting.map((l) => (
              <li key={l.id}>
                <span><b>{l.member}</b> · {period(l)}</span>
                <button className="presence on" onClick={() => send('answer', `owner/leaves/${l.id}`, 'PATCH', { status: 'accepted' }, 'saved')}>{t.accept}</button>
                <button className="presence" onClick={() => send('answer', `owner/leaves/${l.id}`, 'PATCH', { status: 'refused' }, 'saved')}>{t.refuse}</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Clock t={t} team={team} hours={hours} request={request} reload={async () => { await reload(); reloadMonth() }} />

      {!owner && (
        <form className="panel add-member" onSubmit={(e) => { e.preventDefault(); send('ask', 'staff/leaves', 'POST', ask, 'requestSent') }}>
          <h2>{t.askLeave}</h2>
          {members(ask.name, (name) => setAsk({ ...ask, name }))}
          {dates}
          {note('ask')}
          <button className="primary" disabled={!ask.name}>{t.sendRequest}</button>
        </form>
      )}

      {!owner && hours?.leaves.length > 0 && (
        <section className="panel requests">
          <h2>{t.leaveList}</h2>
          <ul>{hours.leaves.map((l) => <li key={l.id}><span><b>{l.member}</b> · {period(l)}</span><span className={l.status === 'accepted' ? 'pill good' : 'pill'}>{t[l.status]}</span></li>)}</ul>
        </section>
      )}

      {owner && (
        <>
          <div className="month">
            <button className="round" onClick={() => shiftMonth(-1)} aria-label={t.prevMonth}>‹</button>
            <h2>{format(month, { month: 'long', year: 'numeric' })}</h2>
            <button className="round" onClick={() => shiftMonth(1)} aria-label={t.nextMonth}>›</button>
          </div>
          {!sheet ? <p role="status">{t.loading}</p> : (
            <ul className="team report">
              {report.map((r) => (
                <li key={r.name} className="panel">
                  <h2>{r.name}</h2>
                  <dl>
                    <div><dt>{t.hoursWorked}</dt><dd><bdi>{asHours(r.worked)}</bdi></dd></div>
                    <div><dt>{t.daysWorked}</dt><dd>{r.days}</dd></div>
                    <div><dt>{t.breaks}</dt><dd><bdi>{asHours(r.pause)}</bdi></dd></div>
                    <div><dt>{t.leave}</dt><dd>{r.leave}</dd></div>
                    <div><dt>{t.sick}</dt><dd>{r.sick}</dd></div>
                    <div className={r.absent ? 'warn' : undefined}><dt>{t.absent}</dt><dd>{r.absent}</dd></div>
                  </dl>
                </li>
              ))}
            </ul>
          )}

          <div className="charts">
            <form className="panel add-member" onSubmit={(e) => { e.preventDefault(); send('record', 'owner/leaves', 'POST', ask, 'saved') }}>
              <h2>{t.recordLeave}</h2>
              {members(ask.name, (name) => setAsk({ ...ask, name }))}
              <fieldset>
                <legend>{t.noteKind}</legend>
                <div className="chips">{leaveKinds.map((kind) => <button type="button" key={kind} aria-pressed={ask.kind === kind} onClick={() => setAsk({ ...ask, kind })}>{t[kind]}</button>)}</div>
              </fieldset>
              {dates}
              {note('record')}
              <button className="primary" disabled={!ask.name}>{t.saveHours}</button>
            </form>

            <form className="panel add-member" onSubmit={(e) => { e.preventDefault(); send('fix', 'owner/shifts', 'PUT', { ...fix, pause: Number(fix.pause) }, 'saved') }}>
              <h2>{t.correct}</h2>
              {members(fix.name, (name) => setFix({ ...fix, name }))}
              <label>{t.dayLabel}<input type="date" value={fix.date} max={today} onChange={(e) => setFix({ ...fix, date: e.target.value })} required /></label>
              <div className="pair">
                <label>{t.arrival}<input type="time" value={fix.arrival} onChange={(e) => setFix({ ...fix, arrival: e.target.value })} required /></label>
                <label>{t.departure}<input type="time" value={fix.departure} onChange={(e) => setFix({ ...fix, departure: e.target.value })} /></label>
              </div>
              <label>{t.breakMinutes}<input type="number" min="0" max="600" value={fix.pause} onChange={(e) => setFix({ ...fix, pause: e.target.value })} required /></label>
              {note('fix')}
              <button className="primary" disabled={!fix.name}>{t.saveHours}</button>
            </form>
          </div>

          {recorded.length > 0 && (
            <section className="panel requests">
              <h2>{t.leaveList}</h2>
              <ul>
                {recorded.map((l) => (
                  <li key={l.id}>
                    <span><b>{l.member}</b> · {t[l.kind]} · {period(l)}</span>
                    <button className="remove" onClick={() => (removing === l.id ? send('answer', `owner/leaves/${l.id}`, 'DELETE', null, 'saved') : setRemoving(l.id))}>{removing === l.id ? t.confirmRemove : t.remove}</button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {sheet?.shifts.length > 0 && (
            <section className="panel">
              <details>
                <summary>{t.shiftList} ({sheet.shifts.length})</summary>
                <div className="scroll">
                  <table>
                    <thead><tr><th>{t.dayLabel}</th><th>{t.memberName}</th><th>{t.arrival}</th><th>{t.departure}</th><th>{t.hoursWorked}</th></tr></thead>
                    <tbody>
                      {sheet.shifts.map((s) => {
                        const time = duration(s, now)
                        return (
                          <tr key={`${s.member}${s.date}`}>
                            <td>{day(s.date)}</td><td>{s.member}</td><td><bdi>{wallClock(s.in)}</bdi></td>
                            <td><bdi>{s.out ? wallClock(s.out) : '—'}</bdi></td><td>{time.forgot ? t.forgot : <bdi>{asHours(time.worked)}</bdi>}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </details>
            </section>
          )}
        </>
      )}
    </>
  )
}
