import { useState } from 'react'

/** The owner reads complaints and notes, answers, and calls back. */
export default function Notes({ t, lang, notes, request, reload }) {
  const [drafts, setDrafts] = useState({})
  const [failed, setFailed] = useState(false)

  if (!notes) return <p role="status">{t.loading}</p>
  if (notes.length === 0) return <p>{t.noNotes}</p>

  async function save(note, status) {
    setFailed(false)
    try {
      const response = await request(`owner/notes/${note.id}`, { method: 'PATCH', body: JSON.stringify({ status, reply: drafts[note.id] ?? note.reply }) })
      if (!response.ok) throw new Error()
      setDrafts(({ [note.id]: _, ...rest }) => rest)
      await reload()
    } catch {
      setFailed(true)
    }
  }

  const when = new Intl.DateTimeFormat({ fr: 'fr', en: 'en-GB', ar: 'ar-MA' }[lang], { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Casablanca' })

  return (
    <>
      {failed && <p className="error" role="alert">{t.saveFailed}</p>}
      <ul className="messages wide">
        {notes.map((n) => (
          <li key={n.id} className={`panel ${n.status === 'new' ? 'fresh' : 'closed'}`}>
            <div className="card-head">
              <h2>{t[n.kind]}{n.orderId && ` · N° ${n.orderId}`}</h2>
              <span className={n.status === 'new' ? 'pill' : 'pill good'}>{n.status === 'new' ? t.newNote : t.handled}</span>
            </div>
            <p className="hint">{when.format(n.createdAt)}{n.name && ` · ${n.name}`}</p>
            <p className="quote">{n.message}</p>
            <p className="contact">
              {n.phone ? (
                <>
                  <a href={`tel:${n.phone}`} dir="ltr">{n.phone}</a>
                  <a href={`https://wa.me/${n.phone.replace(/^\+/, '').replace(/^0/, '212')}`} target="_blank" rel="noreferrer">WhatsApp</a>
                </>
              ) : <span>{t.noPhone}</span>}
            </p>
            <label>{t.yourReply}<textarea rows="2" maxLength={500} value={drafts[n.id] ?? n.reply ?? ''} onChange={(e) => setDrafts({ ...drafts, [n.id]: e.target.value })} /></label>
            <div className="order-actions">
              <button className="primary" onClick={() => save(n, 'done')}>{n.status === 'new' ? t.answerDone : t.saveHours}</button>
              {n.status === 'done' && <button className="secondary" onClick={() => save(n, 'new')}>{t.reopen}</button>}
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}
