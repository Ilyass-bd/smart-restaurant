// Complaints and notes from customers. Only the owner reads them.
import { checkNote } from '../shared/people.js'
import { json } from './reply.js'

const view = (r) => ({ id: r.id, createdAt: r.created_at, orderId: r.order_id, status: r.status, ...JSON.parse(r.data) })

export async function createNote(request, env, now) {
  const raw = await request.text()
  if (raw.length > 5_000) return json({ error: 'too-large' }, 413)
  let body
  try { body = JSON.parse(raw) } catch { return json({ error: 'invalid', fields: [] }, 400) }
  const { note, errors } = checkNote(body)
  if (errors) return json({ error: 'invalid', fields: errors }, 400)

  // A brake against spam, by sender and for everyone together.
  const who = note.phone || request.headers.get('CF-Connecting-IP') || 'unknown'
  const recent = await env.DB.prepare('SELECT COUNT(*) AS n, SUM(who = ?) AS mine FROM notes WHERE created_at > ?').bind(who, now - 600_000).first()
  if (recent.mine >= 3 || recent.n >= 30) return json({ error: 'too-many' }, 429)
  await env.DB.prepare('DELETE FROM notes WHERE created_at < ?').bind(now - 90 * 86_400_000).run()

  const order = body.order ? await env.DB.prepare('SELECT id FROM orders WHERE code = ?').bind(String(body.order)).first() : null
  const code = crypto.randomUUID()
  await env.DB.prepare('INSERT INTO notes (code, created_at, order_id, status, who, data) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(code, now, order?.id ?? null, 'new', who, JSON.stringify(note)).run()
  return json({ code }, 201)
}

/** The customer comes back with their secret code to read the answer. */
export async function readNote(env, code) {
  const row = await env.DB.prepare('SELECT * FROM notes WHERE code = ?').bind(code).first()
  if (!row) return json({ error: 'not-found' }, 404)
  const { kind, message, reply, status, createdAt } = view(row)
  return json({ kind, message, reply, status, createdAt })
}

export async function listNotes(env) {
  const { results } = await env.DB.prepare('SELECT * FROM notes ORDER BY id DESC LIMIT ?').bind(200).all()
  return json(results.map(view))
}

export async function changeNote(request, env, id) {
  const { status, reply } = await request.json().catch(() => ({}))
  if (!['new', 'done'].includes(status)) return json({ error: 'invalid' }, 400)
  const row = await env.DB.prepare('SELECT * FROM notes WHERE id = ?').bind(id).first()
  if (!row) return json({ error: 'not-found' }, 404)
  const data = JSON.parse(row.data)
  if (typeof reply === 'string') data.reply = reply.trim().slice(0, 500)
  await env.DB.prepare('UPDATE notes SET status = ?, data = ? WHERE id = ?').bind(status, JSON.stringify(data), id).run()
  return json(view({ ...row, status, data: JSON.stringify(data) }))
}
