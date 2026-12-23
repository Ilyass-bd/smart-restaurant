import config from '../site.config.json'

/** Mark dishes sold out, or put them back on sale. */
export default function Stock({ lang, t, shop, save }) {
  if (!shop) return <p role="status">{t.loading}</p>
  const dishes = [...config.items.map((i) => [i.id, i.name[lang]]), ['tacos', t.allTacos]]
  const toggle = (id) => save({ ...shop, soldOut: shop.soldOut.includes(id) ? shop.soldOut.filter((x) => x !== id) : [...shop.soldOut, id] })
  return (
    <section className="panel">
      <h2>{t.stock}</h2>
      <ul className="stock">
        {dishes.map(([id, label]) => {
          const out = shop.soldOut.includes(id)
          return (
            <li key={id}>
              <span>{label}</span>
              <button className={out ? 'out' : 'on'} aria-label={`${label}: ${out ? t.soldOut : t.onSale}`} aria-pressed={out} onClick={() => toggle(id)}>{out ? t.soldOut : t.onSale}</button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
