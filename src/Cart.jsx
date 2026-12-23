import { useState } from 'react'
import config from '../site.config.json'
import { checkOrder, lineText, maxQty, totals } from '../shared/order.js'
import Sheet from './Sheet.jsx'

const errorText = { name: 'errName', phone: 'errPhone', address: 'errAddress', table: 'errTable' }

export default function Cart({ lang, t, lines, details, setDetails, onQty, onSent, onClose }) {
  const [errors, setErrors] = useState([])
  const [problem, setProblem] = useState('')
  const [sending, setSending] = useState(false)
  const { mode } = details
  const sum = totals(config, lines, mode)

  async function send(event) {
    event.preventDefault()
    const form = event.currentTarget
    const body = { ...details, lines }
    const found = checkOrder(config, body).errors ?? []
    setErrors(found)
    setProblem('')
    if (found.length) {
      form.querySelector(`[name="${found[0]}"]`)?.focus()
      return
    }
    setSending(true)
    try {
      const response = await fetch('/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      if (response.ok) return onSent(await response.json())
      const { error } = await response.json().catch(() => ({}))
      setProblem({ closed: t.errClosed, paused: t.pausedNotice, 'sold-out': t.errSoldOut, 'too-many': t.errMany }[error] ?? t.errNetwork)
    } catch {
      setProblem(t.errNetwork)
    }
    setSending(false)
  }

  const field = (name, label, props) => (
    <label>
      {label}
      <input name={name} value={details[name]} onChange={(e) => { setDetails({ ...details, [name]: e.target.value }); setErrors((list) => list.filter((x) => x !== name)) }}
        aria-invalid={errors.includes(name)} aria-describedby={errors.includes(name) ? `error-${name}` : undefined} {...props} />
      {errors.includes(name) && <span className="error" id={`error-${name}`}>{t[errorText[name]].replace('{n}', config.tables)}</span>}
    </label>
  )

  return (
    <Sheet title={t.cart} closeLabel={t.close} onClose={onClose}>
      {lines.length === 0 ? <p>{t.empty}</p> : (
        <form onSubmit={send} noValidate>
          <ul className="lines">
            {lines.map((line, i) => {
              const name = lineText(config, line, lang)
              return (
                <li key={JSON.stringify(line.tacos ?? line.id)}>
                  <span>{name}<small>{line.price * line.qty} {t.dh}</small></span>
                  <div className="qty">
                    <button type="button" className="round" aria-label={t.less.replace('{p}', name)} onClick={() => onQty(i, line.qty - 1)}>−</button>
                    <b>{line.qty}</b>
                    <button type="button" className="round" aria-label={t.more.replace('{p}', name)} disabled={line.qty >= maxQty} onClick={() => onQty(i, line.qty + 1)}>+</button>
                  </div>
                </li>
              )
            })}
          </ul>

          <fieldset>
            <legend>{t.how}</legend>
            <div className="chips">
              {['delivery', 'pickup', 'table'].map((m) => (
                <button type="button" key={m} aria-pressed={mode === m} onClick={() => { setDetails({ ...details, mode: m }); setErrors([]) }}>{t[m]}</button>
              ))}
            </div>
          </fieldset>

          {mode === 'table' ? field('table', t.tableNumber, { type: 'number', inputMode: 'numeric', min: 1, max: config.tables }) : (
            <>
              {field('name', t.name, { autoComplete: 'name', maxLength: 60 })}
              {field('phone', t.phone, { type: 'tel', autoComplete: 'tel', dir: 'ltr' })}
              {mode === 'delivery' && field('address', t.address, { autoComplete: 'street-address', maxLength: 200 })}
            </>
          )}
          {field('note', t.note, { maxLength: 200 })}

          <dl className="sums">
            <div><dt>{t.subtotal}</dt><dd>{sum.subtotal} {t.dh}</dd></div>
            {mode === 'delivery' && <div><dt>{t.fee}</dt><dd>{sum.fee} {t.dh}</dd></div>}
            <div className="grand"><dt>{t.total}</dt><dd>{sum.total} {t.dh}</dd></div>
          </dl>
          <p className="hint">{t.pay}</p>
          {problem && <p className="error" role="alert">{problem}</p>}
          <button className="primary" disabled={sending}>{sending ? t.sending : t.send.replace('{t}', sum.total)}</button>
        </form>
      )}
    </Sheet>
  )
}
