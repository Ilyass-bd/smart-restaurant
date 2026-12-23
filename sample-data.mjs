// Writes sample.sql: a week of invented orders, so the dashboard has something to show in a demo.
// Only for demos: `npm run sample` loads it into the database on this computer.
import { writeFileSync } from 'node:fs'
import config from './site.config.json' with { type: 'json' }
import { checkOrder } from './shared/order.js'

const day = 86_400_000
const now = Date.now()
let seed = 7
const random = (n) => (seed = (seed * 48271) % 2147483647) % n
const dishes = config.items.map((i) => i.id)
const hours = [12, 13, 13, 14, 16, 19, 20, 20, 21, 21, 22, 23]
const quote = (value) => `'${String(value).replace(/'/g, "''")}'`

const team = [['Youssef', 'cook'], ['Salma', 'counter'], ['Hajar', 'counter'], ['Amine', 'delivery']].map(([name, job]) => ({ name, job, working: name !== 'Hajar' }))
const servers = ['Salma', 'Salma', 'Amine', 'Amine', 'Hajar']
const rows = [
  "DELETE FROM orders WHERE who = 'sample';",
  // A team already typed on the screen is left as it is.
  `INSERT OR IGNORE INTO settings (key, value) VALUES ('team', ${quote(JSON.stringify(team))});`,
]
for (let ago = 6; ago >= 0; ago--) {
  const date = new Date(now - ago * day).toISOString().slice(0, 10)
  for (let i = 8 + random(9); i > 0; i--) {
    // Morocco is one hour ahead of UTC.
    let at = Date.parse(`${date}T${String(hours[random(hours.length)] - 1).padStart(2, '0')}:${String(random(60)).padStart(2, '0')}:00Z`)
    if (at > now) at = now - (1 + random(240)) * 60_000 // today: within the last four hours
    const mode = ['delivery', 'pickup', 'delivery', 'table'][rows.length % 4]
    const lines = Array.from({ length: 1 + random(3) }, () =>
      random(4) === 0
        ? { tacos: { size: config.tacos.sizes[random(3)].id, meats: [config.tacos.meats[random(4)].id], sauces: [], extras: [] }, qty: 1 }
        : { id: dishes[random(dishes.length)], qty: 1 + random(2) })
    const { order } = checkOrder(config, { lines, mode, table: 1 + random(config.tables), name: 'Client exemple', phone: '0600000000', address: 'Adresse exemple' })
    rows.push(`INSERT INTO orders (code, created_at, status, who, data) VALUES (${quote(crypto.randomUUID())}, ${at}, 'done', 'sample', ${quote(JSON.stringify({ ...order, servedBy: servers[random(servers.length)] }))});`)
  }
}
// A week of working hours, some leave and two messages, all invented.
const orders = rows.length - 2
rows.push("DELETE FROM leaves WHERE created_at = 0;", "DELETE FROM notes WHERE who = 'sample';")
for (let ago = 6; ago >= 0; ago--) {
  const date = new Date(now - ago * day).toISOString().slice(0, 10)
  for (const [member, start] of [['Youssef', 10], ['Salma', 11], ['Amine', 16], ['Hajar', 12]]) {
    if (member === 'Hajar' && ago < 3) continue
    const from = Date.parse(`${date}T${String(start - 1).padStart(2, '0')}:${10 + random(40)}:00Z`)
    const to = from + (7 + random(3)) * 3_600_000 + random(50) * 60_000
    if (from > now) continue
    const pause = from + 4 * 3_600_000
    // Still at work: no departure yet.
    const end = to > now ? 'NULL' : to
    rows.push(`INSERT OR IGNORE INTO shifts (member, date, in_at, out_at, breaks) VALUES (${quote(member)}, '${date}', ${from}, ${end}, ${quote(JSON.stringify(pause + 45 * 60_000 < now ? [{ start: pause, end: pause + (20 + random(25)) * 60_000 }] : []))});`)
  }
}
const inDays = (n) => new Date(now + n * day).toISOString().slice(0, 10)
for (const [member, from, to, kind, status] of [['Hajar', -2, 0, 'leave', 'accepted'], ['Amine', 8, 9, 'leave', 'asked'], ['Salma', -5, -5, 'sick', 'accepted']]) {
  rows.push(`INSERT INTO leaves (member, from_date, to_date, kind, status, created_at) VALUES (${quote(member)}, '${inDays(from)}', '${inDays(to)}', '${kind}', '${status}', 0);`)
}
for (const [ago, status, note] of [
  [2, 'done', { kind: 'suggestion', message: 'Très bon tacos. Ajoutez une sauce algérienne.', name: 'Client exemple', phone: '', reply: 'Merci ! C’est noté.' }],
  [0, 'new', { kind: 'complaint', message: 'Ma commande est arrivée froide et avec vingt minutes de retard.', name: 'Client exemple', phone: '0600000000' }],
]) {
  rows.push(`INSERT INTO notes (code, created_at, status, who, data) VALUES (${quote(crypto.randomUUID())}, ${now - ago * day - 3_600_000}, '${status}', 'sample', ${quote(JSON.stringify(note))});`)
}
writeFileSync('sample.sql', rows.join('\n') + '\n')
console.log(`${orders} sample orders, with hours, leave and messages`)
