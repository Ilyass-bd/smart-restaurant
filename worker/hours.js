// Working hours, breaks, leave and absences.
import { atTime, checkPeriod, isDate, leaveKinds, shiftDay, tap } from '../shared/people.js'
import { json } from './reply.js'

const shiftView = (r) => ({ member: r.member, date: r.date, in: r.in_at, out: r.out_at, breaks: JSON.parse(r.breaks) })
const leaveView = (r) => ({ id: r.id, member: r.member, from: r.from_date, to: r.to_date, kind: r.kind, status: r.status })
const body = (request) => request.json().catch(() => ({}))

const saveShift = (env, member, date, s) => env.DB.prepare('INSERT INTO shifts (member, date, in_at, out_at, breaks) VALUES (?, ?, ?, ?, ?) ON CONFLICT (member, date) DO UPDATE SET in_at = excluded.in_at, out_at = excluded.out_at, breaks = excluded.breaks')
  .bind(member, date, s.in, s.out, JSON.stringify(s.breaks)).run()

/** What the staff screen shows: each person's latest shift and the leave still to come. */
export async function today(env, now) {
  const { results: shifts } = await env.DB.prepare('SELECT * FROM shifts WHERE in_at > ? ORDER BY in_at').bind(now - 36 * 3_600_000).all()
  const latest = Object.fromEntries(shifts.map((r) => [r.member, shiftView(r)]))
  // Sickness and absences are the owner's business only.
  const { results: leaves } = await env.DB.prepare("SELECT * FROM leaves WHERE kind = 'leave' AND to_date >= ? ORDER BY from_date").bind(shiftDay(now)).all()
  const current = Object.values(latest).filter((s) => s.date === shiftDay(now) || !s.out)
  return json({ shifts: current, leaves: leaves.map(leaveView) })
}

export async function clock(request, env, now, team, saveTeam) {
  const { name, action } = await body(request)
  if (!team.some((m) => m.name === name)) return json({ error: 'invalid' }, 400)
  const row = await env.DB.prepare('SELECT * FROM shifts WHERE member = ? ORDER BY in_at DESC LIMIT ?').bind(name, 1).first()
  let shift = row && shiftView(row)
  // Yesterday's finished shift has nothing to do with today.
  if (shift?.out && shift.date !== shiftDay(now)) shift = null
  const next = tap(shift, action, now)
  if (!next) return json({ error: 'not-now' }, 409)
  await saveShift(env, name, shiftDay(next.in), next)
  // Arriving and leaving also updates who is "at work" on the team page.
  if (action === 'in' || action === 'out') await saveTeam(team.map((m) => (m.name === name ? { ...m, working: action === 'in' } : m)))
  return today(env, now)
}

async function addLeave(env, now, team, { name, from, to, kind }, status) {
  if (!team.some((m) => m.name === name) || !leaveKinds.includes(kind) || !checkPeriod(from, to)) return json({ error: 'invalid' }, 400)
  const asked = await env.DB.prepare("SELECT COUNT(*) AS n FROM leaves WHERE member = ? AND status = 'asked'").bind(name).first()
  if (status === 'asked' && asked.n >= 5) return json({ error: 'too-many' }, 429)
  const row = await env.DB.prepare('INSERT INTO leaves (member, from_date, to_date, kind, status, created_at) VALUES (?, ?, ?, ?, ?, ?) RETURNING *')
    .bind(name, from, to, kind, status, now).first()
  return json(leaveView(row), 201)
}

export const askLeave = async (request, env, now, team) => {
  const asked = await body(request)
  if (!(asked.from >= shiftDay(now))) return json({ error: 'invalid' }, 400)
  return addLeave(env, now, team, { ...asked, kind: 'leave' }, 'asked')
}

export const recordLeave = async (request, env, now, team) => addLeave(env, now, team, await body(request), 'accepted')

export async function answerLeave(request, env, id) {
  const { status } = await body(request)
  if (!['accepted', 'refused'].includes(status)) return json({ error: 'invalid' }, 400)
  const row = await env.DB.prepare('UPDATE leaves SET status = ? WHERE id = ? RETURNING *').bind(status, id).first()
  return row ? json(leaveView(row)) : json({ error: 'not-found' }, 404)
}

export async function removeLeave(env, id) {
  await env.DB.prepare('DELETE FROM leaves WHERE id = ?').bind(id).run()
  return json({ id })
}

/** Everything the owner needs for one month, and every request still waiting. */
export async function month(env, wanted) {
  if (!/^\d{4}-\d{2}$/.test(wanted)) return json({ error: 'invalid' }, 400)
  const [first, last] = [`${wanted}-01`, `${wanted}-31`]
  const { results: shifts } = await env.DB.prepare('SELECT * FROM shifts WHERE date BETWEEN ? AND ? ORDER BY date DESC, in_at').bind(first, last).all()
  const { results: leaves } = await env.DB.prepare("SELECT * FROM leaves WHERE (from_date <= ? AND to_date >= ?) OR status = 'asked' ORDER BY from_date").bind(last, first).all()
  return json({ shifts: shifts.map(shiftView), leaves: leaves.map(leaveView) })
}

/** The owner fixes a forgotten or wrong tap. Times are Moroccan clock times. */
export async function correctShift(request, env, team) {
  const { name, date, arrival, departure, pause } = await body(request)
  const time = /^([01]\d|2[0-3]):[0-5]\d$/
  const ok = team.some((m) => m.name === name) && isDate(date) && time.test(arrival) && (!departure || time.test(departure)) && Number.isInteger(pause) && pause >= 0 && pause <= 600
  if (!ok) return json({ error: 'invalid' }, 400)
  const start = atTime(date, arrival)
  let end = departure ? atTime(date, departure) : null
  if (end !== null && end <= start) end += 86_400_000
  if (end !== null && (end - start > 18 * 3_600_000 || end - start <= pause * 60_000)) return json({ error: 'invalid' }, 400)
  const shift = { in: start, out: end, breaks: pause ? [{ start, end: start + pause * 60_000 }] : [] }
  await saveShift(env, name, date, shift)
  return json({ member: name, date, ...shift })
}
