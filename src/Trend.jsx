import { useState } from 'react'

/** A smooth line over an area, one point per day. Tap or hover a day to read it. */
export default function Trend({ t, title, data, rtl }) {
  const [picked, setPicked] = useState(null)
  const max = Math.max(...data.map((d) => d.value), 1)
  const points = data.map((d, i) => {
    const x = ((i + 0.5) / data.length) * 100
    return { ...d, x: rtl ? 100 - x : x, y: 92 - (d.value / max) * 72 }
  })
  // Flat tangents at each point: the curve never goes past the real values.
  const line = points.map((p, i) => {
    if (i === 0) return `M${p.x} ${p.y}`
    const before = points[i - 1]
    const middle = (before.x + p.x) / 2
    return `C${middle} ${before.y} ${middle} ${p.y} ${p.x} ${p.y}`
  }).join(' ')
  const current = points.find((p) => p.key === picked) ?? points[points.length - 1]

  return (
    <figure className="trend">
      <figcaption>{title}</figcaption>
      <div className="trend-plot" dir="ltr">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {[20, 56, 92].map((y) => <line key={y} x1="0" x2="100" y1={y} y2={y} />)}
          <path className="fill" d={`${line} L${points[points.length - 1].x} 92 L${points[0].x} 92 Z`} />
          <path className="stroke" d={line} />
        </svg>
        <i className="dot" style={{ left: `${current.x}%`, top: `${current.y}%` }} />
        <b className="value" aria-live="polite" style={{ left: `${Math.min(88, Math.max(12, current.x))}%`, top: `${current.y}%` }}><bdi>{current.text}</bdi></b>
        <div className="trend-days" style={{ flexDirection: rtl ? 'row-reverse' : 'row' }}>
          {points.map((p) => (
            <button key={p.key} aria-pressed={p.key === current.key} aria-label={`${p.name}: ${p.text}`}
              onClick={() => setPicked(p.key)} onFocus={() => setPicked(p.key)} onPointerEnter={() => setPicked(p.key)}>
              <span>{p.label}</span>
            </button>
          ))}
        </div>
      </div>
      <details>
        <summary>{t.asTable}</summary>
        <table>
          <thead><tr><th>{t.dayLabel}</th><th>{t.total}</th></tr></thead>
          <tbody>{data.map((d) => <tr key={d.key}><td>{d.name}</td><td><bdi>{d.text}</bdi></td></tr>)}</tbody>
        </table>
      </details>
    </figure>
  )
}
