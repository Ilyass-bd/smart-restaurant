import { useEffect, useState } from 'react'
import { checkNote, noteKinds } from '../shared/people.js'
import Sheet from './Sheet.jsx'

/** A customer writes a complaint or a note, and reads the answers to earlier ones. */
export default function NoteSheet({ t, about, codes, onSent, onClose }) {
  const [form, setForm] = useState({ kind: 'complaint', message: '', name: '', phone: '' })
  const [state, setState] = useState('') // '', 'sending', 'sent' or an error key
  const [wrong, setWrong] = useState([])
  const [mine, setMine] = useState([])

  useEffect(() => {
    Promise.all(codes.map((code) => fetch(`/api/notes/${code}`).then((r) => (r.ok ? r.json() : null)).then((n) => n && { ...n, code }).catch(() => null)))
      .then((list) => setMine(list.filter(Boolean)))
  }, [codes])

  const change = (field) => (event) => { setForm({ ...form, [field]: event.target.value }); setState(''); setWrong([]) }

  async function send(event) {
    event.preventDefault()
    const { errors } = checkNote(form)
    if (errors) return setWrong(errors)
    setState('sending')
    try {
      const response = await fetch('/api/notes', { method: 'POST', body: JSON.stringify({ ...form, order: about?.code }) })
      if (!response.ok) return setState(response.status === 429 ? 'errManyNotes' : 'errNetwork')
      onSent((await response.json()).code)
      setForm({ ...form, message: '' })
      setState('sent')
    } catch {
      setState('errNetwork')
    }
  }

  return (
    <Sheet title={t.noteTitle} closeLabel={t.close} onClose={onClose}>
      {about && <p className="hint">{t.aboutOrder.replace('{n}', about.id)}</p>}
      <form onSubmit={send} noValidate>
        <fieldset>
          <legend>{t.noteKind}</legend>
          <div className="chips">
            {noteKinds.map((kind) => <button type="button" key={kind} aria-pressed={form.kind === kind} onClick={() => setForm({ ...form, kind })}>{t[kind]}</button>)}
          </div>
        </fieldset>
        <label>{t.message}<textarea rows="4" maxLength={500} value={form.message} onChange={change('message')} aria-invalid={wrong.includes('message')} /></label>
        {wrong.includes('message') && <p className="error" role="alert">{t.errMessage}</p>}
        <label>{t.optionalName}<input value={form.name} onChange={change('name')} maxLength={60} autoComplete="name" /></label>
        <label>{t.optionalPhone}<input type="tel" dir="ltr" value={form.phone} onChange={change('phone')} autoComplete="tel" aria-invalid={wrong.includes('phone')} /></label>
        {wrong.includes('phone') && <p className="error" role="alert">{t.errPhone}</p>}
        {state && !['sending', 'sent'].includes(state) && <p className="error" role="alert">{t[state]}</p>}
        {state === 'sent' && <p className="success" role="status">{t.noteSent}</p>}
        <button className="primary" disabled={state === 'sending'}>{state === 'sending' ? t.sending : t.sendNote}</button>
      </form>

      {mine.length > 0 && (
        <>
          <h3 className="section-title">{t.yourNotes}</h3>
          <ul className="messages">
            {mine.map((n) => (
              <li key={n.code} className="panel">
                <p className="hint">{t[n.kind]}</p>
                <p>{n.message}</p>
                {n.reply ? <p className="answer"><b>{t.answerFrom}</b> {n.reply}</p> : <p className="hint">{n.status === 'done' ? t.handled : t.noReply}</p>}
                <a href={`#msg=${n.code}`}>{t.keepLink}</a>
              </li>
            ))}
          </ul>
        </>
      )}
    </Sheet>
  )
}
