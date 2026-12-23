import { useState } from 'react'

/** Vertical columns, one series. Tap, hover or focus a column to read it. */
export function Columns({ t, title, data, head, start, tone }) {
  const [picked, setPicked] = useState(null)
  const max = Math.max(...data.map((d) => d.value), 1)
  const current = data.find((d) => d.key === picked) ?? data.find((d) => d.key === start) ?? data[data.length - 1]
  // With many columns, only every third one is named under the axis.
  const step = data.length > 8 ? 3 : 1
  return (
    <section className={`panel ${tone}`}>
      <h2>{title}</h2>
      <p className="readout" aria-live="polite">{current.name}: <bdi>{current.text}</bdi></p>
      <div className="columns">
        {data.map((d, i) => (
          <button key={d.key} aria-pressed={d.key === current.key} aria-label={`${d.name}: ${d.text}`}
            onClick={() => setPicked(d.key)} onFocus={() => setPicked(d.key)} onPointerEnter={() => setPicked(d.key)}>
            <i style={{ height: `${(d.value / max) * 100}%` }} />
            {i % step === 0 && <span>{d.label}</span>}
          </button>
        ))}
      </div>
      <details>
        <summary>{t.asTable}</summary>
        <table>
          <thead><tr><th>{head[0]}</th><th>{head[1]}</th></tr></thead>
          <tbody>{data.map((d) => <tr key={d.key}><td>{d.name}</td><td><bdi>{d.text}</bdi></td></tr>)}</tbody>
        </table>
      </details>
    </section>
  )
}

/** Horizontal bars, each with its name and value written out. */
export function Bars({ t, title, data }) {
  const max = Math.max(...data.map((d) => d.value), 1)
  return (
    <section className="panel">
      <h2>{title}</h2>
      {data.every((d) => d.value === 0) ? <p>{t.noSales}</p> : (
        <ul className="bars">
          {data.map((d) => (
            <li key={d.key} className={d.tone}>
              <span>{d.name}</span><b>{d.text ?? d.value}</b>
              <i style={{ width: `${(d.value / max) * 100}%` }} aria-hidden="true" />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
