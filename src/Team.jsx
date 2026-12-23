import { useState } from 'react'
import { jobs } from '../shared/order.js'
import { useApi } from './useApi.js'

/** Who works here, and who is in today. */
export default function Team({ t, request }) {
  const [team, setTeam] = useApi(request, 'staff/team')
  const [figures] = useApi(request, 'owner/summary')
  const [name, setName] = useState('')
  const [job, setJob] = useState(jobs[0])
  const [problem, setProblem] = useState('')
  const [removing, setRemoving] = useState('')

  if (!team) return <p role="status">{t.loading}</p>

  async function save(next) {
    setProblem('')
    try {
      const response = await request('owner/team', { method: 'PUT', body: JSON.stringify(next) })
      if (!response.ok) throw new Error(response.status === 400 ? 'badName' : 'saveFailed')
      setTeam(await response.json())
      return true
    } catch (error) {
      setProblem(error.message === 'badName' ? 'badName' : 'saveFailed')
      return false
    }
  }

  async function add(event) {
    event.preventDefault()
    if (await save([...team, { name, job, working: true }])) setName('')
  }

  const served = (member) => figures?.members.find((m) => m.name === member)?.orders ?? 0

  return (
    <>
      <p className="hint">{t.workingNow.replace('{n}', team.filter((m) => m.working).length)}</p>
      {team.length === 0 && <p>{t.noTeam}</p>}
      <ul className="team">
        {team.map((m, i) => (
          <li key={m.name} className={`panel tone-${jobs.indexOf(m.job) + 2}`}>
            <span className="avatar" aria-hidden="true">{m.name[0].toUpperCase()}</span>
            <div>
              <h2>{m.name}</h2>
              <p>{t[m.job]} · {t.servedCount.replace('{n}', served(m.name))}</p>
            </div>
            <div className="member-actions">
              <button className={m.working ? 'presence on' : 'presence'} aria-pressed={m.working} aria-label={`${m.name}: ${m.working ? t.atWork : t.away}`}
                onClick={() => save(team.map((x, j) => (j === i ? { ...x, working: !x.working } : x)))}>
                {m.working ? t.atWork : t.away}
              </button>
              <button className="remove" onClick={() => (removing === m.name ? save(team.filter((_, j) => j !== i)) : setRemoving(m.name))}>
                {removing === m.name ? t.confirmRemove : t.remove}
              </button>
            </div>
          </li>
        ))}
      </ul>

      <form className="panel add-member" onSubmit={add}>
        <h2>{t.addMember}</h2>
        <label>{t.memberName}<input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={40} /></label>
        <fieldset>
          <legend>{t.job}</legend>
          <div className="chips">
            {jobs.map((j) => <button type="button" key={j} aria-pressed={job === j} onClick={() => setJob(j)}>{t[j]}</button>)}
          </div>
        </fieldset>
        {problem && <p className="error" role="alert">{t[problem]}</p>}
        <button className="primary">{t.add}</button>
      </form>
    </>
  )
}
