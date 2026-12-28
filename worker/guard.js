// Slows down password guessing. After 10 wrong passwords in 10 minutes from one
// connection, every password from it is refused until the 10 minutes have passed.
const window = 600_000
const limit = 10

export async function guard(site, request, env, next, now = Date.now()) {
  if (!request.headers.get('Authorization') && !request.headers.get('X-Admin-Key')) return next()
  const ip = request.headers.get('CF-Connecting-IP') ?? 'local'
  // One IPv6 customer owns a whole block of addresses, so only the block is kept.
  const who = `${site}:${ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip}`

  await env.DB.prepare('DELETE FROM login_fails WHERE at <= ?').bind(now - window).run()
  // The attempt is written down before it is checked, so many tries sent at once are all counted.
  const { id } = await env.DB.prepare('INSERT INTO login_fails (who, at) VALUES (?, ?) RETURNING id').bind(who, now).first()
  const forget = () => env.DB.prepare('DELETE FROM login_fails WHERE id = ?').bind(id).run()
  const { n } = await env.DB.prepare('SELECT COUNT(*) AS n FROM login_fails WHERE who = ? AND id < ?').bind(who, id).first()
  if (n >= limit) {
    await forget()
    return Response.json({ error: 'locked' }, { status: 429, headers: { 'Cache-Control': 'no-store', 'Retry-After': '600' } })
  }
  const response = await next()
  if (response.status !== 401) await forget()
  return response
}
