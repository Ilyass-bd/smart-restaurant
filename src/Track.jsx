import { useEffect, useState } from 'react'

const steps = ['new', 'preparing', 'ready']

/** Shows the order number and follows its status. */
export default function Track({ t, order, onDone, onProblem }) {
  const [status, setStatus] = useState('new')

  useEffect(() => {
    const check = () => fetch(`/api/orders/${order.code}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => data && setStatus(data.status))
      .catch(() => {}) // try again at the next tick
    check()
    const timer = setInterval(check, 5000)
    return () => clearInterval(timer)
  }, [order.code])

  const reached = status === 'done' ? 2 : steps.indexOf(status)
  return (
    <section className="track" aria-labelledby="track-title">
      <h2 id="track-title">{t.sent.replace('{n}', order.id)}</h2>
      <p role="status" className="now">{t[status]}</p>
      {status !== 'cancelled' && (
        <ol>
          {steps.map((s, i) => <li key={s} className={i <= reached ? 'on' : undefined}>{t[s]}</li>)}
        </ol>
      )}
      <p className="hint">{t.follow}</p>
      <button className="contact-us" onClick={onProblem}>{t.problemOrder}</button>
      <button className="secondary" onClick={onDone}>{t.newOrder}</button>
    </section>
  )
}
