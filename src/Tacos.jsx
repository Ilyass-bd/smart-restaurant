import { useState } from 'react'
import config from '../site.config.json'
import { unitPrice } from '../shared/order.js'
import Sheet from './Sheet.jsx'

const menu = config.tacos

export default function Tacos({ lang, t, onAdd, onClose }) {
  const [tacos, setTacos] = useState({ size: menu.sizes[0].id, meats: [], sauces: [], extras: [] })
  const size = menu.sizes.find((s) => s.id === tacos.size)
  const price = unitPrice(config, { tacos }) // null until a meat is chosen
  const shownPrice = size.price + tacos.extras.reduce((sum, id) => sum + menu.extras.find((e) => e.id === id).price, 0)

  // A smaller size keeps only the meats it can hold.
  const chooseSize = (s) => setTacos({ ...tacos, size: s.id, meats: tacos.meats.slice(0, s.meats) })
  const toggle = (group, id, max) => {
    const list = tacos[group]
    if (list.includes(id)) setTacos({ ...tacos, [group]: list.filter((x) => x !== id) })
    else if (list.length < max) setTacos({ ...tacos, [group]: [...list, id] })
    else if (max === 1) setTacos({ ...tacos, [group]: [id] })
  }
  const choices = (group, title, max) => (
    <fieldset>
      <legend>{title}</legend>
      <div className="chips">
        {menu[group].map((o) => {
          const on = tacos[group].includes(o.id)
          return (
            <button type="button" key={o.id} aria-pressed={on} disabled={!on && max > 1 && tacos[group].length >= max}
              onClick={() => toggle(group, o.id, max)}>
              {o.name[lang]}{o.price ? <bdi> +{o.price}</bdi> : null}
            </button>
          )
        })}
      </div>
    </fieldset>
  )

  return (
    <Sheet title={t.build} closeLabel={t.close} onClose={onClose}>
      <fieldset>
        <legend>{t.size}</legend>
        <div className="chips">
          {menu.sizes.map((s) => (
            <button type="button" key={s.id} aria-pressed={tacos.size === s.id} onClick={() => chooseSize(s)}>{s.id} · {s.price} {t.dh}</button>
          ))}
        </div>
      </fieldset>
      {choices('meats', t.meats.replace('{n}', size.meats), size.meats)}
      {choices('sauces', t.sauces.replace('{n}', menu.maxSauces), menu.maxSauces)}
      {choices('extras', t.extras, menu.extras.length)}
      {price === null && <p className="hint">{t.chooseMeat}</p>}
      <button className="primary" disabled={price === null} onClick={() => onAdd(tacos)}>
        <span>{t.addTacos}</span><span>{shownPrice} {t.dh}</span>
      </button>
    </Sheet>
  )
}
