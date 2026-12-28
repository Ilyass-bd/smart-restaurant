// The server: a Cloudflare Worker with a D1 (SQLite) database. It only handles /api/*.
import { guard } from './guard.js'
import config from '../site.config.json' with { type: 'json' }
import { businessDay, checkOrder, checkTeam, isOpen, lineKey, sellable, statuses } from '../shared/order.js'
import { json } from './reply.js'
import { changeNote, createNote, listNotes, readNote } from './notes.js'
import { answerLeave, askLeave, clock, correctShift, month, recordLeave, removeLeave, today } from './hours.js'

const day = 86_400_000

async function sha256(value) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)))
}

/** Compares hashes so the answer time does not reveal the password. */
async function matches(given, expected) {
  if (!expected) return false
  const [a, b] = await Promise.all([sha256(given), sha256(expected)])
  return a.reduce((diff, byte, i) => diff | (byte ^ b[i]), 0) === 0
}

/** 'owner', 'staff' or null. */
async function roleOf(request, env) {
  const given = (request.headers.get('Authorization') ?? '').replace(/^Bearer /, '')
  if (await matches(given, env.OWNER_KEY)) return 'owner'
  return (await matches(given, env.STAFF_KEY)) ? 'staff' : null
}

/** What the owner has switched: ordering paused, dishes sold out. */
async function readSettings(env) {
  const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'shop'").first()
  return { paused: false, soldOut: [], ...(row && JSON.parse(row.value)) }
}

/** Names and jobs. Only staff and owner may read them. */
async function readTeam(env) {
  const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'team'").first()
  return row ? JSON.parse(row.value) : []
}

const saveSetting = (env, key, value) => env.DB.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value')
  .bind(key, JSON.stringify(value)).run()

async function changeOrder(request, env, id) {
  const { status, by } = await request.json().catch(() => ({}))
  if (!statuses.includes(status)) return json({ error: 'invalid' }, 400)
  // Who served is kept on the order, so the figures survive if someone leaves the team.
  if (status === 'done' && by !== undefined) {
    if (!(await readTeam(env)).some((m) => m.name === by)) return json({ error: 'invalid' }, 400)
    const found = await env.DB.prepare('SELECT data FROM orders WHERE id = ?').bind(id).first()
    if (!found) return json({ error: 'not-found' }, 404)
    await env.DB.prepare('UPDATE orders SET data = ? WHERE id = ?').bind(JSON.stringify({ ...JSON.parse(found.data), servedBy: by }), id).run()
  }
  const row = await env.DB.prepare('UPDATE orders SET status = ? WHERE id = ? RETURNING id, status').bind(status, id).first()
  return row ? json(row) : json({ error: 'not-found' }, 404)
}

async function createOrder(request, env, now) {
  if (!isOpen(config.hours, new Date(now))) return json({ error: 'closed' }, 409)
  const shop = await readSettings(env)
  if (shop.paused) return json({ error: 'paused' }, 409)
  const raw = await request.text()
  if (raw.length > 20_000) return json({ error: 'too-large' }, 413)
  let body
  try { body = JSON.parse(raw) } catch { return json({ error: 'invalid', fields: [] }, 400) }
  const { order, errors } = checkOrder(config, body)
  if (errors) return json({ error: 'invalid', fields: errors }, 400)
  if (order.lines.some((l) => shop.soldOut.includes(l.tacos ? 'tacos' : l.id))) return json({ error: 'sold-out' }, 409)

  // A simple brake against spam: a few orders per phone or table every ten minutes.
  const who = order.mode === 'table' ? `table-${order.table}` : order.phone
  const recent = await env.DB.prepare('SELECT COUNT(*) AS n FROM orders WHERE who = ? AND created_at > ?').bind(who, now - 600_000).first()
  if (recent.n >= 5) return json({ error: 'too-many' }, 429)

  // Customer details are not kept for ever.
  await env.DB.prepare('DELETE FROM orders WHERE created_at < ?').bind(now - 30 * day).run()

  const code = crypto.randomUUID()
  const saved = await env.DB.prepare('INSERT INTO orders (code, created_at, status, who, data) VALUES (?, ?, ?, ?, ?) RETURNING id')
    .bind(code, now, 'new', who, JSON.stringify(order)).first()
  return json({ id: saved.id, code, total: order.total }, 201)
}

async function recentOrders(env, now, limit) {
  const { results } = await env.DB.prepare('SELECT id, created_at, status, data FROM orders WHERE created_at > ? ORDER BY id DESC LIMIT ?').bind(now - day, limit).all()
  return results.map((r) => ({ id: r.id, createdAt: r.created_at, status: r.status, ...JSON.parse(r.data) }))
}

/** The owner's figures. A day starts at opening time, so late-night orders stay with their evening. */
async function summary(env, now) {
  const { results } = await env.DB.prepare('SELECT created_at, status, data FROM orders WHERE created_at > ?').bind(now - 8 * day).all()
  const all = results.map((r) => ({ createdAt: r.created_at, status: r.status, ...JSON.parse(r.data) }))
  const dates = [6, 5, 4, 3, 2, 1, 0].map((ago) => businessDay(config.hours, now - ago * day))
  const week = all.filter((o) => o.status !== 'cancelled' && dates.includes(businessDay(config.hours, o.createdAt)))
  const days = dates.map((date) => {
    const sold = week.filter((o) => businessDay(config.hours, o.createdAt) === date)
    return { date, orders: sold.length, sales: sold.reduce((sum, o) => sum + o.total, 0) }
  })

  const today = week.filter((o) => businessDay(config.hours, o.createdAt) === dates[6])
  const hourOf = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Casablanca', hour: '2-digit', hourCycle: 'h23' })
  const open = Number(config.hours.open.slice(0, 2))
  const close = Number(config.hours.close.slice(0, 2))
  const hours = Array.from({ length: (close - open + 24) % 24 || 24 }, (_, i) => (open + i) % 24)
    .map((hour) => ({ hour, orders: today.filter((o) => Number(hourOf.format(o.createdAt)) === hour).length }))

  const isWaiting = (o) => (o.status === 'new' || o.status === 'preparing') && o.createdAt > now - day
  const waiting = all.filter(isWaiting).length
  const sold = {}
  const served = {}
  for (const order of week) {
    for (const line of order.lines) {
      const dish = (sold[lineKey(line)] ??= { key: lineKey(line), qty: 0, amount: 0 })
      dish.qty += line.qty
      dish.amount += line.price * line.qty
    }
    if (order.servedBy) {
      const member = (served[order.servedBy] ??= { name: order.servedBy, orders: 0, amount: 0 })
      member.orders += 1
      member.amount += order.total
    }
  }
  const best = Object.values(sold).sort((a, b) => b.qty - a.qty)
  const members = Object.values(served).sort((a, b) => b.orders - a.orders || b.amount - a.amount)
  const channels = Object.fromEntries(['delivery', 'pickup', 'table'].map((mode) => {
    const sales = today.filter((o) => o.mode === mode)
    const pending = all.filter((o) => o.mode === mode && isWaiting(o))
    return [mode, { orders: sales.length, amount: sales.reduce((sum, o) => sum + o.total, 0), waiting: pending.length }]
  }))
  return { waiting, days, hours, channels, best, members }
}

export async function handle(request, env, now = Date.now()) {
  const { pathname } = new URL(request.url)
  const route = `${request.method} ${pathname}`

  // Public: anyone ordering.
  if (route === 'POST /api/orders') return createOrder(request, env, now)
  if (route === 'GET /api/shop') return json(await readSettings(env))
  if (route === 'POST /api/notes') return createNote(request, env, now)
  const sent = route.match(/^GET \/api\/notes\/([0-9a-f-]{36})$/)
  if (sent) return readNote(env, sent[1])
  // The customer follows their order with the secret code they received.
  const track = route.match(/^GET \/api\/orders\/([0-9a-f-]{36})$/)
  if (track) {
    const row = await env.DB.prepare('SELECT id, status FROM orders WHERE code = ?').bind(track[1]).first()
    return row ? json(row) : json({ error: 'not-found' }, 404)
  }

  // Staff and owner.
  const role = await roleOf(request, env)
  if (pathname.startsWith('/api/staff/')) {
    if (!role) return json({ error: 'password' }, 401)
    if (route === 'GET /api/staff/me') return json({ role })
    if (route === 'GET /api/staff/orders') return json(await recentOrders(env, now, 100))
    const change = route.match(/^PATCH \/api\/staff\/orders\/(\d+)$/)
    if (change) return changeOrder(request, env, Number(change[1]))
    if (route === 'GET /api/staff/team') return json(await readTeam(env))
    if (route === 'GET /api/staff/hours') return today(env, now)
    if (route === 'POST /api/staff/clock') return clock(request, env, now, await readTeam(env), (team) => saveSetting(env, 'team', team))
    if (route === 'POST /api/staff/leaves') return askLeave(request, env, now, await readTeam(env))
  }

  // Owner only.
  if (pathname.startsWith('/api/owner/')) {
    if (!role) return json({ error: 'password' }, 401)
    if (role !== 'owner') return json({ error: 'owner-only' }, 403)
    if (route === 'GET /api/owner/summary') return json(await summary(env, now))
    if (route === 'GET /api/owner/notes') return listNotes(env)
    const note = route.match(/^PATCH \/api\/owner\/notes\/(\d+)$/)
    if (note) return changeNote(request, env, Number(note[1]))
    if (route === 'GET /api/owner/hours') return month(env, new URL(request.url).searchParams.get('month') ?? '')
    if (route === 'PUT /api/owner/shifts') return correctShift(request, env, await readTeam(env))
    if (route === 'POST /api/owner/leaves') return recordLeave(request, env, now, await readTeam(env))
    const leave = route.match(/^(PATCH|DELETE) \/api\/owner\/leaves\/(\d+)$/)
    if (leave) return leave[1] === 'PATCH' ? answerLeave(request, env, Number(leave[2])) : removeLeave(env, Number(leave[2]))
    if (route === 'PUT /api/owner/team') {
      const team = checkTeam(await request.json().catch(() => null))
      if (!team) return json({ error: 'invalid' }, 400)
      await saveSetting(env, 'team', team)
      return json(team)
    }
    if (route === 'PUT /api/owner/shop') {
      const { paused, soldOut } = await request.json().catch(() => ({}))
      if (typeof paused !== 'boolean' || !Array.isArray(soldOut) || !soldOut.every((id) => sellable(config).includes(id))) return json({ error: 'invalid' }, 400)
      const shop = { paused, soldOut: [...new Set(soldOut)] }
      await saveSetting(env, 'shop', shop)
      return json(shop)
    }
  }
  return json({ error: 'not-found' }, 404)
}

export default { fetch: (request, env) => guard('snack-lmenzeh', request, env, () => handle(request, env)) }
