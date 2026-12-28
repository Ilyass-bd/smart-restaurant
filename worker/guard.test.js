import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { guard } from './guard.js'

function database() {
  const sql = new DatabaseSync(':memory:')
  sql.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'))
  const prepare = (text) => {
    let values = []
    const statement = {
      bind: (...v) => { values = v; return statement },
      first: async () => sql.prepare(text).get(...values) ?? null,
      run: async () => sql.prepare(text).run(...values),
    }
    return statement
  }
  return { DB: { prepare } }
}

const ask = (env, password, now, ip = '1.2.3.4') => guard('demo',
  new Request('https://x/api', { headers: { Authorization: `Bearer ${password}`, 'CF-Connecting-IP': ip } }), env,
  async () => new Response(null, { status: password === 'right' ? 200 : 401 }), now).then((r) => r.status)

test('ten wrong passwords lock that connection for ten minutes', async () => {
  const env = database()
  for (let i = 0; i < 30; i++) assert.equal(await ask(env, 'right', 1000), 200)
  for (let i = 0; i < 10; i++) assert.equal(await ask(env, 'wrong', 1000), 401)
  assert.equal(await ask(env, 'wrong', 2000), 429)
  assert.equal(await ask(env, 'right', 2000), 429)
  assert.equal(await ask(env, 'right', 2000, '5.6.7.8'), 200)
  assert.equal(await ask(env, 'right', 602_000), 200)
})

test('guesses sent all at once are counted too', async () => {
  const env = database()
  const statuses = await Promise.all(Array.from({ length: 25 }, () => ask(env, 'wrong', 1000)))
  assert.equal(statuses.filter((s) => s === 401).length, 10)
})
