import { useCallback, useEffect, useState } from 'react'
import { applyTheme, saveTheme, startTheme } from './theme.js'
import { categoryTone } from './tones.js'
import config from '../site.config.json'
import { isOpen, maxQty, unitPrice } from '../shared/order.js'
import { strings } from './i18n.js'
import Cart from './Cart.jsx'
import NoteSheet from './NoteSheet.jsx'
import Staff from './Staff.jsx'
import Tacos from './Tacos.jsx'
import Track from './Track.jsx'
import MadeBy from './MadeBy.jsx'

const languages = { fr: 'Français', en: 'English', ar: 'العربية' }
const asset = (path) => `${import.meta.env.BASE_URL}${path}`

// Some phones block storage (private browsing); the site must still work.
const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback } catch { return fallback } }
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* ignore */ } }

export default function App() {
  const [lang, setLang] = useState(() => (strings[read('sn-lang')] ? read('sn-lang') : 'fr'))
  const [page, setPage] = useState(location.hash)
  const [category, setCategory] = useState('all')
  const [lines, setLines] = useState([])
  const [details, setDetails] = useState({ mode: 'delivery', name: '', phone: '', address: '', table: '', note: '' })
  const [sheet, setSheet] = useState(null)
  const [order, setOrder] = useState(() => read('sn-order', null))
  const [message, setMessage] = useState('')
  const [open, setOpen] = useState(() => isOpen(config.hours))
  const [shop, setShop] = useState({ paused: false, soldOut: [] })
  const t = strings[lang]
  const [noteCodes, setNoteCodes] = useState(() => read('sn-notes', []))
  const [about, setAbout] = useState(null)
  const keepNote = useCallback((code) => setNoteCodes((list) => {
    const next = [code, ...list.filter((c) => c !== code)].slice(0, 5)
    write('sn-notes', next)
    return next
  }), [])
  const writeNote = (order) => { setAbout(order); setSheet('note') }
  const [theme, setTheme] = useState(startTheme)
  const switchTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark'
    applyTheme(next)
    saveTheme(next)
    setTheme(next)
  }

  // What the owner switched off: ask at the start, then every half minute.
  useEffect(() => {
    const load = () => fetch('/api/shop').then((r) => (r.ok ? r.json() : null)).then((data) => data && setShop(data)).catch(() => {})
    load()
    const timer = setInterval(load, 30_000)
    return () => clearInterval(timer)
  }, [page, sheet])

  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
    write('sn-lang', lang)
  }, [lang])
  useEffect(() => {
    const change = () => setPage(location.hash)
    addEventListener('hashchange', change)
    const timer = setInterval(() => setOpen(isOpen(config.hours)), 30_000)
    return () => { removeEventListener('hashchange', change); clearInterval(timer) }
  }, [])

  // A kept link to a message opens it with its answer.
  useEffect(() => {
    const code = page.match(/^#msg=([0-9a-f-]{36})$/)?.[1]
    if (code) { keepNote(code); setSheet('note') }
  }, [page, keepNote])

  const add = (entry, name) => {
    const line = { ...entry, qty: 1, price: unitPrice(config, entry) }
    const same = (l) => JSON.stringify(l.tacos ?? l.id) === JSON.stringify(line.tacos ?? line.id)
    setLines((list) => (list.some(same) ? list.map((l) => (same(l) ? { ...l, qty: Math.min(maxQty, l.qty + 1) } : l)) : [...list, line]))
    setMessage(t.added.replace('{p}', name))
  }
  const setQty = (index, qty) => setLines((list) => list.flatMap((l, i) => (i !== index ? [l] : qty > 0 ? [{ ...l, qty }] : [])))
  const finish = (saved) => { setOrder(saved); write('sn-order', saved) }

  const count = lines.reduce((n, l) => n + l.qty, 0)
  const total = lines.reduce((n, l) => n + l.price * l.qty, 0)
  const featured = config.items.find((i) => i.id === config.featured)
  const shown = config.categories.filter((c) => category === 'all' || c === category)

  const brand = <a className="brand" href="#"><img src={asset(config.logo)} alt="" width="34" height="34" /><span>{config.name.split(' ')[0]} <b>{config.name.split(' ').slice(1).join(' ')}</b></span></a>
  const languageSwitch = (
    <div role="group" aria-label={t.language} className="languages">
      {Object.entries(languages).map(([code, label]) => (
        <button key={code} lang={code} aria-pressed={lang === code} onClick={() => setLang(code)}>{label}</button>
      ))}
    </div>
  )
  const header = (
    <header className="top">
      {brand}
      <div className="top-tools">
      {languageSwitch}
      <button className="theme" onClick={switchTheme} aria-label={theme === 'dark' ? t.lightMode : t.darkMode} title={theme === 'dark' ? t.lightMode : t.darkMode}>
        {theme === 'dark' ? '☀' : '☾'}
      </button>
      </div>
    </header>
  )

  if (page === '#staff' || page === '#owner') return <Staff lang={lang} t={t} header={header} brand={brand} languageSwitch={languageSwitch} theme={theme} switchTheme={switchTheme} />
  const out = (id) => shop.soldOut.includes(id)

  return (
    <>
      {header}
      <main>
        <p className={open ? 'state open' : 'state shut'}>{open ? t.open.replace('{t}', config.hours.close) : t.closed.replace('{t}', config.hours.open)}</p>

        {shop.paused && <p className="paused" role="status">{t.pausedNotice}</p>}

        {order ? <Track t={t} order={order} onDone={() => finish(null)} onProblem={() => writeNote(order)} /> : (
          <section className="hero">
            <img src={asset(`photos/${featured.photo}`)} alt="" width="640" height="480" />
            <div>
              <h1>{featured.name[lang]}</h1>
              <p>{featured.info[lang]}</p>
              <button disabled={out(featured.id)} onClick={() => add({ id: featured.id }, featured.name[lang])} aria-label={t.addLabel.replace('{p}', featured.name[lang])}>
                {out(featured.id) ? t.soldOut : `${t.add} · ${featured.price} ${t.dh}`}
              </button>
            </div>
          </section>
        )}

        <button className={`builder ${categoryTone.tacos}`} disabled={out('tacos')} onClick={() => setSheet('tacos')}>
          <img src={asset(`photos/${config.tacos.photo}`)} alt="" width="640" height="480" />
          <span><b>{t.build}</b><small>{out('tacos') ? t.soldOut : t.from.replace('{p}', config.tacos.sizes[0].price)}</small></span>
          <i aria-hidden="true">+</i>
        </button>

        <div className="filters" role="group" aria-label={t.menu}>
          {['all', ...config.categories].map((c) => (
            <button key={c} className={categoryTone[c]} aria-pressed={category === c} onClick={() => setCategory(c)}>{t[c]}</button>
          ))}
        </div>

        {shown.map((c) => (
          <section key={c} className={categoryTone[c]} aria-labelledby={`title-${c}`}>
            <h2 id={`title-${c}`}>{t[c]}</h2>
            <ul className="dishes">
              {config.items.filter((i) => i.category === c && i.id !== config.featured).map((item) => (
                <li key={item.id} className={out(item.id) ? 'sold-out' : undefined}>
                  <img src={asset(`photos/${item.photo}`)} alt="" width="640" height="480" loading="lazy" />
                  <h3>{item.name[lang]}</h3>
                  <p>{item.info[lang]}</p>
                  <div>
                    <strong>{out(item.id) ? t.soldOut : `${item.price} ${t.dh}`}</strong>
                    <button className="plus" disabled={out(item.id)} onClick={() => add({ id: item.id }, item.name[lang])} aria-label={t.addLabel.replace('{p}', item.name[lang])}>+</button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </main>

      <footer>
        <p>{config.address[lang]}</p>
        <p><a href={`tel:${config.phone.replaceAll(' ', '')}`}>{t.call} <bdi dir="ltr">{config.phone}</bdi></a></p>
        <p><button className="contact-us" onClick={() => writeNote(null)}>{t.contactUs}</button></p>
        <p><a href="#staff">{t.owner}</a></p>
      <MadeBy lang={lang} /></footer>

      <p className="sr-only" role="status">{message}</p>
      {count > 0 && (
        <button className="bar" onClick={() => setSheet('cart')}>
          <span>{t.viewCart.replace('{n}', count)}</span><span>{total} {t.dh}</span>
        </button>
      )}
      {sheet === 'note' && <NoteSheet t={t} about={about} codes={noteCodes} onSent={keepNote} onClose={() => { setSheet(null); if (page.startsWith('#msg=')) location.hash = '' }} />}
      {sheet === 'tacos' && <Tacos lang={lang} t={t} onClose={() => setSheet(null)} onAdd={(tacos) => { add({ tacos }, `Tacos ${tacos.size}`); setSheet(null) }} />}
      {sheet === 'cart' && (
        <Cart lang={lang} t={t} lines={lines} details={details} setDetails={setDetails} onQty={setQty} onClose={() => setSheet(null)}
          onSent={(saved) => { finish(saved); setLines([]); setSheet(null); scrollTo(0, 0) }} />
      )}
    </>
  )
}
