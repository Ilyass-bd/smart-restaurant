// Runs the server against a real SQLite database in memory, shaped like Cloudflare D1.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { handle } from './index.js'
import { atTime, duration, monthReport, wallClock } from '../shared/people.js'

function env() {
  const db = new DatabaseSync(':memory:')
  db.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'))
  const prepare = (sql) => {
    let values = []
    const statement = {
      bind: (...v) => { values = v; return statement },
      first: async () => db.prepare(sql).get(...values) ?? null,
      all: async () => ({ results: db.prepare(sql).all(...values) }),
      run: async () => db.prepare(sql).run(...values),
    }
    return statement
  }
  return { DB: { prepare }, STAFF_KEY: 'test-staff', OWNER_KEY: 'test-only-key' }
}

const noon = Date.parse('2026-12-23T12:00:00Z')
const call = (e, method, path, body, key, now = noon) => handle(new Request(`http://test${path}`, {
  method, body: body && JSON.stringify(body), headers: key ? { Authorization: `Bearer ${key}` } : {},
}), e, now)
const order = { lines: [{ id: 'chicken', qty: 2 }], mode: 'table', table: 4 }

test('an order goes from the customer to the owner and its status comes back', async () => {
  const e = env()
  const created = await call(e, 'POST', '/api/orders', order)
  assert.equal(created.status, 201)
  const { id, code, total } = await created.json()
  assert.equal(total, 56)

  const [listed] = await (await call(e, 'GET', '/api/staff/orders', null, 'test-only-key')).json()
  assert.deepEqual([listed.id, listed.table, listed.status], [id, 4, 'new'])

  assert.equal((await call(e, 'PATCH', `/api/staff/orders/${id}`, { status: 'ready' }, 'test-only-key')).status, 200)
  assert.deepEqual(await (await call(e, 'GET', `/api/orders/${code}`)).json(), { id, status: 'ready' })
})

test('the owner pages need the password', async () => {
  const e = env()
  assert.equal((await call(e, 'GET', '/api/staff/orders')).status, 401)
  assert.equal((await call(e, 'GET', '/api/staff/orders', null, 'wrong')).status, 401)
  assert.equal((await call({ ...e, OWNER_KEY: undefined, STAFF_KEY: undefined }, 'GET', '/api/staff/orders', null, '')).status, 401)
})

test('bad orders, closed hours and spam are refused', async () => {
  const e = env()
  assert.equal((await call(e, 'POST', '/api/orders', { ...order, table: 0 })).status, 400)
  assert.equal((await call(e, 'POST', '/api/orders', order, null, Date.parse('2026-12-23T04:00:00Z'))).status, 409)
  for (let i = 0; i < 5; i++) assert.equal((await call(e, 'POST', '/api/orders', order)).status, 201)
  assert.equal((await call(e, 'POST', '/api/orders', order)).status, 429)
})

test('an unknown status is refused', async () => {
  const e = env()
  const { id } = await (await call(e, 'POST', '/api/orders', order)).json()
  assert.equal((await call(e, 'PATCH', `/api/staff/orders/${id}`, { status: 'free' }, 'test-only-key')).status, 400)
})

test('staff handle orders but cannot see sales or change the shop', async () => {
  const e = env()
  assert.equal((await call(e, 'GET', '/api/staff/orders', null, 'test-staff')).status, 200)
  assert.equal((await call(e, 'GET', '/api/owner/summary', null, 'test-staff')).status, 403)
  assert.equal((await call(e, 'PUT', '/api/owner/shop', { paused: true, soldOut: [] }, 'test-staff')).status, 403)
  assert.equal((await call(e, 'GET', '/api/owner/summary')).status, 401)
  assert.deepEqual(await (await call(e, 'GET', '/api/staff/me', null, 'test-only-key')).json(), { role: 'owner' })
})

test('a pause or a sold-out dish stops the order', async () => {
  const e = env()
  const set = (shop) => call(e, 'PUT', '/api/owner/shop', shop, 'test-only-key')
  await set({ paused: true, soldOut: [] })
  assert.equal((await call(e, 'POST', '/api/orders', order)).status, 409)
  await set({ paused: false, soldOut: ['chicken'] })
  assert.deepEqual(await (await call(e, 'POST', '/api/orders', order)).json(), { error: 'sold-out' })
  assert.deepEqual(await (await call(e, 'GET', '/api/shop')).json(), { paused: false, soldOut: ['chicken'] })
  await set({ paused: false, soldOut: [] })
  assert.equal((await call(e, 'POST', '/api/orders', order)).status, 201)
  assert.equal((await set({ paused: false, soldOut: ['unknown'] })).status, 400)
})

test('figures group by working day, without cancelled orders, late night included', async () => {
  const e = env()
  const at = (time) => Date.parse(time)
  await call(e, 'POST', '/api/orders', order, null, noon - 86_400_000) // yesterday
  await call(e, 'POST', '/api/orders', order, null, noon)
  await call(e, 'POST', '/api/orders', order, null, at('2026-12-24T00:30:00Z')) // 01:30, same evening
  const { id } = await (await call(e, 'POST', '/api/orders', order, null, noon)).json()
  await call(e, 'PATCH', `/api/staff/orders/${id}`, { status: 'cancelled' }, 'test-staff', noon)
  const figures = await (await call(e, 'GET', '/api/owner/summary', null, 'test-only-key', at('2026-12-24T00:45:00Z'))).json()
  assert.equal(figures.days.length, 7)
  assert.deepEqual(figures.days.slice(-2), [{ date: '2026-12-22', orders: 1, sales: 56 }, { date: '2026-12-23', orders: 2, sales: 112 }])
  assert.deepEqual(figures.hours.filter((h) => h.orders), [{ hour: 13, orders: 1 }, { hour: 1, orders: 1 }])
  assert.deepEqual(figures.channels.table, { orders: 2, amount: 112, waiting: 2 })
  assert.deepEqual(figures.channels.delivery, { orders: 0, amount: 0, waiting: 0 })
  assert.deepEqual(figures.best, [{ key: 'chicken', qty: 6, amount: 168 }])
  assert.equal(figures.waiting, 2)
})

test('the owner manages the team, staff say who served, and it is counted', async () => {
  const e = env()
  const team = [{ name: 'Salma', job: 'counter', working: true }]
  assert.equal((await call(e, 'PUT', '/api/owner/team', team, 'test-staff')).status, 403)
  assert.equal((await call(e, 'GET', '/api/staff/team')).status, 401)
  assert.equal((await call(e, 'PUT', '/api/owner/team', [...team, ...team], 'test-only-key')).status, 400)
  assert.equal((await call(e, 'PUT', '/api/owner/team', team, 'test-only-key')).status, 200)
  assert.deepEqual(await (await call(e, 'GET', '/api/staff/team', null, 'test-staff')).json(), team)
  const { id } = await (await call(e, 'POST', '/api/orders', order)).json()
  assert.equal((await call(e, 'PATCH', `/api/staff/orders/${id}`, { status: 'done', by: 'Nobody' }, 'test-staff')).status, 400)
  assert.equal((await call(e, 'PATCH', `/api/staff/orders/${id}`, { status: 'done', by: 'Salma' }, 'test-staff')).status, 200)
  const figures = await (await call(e, 'GET', '/api/owner/summary', null, 'test-only-key')).json()
  assert.deepEqual(figures.members, [{ name: 'Salma', orders: 1, amount: 56 }])
})

test('a customer sends a complaint, only the owner reads it, and the answer comes back', async () => {
  const e = env()
  const { code: orderCode, id: orderId } = await (await call(e, 'POST', '/api/orders', order)).json()
  assert.equal((await call(e, 'POST', '/api/notes', { kind: 'complaint', message: 'no' })).status, 400)
  const sent = await call(e, 'POST', '/api/notes', { kind: 'complaint', message: 'La pizza était froide.', phone: '0612345678', order: orderCode })
  assert.equal(sent.status, 201)
  const { code } = await sent.json()
  assert.equal((await call(e, 'GET', '/api/owner/notes', null, 'test-staff')).status, 403)
  const [note] = await (await call(e, 'GET', '/api/owner/notes', null, 'test-only-key')).json()
  assert.deepEqual([note.orderId, note.status, note.phone], [orderId, 'new', '0612345678'])
  assert.equal((await call(e, 'PATCH', `/api/owner/notes/${note.id}`, { status: 'done', reply: 'Désolé !' }, 'test-only-key')).status, 200)
  const back = await (await call(e, 'GET', `/api/notes/${code}`)).json()
  assert.deepEqual([back.status, back.reply, back.phone], ['done', 'Désolé !', undefined])
  for (let i = 0; i < 2; i++) await call(e, 'POST', '/api/notes', { kind: 'suggestion', message: 'Encore moi ici.', phone: '0612345678' })
  assert.equal((await call(e, 'POST', '/api/notes', { kind: 'suggestion', message: 'Encore moi ici.', phone: '0612345678' })).status, 429)
})

test('hours, breaks, leave and corrections', async () => {
  const e = env()
  await call(e, 'PUT', '/api/owner/team', [{ name: 'Salma', job: 'counter', working: false }], 'test-only-key')
  const hour = (h) => noon + h * 3_600_000
  const press = (action, at, name = 'Salma') => call(e, 'POST', '/api/staff/clock', { name, action }, 'test-staff', at)
  assert.equal((await press('in', noon, 'Nobody')).status, 400)
  assert.equal((await press('out', noon)).status, 409)
  assert.equal((await press('in', noon)).status, 200)
  const [working] = await (await call(e, 'GET', '/api/staff/team', null, 'test-staff')).json()
  assert.equal(working.working, true)
  await press('break', hour(2))
  await press('back', hour(2.5))
  await press('out', hour(6))
  const read = async () => (await call(e, 'GET', '/api/owner/hours?month=2026-12', null, 'test-only-key')).json()
  const { shifts } = await read()
  assert.deepEqual(duration(shifts[0], hour(7)), { worked: 330, pause: 30, forgot: false })

  assert.equal((await call(e, 'POST', '/api/staff/leaves', { name: 'Salma', from: '2026-12-01', to: '2026-12-02' }, 'test-staff')).status, 400)
  const asked = await (await call(e, 'POST', '/api/staff/leaves', { name: 'Salma', from: '2026-12-30', to: '2027-01-02' }, 'test-staff')).json()
  assert.equal(asked.status, 'asked')
  assert.equal((await call(e, 'PATCH', `/api/owner/leaves/${asked.id}`, { status: 'accepted' }, 'test-staff')).status, 403)
  await call(e, 'PATCH', `/api/owner/leaves/${asked.id}`, { status: 'accepted' }, 'test-only-key')
  await call(e, 'POST', '/api/owner/leaves', { name: 'Salma', from: '2026-12-10', to: '2026-12-10', kind: 'absent' }, 'test-only-key')
  const staffView = await (await call(e, 'GET', '/api/staff/hours', null, 'test-staff')).json()
  assert.deepEqual(staffView.leaves.map((l) => l.kind), ['leave'])

  assert.equal((await call(e, 'PUT', '/api/owner/shifts', { name: 'Salma', date: '2026-12-22', arrival: '18:00', departure: '01:00', pause: 30 }, 'test-only-key')).status, 200)
  const after = await read()
  assert.deepEqual(monthReport(['Salma'], after.shifts, after.leaves, '2026-12', hour(48)), [{ name: 'Salma', days: 2, worked: 720, pause: 60, leave: 2, sick: 0, absent: 1 }])
  assert.equal(wallClock(atTime('2026-12-22', '01:00')), '01:00')
})
