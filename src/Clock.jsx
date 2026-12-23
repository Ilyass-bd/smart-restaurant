import { useState } from 'react'
import { asHours, clockActions, duration, shiftDay, shiftState, wallClock } from '../shared/people.js'

const actionText = { in: 'clockIn', break: 'startBreak', back: 'endBreak', out: 'clockOut' }
const stateText = { off: 'stOff', in: 'stIn', break: 'stBreak', left: 'stLeft' }

/** Each person taps their own card: arrive, break, back, leave. */
export default function Clock({ t, team, hours, request, reload }) {
  const [problem, setProblem] = useState('')

  if (!hours) return <p role="status">{t.loading}</p>
  if (team.length === 0) return <p>{t.noTeam}</p>

  async function press(name, action) {
    setProblem('')
    try {
      const response = await request('staff/clock', { method: 'POST', body: JSON.stringify({ name, action }) })
      if (!response.ok) setProblem('saveFailed')
      await reload()
    } catch {
      setProblem('offline')
    }
  }

  const now = Date.now()
  return (
    <>
      {problem && <p className="error" role="alert">{t[problem]}</p>}
      <ul className="team clock">
        {team.map((m) => {
          const shift = hours.shifts.find((s) => s.member === m.name)
          const state = shiftState(shift, now)
          const time = state !== 'off' && duration(shift, now)
          return (
            <li key={m.name} className={`panel state-${state}`}>
              <span className="avatar" aria-hidden="true">{m.name[0].toUpperCase()}</span>
              <div>
                <h2>{m.name}</h2>
                <p>{t[stateText[state]]}</p>
              </div>
              {shift && (shift.date === shiftDay(now) || state !== 'off') && (
                <p className="times">
                  {t.arrival} <bdi>{wallClock(shift.in)}</bdi>
                  {shift.out && <> · {t.departure} <bdi>{wallClock(shift.out)}</bdi></>}
                  {time && <><br /><b><bdi>{asHours(time.worked)}</bdi></b> · {t.breakTime.replace('{n}', time.pause)}</>}
                </p>
              )}
              <div className="member-actions">
                {clockActions[state].map((action) => (
                  <button key={action} className={action === 'in' || action === 'back' ? 'presence on' : 'presence'} aria-label={`${m.name}: ${t[actionText[action]]}`} onClick={() => press(m.name, action)}>
                    {t[actionText[action]]}
                  </button>
                ))}
              </div>
            </li>
          )
        })}
      </ul>
    </>
  )
}
