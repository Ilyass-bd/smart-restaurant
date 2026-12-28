import { useCallback, useEffect, useRef, useState } from 'react'
import config from '../site.config.json'
import { lineText } from '../shared/order.js'
import Dashboard from './Dashboard.jsx'
import Stock from './Stock.jsx'
import BestSellers from './BestSellers.jsx'
import Team from './Team.jsx'
import Icon from './Icon.jsx'
import Hours from './Hours.jsx'
import Notes from './Notes.jsx'
import { useApi } from './useApi.js'

const next = { new: ['preparing', 'startPreparing'], preparing: ['ready', 'markReady'], ready: ['done', 'markDone'] }
// The password is kept for this browser tab only.
const saved = () => { try { return sessionStorage.getItem('staff-key') ?? '' } catch { return '' } }
const keep = (key) => { try { sessionStorage.setItem('staff-key', key) } catch { /* ignore */ } }

export default function Staff({ lang, t, header, brand, languageSwitch, theme, switchTheme }) {
  const [key, setKey] = useState(saved)
  const [typed, setTyped] = useState('')
  const [orders, setOrders] = useState(null)
  const [problem, setProblem] = useState('')
  const [role, setRole] = useState(null)
  const [view, setView] = useState(null)
  const [shop, setShop] = useState(null)
  const [failed, setFailed] = useState(false)
  const drawer = useRef(null)
  const [team, setTeam] = useState([])
  const [serving, setServing] = useState(null)

  const request = useCallback((path, options = {}) =>
    fetch(`/api/${path}`, { ...options, headers: { Authorization: `Bearer ${key}` } }), [key])

  const load = useCallback(async () => {
    try {
      const response = await request('staff/orders')
      if (response.status === 401) { setKey(''); setProblem('wrongPassword'); return }
      if (response.status === 429) { setKey(''); setProblem('lockedOut'); return }
      if (!response.ok) throw new Error()
      setOrders(await response.json())
      setProblem('')
    } catch {
      setProblem('offline')
    }
  }, [request])

  useEffect(() => {
    if (!key) { setRole(null); setView(null); return }
    request('staff/me').then((r) => (r.ok ? r.json() : null)).then((me) => me && setRole(me.role)).catch(() => {})
  }, [key, request, problem])

  useEffect(() => {
    if (role !== 'owner') return
    request('shop').then((r) => (r.ok ? r.json() : null)).then((data) => data && setShop(data)).catch(() => {})
  }, [role, view, request])

  useEffect(() => {
    if (!key) return
    load()
    const timer = setInterval(load, 4000)
    return () => clearInterval(timer)
  }, [key, load])

  const [notes, , reloadNotes] = useApi(request, role === 'owner' ? 'owner/notes' : null, 20_000)
  const [hours, , reloadHours] = useApi(request, role ? 'staff/hours' : null, 20_000)
  const readTeam = useCallback(() => request('staff/team').then((r) => (r.ok ? r.json() : null)).then((data) => data && setTeam(data)).catch(() => {}), [request])

  // Read the team again when changing page, so new members show up.
  useEffect(() => {
    if (!role) return
    readTeam()
  }, [role, view, readTeam])

  async function change(id, status, by) {
    setServing(null)
    try {
      await request(`staff/orders/${id}`, { method: 'PATCH', body: JSON.stringify({ status, by }) })
    } catch { /* load() reports the lost connection */ }
    load()
  }

  async function save(nextShop) {
    setFailed(false)
    try {
      const response = await request('owner/shop', { method: 'PUT', body: JSON.stringify(nextShop) })
      if (!response.ok) throw new Error()
      setShop(await response.json())
    } catch {
      setFailed(true)
    }
  }

  if (!key) {
    return (
      <>{header}<main><form className="login" onSubmit={(e) => { e.preventDefault(); setProblem(''); keep(typed); setKey(typed); setTyped('') }}>
        <h1>{t.owner}</h1>
        <label>{t.password}<input type="password" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="current-password" required /></label>
        {problem && <p className="error" role="alert">{t[problem]}</p>}
        <button className="primary">{t.enter}</button>
        <a href="#">{t.back}</a>
      </form></main></>
    )
  }

  if (!role) return <>{header}<main><p role="status">{problem === 'offline' ? t.offline : t.loading}</p></main></>

  const owner = role === 'owner'
  const current = view ?? (owner ? 'dashboard' : 'orders')
  const pages = owner ? [['dashboard', t.navDashboard], ['orders', t.tabOrders], ['menu', t.navMenu], ['best', t.navBest], ['team', t.navTeam], ['hours', t.navHours], ['notes', t.navNotes]] : [['orders', t.tabOrders], ['hours', t.navHours]]
  const title = pages.find(([id]) => id === current)[1]
  const fresh = orders?.filter((o) => o.status === 'new').length ?? 0
  const working = team.filter((m) => m.working)
  const badges = {
    orders: fresh,
    notes: notes?.filter((n) => n.status === 'new').length ?? 0,
    hours: owner ? hours?.leaves.filter((l) => l.status === 'asked').length ?? 0 : 0,
  }
  const advance = (o) => (next[o.status][0] === 'done' && working.length ? setServing(o.id) : change(o.id, next[o.status][0]))
  const logout = () => { keep(''); setKey(''); setOrders(null); setShop(null); setProblem('') }

  const go = (id) => { setView(id); drawer.current.close(); scrollTo(0, 0) }
  const roleName = t[owner ? 'roleOwner' : 'roleStaff']

  const sidebar = (
    <div className="side-content">
      {brand}
      <p className="tagline">{t.owner}</p>
      <nav aria-label={t.owner}>
        {pages.map(([id, label]) => (
          <button key={id} aria-current={current === id ? 'page' : undefined} onClick={() => go(id)}>
            <Icon name={id} />
            {label}
            {badges[id] > 0 && <span className="badge">{badges[id]}</span>}
          </button>
        ))}
      </nav>
      <div className="side-end">
        <button onClick={switchTheme}><Icon name="theme" />{theme === 'dark' ? t.lightMode : t.darkMode}</button>
        <a href="#"><Icon name="site" />{t.viewSite}</a>
        <button onClick={logout}><Icon name="logout" />{t.logout}</button>
      </div>
    </div>
  )

  const time = new Intl.DateTimeFormat('fr', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Casablanca' })
  return (
    <div className="admin-layout">
      <aside className="side">{sidebar}</aside>
      <dialog ref={drawer} className="drawer" aria-label={t.owner} onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}>{sidebar}</dialog>

      <div className="admin-main">
        <header className="admin-bar">
          <button className="menu-button" aria-label={t.openMenu} onClick={() => drawer.current.showModal()}>☰</button>
          <p className="crumbs"><span>{t.owner} ›</span> <b>{title}</b></p>
          {languageSwitch}
          <button className="theme" aria-label={theme === 'dark' ? t.lightMode : t.darkMode} title={theme === 'dark' ? t.lightMode : t.darkMode} onClick={switchTheme}>{theme === 'dark' ? '☀' : '☾'}</button>
          <p className="user"><span className="avatar" aria-hidden="true">{roleName[0]}</span>{roleName}</p>
        </header>

        <main className="page">
          {current !== 'dashboard' && <h1>{title}</h1>}
        {problem === 'offline' && <p className="error" role="alert">{t.offline}</p>}
        {failed && <p className="error" role="alert">{t.saveFailed}</p>}
        {current === 'dashboard' && <Dashboard lang={lang} t={t} request={request} shop={shop} save={save} team={team} open={go} badges={badges} />}
        {current === 'menu' && <Stock lang={lang} t={t} shop={shop} save={save} />}
        {current === 'best' && <BestSellers lang={lang} t={t} request={request} />}
        {current === 'team' && <Team t={t} request={request} />}
        {current === 'hours' && <Hours lang={lang} t={t} owner={owner} team={team} hours={hours} request={request} reload={() => Promise.all([reloadHours(), readTeam()])} />}
          {current === 'notes' && <Notes lang={lang} t={t} notes={notes} request={request} reload={reloadNotes} />}
        {current === 'orders' && (orders === null ? <p role="status">{t.loading}</p> : orders.length === 0 ? <p>{t.noOrders}</p> : (
          <ul className="orders">
            {orders.map((o) => (
              <li key={o.id} className={o.status}>
                <div className="order-head">
                  <h2>N° {o.id} · {o.mode === 'table' ? t.tableN.replace('{n}', o.table) : t[o.mode]}</h2>
                  <span><bdi>{time.format(o.createdAt)}</bdi> · {t[o.status]}</span>
                </div>
                {o.name && <p>{o.name} · <a href={`tel:${o.phone}`} dir="ltr">{o.phone}</a></p>}
                {o.address && <p>{o.address}</p>}
                <ul>{o.lines.map((l, i) => <li key={i}><b>{l.qty} ×</b> {lineText(config, l, lang)}</li>)}</ul>
                {o.note && <p className="note">{o.note}</p>}
                <p className="order-total">{o.total} {t.dh}</p>
                {o.servedBy && <p className="hint">{t.servedBy.replace('{n}', o.servedBy)}</p>}
                {serving === o.id ? (
                  <fieldset>
                    <legend>{t.whoServed}</legend>
                    <div className="chips">
                      {working.map((m) => <button key={m.name} onClick={() => change(o.id, 'done', m.name)}>{m.name}</button>)}
                      <button onClick={() => change(o.id, 'done')}>{t.skip}</button>
                    </div>
                  </fieldset>
                ) : next[o.status] && (
                  <div className="order-actions">
                    <button className="primary" onClick={() => advance(o)}>{t[next[o.status][1]]}</button>
                    <button className="secondary" onClick={() => change(o.id, 'cancelled')}>{t.cancel}</button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        ))}
        </main>
      </div>
    </div>
  )
}
